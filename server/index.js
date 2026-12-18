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
  GAME_LABELS,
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
app.use(express.json({ limit: '64kb' }))
app.get('/health', (_, res) => res.json({ ok: true, service: 'faceplay-signaling' }))

// YouTube Data API search & related videos (requires YOUTUBE_API_KEY env var)
app.get('/api/youtube/search', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : ''
  if (!q) return res.status(400).json({ ok: false, error: 'Search query q is required.' })
  const apiKey = (process.env.YOUTUBE_API_KEY || '').trim()
  if (!apiKey) {
    return res.status(503).json({
      ok: false,
      configured: false,
      error: 'YouTube search is not configured on the backend (missing YOUTUBE_API_KEY environment variable).',
      items: [],
    })
  }
  try {
    const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=8&q=${encodeURIComponent(q)}&key=${encodeURIComponent(apiKey)}`
    const r = await fetch(url)
    const data = await r.json()
    if (!r.ok) {
      return res.status(502).json({
        ok: false,
        configured: true,
        error: data?.error?.message || 'YouTube Data API request failed.',
        items: [],
      })
    }
    const items = (data.items || [])
      .filter((it) => it?.id?.videoId)
      .map((it) => ({
        videoId: it.id.videoId,
        title: it.snippet?.title || 'YouTube Video',
        channelTitle: it.snippet?.channelTitle || 'YouTube',
        thumbnail: it.snippet?.thumbnails?.medium?.url || it.snippet?.thumbnails?.default?.url || '',
      }))
    return res.json({ ok: true, configured: true, items })
  } catch (err) {
    return res.status(500).json({ ok: false, configured: true, error: 'Failed to query YouTube search.', items: [] })
  }
})

app.get('/api/youtube/related', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : ''
  const videoId = typeof req.query.videoId === 'string' ? req.query.videoId.trim().slice(0, 32) : ''
  const apiKey = (process.env.YOUTUBE_API_KEY || '').trim()
  if (!apiKey) {
    return res.status(503).json({
      ok: false,
      configured: false,
      error: 'Related videos require YOUTUBE_API_KEY configured on the backend.',
      items: [],
    })
  }
  try {
    const queryText = q || videoId || 'music mix'
    const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=6&q=${encodeURIComponent(queryText)}&key=${encodeURIComponent(apiKey)}`
    const r = await fetch(url)
    const data = await r.json()
    if (!r.ok) return res.status(502).json({ ok: false, configured: true, items: [] })
    const items = (data.items || [])
      .filter((it) => it?.id?.videoId && it.id.videoId !== videoId)
      .slice(0, 5)
      .map((it) => ({
        videoId: it.id.videoId,
        title: it.snippet?.title || 'YouTube Video',
        channelTitle: it.snippet?.channelTitle || 'YouTube',
        thumbnail: it.snippet?.thumbnails?.medium?.url || it.snippet?.thumbnails?.default?.url || '',
      }))
    return res.json({ ok: true, configured: true, items })
  } catch {
    return res.status(500).json({ ok: false, configured: true, items: [] })
  }
})

