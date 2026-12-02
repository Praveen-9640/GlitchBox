import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import {
  sanitizeAvatarState,
  sanitizeReaction,
  createLimiter,
} from './validate.js'
import { generateLiveKitToken, getLiveKitConfigStatus } from './livekit.js'

const allowedOrigins = (process.env.CLIENT_ORIGIN || 'https://glitchbox-sigma.vercel.app,http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean)

const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin) || origin.endsWith('.vercel.app')) {
      return callback(null, true)
    }
    return callback(new Error(`Origin ${origin} not allowed by CORS`))
  },
  methods: ['GET', 'POST', 'OPTIONS']
}

const app = express()
app.use(cors(corsOptions))
app.get('/health', (_, res) => res.json({ ok: true, service: 'faceplay-signaling' }))
app.get('/api/livekit/token', async (req, res) => {
  try {
    const room = typeof req.query.room === 'string' ? req.query.room.trim() : ''
    const participantIdentity = typeof req.query.participantIdentity === 'string'
      ? req.query.participantIdentity.trim()
      : ''
    const participantName = typeof req.query.participantName === 'string'
      ? req.query.participantName.trim()
      : ''

    if (!room || !participantIdentity) {
      return res.status(400).json({
        success: false,
        error: 'room and participantIdentity are required',
      })
    }

    const result = await generateLiveKitToken(
      room,
      participantIdentity,
      participantName || participantIdentity
    )

    const status = getLiveKitConfigStatus()
    console.log('[LiveKit token]', {
      room,
      participantIdentity,
      livekitHost: status.livekitHost,
      keyPrefix: status.keyPrefix,
      success: result.success,
      statusCode: result.statusCode || (result.success ? 200 : 503),
      error: result.success ? null : result.message
    })

    if (!result.success || !result.token) {
      return res.status(result.statusCode || 503).json({
        success: false,
        error: result.message || 'Failed to generate LiveKit token',
        message: result.message || 'Failed to generate LiveKit token',
      })
    }

    res.json({
      success: true,
      token: result.token,
      url: result.url,
      message: result.message,
    })
  } catch (err) {
    console.error('LiveKit token generation error:', err?.message || 'Unknown error')

    res.status(500).json({
      success: false,
      error: 'Failed to generate LiveKit token',
    })
  }
})

const httpServer = createServer(app)
const io = new Server(httpServer, {
  path: '/socket.io',
  cors: corsOptions,
  transports: ['polling', 'websocket']
})
const rooms = new Map()

io.on('connection', (socket) => {
  socket.on('join-room', ({ room, name }) => {
    if (!room) return

    socket.data.name = (name || 'Guest').slice(0, 24)
    socket.data.room = room

    socket.data.limitAvatar = createLimiter(50)
    socket.data.limitReaction = createLimiter(300)

    socket.join(room)

    // Register participant BEFORE emitting participant list
    if (!rooms.has(room)) {
      rooms.set(room, new Map())
    }

    rooms.get(room).set(socket.id, socket.data.name)

    // Send complete participant list including the new participant
    const users = [...rooms.get(room).entries()].map(([id, n]) => ({
      id,
      name: n,
    }))

    socket.emit('room-users', users)

    // Notify existing participants
    socket.to(room).emit('user-joined', {
      id: socket.id,
      name: socket.data.name,
    })

    // Update participant list for everyone
    const currentUsers = [...rooms.get(room).entries()].map(([id, n]) => ({
      id,
      name: n,
    }))

    socket.to(room).emit('room-users', currentUsers)
  })

  socket.on('chat-message', (msg) => {
    if (
      msg?.room &&
      msg.room === socket.data.room &&
      msg.text
    ) {
      socket.to(msg.room).emit('chat-message', {
        name: socket.data.name || msg.name,
        text: String(msg.text).slice(0, 1000),
      })
    }
  })

  socket.on('reaction', (data) => {
    // Must be a member of the room, whitelisted payload, rate limited
    if (
      !data ||
      data.room !== socket.data.room ||
      !socket.data.limitReaction?.()
    ) {
      return
    }

    const clean = sanitizeReaction(data)

    if (clean) {
      socket.to(data.room).emit('reaction', {
        name: socket.data.name,
        ...clean,
      })
    }
  })

  socket.on('avatar-state', (data) => {
    if (!data || data.room !== socket.data.room) {
      return
    }

    const clean = sanitizeAvatarState(data)
    if (!clean) {
      return
    }

    // Never rate-limit mode switches (Direct Face <-> Living Avatar) or avatar changes
    const isModeOrAvatarChange =
      clean.mode !== socket.data.lastAvatarMode ||
      clean.avatarId !== socket.data.lastAvatarId
    if (!isModeOrAvatarChange && !socket.data.limitAvatar?.()) {
      return
    }

    socket.data.lastAvatarMode = clean.mode
    socket.data.lastAvatarId = clean.avatarId

    socket.to(data.room).emit('avatar-state', {
      id: socket.id,
      ...clean,
    })
  })

  socket.on('game-start', (data) => {
    if (
      !data ||
      data.room !== socket.data.room ||
      !socket.data.limitAvatar?.()
    ) {
      return
    }

    const { type, name } = data

    if (!['mirror', 'battle', 'guess', 'race'].includes(type)) {
      return
    }

    if (!rooms.has(data.room)) {
      rooms.set(data.room, new Map())
    }

    const room = rooms.get(data.room)

    room.set(socket.id, {
      name,
      type,
      scores: {},
    })

    socket.to(data.room).emit('game-update', {
      type,
      round: 1,
      scores: {},
    })
  })

  socket.on('game-quit', (data) => {
    if (!data || data.room !== socket.data.room) {
      return
    }

    if (rooms.has(data.room)) {
      rooms.get(data.room).delete(socket.id)

      if (rooms.get(data.room).size === 0) {
        rooms.delete(data.room)
      }
    }

    socket.to(data.room).emit('game-end')
  })

  socket.on('game-update', (data) => {
    if (!data || data.room !== socket.data.room) {
      return
    }

    if (!rooms.has(data.room)) {
      return
    }

    const room = rooms.get(data.room)
    const player = room.get(socket.id)

    if (player) {
      player.scores = data.scores || player.scores

      socket.to(data.room).emit('game-update', {
        type: player.type,
        round: data.round || 1,
        scores: player.scores,
      })
    }
  })

  socket.on('disconnect', () => {
    const room = socket.data.room

    if (room && rooms.has(room)) {
      const name = rooms.get(room).get(socket.id)

      rooms.get(room).delete(socket.id)

      // Notify remaining participants
      if (rooms.get(room).size > 0) {
        socket.to(room).emit('user-left', {
          id: socket.id,
          name,
        })
      }

      if (rooms.get(room).size === 0) {
        rooms.delete(room)
      }
    }
  })
})
const PORT = Number(process.env.PORT) || 3001

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`FacePlay signaling server running on port ${PORT}`)
  console.log('[LiveKit config]', getLiveKitConfigStatus())
})
