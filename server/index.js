import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import {
  sanitizeAvatarState,
  sanitizeReaction,
  sanitizeTogetherPayload,
  createLimiter,
} from './validate.js'
import {
  GAME_TYPES,
  createGameState,
  applyGameAction,
  stepSnakeGame,
} from './games.js'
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
const roomOwners = new Map()
const roomTogether = new Map()
const roomGames = new Map()

function buildUsers(room) {
  const members = rooms.get(room)
  if (!members) return []
  const ownerId = roomOwners.get(room) || null
  return [...members.entries()].map(([id, n]) => ({
    id,
    name: n,
    isOwner: id === ownerId,
  }))
}

function getDefaultTogetherState() {
  return {
    active: false,
    tab: 'browse',
    hostId: null,
    hostName: null,
    mode: 'embed',
    url: '',
    playing: false,
    volume: 1,
    pendingRequest: null,
    stopRequest: null,
  }
}

function clearGameTimer(room) {
  const entry = roomGames.get(room)
  if (entry?.timer) {
    clearInterval(entry.timer)
    entry.timer = null
  }
}

function serializeGame(entry) {
  if (!entry) return null
  return {
    type: entry.type,
    lobby: entry.lobby,
    state: entry.state,
  }
}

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
    if (!roomOwners.has(room)) {
      roomOwners.set(room, socket.id)
    }

    rooms.get(room).set(socket.id, socket.data.name)

    const ownerId = roomOwners.get(room)
    const ownerName = rooms.get(room).get(ownerId) || socket.data.name
    const users = buildUsers(room)

    socket.emit('room-users', users)
    socket.emit('room-role', {
      isOwner: socket.id === ownerId,
      ownerId,
      ownerName,
    })

    if (roomTogether.has(room)) {
      socket.emit('together-state', roomTogether.get(room))
    }
    if (roomGames.has(room)) {
      socket.emit('game-state', serializeGame(roomGames.get(room)))
    }

    // Notify existing participants
    socket.to(room).emit('user-joined', {
      id: socket.id,
      name: socket.data.name,
      isOwner: socket.id === ownerId,
    })

    // Update participant list for everyone
    socket.to(room).emit('room-users', users)
  })

  socket.on('owner-remove-participant', ({ room, targetId }) => {
    if (!room || room !== socket.data.room || !targetId) return
    if (roomOwners.get(room) !== socket.id || targetId === socket.id) return
    const targetSocket = io.sockets.sockets.get(targetId)
    const targetName = rooms.get(room)?.get(targetId) || 'User'
    rooms.get(room)?.delete(targetId)
    if (targetSocket) {
      targetSocket.emit('removed-by-owner', { room })
      targetSocket.leave(room)
      targetSocket.data.room = null
    }
    io.to(room).emit('user-left', { id: targetId, name: targetName })
    io.to(room).emit('room-users', buildUsers(room))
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

  // === TOGETHER SPACE ===
  socket.on('together-request', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const clean = sanitizeTogetherPayload(data)
    if (!clean) return
    const isOwner = roomOwners.get(room) === socket.id
    const current = roomTogether.get(room) || getDefaultTogetherState()

    if (isOwner) {
      const next = {
        ...current,
        active: true,
        tab: clean.tab || current.tab || 'browse',
        hostId: socket.id,
        hostName: socket.data.name,
        mode: clean.mode || current.mode || 'embed',
        url: clean.url !== undefined ? clean.url : current.url,
        pendingRequest: null,
        stopRequest: null,
      }
      roomTogether.set(room, next)
      io.to(room).emit('together-state', next)
      return
    }

    const req = {
      id: `${socket.id}_${Date.now()}`,
      requesterId: socket.id,
      requesterName: socket.data.name,
      tab: clean.tab || 'browse',
    }
    const next = { ...current, pendingRequest: req }
    roomTogether.set(room, next)
    io.to(room).emit('together-state', next)
  })

  socket.on('together-approve', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    if (roomOwners.get(room) !== socket.id) return
    const current = roomTogether.get(room) || getDefaultTogetherState()
    const req = current.pendingRequest
    if (!req || (data.requesterId && data.requesterId !== req.requesterId)) return

    if (data.allow) {
      const next = {
        ...current,
        active: true,
        tab: req.tab || 'browse',
        hostId: req.requesterId,
        hostName: req.requesterName,
        pendingRequest: null,
        stopRequest: null,
      }
      roomTogether.set(room, next)
      io.to(room).emit('together-state', next)
    } else {
      const next = { ...current, pendingRequest: null }
      roomTogether.set(room, next)
      io.to(room).emit('together-state', next)
      io.to(req.requesterId).emit('together-denied', { by: socket.data.name })
    }
  })

  socket.on('together-update', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const current = roomTogether.get(room) || getDefaultTogetherState()
    const isOwner = roomOwners.get(room) === socket.id
    const isHost = current.hostId === socket.id
    if (!isOwner && !isHost) return

    const clean = sanitizeTogetherPayload(data)
    if (!clean) return
    const next = {
      ...current,
      active: true,
      tab: clean.tab ?? current.tab,
      mode: clean.mode ?? current.mode,
      url: clean.url !== undefined ? clean.url : current.url,
      playing: clean.playing !== undefined ? clean.playing : current.playing,
      volume: clean.volume !== undefined ? clean.volume : current.volume,
    }
    roomTogether.set(room, next)
    io.to(room).emit('together-state', next)
  })

  socket.on('together-request-stop', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const current = roomTogether.get(room)
    if (!current || !current.active) return
    const next = {
      ...current,
      stopRequest: { requesterId: socket.id, requesterName: socket.data.name },
    }
    roomTogether.set(room, next)
    io.to(room).emit('together-state', next)
  })

  socket.on('together-takeover', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    if (roomOwners.get(room) !== socket.id) return
    const current = roomTogether.get(room) || getDefaultTogetherState()
    const next = {
      ...current,
      active: true,
      hostId: socket.id,
      hostName: socket.data.name,
      stopRequest: null,
    }
    roomTogether.set(room, next)
    io.to(room).emit('together-state', next)
  })

  socket.on('together-stop', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const current = roomTogether.get(room) || getDefaultTogetherState()
    const isOwner = roomOwners.get(room) === socket.id
    const isHost = current.hostId === socket.id
    if (!isOwner && !isHost) return
    const closeAll = Boolean(data?.close && isOwner)
    const next = closeAll
      ? getDefaultTogetherState()
      : {
          ...current,
          mode: 'embed',
          url: '',
          playing: false,
          stopRequest: null,
        }
    roomTogether.set(room, next)
    io.to(room).emit('together-state', next)
  })

  // === MULTIPLAYER GAMES ===
  socket.on('game-join', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const type = data?.type
    if (!GAME_TYPES.has(type)) return

    let entry = roomGames.get(room)
    if (!entry || entry.type !== type) {
      clearGameTimer(room)
      entry = {
        type,
        lobby: [{ id: socket.id, name: socket.data.name }],
        state: null,
        timer: null,
      }
      roomGames.set(room, entry)
    } else if (!entry.lobby.some((p) => p.id === socket.id)) {
      const maxPlayers = type === 'ttt' || type === 'chess' ? 2 : 4
      if (entry.lobby.length < maxPlayers) {
        entry.lobby.push({ id: socket.id, name: socket.data.name })
      }
    }
    io.to(room).emit('game-state', serializeGame(entry))
  })

  socket.on('game-start', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const type = data?.type
    if (!GAME_TYPES.has(type)) return

    const existing = roomGames.get(room)
    const isOwner = roomOwners.get(room) === socket.id
    // Only owner can override a different active game
    if (existing?.state && existing.type !== type && !isOwner) return

    clearGameTimer(room)
    const lobby = existing?.type === type && existing.lobby.length > 0
      ? existing.lobby
      : [{ id: socket.id, name: socket.data.name }]
    if (!lobby.some((p) => p.id === socket.id)) {
      const maxPlayers = type === 'ttt' || type === 'chess' ? 2 : 4
      if (lobby.length < maxPlayers) lobby.push({ id: socket.id, name: socket.data.name })
    }

    const state = createGameState(type, lobby)
    const entry = { type, lobby, state, timer: null }
    if (type === 'snake') {
      entry.timer = setInterval(() => {
        const cur = roomGames.get(room)
        if (!cur || cur.type !== 'snake' || !cur.state) {
          clearGameTimer(room)
          return
        }
        const changed = stepSnakeGame(cur.state)
        if (changed) {
          io.to(room).emit('game-state', serializeGame(cur))
          if (cur.state.gameOver) clearGameTimer(room)
        }
      }, 160)
    }
    roomGames.set(room, entry)
    io.to(room).emit('game-state', serializeGame(entry))
  })

  socket.on('game-action', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const entry = roomGames.get(room)
    if (!entry?.state) return
    const changed = applyGameAction(entry.state, socket.id, data.action)
    if (changed) {
      io.to(room).emit('game-state', serializeGame(entry))
    }
  })

  socket.on('game-reset', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const entry = roomGames.get(room)
    if (!entry) return
    const isOwner = roomOwners.get(room) === socket.id
    const isPlayer = entry.lobby.some((p) => p.id === socket.id)
    if (!isOwner && !isPlayer) return

    clearGameTimer(room)
    entry.state = createGameState(entry.type, entry.lobby)
    if (entry.type === 'snake') {
      entry.timer = setInterval(() => {
        const cur = roomGames.get(room)
        if (!cur || cur.type !== 'snake' || !cur.state) {
          clearGameTimer(room)
          return
        }
        if (stepSnakeGame(cur.state)) {
          io.to(room).emit('game-state', serializeGame(cur))
          if (cur.state.gameOver) clearGameTimer(room)
        }
      }, 160)
    }
    io.to(room).emit('game-state', serializeGame(entry))
  })

  socket.on('game-kick', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    if (roomOwners.get(room) !== socket.id) return
    const entry = roomGames.get(room)
    if (!entry || !data.targetId) return
    entry.lobby = entry.lobby.filter((p) => p.id !== data.targetId)
    if (entry.state) {
      entry.state = createGameState(entry.type, entry.lobby)
    }
    io.to(room).emit('game-state', serializeGame(entry))
  })

  socket.on('game-end', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    if (roomOwners.get(room) !== socket.id) return
    clearGameTimer(room)
    roomGames.delete(room)
    io.to(room).emit('game-state', null)
  })

  socket.on('disconnect', () => {
    const room = socket.data.room

    if (room && rooms.has(room)) {
      const name = rooms.get(room).get(socket.id)

      rooms.get(room).delete(socket.id)

      // Notify remaining participants
      if (rooms.get(room).size > 0) {
        if (roomOwners.get(room) === socket.id) {
          const [nextOwnerId, nextOwnerName] = [...rooms.get(room).entries()][0]
          roomOwners.set(room, nextOwnerId)
          io.to(nextOwnerId).emit('room-role', {
            isOwner: true,
            ownerId: nextOwnerId,
            ownerName: nextOwnerName,
          })
        }
        const t = roomTogether.get(room)
        if (t && t.hostId === socket.id) {
          const nextOwnerId = roomOwners.get(room)
          const nextOwnerName = rooms.get(room).get(nextOwnerId) || 'Owner'
          const updated = { ...t, hostId: nextOwnerId, hostName: nextOwnerName, mode: 'embed', stopRequest: null }
          roomTogether.set(room, updated)
          io.to(room).emit('together-state', updated)
        }
        socket.to(room).emit('user-left', {
          id: socket.id,
          name,
        })
        io.to(room).emit('room-users', buildUsers(room))
      }

      if (rooms.get(room).size === 0) {
        clearGameTimer(room)
        roomGames.delete(room)
        roomTogether.delete(room)
        roomOwners.delete(room)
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