// Feedback submission endpoint (requires RESEND_API_KEY and FEEDBACK_TO_EMAIL)
app.post('/api/feedback', async (req, res) => {
  const rating = Number(req.body?.rating)
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 64) : ''
  const lagIssues = typeof req.body?.lagIssues === 'string' ? req.body.lagIssues.trim().slice(0, 1500) : ''
  const funPart = typeof req.body?.funPart === 'string' ? req.body.funPart.trim().slice(0, 1500) : ''
  const improvements = typeof req.body?.improvements === 'string' ? req.body.improvements.trim().slice(0, 1500) : ''
  const roomCode = typeof req.body?.roomCode === 'string' ? req.body.roomCode.trim().slice(0, 24) : ''

  const fieldErrors = {}
  if (!name) fieldErrors.name = 'Please enter your name.'
  if (!lagIssues) fieldErrors.lagIssues = 'Please tell us where you experienced lag or issues.'
  if (!funPart) fieldErrors.funPart = 'Please tell us the most fun part of FacePlay.'
  if (!improvements) fieldErrors.improvements = 'Please share what changes or improvements you would like.'
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    fieldErrors.rating = 'Please select an overall rating (1 to 5 stars).'
  }
  if (Object.keys(fieldErrors).length > 0) {
    return res.status(400).json({
      ok: false,
      fieldErrors,
      error: 'Please complete all required feedback fields and select a rating.',
    })
  }

  const resendKey = (process.env.RESEND_API_KEY || '').trim()
  const toEmail = (process.env.FEEDBACK_TO_EMAIL || '').trim()
  const fromEmail = (process.env.FEEDBACK_FROM_EMAIL || 'FacePlay Feedback <onboarding@resend.dev>').trim()

  const missing = []
  if (!resendKey) missing.push('RESEND_API_KEY')
  if (!toEmail) missing.push('FEEDBACK_TO_EMAIL')
  if (missing.length > 0) {
    return res.status(503).json({
      ok: false,
      configured: false,
      missing,
      error: `Email delivery is not configured on the backend. Missing environment variable(s): ${missing.join(', ')}.`,
    })
  }

  const emailBody = [
    `Name: ${name}`,
    `Overall Rating: ${rating}/5 ★`,
    `Room: ${roomCode || 'Home'}`,
    '',
    '1. Where is FacePlay lagging or causing problems?',
    lagIssues,
    '',
    '2. What is the most fun part of FacePlay?',
    funPart,
    '',
    '3. What changes or improvements would you like to see?',
    improvements,
  ].join('\n')

  try {
    const emailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        subject: `FacePlay Feedback (${rating}/5 ★) from ${name}`,
        text: emailBody,
      }),
    })
    if (!emailRes.ok) {
      const errBody = await emailRes.json().catch(() => ({}))
      return res.status(502).json({
        ok: false,
        configured: true,
        error: errBody?.message || 'Email provider rejected the feedback delivery.',
      })
    }
    return res.json({ ok: true, message: 'Thanks for making FacePlay better! 💛' })
  } catch {
    return res.status(500).json({ ok: false, configured: true, error: 'Failed to send feedback email.' })
  }
})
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
const roomTogetherTimers = new Map()
const roomSnap = new Map()
const roomSnapTimers = new Map()
const roomGames = new Map()
const roomGameHistory = new Map()

function clearTogetherTimer(room) {
  const t = roomTogetherTimers.get(room)
  if (t) {
    clearTimeout(t)
    roomTogetherTimers.delete(room)
  }
}

function clearSnapTimer(room) {
  const t = roomSnapTimers.get(room)
  if (t) {
    clearTimeout(t)
    roomSnapTimers.delete(room)
  }
}

function getDefaultSnapState() {
  return {
    active: false,
    hostId: null,
    hostName: '',
    templateId: 'classic-4-strip',
    timerSec: 3,
    pendingRequest: null,
    captureSeq: 0,
    sequenceActive: false,
    sequenceControllerId: null,
    sequenceControllerName: '',
    currentSlotIndex: 0,
    totalSlots: 4,
    lastNotice: '',
  }
}

function recordGameHistory(room, entry) {
  if (!entry?.state) return
  if (!entry.state.winner && !entry.state.draw && !entry.state.gameOver) return
  if (entry.recorded) return
  entry.recorded = true
  const list = roomGameHistory.get(room) || []
  list.unshift({
    type: entry.type,
    label: GAME_LABELS[entry.type] || entry.type,
    winner: entry.state.winner || (entry.state.draw ? 'Draw' : 'Finished'),
    players: (entry.state.players || entry.lobby || []).map((p) => ({
      name: p.name,
      score: p.score,
    })),
    finishedAt: Date.now(),
  })
  roomGameHistory.set(room, list.slice(0, 15))
}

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
    approved: false,
    openSeq: 0,
    active: false,
    tab: 'browse',
    hostId: null,
    hostName: null,
    mode: 'embed',
    url: '',
    playing: false,
    currentTime: 0,
    volume: 1,
    title: '',
    artist: '',
    lastNotice: '',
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

function serializeGame(entry, room) {
  if (!entry) return null
  return {
    type: entry.type,
    starterId: entry.starterId,
    lobby: entry.lobby,
    state: entry.state,
    continueVotes: entry.continueVotes || {},
    playAgainVotes: entry.playAgainVotes || {},
    history: room ? (roomGameHistory.get(room) || []) : [],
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
      const tState = roomTogether.get(room)
      const liveTime =
        tState.playing && typeof tState.currentTime === 'number' && tState.updatedAt
          ? Math.round((tState.currentTime + (Date.now() - tState.updatedAt) / 1000) * 10) / 10
          : tState.currentTime
      socket.emit('together-state', { ...tState, currentTime: liveTime })
    }
    if (roomSnap.has(room)) {
      socket.emit('snap-state', roomSnap.get(room))
    }
    if (roomGames.has(room)) {
      socket.emit('game-state', serializeGame(roomGames.get(room), room))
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

  // === TOGETHER SPACE (EQUAL-APPROVAL FOR ALL PARTICIPANTS, NO OWNER BYPASS) ===
  socket.on('together-request', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const clean = sanitizeTogetherPayload(data)
    if (!clean) return
    const members = rooms.get(room)
    const otherIds = members ? [...members.keys()].filter((id) => id !== socket.id) : []
    const current = roomTogether.get(room) || getDefaultTogetherState()

    // If only 1 participant in room OR room already approved Together Space, open immediately without re-asking
    if (otherIds.length === 0 || current.approved === true) {
      clearTogetherTimer(room)
      const nextTab = clean.tab || current.tab || 'browse'
      const next = {
        ...current,
        approved: true,
        active: true,
        tab: nextTab,
        hostId: socket.id,
        hostName: socket.data.name,
        mode: clean.mode || current.mode || 'embed',
        url: clean.url !== undefined ? clean.url : (current.tabUrls?.[nextTab] ?? current.url),
        openSeq: (current.openSeq || 0) + 1,
        lastNotice: `${socket.data.name} opened Together Space.`,
        pendingRequest: null,
        stopRequest: null,
      }
      roomTogether.set(room, next)
      io.to(room).emit('together-state', next)
      return
    }

    clearTogetherTimer(room)
    const req = {
      id: `${socket.id}_${Date.now()}`,
      requesterId: socket.id,
      requesterName: socket.data.name,
      tab: clean.tab || 'browse',
      approversNeeded: otherIds,
      approvals: {},
      expiresAt: Date.now() + 30000,
    }
    const next = {
      ...current,
      pendingRequest: req,
      lastNotice: `${socket.data.name} requested to start Together Space (${req.tab}). Waiting for everyone's approval…`,
    }
    roomTogether.set(room, next)
    io.to(room).emit('together-state', next)

    const timer = setTimeout(() => {
      const latest = roomTogether.get(room)
      if (latest?.pendingRequest?.id === req.id) {
        const cancelled = {
          ...latest,
          pendingRequest: null,
          lastNotice: `Together Space request by ${req.requesterName} timed out (everyone must respond).`,
        }
        roomTogether.set(room, cancelled)
        io.to(room).emit('together-state', cancelled)
      }
      roomTogetherTimers.delete(room)
    }, 30000)
    roomTogetherTimers.set(room, timer)
  })

  socket.on('together-respond', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const current = roomTogether.get(room)
    const req = current?.pendingRequest
    if (!req || !req.approversNeeded.includes(socket.id)) return
    if (data.requestId && data.requestId !== req.id) return

    if (!data.allow) {
      clearTogetherTimer(room)
      const cancelled = {
        ...current,
        pendingRequest: null,
        lastNotice: `${socket.data.name} declined ${req.requesterName}'s Together Space request.`,
      }
      roomTogether.set(room, cancelled)
      io.to(room).emit('together-state', cancelled)
      io.to(req.requesterId).emit('together-denied', { by: socket.data.name })
      return
    }

    req.approvals[socket.id] = true
    const allApproved = req.approversNeeded.every((id) => req.approvals[id] === true)
    if (allApproved) {
      clearTogetherTimer(room)
      const approvedState = {
        ...current,
        approved: true,
        active: true,
        tab: req.tab || 'browse',
        hostId: req.requesterId,
        hostName: req.requesterName,
        openSeq: (current.openSeq || 0) + 1,
        pendingRequest: null,
        stopRequest: null,
        lastNotice: `Everyone approved! ${req.requesterName} started Together Space.`,
      }
      roomTogether.set(room, approvedState)
      io.to(room).emit('together-state', approvedState)
    } else {
      roomTogether.set(room, { ...current, pendingRequest: { ...req } })
      io.to(room).emit('together-state', roomTogether.get(room))
    }
  })

  socket.on('together-update', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const current = roomTogether.get(room) || getDefaultTogetherState()
    if (!current.active) return
    if (current.hostId !== socket.id && current.approved !== true) return

    const clean = sanitizeTogetherPayload(data)
    if (!clean) return
    const prevTab = current.tab || 'browse'
    const nextTab = clean.tab ?? prevTab
    if (current.hostId !== socket.id && nextTab === prevTab) return
    const prevTabUrls = current.tabUrls || { browse: '', watch: '', listen: '' }
    const tabUrls = { ...prevTabUrls }
    if (clean.url !== undefined) {
      tabUrls[nextTab] = clean.url
    }
    const resolvedUrl =
      clean.url !== undefined
        ? clean.url
        : nextTab !== prevTab
          ? (tabUrls[nextTab] || '')
          : current.url

    const next = {
      ...current,
      active: true,
      tab: nextTab,
      hostId: nextTab !== prevTab ? socket.id : current.hostId,
      hostName: nextTab !== prevTab ? socket.data.name : current.hostName,
      openSeq: nextTab !== prevTab ? (current.openSeq || 0) + 1 : (current.openSeq || 0),
      mode: nextTab !== prevTab && current.mode === 'embed' ? 'embed' : (clean.mode ?? current.mode),
      url: resolvedUrl,
      tabUrls,
      playing: clean.playing !== undefined ? clean.playing : (nextTab !== prevTab ? false : current.playing),
      currentTime: clean.currentTime !== undefined ? clean.currentTime : (nextTab !== prevTab ? 0 : current.currentTime),
      volume: clean.volume !== undefined ? clean.volume : current.volume,
      title: clean.title !== undefined ? clean.title : (nextTab !== prevTab ? '' : current.title),
      artist: clean.artist !== undefined ? clean.artist : (nextTab !== prevTab ? '' : current.artist),
      updatedAt: Date.now(),
      syncSeq: (current.syncSeq || 0) + 1,
      lastActionBy: socket.data.name,
    }
    roomTogether.set(room, next)
    io.to(room).emit('together-state', next)
  })

  // Global Play / Pause / Seek / Video Change for Watch Together & Listen Together
  socket.on('together-playback', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const current = roomTogether.get(room)
    if (!current || !current.active) return
    const clean = sanitizeTogetherPayload(data)
    if (!clean) return
    const activeTab = current.tab || 'watch'
    const prevTabUrls = current.tabUrls || { browse: '', watch: '', listen: '' }
    const tabUrls = clean.url !== undefined ? { ...prevTabUrls, [activeTab]: clean.url } : prevTabUrls
    const nextPlaying = clean.playing !== undefined ? clean.playing : current.playing
    const nextTime = clean.currentTime !== undefined ? clean.currentTime : current.currentTime
    const mediaLabel = activeTab === 'listen' ? 'music' : 'video'
    let notice = current.lastNotice
    if (data.action === 'pause') notice = `${socket.data.name} paused the ${mediaLabel}.`
    else if (data.action === 'play') notice = `${socket.data.name} resumed the ${mediaLabel}.`
    else if (data.action === 'seek') notice = `${socket.data.name} seeked the ${mediaLabel}.`

    const next = {
      ...current,
      mode: clean.url !== undefined ? 'embed' : current.mode,
      url: clean.url !== undefined ? clean.url : current.url,
      tabUrls,
      title: clean.title !== undefined ? clean.title : current.title,
      artist: clean.artist !== undefined ? clean.artist : current.artist,
      playing: nextPlaying,
      currentTime: nextTime,
      volume: clean.volume !== undefined ? clean.volume : current.volume,
      updatedAt: Date.now(),
      syncSeq: (current.syncSeq || 0) + 1,
      lastActionBy: socket.data.name,
      lastNotice: notice,
    }
    roomTogether.set(room, next)
    io.to(room).emit('together-state', next)
  })

  // Shared YouTube search state across participants
  socket.on('together-search', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const current = roomTogether.get(room)
    if (!current || !current.active) return
    const query = typeof data.query === 'string' ? data.query.trim().slice(0, 120) : ''
    const items = Array.isArray(data.items)
      ? data.items.slice(0, 8).map((it) => ({
          videoId: typeof it?.videoId === 'string' ? it.videoId.slice(0, 32) : '',
          title: typeof it?.title === 'string' ? it.title.slice(0, 140) : '',
          channelTitle: typeof it?.channelTitle === 'string' ? it.channelTitle.slice(0, 80) : '',
          thumbnail: typeof it?.thumbnail === 'string' ? it.thumbnail.slice(0, 300) : '',
        })).filter((it) => it.videoId)
      : []
    const next = {
      ...current,
      searchState: { query, items, searchedBy: socket.data.name, updatedAt: Date.now() },
    }
    roomTogether.set(room, next)
    io.to(room).emit('together-state', next)
  })

  // Controller handoff request & approval
  socket.on('together-request-control', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const current = roomTogether.get(room)
    if (!current || !current.active || current.hostId === socket.id) return
    const next = {
      ...current,
      controlRequest: { requesterId: socket.id, requesterName: socket.data.name },
      lastNotice: `${socket.data.name} requested playback control.`,
    }
    roomTogether.set(room, next)
    io.to(room).emit('together-state', next)
  })

  socket.on('together-grant-control', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const current = roomTogether.get(room)
    if (!current || !current.active || current.hostId !== socket.id) return
    const req = current.controlRequest
    if (!req) return
    const next = data.allow
      ? {
          ...current,
          hostId: req.requesterId,
          hostName: req.requesterName,
          controlRequest: null,
          lastNotice: `${req.requesterName} is now controlling playback.`,
        }
      : {
          ...current,
          controlRequest: null,
          lastNotice: `${socket.data.name} kept playback control.`,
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
      lastNotice: `${socket.data.name} requested to stop sharing.`,
    }
    roomTogether.set(room, next)
    io.to(room).emit('together-state', next)
  })

  socket.on('together-stop', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const current = roomTogether.get(room) || getDefaultTogetherState()
    if (current.hostId !== socket.id) return
    const next = {
      ...current,
      mode: 'embed',
      url: '',
      playing: false,
      currentTime: 0,
      stopRequest: null,
      lastNotice: `${socket.data.name} stopped sharing.`,
    }
    roomTogether.set(room, next)
    io.to(room).emit('together-state', next)
  })

  // === SNAPTOGETHER (PHOTO BOOTH) ===
  socket.on('snap-request', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const members = rooms.get(room)
    const otherIds = members ? [...members.keys()].filter((id) => id !== socket.id) : []
    const current = roomSnap.get(room) || getDefaultSnapState()

    if (otherIds.length === 0) {
      clearSnapTimer(room)
      const next = {
        ...current,
        active: true,
        hostId: socket.id,
        hostName: socket.data.name,
        pendingRequest: null,
        lastNotice: `${socket.data.name} opened SnapTogether.`,
      }
      roomSnap.set(room, next)
      io.to(room).emit('snap-state', next)
      return
    }

    clearSnapTimer(room)
    const req = {
      id: `${socket.id}_${Date.now()}`,
      requesterId: socket.id,
      requesterName: socket.data.name,
      approversNeeded: otherIds,
      approvals: {},
      expiresAt: Date.now() + 30000,
    }
    const next = {
      ...current,
      pendingRequest: req,
      lastNotice: `${socket.data.name} wants to open SnapTogether (Photo Booth). Waiting for everyone's approval…`,
    }
    roomSnap.set(room, next)
    io.to(room).emit('snap-state', next)

    const timer = setTimeout(() => {
      const latest = roomSnap.get(room)
      if (latest?.pendingRequest?.id === req.id) {
        const cancelled = {
          ...latest,
          pendingRequest: null,
          lastNotice: `SnapTogether request by ${req.requesterName} timed out (everyone must respond).`,
        }
        roomSnap.set(room, cancelled)
        io.to(room).emit('snap-state', cancelled)
      }
      roomSnapTimers.delete(room)
    }, 30000)
    roomSnapTimers.set(room, timer)
  })

  socket.on('snap-respond', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const current = roomSnap.get(room)
    const req = current?.pendingRequest
    if (!req || !req.approversNeeded.includes(socket.id)) return
    if (data.requestId && data.requestId !== req.id) return

    if (!data.allow) {
      clearSnapTimer(room)
      const cancelled = {
        ...current,
        pendingRequest: null,
        lastNotice: `${socket.data.name} declined ${req.requesterName}'s SnapTogether request.`,
      }
      roomSnap.set(room, cancelled)
      io.to(room).emit('snap-state', cancelled)
      io.to(req.requesterId).emit('snap-denied', { by: socket.data.name })
      return
    }

    req.approvals[socket.id] = true
    const allApproved = req.approversNeeded.every((id) => req.approvals[id] === true)
    if (allApproved) {
      clearSnapTimer(room)
      const approved = {
        ...current,
        active: true,
        hostId: req.requesterId,
        hostName: req.requesterName,
        pendingRequest: null,
        lastNotice: `Everyone approved! ${req.requesterName} opened SnapTogether.`,
      }
      roomSnap.set(room, approved)
      io.to(room).emit('snap-state', approved)
    } else {
      roomSnap.set(room, { ...current, pendingRequest: { ...req } })
      io.to(room).emit('snap-state', roomSnap.get(room))
    }
  })

  socket.on('snap-update', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const current = roomSnap.get(room)
    if (!current?.active || current.sequenceActive) return
    const nextTemplate =
      typeof data.templateId === 'string' && data.templateId.length <= 48 ? data.templateId : current.templateId
    const nextTimer = [3, 5].includes(Number(data.timerSec)) ? Number(data.timerSec) : current.timerSec
    const nextTotalSlots =
      Number.isInteger(Number(data.totalSlots)) && Number(data.totalSlots) >= 1 && Number(data.totalSlots) <= 12
        ? Number(data.totalSlots)
        : current.totalSlots
    const templateChanged = nextTemplate !== current.templateId
    const next = {
      ...current,
      templateId: nextTemplate,
      timerSec: nextTimer,
      totalSlots: nextTotalSlots,
      currentSlotIndex: templateChanged ? 0 : current.currentSlotIndex,
    }
    roomSnap.set(room, next)
    io.to(room).emit('snap-state', next)
    if (templateChanged) {
      io.to(room).emit('snap-retake-trigger', { by: socket.data.name, mode: 'clear' })
    }
  })

  socket.on('snap-capture', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const current = roomSnap.get(room)
    if (!current?.active || current.sequenceActive) return

    const timerSec = [3, 5].includes(Number(data.timerSec)) ? Number(data.timerSec) : (current.timerSec === 5 ? 5 : 3)
    const totalSlots =
      Number.isInteger(Number(data.totalSlots)) && Number(data.totalSlots) >= 1 && Number(data.totalSlots) <= 12
        ? Number(data.totalSlots)
        : (current.totalSlots || 4)

    clearSnapTimer(room)
    const controllerId = socket.id
    const controllerName = socket.data.name

    const triggerSlot = (slotIdx) => {
      const latest = roomSnap.get(room)
      if (!latest?.active) return
      const seq = (latest.captureSeq || 0) + 1
      const captureAt = Date.now() + timerSec * 1000
      const updated = {
        ...latest,
        captureSeq: seq,
        timerSec,
        totalSlots,
        sequenceActive: true,
        sequenceControllerId: controllerId,
        sequenceControllerName: controllerName,
        currentSlotIndex: slotIdx,
        lastNotice: `${controllerName} started capture (${slotIdx + 1}/${totalSlots})…`,
      }
      roomSnap.set(room, updated)
      io.to(room).emit('snap-state', updated)
      io.to(room).emit('snap-capture-trigger', {
        seq,
        slotIndex: slotIdx,
        totalSlots,
        timerSec,
        captureAt,
        controllerId,
        controllerName,
        templateId: updated.templateId,
        singleSlotOnly: false,
      })

      const nextDelay = timerSec * 1000 + 850
      const timer = setTimeout(() => {
        const after = roomSnap.get(room)
        if (!after?.active || !after.sequenceActive || after.captureSeq !== seq) return
        if (slotIdx + 1 < totalSlots) {
          triggerSlot(slotIdx + 1)
        } else {
          const doneState = {
            ...after,
            sequenceActive: false,
            currentSlotIndex: totalSlots,
            lastNotice: `All ${totalSlots} photo${totalSlots === 1 ? '' : 's'} captured!`,
          }
          roomSnap.set(room, doneState)
          io.to(room).emit('snap-state', doneState)
          roomSnapTimers.delete(room)
        }
      }, nextDelay)
      roomSnapTimers.set(room, timer)
    }

    triggerSlot(0)
  })

  socket.on('snap-retake-slot', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const current = roomSnap.get(room)
    if (!current?.active || current.sequenceActive) return
    const slotIndex = Number(data.slotIndex)
    const totalSlots = current.totalSlots || 4
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= totalSlots) return

    clearSnapTimer(room)
    const timerSec = [3, 5].includes(Number(data.timerSec)) ? Number(data.timerSec) : (current.timerSec === 5 ? 5 : 3)
    const seq = (current.captureSeq || 0) + 1
    const captureAt = Date.now() + timerSec * 1000
    const next = {
      ...current,
      captureSeq: seq,
      timerSec,
      sequenceActive: true,
      sequenceControllerId: socket.id,
      sequenceControllerName: socket.data.name,
      currentSlotIndex: slotIndex,
      lastNotice: `${socket.data.name} is retaking photo ${slotIndex + 1}…`,
    }
    roomSnap.set(room, next)
    io.to(room).emit('snap-state', next)
    io.to(room).emit('snap-capture-trigger', {
      seq,
      slotIndex,
      totalSlots,
      timerSec,
      captureAt,
      controllerId: socket.id,
      controllerName: socket.data.name,
      templateId: next.templateId,
      singleSlotOnly: true,
    })

    const timer = setTimeout(() => {
      const after = roomSnap.get(room)
      if (!after?.active || after.captureSeq !== seq) return
      const doneState = {
        ...after,
        sequenceActive: false,
        lastNotice: `Photo ${slotIndex + 1} retaken!`,
      }
      roomSnap.set(room, doneState)
      io.to(room).emit('snap-state', doneState)
      roomSnapTimers.delete(room)
    }, timerSec * 1000 + 500)
    roomSnapTimers.set(room, timer)
  })

  socket.on('snap-retake', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const current = roomSnap.get(room)
    if (!current?.active) return
    clearSnapTimer(room)
    const mode = data?.mode === 'clear' ? 'clear' : 'all'
    const next = {
      ...current,
      sequenceActive: false,
      currentSlotIndex: 0,
      lastNotice: `${socket.data.name} cleared the photos for a fresh retake.`,
    }
    roomSnap.set(room, next)
    io.to(room).emit('snap-state', next)
    io.to(room).emit('snap-retake-trigger', { by: socket.data.name, mode })
  })

  socket.on('snap-stop', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    clearSnapTimer(room)
    const current = roomSnap.get(room) || getDefaultSnapState()
    const next = {
      ...current,
      active: false,
      pendingRequest: null,
      lastNotice: `${socket.data.name} closed SnapTogether.`,
    }
    roomSnap.set(room, next)
    io.to(room).emit('snap-state', next)
  })

  // === MULTIPLAYER GAMES ===
  socket.on('game-join', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const type = data?.type
    if (!GAME_TYPES.has(type)) return

    let entry = roomGames.get(room)
    let createdNew = false
    if (!entry || entry.type !== type) {
      clearGameTimer(room)
      entry = {
        type,
        starterId: socket.id,
        lobby: [{ id: socket.id, name: socket.data.name }],
        state: null,
        timer: null,
        recorded: false,
      }
      roomGames.set(room, entry)
      createdNew = true
    } else if (!entry.lobby.some((p) => p.id === socket.id)) {
      const maxPlayers = type === 'ttt' || type === 'chess' || type === 'checkers' ? 2 : 4
      if (entry.lobby.length < maxPlayers) {
        entry.lobby.push({ id: socket.id, name: socket.data.name })
      }
    }

    // Automatically start the game once minimum required players (2) have joined the lobby
    if (!entry.state && entry.lobby.length >= 2) {
      clearGameTimer(room)
      entry.recorded = false
      entry.continueVotes = {}
      entry.playAgainVotes = {}
      entry.state = createGameState(type, entry.lobby)
      if (type === 'snake') {
        entry.timer = setInterval(() => {
          const cur = roomGames.get(room)
          if (!cur || cur.type !== 'snake' || !cur.state) {
            clearGameTimer(room)
            return
          }
          const changed = stepSnakeGame(cur.state)
          if (changed) {
            recordGameHistory(room, cur)
            io.to(room).emit('game-state', serializeGame(cur, room))
            if (cur.state.gameOver) clearGameTimer(room)
          }
        }, 160)
      }
    }

    io.to(room).emit('game-state', serializeGame(entry, room))
    if (createdNew) {
      const label = GAME_LABELS[type] || type.toUpperCase()
      io.to(room).emit('chat-message', {
        name: socket.data.name,
        text: `${socket.data.name} has started a ${label} game!`,
        system: true,
        gameInvite: { type, label },
      })
    }
  })

  socket.on('game-start', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const type = data?.type
    if (!GAME_TYPES.has(type)) return

    const existing = roomGames.get(room)
    let lobby = existing?.type === type && existing.lobby.length > 0
      ? existing.lobby
      : [{ id: socket.id, name: socket.data.name }]
    if (!lobby.some((p) => p.id === socket.id)) {
      const maxPlayers = type === 'ttt' || type === 'chess' || type === 'checkers' ? 2 : 4
      if (lobby.length < maxPlayers) lobby.push({ id: socket.id, name: socket.data.name })
    }

    if (lobby.length < 2) {
      if (!existing || existing.type !== type) {
        const created = {
          type,
          starterId: socket.id,
          lobby,
          state: null,
          timer: null,
          recorded: false,
        }
        roomGames.set(room, created)
        io.to(room).emit('game-state', serializeGame(created, room))
        const label = GAME_LABELS[type] || type.toUpperCase()
        io.to(room).emit('chat-message', {
          name: socket.data.name,
          text: `${socket.data.name} has started a ${label} game!`,
          system: true,
          gameInvite: { type, label },
        })
      }
      socket.emit('game-error', { message: 'Need at least 2 players to start this game!' })
      return
    }

    clearGameTimer(room)
    const state = createGameState(type, lobby)
    const entry = { type, starterId: existing?.starterId || socket.id, lobby, state, timer: null, recorded: false }
    if (type === 'snake') {
      entry.timer = setInterval(() => {
        const cur = roomGames.get(room)
        if (!cur || cur.type !== 'snake' || !cur.state) {
          clearGameTimer(room)
          return
        }
        const changed = stepSnakeGame(cur.state)
        if (changed) {
          recordGameHistory(room, cur)
          io.to(room).emit('game-state', serializeGame(cur, room))
          if (cur.state.gameOver) clearGameTimer(room)
        }
      }, 160)
    }
    roomGames.set(room, entry)
    io.to(room).emit('game-state', serializeGame(entry, room))
  })

  socket.on('game-action', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const entry = roomGames.get(room)
    if (!entry?.state) return
    const changed = applyGameAction(entry.state, socket.id, data.action)
    if (changed) {
      recordGameHistory(room, entry)
      io.to(room).emit('game-state', serializeGame(entry, room))
    }
  })

  socket.on('game-reset', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const entry = roomGames.get(room)
    if (!entry) return
    const isPlayer = entry.lobby.some((p) => p.id === socket.id)
    if (!isPlayer) return
    if (entry.lobby.length < 2) {
      socket.emit('game-error', { message: 'Need at least 2 players to start this game!' })
      return
    }

    const isFinished = Boolean(entry.state && (entry.state.winner || entry.state.draw || entry.state.gameOver))
    if (isFinished) {
      entry.playAgainVotes = entry.playAgainVotes || {}
      entry.playAgainVotes[socket.id] = true
      if (entry.continueVotes) delete entry.continueVotes[socket.id]
      const allReady = entry.lobby.every((p) => entry.playAgainVotes[p.id])
      if (!allReady) {
        io.to(room).emit('game-state', serializeGame(entry, room))
        return
      }
    }

    clearGameTimer(room)
    entry.recorded = false
    entry.continueVotes = {}
    entry.playAgainVotes = {}
    entry.state = createGameState(entry.type, entry.lobby)
    if (entry.type === 'snake') {
      entry.timer = setInterval(() => {
        const cur = roomGames.get(room)
        if (!cur || cur.type !== 'snake' || !cur.state) {
          clearGameTimer(room)
          return
        }
        if (stepSnakeGame(cur.state)) {
          recordGameHistory(room, cur)
          io.to(room).emit('game-state', serializeGame(cur, room))
          if (cur.state.gameOver) clearGameTimer(room)
        }
      }, 160)
    }
    io.to(room).emit('game-state', serializeGame(entry, room))
  })

  socket.on('game-continue', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const entry = roomGames.get(room)
    if (!entry) {
      io.to(room).emit('game-state', null)
      return
    }
    const isFinished = Boolean(entry.state && (entry.state.winner || entry.state.draw || entry.state.gameOver))
    if (isFinished && entry.lobby.length > 0) {
      if (!entry.lobby.some((p) => p.id === socket.id)) return
      entry.continueVotes = entry.continueVotes || {}
      entry.continueVotes[socket.id] = true
      if (entry.playAgainVotes) delete entry.playAgainVotes[socket.id]
      const allReady = entry.lobby.every((p) => entry.continueVotes[p.id])
      if (!allReady) {
        io.to(room).emit('game-state', serializeGame(entry, room))
        return
      }
    }
    clearGameTimer(room)
    roomGames.delete(room)
    io.to(room).emit('game-state', null)
  })

  socket.on('game-kick', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const entry = roomGames.get(room)
    if (!entry || !data.targetId || entry.starterId !== socket.id) return
    entry.lobby = entry.lobby.filter((p) => p.id !== data.targetId)
    if (entry.lobby.length < 2) {
      entry.state = null
    } else if (entry.state) {
      entry.state = createGameState(entry.type, entry.lobby)
    }
    io.to(room).emit('game-state', serializeGame(entry, room))
  })

  socket.on('game-end', (data) => {
    const room = socket.data.room
    if (!room || data?.room !== room) return
    const entry = roomGames.get(room)
    if (!entry) return
    if (entry.starterId !== socket.id && roomOwners.get(room) !== socket.id) return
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
        const snap = roomSnap.get(room)
        if (snap && snap.hostId === socket.id) {
          const nextOwnerId = roomOwners.get(room)
          const nextOwnerName = rooms.get(room).get(nextOwnerId) || 'Owner'
          const updatedSnap = { ...snap, hostId: nextOwnerId, hostName: nextOwnerName }
          roomSnap.set(room, updatedSnap)
          io.to(room).emit('snap-state', updatedSnap)
        }
        socket.to(room).emit('user-left', {
          id: socket.id,
          name,
        })
        io.to(room).emit('room-users', buildUsers(room))
      }

      if (rooms.get(room).size === 0) {
        clearTogetherTimer(room)
        clearSnapTimer(room)
        clearGameTimer(room)
        roomGames.delete(room)
        roomGameHistory.delete(room)
        roomTogether.delete(room)
        roomSnap.delete(room)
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
