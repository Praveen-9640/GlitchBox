import React, { useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import Avatar, { AVATARS, NEUTRAL } from './Avatar.jsx'
import { useLiveKit } from './LiveKitIntegration'
import {
  FaceLandmarker,
  FilesetResolver
} from '@mediapipe/tasks-vision'
import { getBackendUrl } from './config'
import { Copy, Send, Sparkles, MessageCircle, Mic, MicOff, Plus, LogIn, ShieldCheck, Smile, Users, Video, VideoOff, MoreVertical, Check, Palette, Layers, Crown, UserMinus, Globe, Tv, Music, MonitorUp, Gamepad2, Shield, Hand, Maximize2, Minimize2, ArrowLeft, Camera } from 'lucide-react'
import { BACKGROUND_OPTIONS, AVATAR_BACKGROUND_OPTIONS, FILTER_OPTIONS, createCameraEffectProcessor } from './cameraEffects.js'
import { WEBSITE_THEMES, getSavedTheme, applyWebsiteTheme } from './themes.js'
import TogetherSpace from './TogetherSpace.jsx'
import SnapTogether from './SnapTogether.jsx'

const SCUBA_MESSAGES = [
  "🐱 Diving into your friend's room...",
  'Checking underwater Wi-Fi...',
  'Your friends are waiting. The cat is almost there!',
  "Establishing connection... please don't disturb the diver.",
]

// Socket.IO signaling server URL resolved safely for local dev vs production
const SERVER = getBackendUrl()

// Mapping of expression names to emoji characters for reaction display
const reactions = {
  smile: { emoji: '😊' },
  surprised: { emoji: '😲' },
  angry: { emoji: '😠' },
  sad: { emoji: '😢' },
  laughing: { emoji: '😂' },
  confused: { emoji: '😐' },
  blink: { emoji: '😉' }
}


// === UTILITIES ===

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max)
}

function makeRoomCode() {
  return Math.random().toString(36).slice(2, 8).toUpperCase()
}

// Message ID generator for reliable duplicate prevention
let messageIdCounter = 0
function makeMessageId() {
  return `msg_${++messageIdCounter}_${Date.now()}`
}

// === TILE LAYOUT SIZE OBSERVER ===
// Observes each participant video tile via ResizeObserver so avatars adapt
// smoothly to tile size changes (e.g. when more participants join/leave),
// keeping layout sizing completely separate from face-tracking scale.
function useTileAvatarSize(tileRef, watchKey = null) {
  const [size, setSize] = useState({ width: 260, height: 286 })

  useEffect(() => {
    const el = tileRef.current
    if (!el || typeof ResizeObserver === 'undefined') return

    const updateSize = (width, height) => {
      const maxByHeight = Math.round(height * 0.86)
      const maxByWidth = Math.round(width * 0.92 * 1.1)
      const nextH = Math.max(72, Math.min(maxByHeight, maxByWidth))
      const nextW = Math.round(nextH * (200 / 220))
      setSize(prev => (
        Math.abs(prev.width - nextW) >= 2 || Math.abs(prev.height - nextH) >= 2
          ? { width: nextW, height: nextH }
          : prev
      ))
    }

    const rect = el.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) {
      updateSize(rect.width, rect.height)
    }

    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect
        if (width > 0 && height > 0) {
          updateSize(width, height)
        }
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [tileRef, watchKey])

  return size
}

// === REMOTE VIDEO TILE ===
// Each remote participant gets exactly one video tile. The MediaStream is
// attached via a React ref + useEffect so the video element only updates
// when that participant's stream actually changes (no duplicate rendering).
function RemoteVideoTile({ p, stream, audioStream, avatar, cameraState, isSpeaking = false }) {
  const tileRef = useRef(null)
  const videoRef = useRef(null)
  const audioRef = useRef(null)
  const avatarSize = useTileAvatarSize(tileRef)

  const showAvatar = avatar?.mode === 'avatar'
  const useStreamForAvatar = showAvatar && Boolean(avatar?.bg && avatar.bg !== 'none' && stream)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    if (stream && (!showAvatar || useStreamForAvatar)) {
      if (video.srcObject !== stream.stream) {
        video.srcObject = stream.stream
      }
      video.play().catch(() => {})
    } else {
      video.srcObject = null
    }
  }, [stream, showAvatar, useStreamForAvatar])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    if (audioStream) {
      audio.srcObject = audioStream.stream
      audio.play().catch(() => {})
    } else {
      audio.srcObject = null
    }
  }, [audioStream])

  const remoteParams = avatar?.p || NEUTRAL
  const posX = clamp(remoteParams.posX || 0, -0.5, 0.5)
  const posY = clamp(remoteParams.posY || 0, -0.35, 0.35)

  return (
    <div className={`video-tile remote-tile ${isSpeaking ? 'speaking-active' : ''}`} ref={tileRef}>
      {audioStream && <audio ref={audioRef} autoPlay playsInline />}
      {useStreamForAvatar ? (
        <video ref={videoRef} className="remote-video" autoPlay playsInline muted />
      ) : showAvatar ? (
        <div className="avatar-stage">
          <div
            className="avatar-framing-box"
            style={{
              width: avatarSize.width,
              height: avatarSize.height,
              transform: `translate3d(${posX * 14}%, ${posY * 10}%, 0)`
            }}
          >
            <Avatar avatarId={avatar.avatarId} params={{ ...remoteParams, yaw: avatar.yaw ?? remoteParams.yaw ?? 0, pitch: avatar.pitch ?? remoteParams.pitch ?? 0 }} />
          </div>
        </div>
      ) : stream ? (
        <video ref={videoRef} className="remote-video" autoPlay playsInline muted />
      ) : (
        <div className="camera-placeholder"><div className="placeholder-avatar other">{p.name?.slice(0,1).toUpperCase()}</div><span>{cameraState === false ? 'Camera off' : 'Waiting for video connection'}</span></div>
      )}
      <span className="tile-name">{p.name}</span>
    </div>
  )
}

// === SESSION & ROUTING HELPERS ===
function parseRoomFromPath(pathname) {
  const path = (pathname || '/').trim()
  if (path === '/' || path === '') return { type: 'home', code: '' }
  const match = path.match(/^\/(?:room|join)\/([A-Za-z0-9_-]{2,24})\/?$/i)
  if (match) return { type: 'room', code: match[1].toUpperCase() }
  if (/^\/(?:room|join)(\/|$)/i.test(path)) return { type: 'invalid', code: '' }
  return { type: 'home', code: '' }
}

function readSession(key, fallback) {
  try {
    const val = window.sessionStorage.getItem(key)
    return val !== null ? val : fallback
  } catch {
    return fallback
  }
}

function writeSession(key, value) {
  try {
    if (value === null || value === undefined) window.sessionStorage.removeItem(key)
    else window.sessionStorage.setItem(key, String(value))
  } catch {}
}

// === CORE COMPONENT ===

export default function App() {
  // === SCREEN & ROOM STATE ===
  const [screen, setScreen] = useState('home')
  const [routeError, setRouteError] = useState(null)
  const [roomCode, setRoomCode] = useState('')
  const [name, setName] = useState(() => readSession('faceplay_name', 'Guest'))
  const [mode, setMode] = useState('normal') // 'normal' | 'interactive'
  const [cameraOn, setCameraOn] = useState(false)
  const cameraOnRef = useRef(false)
  const toggleCameraRef = useRef(null)
  const toggleMicRef = useRef(null)
  const [micOn, setMicOn] = useState(true)
  const [analysisOn, setAnalysisOn] = useState(false)
  const [status, setStatus] = useState('Ready when you are')
  const [reaction, setReaction] = useState(null)
  const [messages, setMessages] = useState([])
  const [message, setMessage] = useState('')
  const [participants, setParticipants] = useState([])
  const [activeTab, setActiveTab] = useState('chat')
  const [displayMode, setDisplayMode] = useState(() => {
    const saved = readSession('faceplay_displayMode', 'face')
    return saved === 'avatar' ? 'avatar' : 'face'
  })
  const [avatarId, setAvatarId] = useState(() => {
    const saved = readSession('faceplay_avatarId', AVATARS[0].id)
    return AVATARS.some(a => a.id === saved) ? saved : AVATARS[0].id
  })
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false)
  const [bgEffect, setBgEffect] = useState('none')
  const [customCameraBgUrl, setCustomCameraBgUrl] = useState(null)
  const [filterEffect, setFilterEffect] = useState('normal')
  const [videoMenuOpen, setVideoMenuOpen] = useState(false)
  const [videoMenuSection, setVideoMenuSection] = useState(null) // null | 'backgrounds' | 'filters'
  const [avatarBg, setAvatarBg] = useState('none')
  const [customAvatarBgUrl, setCustomAvatarBgUrl] = useState(null)
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false)
  const [avatarMenuSection, setAvatarMenuSection] = useState(null) // null | 'backgrounds'
  const [funTip, setFunTip] = useState(null) // null | 'mode' | 'sens'
  const [themeId, setThemeId] = useState(() => getSavedTheme())
  const [themeMenuOpen, setThemeMenuOpen] = useState(false)
  const [isRoomOwner, setIsRoomOwner] = useState(false)
  const [togetherOpen, setTogetherOpen] = useState(false)
  const [togetherFullscreen, setTogetherFullscreen] = useState(false)
  const [togetherState, setTogetherState] = useState(null)
  const [snapState, setSnapState] = useState(null)
  const [snapOpen, setSnapOpen] = useState(false)
  const [snapCamPromptOpen, setSnapCamPromptOpen] = useState(false)
  const prevSnapOpenRef = useRef(false)
  const [scubaLoading, setScubaLoading] = useState(false)
  const [scubaMsgIdx, setScubaMsgIdx] = useState(0)
  const [scubaVideoFailed, setScubaVideoFailed] = useState(false)
  const [scubaError, setScubaError] = useState('')
  const [scubaPromptStage, setScubaPromptStage] = useState('hidden') // 'hidden' | 'question' | 'patience'
  const [pendingLinkRoom, setPendingLinkRoom] = useState('')
  const [linkNameInput, setLinkNameInput] = useState('')
  const [linkNameError, setLinkNameError] = useState('')
  const [floatingReactions, setFloatingReactions] = useState([])
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [feedbackRating, setFeedbackRating] = useState(0)
  const [feedbackName, setFeedbackName] = useState('')
  const [feedbackLag, setFeedbackLag] = useState('')
  const [feedbackFun, setFeedbackFun] = useState('')
  const [feedbackImprove, setFeedbackImprove] = useState('')
  const [feedbackFieldErrors, setFeedbackFieldErrors] = useState({})
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false)
  const [feedbackResult, setFeedbackResult] = useState('')
  const [feedbackError, setFeedbackError] = useState('')
  const [copyToast, setCopyToast] = useState({ text: '', error: false })
  const copyToastTimerRef = useRef(null)
  const [feedbackHintVisible, setFeedbackHintVisible] = useState(false)
  const [welcomeTipVisible, setWelcomeTipVisible] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [introPending, setIntroPending] = useState(() => {
    try {
      return window.localStorage.getItem('faceplay_intro_seen') !== '1'
    } catch {
      return false
    }
  })
  const [homeGuideVisible, setHomeGuideVisible] = useState(() => {
    try {
      return window.localStorage.getItem('faceplay_home_guide_seen') !== '1'
    } catch {
      return true
    }
  })
  const [gameState, setGameState] = useState(null)
  const [gameError, setGameError] = useState('')
  const [returnHint, setReturnHint] = useState('')
  const [isPortraitMobile, setIsPortraitMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 900 && window.innerHeight > window.innerWidth : false
  )
  const [bypassRotatePrompt, setBypassRotatePrompt] = useState(false)
  const [effectsOn, setEffectsOn] = useState(true)
  const [sensitivity, setSensitivity] = useState(1)
  const [localParams, setLocalParams] = useState(NEUTRAL)
  const [audioLevel, setAudioLevel] = useState(0)
  const [remoteAvatars, setRemoteAvatars] = useState({})
  const [fx, setFx] = useState(null)
  const reactionRefsRef = useRef({})
  // === CONNECTION STATE TRACKING (PART 2 FIX) ===
  // Track explicit connection state rather than just conditional rendering.
  // 'connected' - socket connected and LiveKit connected
  // 'disconnecting' - socket just disconnected, attempting reconnect
  // 'reconnecting' - automatic reconnection in progress
  // 'disconnected' - permanently disconnected, show error message
  const [connectionState, setConnectionState] = useState('disconnected')

  // === REFS ===
  const localTileRef = useRef(null)
  const localAvatarBoxRef = useRef(null)
  const avatarStreamRef = useRef(null)
  const fxCanvasRef = useRef(null)
  const fxProcessorRef = useRef(null)
  const processedStreamRef = useRef(null)
  const videoMenuRef = useRef(null)
  const cameraFileInputRef = useRef(null)
  const customCameraBgImgRef = useRef(null)
  const avatarBgCanvasRef = useRef(null)
  const avatarMenuRef = useRef(null)
  const avatarFileInputRef = useRef(null)
  const customAvatarBgImgRef = useRef(null)
  const handsRef = useRef(null)
  const funTipTimerRef = useRef(null)
  const themeMenuRef = useRef(null)
  const togetherRootRef = useRef(null)
  const prevTogetherActiveRef = useRef(false)
  const prevTogetherOpenSeqRef = useRef(0)
  const scubaMinDoneRef = useRef(false)
  const scubaJoinedRef = useRef(false)
  const scubaActiveRef = useRef(false)
  const scubaTimerRef = useRef(null)
  const scubaMsgTimerRef = useRef(null)
  const userToggledCameraOffRef = useRef(false)
  const videoRef = useRef(null)
  const chatRef = useRef(null)
  const socketRef = useRef(null)
  const roomRef = useRef(null)
  const leavingRef = useRef(false)
  const localAvatarSize = useTileAvatarSize(localTileRef, screen)

  // LiveKit integration
  const {
    localStream,
    localScreenStream,
    remoteStreams,
    remoteCameraStates,
    activeSpeakerIds,
    liveKitError,
    isConnected,
    startLiveKit,
    stopLiveKit,
    syncCameraStream,
    syncMicEnabled,
    startScreenShare,
    stopScreenShare,
    refreshRemoteTracks,
  } = useLiveKit(roomCode, name, socketRef)

  // Per-parameter refs (avoid re-render cycles)
  const paramsRef = useRef(NEUTRAL)
  const modeRef = useRef(displayMode)
  modeRef.current = displayMode
  const avatarRef = useRef(avatarId)
  avatarRef.current = avatarId
  const nameRef = useRef(name)
  nameRef.current = name
  const avatarPickerRef = useRef(null)
  const effectsRef = useRef(effectsOn)
  effectsRef.current = effectsOn
  const sensRef = useRef(sensitivity)
  sensRef.current = sensitivity
  const interactiveModeRef = useRef(mode)
  interactiveModeRef.current = mode
  const analysisRef = useRef(analysisOn)
  analysisRef.current = analysisOn
  const bgEffectRef = useRef(bgEffect)
  bgEffectRef.current = bgEffect
  const filterEffectRef = useRef(filterEffect)
  filterEffectRef.current = filterEffect
  const avatarBgRef = useRef(avatarBg)
  avatarBgRef.current = avatarBg
  const hasCameraEffect = displayMode === 'face' && cameraOn && (bgEffect !== 'none' || filterEffect !== 'normal')
  const fxTimerRef = useRef(null)
  const reactionTimerRef = useRef(null)
  const streamRef = useRef(null)
  const livekitLocalTracksRef = useRef(new Map()) // trackKind -> { track, enabled }
  const analyserRef = useRef(null)
  const landmarkerRef = useRef(null)
  const lastReactionRef = useRef({
    expression: 0,
    blink: 0
  })
  const audioContextRef = useRef(null)
  const cameraRequestRef = useRef(0)
  const micOnRef = useRef(true)
  const participantsRef = useRef([])
  const audioBufferRef = useRef(null)

  // Persist session preferences & chat history per room
  useEffect(() => { writeSession('faceplay_name', name) }, [name])
  useEffect(() => { writeSession('faceplay_displayMode', displayMode) }, [displayMode])
  useEffect(() => { writeSession('faceplay_avatarId', avatarId) }, [avatarId])
  useEffect(() => {
    if (screen === 'room' && roomCode) {
      try {
        writeSession(`faceplay_chat_${roomCode}`, JSON.stringify(messages.slice(-100)))
      } catch {}
    }
  }, [screen, roomCode, messages])

  // === ENTER ROOM ===

  function clearScubaTimers() {
    if (scubaTimerRef.current) {
      clearTimeout(scubaTimerRef.current)
      scubaTimerRef.current = null
    }
    if (scubaMsgTimerRef.current) {
      clearInterval(scubaMsgTimerRef.current)
      scubaMsgTimerRef.current = null
    }
  }

  function finishScubaIfReady() {
    if (scubaMinDoneRef.current && scubaJoinedRef.current) {
      clearScubaTimers()
      scubaActiveRef.current = false
      setScubaError('')
      setScubaLoading(false)
    }
  }

  async function enterRoom(code, options = {}) {
    const clean = (code || '').trim().toUpperCase() || makeRoomCode()
    const effectiveName = (options.name ?? nameRef.current ?? name ?? 'Guest').trim().slice(0, 24) || 'Guest'
    nameRef.current = effectiveName
    setName(effectiveName)
    writeSession('faceplay_name', effectiveName)
    roomRef.current = clean
    setRouteError(null)
    setRoomCode(clean)
    setScreen('room')
    setConnectionState('connecting')
    setStatus('Connecting to backend…')

    clearScubaTimers()
    if (options.showScubaLoader) {
      scubaMinDoneRef.current = false
      scubaJoinedRef.current = false
      scubaActiveRef.current = true
      setScubaVideoFailed(false)
      setScubaError('')
      setScubaMsgIdx(0)
      setScubaLoading(true)
      scubaMsgTimerRef.current = setInterval(() => {
        setScubaMsgIdx((idx) => (idx + 1) % SCUBA_MESSAGES.length)
      }, 1500)
      scubaTimerRef.current = setTimeout(() => {
        scubaMinDoneRef.current = true
        finishScubaIfReady()
      }, 4500)
    } else {
      scubaActiveRef.current = false
      setScubaError('')
      setScubaLoading(false)
    }

    // Restore chat history for this room if reloading
    if (options.restoreChat) {
      try {
        const savedChat = readSession(`faceplay_chat_${clean}`, '')
        if (savedChat) {
          const parsedChat = JSON.parse(savedChat)
          if (Array.isArray(parsedChat)) setMessages(parsedChat)
        }
      } catch {}
    }

    // Keep persistent /room/:roomCode URL in browser history
    if (typeof window !== 'undefined') {
      const targetPath = `/room/${encodeURIComponent(clean)}`
      if (window.location.pathname !== targetPath) {
        if (options.replaceUrl) window.history.replaceState({ roomCode: clean }, '', targetPath)
        else window.history.pushState({ roomCode: clean }, '', targetPath)
      }
      writeSession('faceplay_room', clean)
    }

    // Clean up any prior socket & LiveKit connection before creating a new one
    if (socketRef.current) {
      socketRef.current.removeAllListeners()
      socketRef.current.io?.removeAllListeners?.()
      socketRef.current.disconnect()
      socketRef.current = null
    }
    stopLiveKit()

    const socket = io(SERVER, {
      path: '/socket.io',
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 10000,
      timeout: 20000
    })
    socketRef.current = socket

    socket.on('connect', async () => {
      setConnectionState('joining')
      setStatus('Socket connected — joining room…')
      socket.emit('join-room', { room: clean, name: effectiveName })
      sendAvatarState()
      // Start LiveKit connection for real-time audio/video (always requests a fresh token)
      try {
        await startLiveKit({
          roomCode: clean,
          participantIdentity: socket.id || effectiveName,
          stream: streamRef.current,
          publishRawVideo: modeRef.current === 'face'
        })
      } catch (err) {
        console.error('Unexpected error starting LiveKit:', err)
      }
    })

    // --- Socket.IO connection lifecycle ---
    socket.on('connect_error', (err) => {
      setConnectionState('error')
      setStatus(`Backend unavailable (${err?.message || 'connection failed'}) — retrying…`)
      if (scubaActiveRef.current) {
        setScubaError(`Could not connect to server (${err?.message || 'connection failed'}).`)
      }
    })

    socket.on('disconnect', (reason) => {
      if (reason === 'io client disconnect') {
        setConnectionState('disconnected')
        return
      }
      setConnectionState('reconnecting')
      setStatus('Disconnected — reconnecting to backend…')
    })

    socket.io.on('reconnect_attempt', (attempt) => {
      setConnectionState('reconnecting')
      setStatus(`Reconnecting to backend (attempt ${attempt})…`)
    })

    socket.io.on('reconnect', () => {
      setConnectionState('joining')
      setStatus('Reconnected — rejoining room…')
    })

    socket.io.on('reconnect_failed', () => {
      setConnectionState('failed')
      setStatus('Connection failed — backend unavailable')
    })

    // --- Room users ---
    socket.on('room-users', users => {
      const unique = Array.from(new Map((users || []).map(u => [u.id, u])).values())
      participantsRef.current = unique
      setParticipants(unique)
      setConnectionState('connected')
      setStatus(isConnected ? 'LiveKit connected' : 'Joined room')
      sendAvatarState()
      scubaJoinedRef.current = true
      finishScubaIfReady()
    })

    // --- User joined ---
    socket.on('user-joined', user => {
      // Avoid duplicate: only add if not already in list
      setParticipants(prev => {
        if (prev.some(p => p.id === user.id)) return prev
        const next = [...prev, user]
        participantsRef.current = next
        return next
      })
      // Re-broadcast current avatar state so the newly joined participant sees it immediately
      sendAvatarState()
      // System message about user joining — use actual user.name
      setMessages(prev => {
        const last = prev[prev.length - 1]
        if (last && last.system && last.text === `${user.name} joined the room`) return prev
        return [...prev, { name: user.name, text: `${user.name} joined the room`, system: true, id: makeMessageId() }]
      })
    })

    // --- User left ---
    socket.on('user-left', payload => {
      const leftId = typeof payload === 'object' && payload !== null ? payload.id : payload
      const payloadName = typeof payload === 'object' && payload !== null ? payload.name : null
      const existingUser = participantsRef.current.find(p => p.id === leftId)
      const userName = payloadName || existingUser?.name || 'User'

      setParticipants(prev => {
        const next = prev.filter(p => p.id !== leftId)
        participantsRef.current = next
        return next
      })
      setRemoteAvatars(prev => {
        if (!(leftId in prev)) return prev
        const next = { ...prev }
        delete next[leftId]
        return next
      })
      setMessages(prev => {
        const last = prev[prev.length - 1]
        if (last && last.system && last.text === `${userName} left the room`) return prev
        return [...prev, { name: userName, text: `${userName} left the room`, system: true, id: makeMessageId() }]
      })
    })

    // --- Avatar state ---
    socket.on('avatar-state', d => {
      setRemoteAvatars(prev => ({
        ...prev,
        [d.id]: { mode: d.mode, avatarId: d.avatarId, bg: d.bg, p: d.p }
      }))
    })

    // --- Chat message ---
    socket.on('chat-message', msg => {
      // Avoid duplicate: check by message ID or name+text combo
      // Note: server doesn't forward message IDs, so we check name+text instead
      setMessages(prev => {
        const last = prev[prev.length - 1]
        // Prevent duplicate: same sender, same text, same system flag
        // Use text comparison only since server doesn't forward message IDs
        if (last && last.name === msg.name && last.text === msg.text && last.system === msg.system) return prev
        return [...prev, msg]
      })
    })

    // --- Reaction ---
    socket.on('reaction', data => {
      // Add client-side deduplication: avoid repeated reactions from same user
      const lastReactionId = `${data.name}-${data.type}-${data.room}`
      const now = Date.now()
      const last = reactionRefsRef.current[lastReactionId]
      if (data.type) {
        if (last && now - last < 3000) return // cooldown: 3s between same facial reaction from same user
        reactionRefsRef.current[lastReactionId] = now
        setReaction({ ...data, id: Date.now() + Math.random() })
        if (effectsRef.current) triggerFx(data.type)
        setTimeout(() => setReaction(null), 2300)
      } else if (data.emoji) {
        const fid = `${Date.now()}_${Math.random()}`
        setFloatingReactions((prev) => [
          ...prev.slice(-10),
          { id: fid, emoji: data.emoji, name: data.name || 'Friend', left: 12 + ((prev.length * 19) % 72) },
        ])
        setTimeout(() => {
          setFloatingReactions((prev) => prev.filter((r) => r.id !== fid))
        }, 2400)
      }
    })

    // --- Room Owner, Together Space & Games ---
    socket.on('room-role', (role) => {
      setIsRoomOwner(Boolean(role?.isOwner))
    })

    socket.on('removed-by-owner', () => {
      leaveRoom()
      setRouteError('You were removed from the room by the room owner.')
    })

    socket.on('together-state', (state) => {
      setTogetherState(state)
      const wasActive = prevTogetherActiveRef.current
      const prevSeq = prevTogetherOpenSeqRef.current
      const nextSeq = state?.openSeq || 0
      prevTogetherActiveRef.current = Boolean(state?.active)
      prevTogetherOpenSeqRef.current = nextSeq
      if (state?.active && (!wasActive || (nextSeq > 0 && nextSeq !== prevSeq))) {
        setTogetherOpen(true)
        setTogetherFullscreen(true)
        requestAnimationFrame(() => {
          togetherRootRef.current?.requestFullscreen?.().catch?.(() => {})
        })
      } else if (state && state.active === false && !state.pendingRequest) {
        setTogetherOpen(false)
        setTogetherFullscreen(false)
      }
    })

    socket.on('snap-state', (state) => {
      setSnapState(state)
      if (state?.active) {
        setSnapOpen(true)
      } else if (state && state.active === false && !state.pendingRequest) {
        setSnapOpen(false)
      }
    })

    socket.on('snap-denied', ({ by }) => {
      setMessages((prev) => [
        ...prev,
        { id: makeMessageId(), system: true, text: `${by} declined the SnapTogether Photo Booth request.` },
      ])
    })

    socket.on('snap-capture-trigger', (detail) => {
      window.dispatchEvent(new CustomEvent('faceplay-snap-capture', { detail }))
    })

    socket.on('snap-retake-trigger', (detail) => {
      window.dispatchEvent(new CustomEvent('faceplay-snap-retake', { detail }))
    })

    socket.on('together-denied', (payload) => {
      setStatus(`${payload?.by || 'A participant'} declined the Together Space request.`)
    })

    socket.on('game-state', (state) => {
      setGameState(state)
      setGameError('')
      if (state) setTogetherOpen(true)
    })

    socket.on('game-error', (err) => {
      setGameError(err?.message || 'Unable to start game')
      setTimeout(() => setGameError(''), 4000)
    })
  }

  // === LEAVE ROOM ===

  function leaveRoom(options = {}) {
    if (leavingRef.current) return
    leavingRef.current = true
    try {
      try {
        if (socketRef.current) {
          socketRef.current.removeAllListeners()
          socketRef.current.io?.removeAllListeners?.()
          socketRef.current.disconnect()
          socketRef.current = null
        }
      } catch (err) {
        console.warn('Socket disconnect error during leave:', err)
        socketRef.current = null
      }

      try {
        stopCamera({ skipLiveKitSync: true })
      } catch (err) {
        console.warn('Camera stop error during leave:', err)
      }

      try {
        if (avatarStreamRef.current) {
          avatarStreamRef.current.getTracks().forEach(t => t.stop())
          avatarStreamRef.current = null
        }
        if (processedStreamRef.current) {
          processedStreamRef.current.getTracks().forEach(t => t.stop())
          processedStreamRef.current = null
        }
        fxProcessorRef.current?.close()
        fxProcessorRef.current = null
      } catch {}

      try {
        landmarkerRef.current?.close()
      } catch {}
      landmarkerRef.current = null

      try {
        // Disconnect LiveKit and stop all local tracks
        stopLiveKit()
      } catch (err) {
        console.warn('LiveKit stop error during leave:', err)
      }

      if (reactionTimerRef.current) {
        clearTimeout(reactionTimerRef.current)
        reactionTimerRef.current = null
      }
      if (funTipTimerRef.current) {
        clearTimeout(funTipTimerRef.current)
        funTipTimerRef.current = null
      }
      setFunTip(null)
      setIsRoomOwner(false)
      setTogetherOpen(false)
      setTogetherFullscreen(false)
      if (typeof document !== 'undefined' && document.fullscreenElement) {
        document.exitFullscreen?.().catch?.(() => {})
      }
      setTogetherState(null)
      setSnapState(null)
      setSnapOpen(false)
      clearScubaTimers()
      scubaActiveRef.current = false
      setScubaError('')
      setScubaLoading(false)
      setGameState(null)
      setGameError('')
      setReturnHint('')
      prevTogetherActiveRef.current = false
      prevTogetherOpenSeqRef.current = 0
      setThemeMenuOpen(false)
      stopScreenShare?.().catch?.(() => {})

      setConnectionState('disconnected')
      setScreen('home')
      setRoomCode('')
      roomRef.current = null
      participantsRef.current = []
      setParticipants([])
      setActiveTab('chat')
      setAvatarPickerOpen(false)
      setVideoMenuOpen(false)
      setVideoMenuSection(null)
      setAvatarMenuOpen(false)
      setAvatarMenuSection(null)
      setBgEffect('none')
      if (customCameraBgUrl) {
        URL.revokeObjectURL(customCameraBgUrl)
        setCustomCameraBgUrl(null)
      }
      customCameraBgImgRef.current = null
      setFilterEffect('normal')
      setAvatarBg('none')
      if (customAvatarBgUrl) {
        URL.revokeObjectURL(customAvatarBgUrl)
        setCustomAvatarBgUrl(null)
      }
      customAvatarBgImgRef.current = null
      userToggledCameraOffRef.current = false
      setMessages([])
      setRemoteAvatars({})
      setMode('normal')
      setAnalysisOn(false)
      setReaction(null)
      setFx(null)
      setLocalParams(NEUTRAL)
      paramsRef.current = NEUTRAL
      reactionRefsRef.current = {}
      setStatus('Ready when you are')
      messageIdCounter = 0 // reset for fresh room
      writeSession('faceplay_room', null)
      if (typeof window !== 'undefined' && !options?.skipPushState && window.location.pathname !== '/') {
        window.history.pushState({}, '', '/')
      }
    } finally {
      leavingRef.current = false
    }
  }

  // Restore room on browser refresh & handle back/forward navigation
  useEffect(() => {
    if (typeof window === 'undefined') return

    const syncFromUrl = () => {
      const parsed = parseRoomFromPath(window.location.pathname)
      if (parsed.type === 'room') {
        const savedName = readSession('faceplay_name', '').trim()
        const savedRoom = readSession('faceplay_room', '').trim()
        if (savedName && savedName !== 'Guest' && savedRoom === parsed.code) {
          enterRoom(parsed.code, {
            replaceUrl: true,
            restoreChat: true,
            name: savedName,
          })
        } else {
          setPendingLinkRoom(parsed.code)
          setRoomCode(parsed.code)
          setLinkNameInput(savedName && savedName !== 'Guest' ? savedName : '')
          setLinkNameError('')
          setScreen('join-prompt')
        }
      } else if (parsed.type === 'invalid') {
        setRouteError('Invalid room link. Please create a new room or enter a valid room code.')
        setScreen('home')
      } else if (roomRef.current) {
        leaveRoom({ skipPushState: true })
      }
    }

    syncFromUrl()
    window.addEventListener('popstate', syncFromUrl)
    return () => {
      window.removeEventListener('popstate', syncFromUrl)
      if (socketRef.current) {
        socketRef.current.removeAllListeners()
        socketRef.current.io?.removeAllListeners?.()
        socketRef.current.disconnect()
        socketRef.current = null
      }
      stopLiveKit()
    }
  }, [])

  function sendQuickReaction(emoji) {
    if (!roomCode) return
    const fid = `${Date.now()}_${Math.random()}`
    setFloatingReactions((prev) => [
      ...prev.slice(-10),
      { id: fid, emoji, name: name || 'You', left: 12 + ((prev.length * 19) % 72) },
    ])
    setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== fid))
    }, 2400)
    socketRef.current?.emit('reaction', { room: roomCode, emoji, name: name || 'Guest' })
  }

  async function submitFeedback(e) {
    e?.preventDefault?.()
    if (feedbackSubmitting) return
    const trimmedName = feedbackName.trim()
    const trimmedLag = feedbackLag.trim()
    const trimmedFun = feedbackFun.trim()
    const trimmedImprove = feedbackImprove.trim()

    const errs = {}
    if (!trimmedName) errs.name = 'Please enter your name.'
    if (!trimmedLag) errs.lagIssues = 'Please describe where you experienced lag or problems.'
    if (!trimmedFun) errs.funPart = 'Please tell us what you enjoyed the most.'
    if (!trimmedImprove) errs.improvements = 'Please share what we should improve or add.'
    if (!Number.isInteger(feedbackRating) || feedbackRating < 1 || feedbackRating > 5) {
      errs.rating = 'Please select an overall star rating.'
    }
    if (Object.keys(errs).length > 0) {
      setFeedbackFieldErrors(errs)
      setFeedbackError('Please fill in all required fields and select a rating.')
      return
    }

    setFeedbackFieldErrors({})
    setFeedbackSubmitting(true)
    setFeedbackError('')
    setFeedbackResult('')
    try {
      const r = await fetch(`${SERVER}/api/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating: feedbackRating,
          name: trimmedName,
          lagIssues: trimmedLag,
          funPart: trimmedFun,
          improvements: trimmedImprove,
          roomCode: roomCode || '',
        }),
      })
      const data = await r.json()
      if (!r.ok || !data?.ok) {
        if (data?.fieldErrors) setFeedbackFieldErrors(data.fieldErrors)
        setFeedbackError(data?.error || 'Could not submit feedback right now.')
      } else {
        setFeedbackResult(data.message || 'Thanks for making FacePlay better! 💛')
        setFeedbackName('')
        setFeedbackLag('')
        setFeedbackFun('')
        setFeedbackImprove('')
        setFeedbackRating(0)
        setFeedbackFieldErrors({})
      }
    } catch {
      setFeedbackError('Could not reach backend feedback service.')
    } finally {
      setFeedbackSubmitting(false)
    }
  }

  // First-use 3.5-minute feedback hint
  useEffect(() => {
    try {
      if (window.localStorage.getItem('faceplay_feedback_hint_seen') === '1') return
    } catch {}
    const t = setTimeout(() => {
      setFeedbackHintVisible(true)
      try { window.localStorage.setItem('faceplay_feedback_hint_seen', '1') } catch {}
    }, 210000)
    return () => clearTimeout(t)
  }, [])

  // First-time welcome tooltip introducing Together Space & SnapTogether
  useEffect(() => {
    if (screen !== 'room' || scubaLoading) return
    try {
      if (window.localStorage.getItem('faceplay_welcome_tip_seen') === '1') return
      setWelcomeTipVisible(true)
    } catch {}
  }, [screen, scubaLoading])

  // Scuba Cat 5-second interactive prompt
  useEffect(() => {
    if (!scubaLoading) {
      setScubaPromptStage('hidden')
      return
    }
    setScubaPromptStage('hidden')
    const t = setTimeout(() => {
      setScubaPromptStage((prev) => (prev === 'hidden' ? 'question' : prev))
    }, 5000)
    return () => clearTimeout(t)
  }, [scubaLoading])

  // Refresh LiveKit remote tracks when Photo Booth opens & prompt to switch to live camera if needed
  useEffect(() => {
    const wasOpen = prevSnapOpenRef.current
    prevSnapOpenRef.current = snapOpen
    if (snapOpen) {
      refreshRemoteTracks?.()
      if (!wasOpen && (modeRef.current === 'avatar' || !cameraOnRef.current)) {
        setSnapCamPromptOpen(true)
      }
    } else {
      setSnapCamPromptOpen(false)
    }
  }, [snapOpen, refreshRemoteTracks])

  // Keyboard shortcuts (Space: Watch Together Play/Pause, Esc: close active overlay, M: Mic, V: Camera, ?: Help)
  useEffect(() => {
    function onKeyDown(e) {
      const tag = e.target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) {
        return
      }
      if (e.key === 'Escape') {
        if (snapCamPromptOpen) { setSnapCamPromptOpen(false); return }
        if (feedbackOpen) { setFeedbackOpen(false); return }
        if (shortcutsOpen) { setShortcutsOpen(false); return }
        if (snapOpen) { socketRef.current?.emit('snap-stop', { room: roomCode }); return }
        if (togetherOpen) {
          setTogetherOpen(false)
          setTogetherFullscreen(false)
          if (document.fullscreenElement) document.exitFullscreen?.().catch?.(() => {})
          return
        }
        if (avatarPickerOpen) { setAvatarPickerOpen(false); return }
        return
      }
      if (e.code === 'Space' && togetherOpen && togetherState?.tab === 'watch') {
        e.preventDefault()
        window.dispatchEvent(new CustomEvent('faceplay-watch-toggle-playback'))
        return
      }
      if (screen === 'room' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.repeat) return
        const lower = e.key.toLowerCase()
        if (lower === 'm') { e.preventDefault(); toggleMicRef.current?.(); return }
        if (lower === 'v') { e.preventDefault(); toggleCameraRef.current?.(); return }
        if (e.key === '?') { e.preventDefault(); setShortcutsOpen((o) => !o); return }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [feedbackOpen, shortcutsOpen, snapOpen, togetherOpen, togetherState?.tab, avatarPickerOpen, screen, roomCode])

  // === CLIPBOARD ===

  function copyToClipboard(text, setMessageFn, originalText) {
    try {
      navigator.clipboard.writeText(text)
      setMessageFn('Code copied!')
      setTimeout(() => setMessageFn(originalText), 1500)
    } catch { setMessageFn(originalText) }
  }

  async function writeTextSafely(value) {
    if (!value) return false
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value)
        return true
      }
    } catch {}
    try {
      const ta = document.createElement('textarea')
      ta.value = value
      ta.setAttribute('readonly', '')
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(ta)
      return Boolean(ok)
    } catch {
      return false
    }
  }

  function showCopyFeedback(text, error = false) {
    if (copyToastTimerRef.current) clearTimeout(copyToastTimerRef.current)
    setCopyToast({ text, error })
    copyToastTimerRef.current = setTimeout(() => {
      setCopyToast({ text: '', error: false })
    }, 2400)
  }

  async function copyRoomCodeOnly() {
    if (!roomCode) {
      showCopyFeedback('Room code is unavailable.', true)
      return
    }
    const ok = await writeTextSafely(roomCode)
    if (ok) showCopyFeedback('Copied Room Code!')
    else showCopyFeedback('Could not copy room code. Please check clipboard permissions.', true)
  }

  async function copyRoomInviteLink() {
    if (!roomCode || typeof window === 'undefined') {
      showCopyFeedback('Room link is unavailable.', true)
      return
    }
    const inviteUrl = `${window.location.origin}/room/${encodeURIComponent(roomCode)}`
    const ok = await writeTextSafely(inviteUrl)
    if (ok) showCopyFeedback('Copied Room Link!')
    else showCopyFeedback('Could not copy room link. Please check clipboard permissions.', true)
  }

  // === AVATAR STATE ===

  function sendAvatarState(extra = {}) {
    if (!socketRef.current?.connected || !roomRef.current) return
    const data = {
      room: roomRef.current,
      mode: extra.mode ?? modeRef.current,
      avatarId: extra.avatarId ?? avatarRef.current,
      bg: extra.bg ?? avatarBgRef.current,
      p: extra.p ?? paramsRef.current
    }
    socketRef.current.emit('avatar-state', data)
  }

  // === REACTION FX ===

  function triggerFx(type) {
    if (!type) return
    setFx({ type, id: Date.now() + Math.random() })
    clearTimeout(fxTimerRef.current)
    fxTimerRef.current = setTimeout(() => setFx(null), 2600)
  }

  // === CAMERA & TRACKING ===

  async function startCamera() {
    if (streamRef.current?.getVideoTracks().some(t => t.readyState === 'live')) return // already running
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
    const requestId = ++cameraRequestRef.current
    let stream
    try {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } },
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        })
      } catch (err) {
        if (err?.name === 'OverconstrainedError') {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
          } catch {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
          }
        } else if (err?.name === 'NotAllowedError' || err?.name === 'NotFoundError') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
        } else throw err
      }
    } catch (e) {
      if (requestId === cameraRequestRef.current) setStatus('Camera permission denied or unavailable')
      return
    }
    if (requestId !== cameraRequestRef.current) {
      stream.getTracks().forEach(t => t.stop())
      return
    }
    stream.getAudioTracks().forEach(t => { t.enabled = micOnRef.current })
    streamRef.current = stream
    // Attach stream to local video element immediately so preview works right away
    if (videoRef.current) {
      videoRef.current.muted = true
      videoRef.current.srcObject = stream
      const playPromise = videoRef.current.play()
      if (playPromise && typeof playPromise.catch === 'function') playPromise.catch(() => {})
    }
    cameraOnRef.current = true
    setCameraOn(true)
    setStatus('Camera is on')
    if (modeRef.current === 'face') {
      syncCameraStream(stream, true)
    }
    if ((modeRef.current === 'avatar' || interactiveModeRef.current === 'interactive') && !analysisRef.current) {
      enableAnalysis(stream)
    }
  }

  function stopCamera(options = {}) {
    cameraRequestRef.current++

    if (!options?.skipLiveKitSync && modeRef.current === 'face') {
      syncCameraStream(null, false)
    }
    streamRef.current?.getTracks().forEach(track => track.stop())
    streamRef.current = null

    if (videoRef.current) {
      videoRef.current.srcObject = null
    }

    if (analyserRef.current) {
      analyserRef.current.disconnect()
      analyserRef.current = null
    }

    if (audioContextRef.current) {
      audioContextRef.current.close().catch(console.warn)
      audioContextRef.current = null
    }

    cameraOnRef.current = false
    setCameraOn(false)
    setAnalysisOn(false)
    setAudioLevel(0)
    setStatus('Camera is off')
  }

  function toggleMic() {
    const next = !micOnRef.current
    micOnRef.current = next
    setMicOn(next)
    // Enable/disable audio tracks on the local stream
    streamRef.current?.getAudioTracks().forEach(t => { t.enabled = next })
    syncMicEnabled(next)
    // If LiveKit is connected, also update the published track
    if (roomRef.current && isConnected) {
      const lkEntry = livekitLocalTracksRef.current.get('microphone')
      if (lkEntry && lkEntry.track) {
        lkEntry.track.enabled = next
      }
    } else if (!isConnected) {
      // Honest error state: show when not connected
      setStatus(isConnected ? '' : 'Connecting to LiveKit...')
    }
  }

  function toggleCamera() {
    const next = !cameraOnRef.current
    cameraOnRef.current = next
    if (next) {
      userToggledCameraOffRef.current = false
      setCameraOn(true)
      startCamera()
    } else {
      userToggledCameraOffRef.current = true
      setCameraOn(false)
      stopCamera()
    }
    if (!isConnected) {
      setStatus(next ? 'Camera enabled (LiveKit not connected)' : 'Camera off - connecting to LiveKit...')
    }
  }
  toggleCameraRef.current = toggleCamera
  toggleMicRef.current = toggleMic

  function chooseMode(m) {
    modeRef.current = m
    setDisplayMode(m)
    sendAvatarState({ mode: m })
    if (m === 'face') {
      setAvatarPickerOpen(false)
      setAvatarMenuOpen(false)
      setAvatarMenuSection(null)
    } else if (m === 'avatar') {
      setVideoMenuOpen(false)
      setVideoMenuSection(null)
      if (!cameraOn) setStatus('Turn on your camera first, then enable reactions to animate your avatar')
      else if (!analysisOn) enableAnalysis()
    }
  }

  useEffect(() => {
    if (!videoMenuOpen) return
    const handleOutside = (e) => {
      if (videoMenuRef.current && !videoMenuRef.current.contains(e.target)) {
        setVideoMenuOpen(false)
        setVideoMenuSection(null)
      }
    }
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setVideoMenuOpen(false)
        setVideoMenuSection(null)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [videoMenuOpen])

  useEffect(() => {
    applyWebsiteTheme(themeId)
  }, [themeId])

  useEffect(() => {
    if (!themeMenuOpen) return
    const onOutside = (e) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target)) setThemeMenuOpen(false)
    }
    const onEsc = (e) => { if (e.key === 'Escape') setThemeMenuOpen(false) }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('keydown', onEsc)
    }
  }, [themeMenuOpen])

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) setTogetherFullscreen(false)
    }
    const onOrient = () => {
      const portraitMobile = window.innerWidth <= 900 && window.innerHeight > window.innerWidth
      setIsPortraitMobile(portraitMobile)
      if (!portraitMobile) setBypassRotatePrompt(false)
    }
    document.addEventListener('fullscreenchange', onFsChange)
    window.addEventListener('resize', onOrient)
    window.addEventListener('orientationchange', onOrient)
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange)
      window.removeEventListener('resize', onOrient)
      window.removeEventListener('orientationchange', onOrient)
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || !window.screen?.orientation) return
    if (togetherOpen && window.innerWidth <= 900) {
      window.screen.orientation.lock?.('landscape').catch(() => {})
    } else if (!togetherOpen) {
      try { window.screen.orientation.unlock?.() } catch {}
    }
  }, [togetherOpen])

  function toggleTogetherFullscreen() {
    const el = togetherRootRef.current
    if (!togetherFullscreen) {
      setTogetherFullscreen(true)
      if (el && typeof el.requestFullscreen === 'function' && !document.fullscreenElement) {
        el.requestFullscreen().catch(() => {})
      }
    } else {
      setTogetherFullscreen(false)
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch?.(() => {})
      }
    }
  }

  useEffect(() => {
    if (!avatarMenuOpen) return
    const handleOutside = (e) => {
      if (avatarMenuRef.current && !avatarMenuRef.current.contains(e.target)) {
        setAvatarMenuOpen(false)
        setAvatarMenuSection(null)
      }
    }
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setAvatarMenuOpen(false)
        setAvatarMenuSection(null)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [avatarMenuOpen])

  function loadCustomBgFile(e, prevUrl, onLoaded) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const okTypes = ['image/jpeg', 'image/png', 'image/webp']
    if (!okTypes.includes(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name)) {
      setStatus('Please select a JPG, JPEG, PNG, or WEBP image')
      return
    }
    const nextUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      if (prevUrl) URL.revokeObjectURL(prevUrl)
      onLoaded(img, nextUrl)
    }
    img.onerror = () => {
      URL.revokeObjectURL(nextUrl)
      setStatus('Could not load selected image')
    }
    img.src = nextUrl
  }

  function handleCustomCameraBgFile(e) {
    loadCustomBgFile(e, customCameraBgUrl, (img, nextUrl) => {
      customCameraBgImgRef.current = img
      setCustomCameraBgUrl(nextUrl)
      setBgEffect('custom')
      setVideoMenuOpen(false)
      setVideoMenuSection(null)
    })
  }

  function handleCustomAvatarBgFile(e) {
    loadCustomBgFile(e, customAvatarBgUrl, (img, nextUrl) => {
      customAvatarBgImgRef.current = img
      setCustomAvatarBgUrl(nextUrl)
      setAvatarBg('custom')
      setAvatarMenuOpen(false)
      setAvatarMenuSection(null)
    })
  }

  // Sync local camera state with LiveKit's initial localStream so joining users immediately show Camera ON
  useEffect(() => {
    if (!localStream || streamRef.current) return
    const liveVideoTrack = localStream.getVideoTracks().find(t => t.readyState === 'live' && t.enabled)
    if (!liveVideoTrack) return
    if (userToggledCameraOffRef.current) {
      localStream.getVideoTracks().forEach(t => t.stop())
      syncCameraStream(null, false)
      return
    }
    localStream.getAudioTracks().forEach(t => { t.enabled = micOnRef.current })
    streamRef.current = localStream
    cameraOnRef.current = true
    setCameraOn(true)
    setStatus('Camera is on')
    if (videoRef.current) {
      videoRef.current.muted = true
      videoRef.current.srcObject = localStream
      const p = videoRef.current.play()
      if (p && typeof p.catch === 'function') p.catch(() => {})
    }
    if ((modeRef.current === 'avatar' || interactiveModeRef.current === 'interactive') && !analysisRef.current) {
      enableAnalysis(localStream)
    }
  }, [localStream, syncCameraStream])

  useEffect(() => {
    if (!avatarPickerOpen) return
    const handleOutside = (e) => {
      if (avatarPickerRef.current && !avatarPickerRef.current.contains(e.target)) {
        setAvatarPickerOpen(false)
      }
    }
    const handleEsc = (e) => {
      if (e.key === 'Escape') setAvatarPickerOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [avatarPickerOpen])

  const analysisLoadingRef = useRef(false)
  async function enableAnalysis(overrideStream) {
    if (analysisLoadingRef.current || analysisRef.current) return
    const activeStream = overrideStream || streamRef.current
    if (!activeStream || (!cameraOn && !overrideStream)) {
      setStatus('Turn on your camera first')
      return
    }

    analysisLoadingRef.current = true
    try {
      setStatus('Loading face tracking…')

      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
      )

      const faceOptions = {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
          delegate: 'GPU'
        },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: true
      }

      // Try GPU first, then CPU if GPU initialization fails
      try {
        landmarkerRef.current = await FaceLandmarker.createFromOptions(vision, faceOptions)
      } catch (gpuError) {
        console.warn('GPU tracking unavailable. Trying CPU.', gpuError)

        landmarkerRef.current?.close()
        landmarkerRef.current = null

        const cpuFaceOptions = {
          ...faceOptions,
          baseOptions: { ...faceOptions.baseOptions, delegate: 'CPU' }
        }

        landmarkerRef.current = await FaceLandmarker.createFromOptions(vision, cpuFaceOptions)
      }

      // Audio analysis for talking animation
      if (streamRef.current.getAudioTracks().length > 0) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext
        if (AudioContextClass) {
          const audioContext = new AudioContextClass()
          const analyser = audioContext.createAnalyser()
          analyser.fftSize = 256
          analyser.smoothingTimeConstant = 0.8
          audioContext.createMediaStreamSource(streamRef.current).connect(analyser)
          analyserRef.current = analyser
          audioContextRef.current = audioContext

          if (audioContext.state === 'suspended') {
            await audioContext.resume()
          }
        }
      }

      setAnalysisOn(true)
      setMode('interactive')
      setStatus('Face tracking enabled!')
    } catch (error) {
      console.error('MediaPipe initialization failed:', error)

      landmarkerRef.current?.close()
      landmarkerRef.current = null

      setAnalysisOn(false)
      setStatus('Tracking failed to load. Check your internet connection.')
    } finally {
      analysisLoadingRef.current = false
    }
  }

  // Attach stream to video element (re-verify on mode switches so Direct Face always shows live video)
  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const hasLiveTrack = streamRef.current?.getVideoTracks().some(t => t.readyState === 'live')
    if (cameraOn && streamRef.current && hasLiveTrack) {
      video.muted = true
      if (video.srcObject !== streamRef.current) {
        video.srcObject = streamRef.current
      }
      if (video.paused || video.readyState < 2) {
        const p = video.play()
        if (p && typeof p.catch === 'function') p.catch(() => {})
      }
    } else {
      video.srcObject = null
    }
  }, [cameraOn, screen, displayMode])

  // === HEAD MOVEMENT TRACKING REFS ===
  const headYawRef = useRef(0)
  const headPitchRef = useRef(0)
  const headSmoothRef = useRef(0.1)

  // === RELEASE CAMERA/MIC ON UNMOUNT ===

  useEffect(() => {
    const release = () => {
      streamRef.current?.getTracks().forEach(t => t.stop())
      avatarStreamRef.current?.getTracks().forEach(t => t.stop())
      processedStreamRef.current?.getTracks().forEach(t => t.stop())
    }
    window.addEventListener('pagehide', release)
    return () => {
      window.removeEventListener('pagehide', release)
      cameraRequestRef.current++
      release()
      streamRef.current = null
      processedStreamRef.current = null
      fxProcessorRef.current?.close()
      fxProcessorRef.current = null
      socketRef.current?.disconnect()
      landmarkerRef.current?.close()
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(console.warn)
        audioContextRef.current = null
      }
    }
  }, [])

  // === MODE / AVATAR CHANGES ===

  useEffect(() => { sendAvatarState() }, [displayMode, avatarId, avatarBg])

  // Render local Living Avatar background canvas behind the SVG avatar
  useEffect(() => {
    if (screen !== 'room' || displayMode !== 'avatar' || avatarBg === 'none') return
    const canvas = avatarBgCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    if (!fxProcessorRef.current) {
      fxProcessorRef.current = createCameraEffectProcessor()
    }
    const processor = fxProcessorRef.current

    const syncSizeAndDraw = () => {
      const rect = localTileRef.current?.getBoundingClientRect()
      const w = Math.max(2, Math.round(rect?.width || 640))
      const h = Math.max(2, Math.round(rect?.height || 480))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      processor.renderAvatarBackground(ctx, avatarBgRef.current, w, h, videoRef.current, customAvatarBgImgRef.current)
    }

    syncSizeAndDraw()
    if (avatarBg !== 'blur') return

    let rafId = null
    let cancelled = false
    let lastDraw = 0
    const tick = (now) => {
      if (cancelled) return
      rafId = requestAnimationFrame(tick)
      if (now - lastDraw < 66) return
      lastDraw = now
      syncSizeAndDraw()
    }
    rafId = requestAnimationFrame(tick)
    return () => {
      cancelled = true
      if (rafId !== null) cancelAnimationFrame(rafId)
    }
  }, [screen, displayMode, avatarBg, customAvatarBgUrl, cameraOn])

  // Real-time camera background & filter processing in Direct Face mode
  useEffect(() => {
    if (screen !== 'room' || !hasCameraEffect || !streamRef.current) {
      if (processedStreamRef.current) {
        processedStreamRef.current.getTracks().forEach(t => t.stop())
        processedStreamRef.current = null
      }
      return
    }

    const canvas = fxCanvasRef.current
    const video = videoRef.current
    if (!canvas || !video) return
    const ctx = canvas.getContext('2d')
    if (!ctx || typeof canvas.captureStream !== 'function') return

    if (!fxProcessorRef.current) {
      fxProcessorRef.current = createCameraEffectProcessor()
    }
    const processor = fxProcessorRef.current
    if (bgEffectRef.current !== 'none') {
      processor.ensureSegmenter()
    }

    const vw = video.videoWidth || 640
    const vh = video.videoHeight || 480
    const scale = Math.min(1, 640 / Math.max(vw, 1))
    canvas.width = Math.max(2, Math.round(vw * scale))
    canvas.height = Math.max(2, Math.round(vh * scale))

    const processedStream = canvas.captureStream(30)
    processedStreamRef.current = processedStream

    let rafId = null
    let cancelled = false
    let lastDraw = 0

    const tick = (now) => {
      if (cancelled) return
      rafId = requestAnimationFrame(tick)
      if (now - lastDraw < 33) return
      lastDraw = now

      const curW = video.videoWidth || 640
      const curH = video.videoHeight || 480
      const curScale = Math.min(1, 640 / Math.max(curW, 1))
      const targetW = Math.max(2, Math.round(curW * curScale))
      const targetH = Math.max(2, Math.round(curH * curScale))
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW
        canvas.height = targetH
      }

      if (bgEffectRef.current !== 'none') {
        processor.ensureSegmenter()
      }
      processor.renderFrame(
        ctx,
        video,
        canvas.width,
        canvas.height,
        bgEffectRef.current,
        filterEffectRef.current,
        now,
        customCameraBgImgRef.current
      )
    }

    rafId = requestAnimationFrame(tick)

    return () => {
      cancelled = true
      if (rafId !== null) cancelAnimationFrame(rafId)
      processedStream.getTracks().forEach(t => t.stop())
      if (processedStreamRef.current === processedStream) {
        processedStreamRef.current = null
      }
    }
  }, [screen, hasCameraEffect, cameraOn, displayMode])

  // Publish avatar-only canvas stream to LiveKit in Living Avatar mode;
  // restore raw or effect-processed camera stream in Direct Face mode without duplicate tracks.
  useEffect(() => {
    if (screen !== 'room' || !isConnected) return

    if (displayMode === 'face') {
      if (avatarStreamRef.current) {
        avatarStreamRef.current.getTracks().forEach(t => t.stop())
        avatarStreamRef.current = null
      }
      const outgoing = hasCameraEffect && processedStreamRef.current ? processedStreamRef.current : streamRef.current
      syncCameraStream(outgoing, Boolean(cameraOn && outgoing))
      return
    }

    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 480
    const ctx = canvas.getContext('2d')
    if (!ctx || typeof canvas.captureStream !== 'function') return

    const avatarStream = canvas.captureStream(15)
    avatarStreamRef.current = avatarStream
    syncCameraStream(avatarStream, true)

    let stopped = false
    const serializer = new XMLSerializer()
    const img = new Image()

    const renderAvatarFrame = () => {
      if (stopped) return
      const svgEl = localAvatarBoxRef.current?.querySelector('svg')
      if (!svgEl) return

      const svgMarkup = serializer.serializeToString(svgEl)
      const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' })
      const url = URL.createObjectURL(blob)

      img.onload = () => {
        if (!stopped) {
          if (!fxProcessorRef.current) {
            fxProcessorRef.current = createCameraEffectProcessor()
          }
          fxProcessorRef.current.renderAvatarBackground(
            ctx,
            avatarBgRef.current,
            canvas.width,
            canvas.height,
            videoRef.current,
            customAvatarBgImgRef.current
          )
          const drawH = Math.round(canvas.height * 0.86)
          const drawW = Math.round(drawH * (200 / 220))
          const posX = clamp(paramsRef.current.posX || 0, -0.5, 0.5)
          const posY = clamp(paramsRef.current.posY || 0, -0.35, 0.35)
          const x = Math.round((canvas.width - drawW) / 2 + posX * drawW * 0.14)
          const y = Math.round(canvas.height - drawH + posY * drawH * 0.1)
          ctx.drawImage(img, x, y, drawW, drawH)
        }
        URL.revokeObjectURL(url)
      }
      img.onerror = () => {
        URL.revokeObjectURL(url)
      }
      img.src = url
    }

    renderAvatarFrame()
    const timer = setInterval(renderAvatarFrame, 66)

    return () => {
      stopped = true
      clearInterval(timer)
      avatarStream.getTracks().forEach(t => t.stop())
      if (avatarStreamRef.current === avatarStream) {
        avatarStreamRef.current = null
      }
    }
  }, [screen, displayMode, isConnected, cameraOn, hasCameraEffect, syncCameraStream])

  // === AUTO-SCROLL CHAT TO LATEST ===

  useEffect(() => {
    const container = chatRef.current
    if (container) {
      container.scrollTop = container.scrollHeight
    }
  }, [messages])

  // === HAND TRACKING ===

  useEffect(() => {
    if (!analysisOn) {
      paramsRef.current = NEUTRAL
      setLocalParams(NEUTRAL)
      return
    }

    let cancelled = false
    let rafId = null
    let lastFaceVideoTime = -1
    let lastFaceTime = 0
    let lastFaceTs = 0
    let lastRenderTime = 0
    let lastSendTime = 0
    const faceCategories = {}

    const detect = () => {
      if (cancelled) return
      rafId = requestAnimationFrame(detect)

      const video = videoRef.current
      const faceDetector = landmarkerRef.current

      if (!video || video.readyState < 2 || video.videoWidth === 0) {
        return
      }

      const timestamp = performance.now()
      const videoTime = video.currentTime
      const shouldRunFace = Boolean(
        faceDetector &&
        videoTime !== lastFaceVideoTime &&
        timestamp - lastFaceTime >= 45
      )

      if (!shouldRunFace) {
        return
      }

      const now = Date.now()

      // --- 1. FACE TRACKING ---
      if (shouldRunFace) {
        lastFaceVideoTime = videoTime
        lastFaceTime = timestamp
        lastFaceTs = Math.max(lastFaceTs + 1, Math.round(timestamp))

        try {
          const result = faceDetector.detectForVideo(video, lastFaceTs)

          for (const key in faceCategories) {
            delete faceCategories[key]
          }
          const categories = result.faceBlendshapes?.[0]?.categories || []
          for (let i = 0; i < categories.length; i++) {
            const item = categories[i]
            faceCategories[item.categoryName] = item.score
          }

          const score = catName => faceCategories[catName] || 0

          if (result.faceLandmarks?.[0]) {
            const points = result.faceLandmarks[0]

            // Head rotation approximation
            const nose = points[1]
            const leftEye = points[33]
            const rightEye = points[263]
            const eyeDistance = Math.abs(rightEye.x - leftEye.x) || 0.001
            const eyeCenterX = (leftEye.x + rightEye.x) / 2
            const eyeCenterY = (leftEye.y + rightEye.y) / 2

            const yaw = clamp(-((nose.x - eyeCenterX) / eyeDistance) * 2.4, -1, 1)
            const pitch = clamp(((nose.y - eyeCenterY) / eyeDistance) * 3, -1, 1)
            const posX = clamp((0.5 - eyeCenterX) * 1.2, -0.5, 0.5)
            const posY = clamp((eyeCenterY - 0.44) * 0.8, -0.35, 0.35)

            const target = {
              blinkL: score('eyeBlinkLeft'),
              blinkR: score('eyeBlinkRight'),
              smile: clamp(
                (score('mouthSmileLeft') + score('mouthSmileRight')) / 1.1,
                0, 1
              ),
              jaw: clamp(score('jawOpen') / 0.55, 0, 1),
              brow: clamp(
                Math.max(
                  score('browInnerUp'),
                  (score('browOuterUpLeft') + score('browOuterUpRight')) / 2
                ) / 0.55 - (score('browDownLeft') + score('browDownRight')) * 0.35,
                -0.6, 1
              ),
              frown: clamp(
                (score('mouthFrownLeft') + score('mouthFrownRight')) / 0.8 +
                (score('browDownLeft') + score('browDownRight')) * 0.25,
                0, 1
              ),
              wide: clamp((score('eyeWideLeft') + score('eyeWideRight')) / 0.9, 0, 1),
              yaw,
              pitch,
              posX,
              posY
            }

            // Smooth avatar movement & position alignment (never scales overall avatar size)
            const previous = paramsRef.current
            const next = {
              blinkL: (previous.blinkL ?? 0) + (target.blinkL - (previous.blinkL ?? 0)) * 0.8,
              blinkR: (previous.blinkR ?? 0) + (target.blinkR - (previous.blinkR ?? 0)) * 0.8,
              smile: (previous.smile ?? 0) + (target.smile - (previous.smile ?? 0)) * 0.38,
              jaw: (previous.jaw ?? 0) + (target.jaw - (previous.jaw ?? 0)) * 0.4,
              brow: (previous.brow ?? 0) + (target.brow - (previous.brow ?? 0)) * 0.38,
              frown: (previous.frown ?? 0) + (target.frown - (previous.frown ?? 0)) * 0.35,
              wide: (previous.wide ?? 0) + (target.wide - (previous.wide ?? 0)) * 0.4,
              yaw: (previous.yaw ?? 0) + (target.yaw - (previous.yaw ?? 0)) * 0.35,
              pitch: (previous.pitch ?? 0) + (target.pitch - (previous.pitch ?? 0)) * 0.35,
              posX: (previous.posX ?? 0) + (target.posX - (previous.posX ?? 0)) * 0.2,
              posY: (previous.posY ?? 0) + (target.posY - (previous.posY ?? 0)) * 0.2
            }

            // Audio-driven mouth movement (reuse buffer to avoid per-frame allocations)
            const analyser = analyserRef.current
            if (analyser) {
              if (!audioBufferRef.current || audioBufferRef.current.length !== analyser.fftSize) {
                audioBufferRef.current = new Uint8Array(analyser.fftSize)
              }
              const audioData = audioBufferRef.current
              analyser.getByteTimeDomainData(audioData)
              let sum = 0
              for (let i = 0; i < audioData.length; i++) {
                const normalized = (audioData[i] - 128) / 128
                sum += normalized * normalized
              }
              const rms = Math.sqrt(sum / audioData.length)
              const talkingAmount = clamp(rms * 8, 0, 1)
              next.jaw = clamp(next.jaw * 0.65 + talkingAmount * 0.35, 0, 1)
            }

            paramsRef.current = next

            if (timestamp - lastRenderTime >= 40) {
              lastRenderTime = timestamp
              setLocalParams(next)
            }

            // --- 2. EXPRESSION RECOGNITION ---
            if (effectsRef.current) {
              const sensitivity = sensRef.current
              const smile = score('mouthSmileLeft') + score('mouthSmileRight')
              const brow = Math.max(
                score('browInnerUp'),
                (score('browOuterUpLeft') + score('browOuterUpRight')) / 2
              )
              const jaw = score('jawOpen')
              const blinkL = score('eyeBlinkLeft')
              const blinkR = score('eyeBlinkRight')

              let expression = null

              if (smile > 1.0 / sensitivity && jaw < 0.3) {
                expression = 'smile'
              } else if (jaw > 0.55 / sensitivity && brow < 0.3) {
                expression = 'surprised'
              } else if (jaw > 0.55 / sensitivity && brow > 0.65 / sensitivity) {
                expression = 'angry'
              } else if (brow > 0.6 / sensitivity && smile < 0.3) {
                expression = 'sad'
              } else if (brow > 0.6 / sensitivity && smile > 0.8 / sensitivity) {
                expression = 'laughing'
              } else if (
                jaw > 0.4 / sensitivity &&
                brow > 0.5 / sensitivity &&
                smile < 1.0 / sensitivity
              ) {
                expression = 'confused'
              }

              const bothEyesBlinking = blinkL > 0.7 && blinkR > 0.7

              if (bothEyesBlinking && now - lastReactionRef.current.blink > 5000) {
                lastReactionRef.current.blink = now
                if (!expression) expression = 'blink'
              }

              const canReact = now - lastReactionRef.current.expression > 2500

              if (expression && canReact) {
                lastReactionRef.current.expression = now

                const reactionData = {
                  type: expression,
                  emoji: reactions[expression].emoji,
                  name,
                  room: roomRef.current
                }

                setReaction({ ...reactionData, id: now })
                triggerFx(expression)

                socketRef.current?.emit('reaction', reactionData)

                clearTimeout(reactionTimerRef.current)
                reactionTimerRef.current = setTimeout(() => setReaction(null), 2300)
              }
            }
          }
        } catch (error) {
          console.warn('Face tracking frame failed:', error)
        }
      }

      // --- 2. SEND AVATAR STATE TO ROOM ---
      if (
        socketRef.current?.connected &&
        now - lastSendTime > 80
      ) {
        lastSendTime = now
        sendAvatarState({
          p: paramsRef.current,
          bg: avatarBgRef.current
        })
      }
    }

    detect()

    return () => {
      cancelled = true
      if (rafId !== null) {
        cancelAnimationFrame(rafId)
      }
    }
  }, [analysisOn, name])

  function showFunTip(which) {
    setFunTip(which)
    if (funTipTimerRef.current) clearTimeout(funTipTimerRef.current)
    funTipTimerRef.current = setTimeout(() => setFunTip(null), 3800)
  }

  // === SEND MESSAGE ===

  function sendMessage(e) {
    e.preventDefault()
    if (!message.trim()) return
    const msg = { name, text: message.trim(), system: false }
    // Optimistic add with duplicate check using name+text
    setMessages(prev => {
      const last = prev[prev.length - 1]
      // Prevent duplicate: same sender, same text, same system flag
      // Note: server doesn't forward message IDs, so we don't check last.id
      if (last && last.name === msg.name && last.text === msg.text && last.system === msg.system) return prev
      return [...prev, msg]
    })
    socketRef.current?.emit('chat-message', { room: roomRef.current, ...msg })
    setMessage('')
  }

  // === CHAT COMPOSE FORM ===

  const chatForm = () => (
    <div className="chat-compose">
      <input
        value={message}
        onChange={e => setMessage(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { sendMessage(e); e.preventDefault(); } } }
        placeholder="Type a message..."
      />
      <button onClick={sendMessage} className="send-btn">
        Send
      </button>
    </div>
  )

  const renderFeedbackAndShortcuts = () => (
    <>
      {feedbackOpen && (
        <div className="fp-modal-overlay" role="dialog" aria-label="Send Feedback">
          <form className="fp-modal-card fp-feedback-modal" onSubmit={submitFeedback}>
            <div className="fp-modal-head">
              <div>
                <h3>Share Your Feedback 💛</h3>
                <p className="fp-feedback-subtitle">A quick note helps us make FacePlay calmer, smoother, and more fun.</p>
              </div>
              <button type="button" className="secondary" onClick={() => setFeedbackOpen(false)}>Close</button>
            </div>

            <div className="fp-field-group">
              <label htmlFor="fb-name">What is your name? *</label>
              <input
                id="fb-name"
                type="text"
                value={feedbackName}
                onChange={(e) => {
                  setFeedbackName(e.target.value)
                  if (feedbackFieldErrors.name) setFeedbackFieldErrors((p) => ({ ...p, name: '' }))
                }}
                placeholder="Let us know your name..."
                maxLength={64}
              />
              {feedbackFieldErrors.name && <span className="fp-field-error">{feedbackFieldErrors.name}</span>}
            </div>

            <div className="fp-field-group">
              <label htmlFor="fb-lag">Where is FacePlay lagging or causing problems? *</label>
              <textarea
                id="fb-lag"
                rows={2}
                value={feedbackLag}
                onChange={(e) => {
                  setFeedbackLag(e.target.value)
                  if (feedbackFieldErrors.lagIssues) setFeedbackFieldErrors((p) => ({ ...p, lagIssues: '' }))
                }}
                placeholder="Tell us where you experienced lag, bugs, or other issues..."
                maxLength={1500}
              />
              {feedbackFieldErrors.lagIssues && <span className="fp-field-error">{feedbackFieldErrors.lagIssues}</span>}
            </div>

            <div className="fp-field-group">
              <label htmlFor="fb-fun">What is the most fun part of FacePlay? *</label>
              <textarea
                id="fb-fun"
                rows={2}
                value={feedbackFun}
                onChange={(e) => {
                  setFeedbackFun(e.target.value)
                  if (feedbackFieldErrors.funPart) setFeedbackFieldErrors((p) => ({ ...p, funPart: '' }))
                }}
                placeholder="Tell us which feature or experience you enjoyed the most..."
                maxLength={1500}
              />
              {feedbackFieldErrors.funPart && <span className="fp-field-error">{feedbackFieldErrors.funPart}</span>}
            </div>

            <div className="fp-field-group">
              <label htmlFor="fb-improve">What changes or improvements would you like to see? *</label>
              <textarea
                id="fb-improve"
                rows={2}
                value={feedbackImprove}
                onChange={(e) => {
                  setFeedbackImprove(e.target.value)
                  if (feedbackFieldErrors.improvements) setFeedbackFieldErrors((p) => ({ ...p, improvements: '' }))
                }}
                placeholder="Tell us what we should improve or add..."
                maxLength={1500}
              />
              {feedbackFieldErrors.improvements && <span className="fp-field-error">{feedbackFieldErrors.improvements}</span>}
            </div>

            <div className="fp-field-group">
              <label>Overall rating *</label>
              <div className="fp-stars-row" role="group" aria-label="Overall rating">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    className={`fp-star-btn ${feedbackRating >= star ? 'filled' : ''}`}
                    onClick={() => {
                      setFeedbackRating(star)
                      if (feedbackFieldErrors.rating) setFeedbackFieldErrors((p) => ({ ...p, rating: '' }))
                    }}
                    aria-label={`${star} star${star === 1 ? '' : 's'}`}
                  >
                    ★
                  </button>
                ))}
              </div>
              {feedbackFieldErrors.rating && <span className="fp-field-error">{feedbackFieldErrors.rating}</span>}
            </div>

            {feedbackError && <div className="chat-error-state">{feedbackError}</div>}
            {feedbackResult && <div className="fp-feedback-success">{feedbackResult}</div>}
            <div className="fp-modal-actions">
              <button type="button" className="secondary" onClick={() => setFeedbackOpen(false)}>Cancel</button>
              <button type="submit" className="primary" disabled={feedbackSubmitting}>
                {feedbackSubmitting ? 'Submitting…' : 'Submit Feedback'}
              </button>
            </div>
          </form>
        </div>
      )}
      {shortcutsOpen && (
        <div className="fp-modal-overlay" role="dialog" aria-label="Keyboard Shortcuts">
          <div className="fp-modal-card">
            <div className="fp-modal-head">
              <h3>Keyboard Shortcuts</h3>
              <button type="button" className="secondary" onClick={() => setShortcutsOpen(false)}>Close</button>
            </div>
            <ul className="fp-shortcuts-list">
              <li><kbd>Space</kbd><span>Play / Pause in Watch Together</span></li>
              <li><kbd>M</kbd><span>Mute / Unmute microphone</span></li>
              <li><kbd>V</kbd><span>Turn Camera on / off</span></li>
              <li><kbd>Esc</kbd><span>Close active overlay or dialog</span></li>
              <li><kbd>?</kbd><span>Show / hide this shortcuts help</span></li>
            </ul>
          </div>
        </div>
      )}
    </>
  )

  // === RENDER ===

  if (introPending && (screen === 'home' || screen === 'join-prompt')) {
    return (
      <main className="landing fp-intro-shell">
        <nav className="nav">
          <div className="brand"><span className="brand-icon"><Sparkles size={19}/></span> faceplay</div>
          <span className="nav-note">Welcome to FacePlay</span>
        </nav>
        <section className="fp-intro-wrap">
          <div className="entry-card fp-intro-card">
            <div className="eyebrow"><span className="pulse"/> Welcome</div>
            <p className="fp-intro-message">
              Try to check (Gelikify😌) all the site....I Hope you guys will Have fun😋....Dont forgot to send me a Feedback🤧 and if any Glitch or connection Error then please kindly refresh the page🙏 and ThaNkyOU for visiting....❤️
            </p>
            <button
              type="button"
              className="primary fp-intro-btn"
              onClick={() => {
                try { window.localStorage.setItem('faceplay_intro_seen', '1') } catch {}
                setIntroPending(false)
              }}
            >
              Tap to Continue ❤️
            </button>
          </div>
        </section>
      </main>
    )
  }

  if (screen === 'home') return <main className="landing">
    <nav className="nav"><div className="brand"><span className="brand-icon"><Sparkles size={19}/></span> faceplay</div><span className="nav-note">Conversations that react to you.</span></nav>
    <section className="hero">
      <div className="hero-copy">
        <div className="eyebrow"><span className="pulse"/> A more expressive way to connect</div>
        <h1>Less scrolling.<br/><span>More feeling.</span></h1>
        <p className="lead">Private rooms for your people. Real conversations, playful reactions, and little moments that make being together feel different.</p>
        <div className="entry-card">
          {routeError && (
            <div className="chat-error-state" style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span>{routeError}</span>
              <button type="button" className="secondary" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => { setRouteError(null); if (window.location.pathname !== '/') window.history.replaceState({}, '', '/') }}>Home</button>
            </div>
          )}
          <label>Your display name</label><input value={name} onChange={e=>setName(e.target.value)} maxLength={24} placeholder="Enter your name"/>
          {homeGuideVisible && (
            <div className="fp-home-guide" role="status">
              <span>Don't have a room code? Create a room and invite your friends! 🎉</span>
              <button
                type="button"
                className="fp-home-guide-close"
                aria-label="Dismiss guidance"
                onClick={() => {
                  setHomeGuideVisible(false)
                  try { window.localStorage.setItem('faceplay_home_guide_seen', '1') } catch {}
                }}
              >
                ×
              </button>
            </div>
          )}
          <button className="primary" onClick={()=>enterRoom(makeRoomCode(), { showScubaLoader: true })}><Plus size={18}/> Create a private room</button>
          <div className="join-row"><input value={roomCode} onChange={e=>setRoomCode(e.target.value)} placeholder="Enter room code"/><button className="secondary" onClick={()=>enterRoom(roomCode, { showScubaLoader: true })}><LogIn size={17}/> Join</button></div>
          <small>Anyone with your room code can request to join. Share it only with people you trust.</small>
        </div>
      </div>
      <div className="hero-art">
        <div className="orbit orbit-one"/><div className="orbit orbit-two"/>
        <div className="avatar-card card-one"><div className="avatar peach">😊</div><span>Good vibes</span></div>
        <div className="avatar-card card-two"><div className="avatar violet">😮</div><span>Wait, what?!</span></div>
        <div className="avatar-card card-three"><div className="avatar mint">😂</div><span>Can't stop laughing</span></div>
        <div className="center-orb"><Sparkles size={42}/><b>face<br/>play</b></div>
        <div className="floating-chip chip-one">✨ Live reactions</div><div className="floating-chip chip-two">♡ Your private space</div>
      </div>
    </section>
    <section className="feature-strip"><div><Video/><b>Private video rooms</b><span>Just your people</span></div><div><Smile/><b>Expressive reactions</b><span>Opt-in face tracking</span></div><div><ShieldCheck/><b>Privacy first</b><span>Process on your device</span></div></section>
    <footer className="fp-bottom-bar">
      <span>FACEPLAY · A little more human, a little more fun.</span>
      <div className="fp-feedback-btn-wrap">
        {feedbackHintVisible && (
          <div className="fp-feedback-hint" role="status" onClick={() => setFeedbackHintVisible(false)}>
            Enjoying FacePlay? We'd love to hear what you think! ↓
          </div>
        )}
        <button
          type="button"
          className="secondary fp-feedback-trigger"
          onClick={() => {
            setFeedbackHintVisible(false)
            setFeedbackResult('')
            setFeedbackError('')
            setFeedbackOpen(true)
          }}
        >
          💬 Feedback
        </button>
      </div>
    </footer>
    {renderFeedbackAndShortcuts()}
  </main>

  if (screen === 'join-prompt') {
    const submitLinkJoin = (e) => {
      e?.preventDefault?.()
      const trimmed = linkNameInput.trim().slice(0, 24)
      if (!trimmed) {
        setLinkNameError('Please enter your display name before joining.')
        return
      }
      setLinkNameError('')
      setName(trimmed)
      nameRef.current = trimmed
      writeSession('faceplay_name', trimmed)
      enterRoom(pendingLinkRoom || roomCode, {
        replaceUrl: true,
        name: trimmed,
        showScubaLoader: true,
      })
    }
    return (
      <main className="landing join-prompt-shell">
        <nav className="nav">
          <div className="brand"><span className="brand-icon"><Sparkles size={19}/></span> faceplay</div>
          <span className="nav-note">Room {pendingLinkRoom || roomCode}</span>
        </nav>
        <section className="join-prompt-wrap">
          <form className="entry-card join-prompt-card" onSubmit={submitLinkJoin}>
            <div className="eyebrow"><span className="pulse"/> Room {pendingLinkRoom || roomCode}</div>
            <h2 className="join-prompt-title">Your friends are waiting! 👀</h2>
            <p className="join-prompt-desc">Before entering, tell everyone what to call you.</p>
            <label htmlFor="link-join-name">Your display name</label>
            <input
              id="link-join-name"
              value={linkNameInput}
              onChange={(e) => {
                setLinkNameInput(e.target.value)
                if (linkNameError) setLinkNameError('')
              }}
              maxLength={24}
              autoFocus
              placeholder="Enter your name..."
            />
            {linkNameError && <div className="chat-error-state">{linkNameError}</div>}
            <button type="submit" className="primary">
              <LogIn size={17}/> Join Room
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setScreen('home')
                if (window.location.pathname !== '/') window.history.replaceState({}, '', '/')
              }}
            >
              Back to Home
            </button>
          </form>
        </section>
      </main>
    )
  }

  return <main className="room-shell">
    <header className="room-header">
      <div className="brand"><span className="brand-icon"><Sparkles size={18}/></span> faceplay</div>
      <div className="room-title"><b>Private room</b><span>Room {roomCode}</span></div>
      <div className="header-right">
        <div className="theme-wrap" ref={themeMenuRef}>
          <button
            type="button"
            className="theme-btn"
            aria-label="Select website theme"
            aria-expanded={themeMenuOpen}
            onClick={() => setThemeMenuOpen((o) => !o)}
          >
            <Palette size={14} /> Theme
          </button>
          {themeMenuOpen && (
            <div className="theme-popover" role="menu">
              {WEBSITE_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`theme-option ${themeId === t.id ? 'active' : ''}`}
                  onClick={() => {
                    setThemeId(t.id)
                    setThemeMenuOpen(false)
                  }}
                >
                  <span>{t.name}</span>
                  <span className="theme-swatches">
                    {t.swatches.map((hex, i) => <i key={i} style={{ background: hex }} />)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        <span className="live-dot"/> {status}
      </div>
    </header>

    {!togetherOpen && returnHint && (
      <div className="ts-global-banner" role="status">
        <span>{returnHint}</span>
        <button type="button" className="secondary" onClick={() => setReturnHint('')}>Dismiss</button>
      </div>
    )}

    {/* Main area: video grid with right-side chat sidebar (expanded layout when Together Space is active) */}
    <div
      ref={togetherRootRef}
      className={`room-layout ${togetherOpen ? 'together-expanded' : ''} ${togetherOpen && togetherFullscreen ? 'together-fullscreen' : ''}`}
    >
      {togetherState?.pendingRequest && (() => {
        const req = togetherState.pendingRequest
        const needsMyResponse =
          req.approversNeeded?.includes(socketRef.current?.id) &&
          !req.approvals?.[socketRef.current?.id]
        if (needsMyResponse) {
          return (
            <div className="ts-approval-overlay" role="dialog" aria-modal="true" aria-label="Together Space invitation">
              <div className="ts-approval-card">
                <h3>Together Space Request</h3>
                <p>
                  <b>{req.requesterName}</b> wants to start Together Space (<b>{req.tab}</b>). Everyone must approve.
                </p>
                <div className="ts-approval-actions">
                  <button
                    type="button"
                    className="primary"
                    onClick={() => socketRef.current?.emit('together-respond', {
                      room: roomCode,
                      requestId: req.id,
                      allow: true,
                    })}
                  >
                    Allow
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => socketRef.current?.emit('together-respond', {
                      room: roomCode,
                      requestId: req.id,
                      allow: false,
                    })}
                  >
                    Deny
                  </button>
                </div>
              </div>
            </div>
          )
        }
        return (
          <div className="ts-global-banner ts-inner-banner" role="status">
            <span>
              <b>{req.requesterName}</b> wants to start Together Space (<b>{req.tab}</b>). Waiting for everyone's approval…
            </span>
          </div>
        )
      })()}
      {snapState?.pendingRequest && (() => {
        const req = snapState.pendingRequest
        const needsMyResponse =
          req.approversNeeded?.includes(socketRef.current?.id) &&
          !req.approvals?.[socketRef.current?.id]
        if (needsMyResponse) {
          return (
            <div className="ts-approval-overlay" role="dialog" aria-modal="true" aria-label="SnapTogether invitation">
              <div className="ts-approval-card">
                <h3>SnapTogether Request</h3>
                <p>
                  <b>{req.requesterName}</b> wants to open <b>SnapTogether</b> (Photo Booth). Everyone must approve.
                </p>
                <div className="ts-approval-actions">
                  <button
                    type="button"
                    className="primary"
                    onClick={() => socketRef.current?.emit('snap-respond', {
                      room: roomCode,
                      requestId: req.id,
                      allow: true,
                    })}
                  >
                    Allow
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => socketRef.current?.emit('snap-respond', {
                      room: roomCode,
                      requestId: req.id,
                      allow: false,
                    })}
                  >
                    Deny
                  </button>
                </div>
              </div>
            </div>
          )
        }
        return (
          <div className="ts-global-banner ts-inner-banner" role="status">
            <span>
              <b>{req.requesterName}</b> wants to open <b>SnapTogether</b> (Photo Booth). Waiting for everyone's approval…
            </span>
          </div>
        )
      })()}
      {togetherOpen && isPortraitMobile && !bypassRotatePrompt && (
        <div className="ts-rotate-overlay" role="dialog" aria-label="Rotate phone to landscape">
          <div className="ts-rotate-phone-icon" aria-hidden="true">📱</div>
          <h3>Rotate your phone to landscape mode</h3>
          <p>📱 Rotate your phone to landscape mode for the best FacePlay experience!</p>
          <div className="ts-rotate-actions">
            <button type="button" className="secondary" onClick={() => setBypassRotatePrompt(true)}>
              Continue anyway
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                setTogetherOpen(false)
                setTogetherFullscreen(false)
                if (document.fullscreenElement) document.exitFullscreen?.().catch?.(() => {})
              }}
            >
              Return to Room
            </button>
          </div>
        </div>
      )}
      <section className="stage">
      <div className="stage-top"><div><span className="eyebrow">YOUR SPACE</span><h2>Good to see you, {name}.</h2></div><div className="mode-switch"><button type="button" className={mode==='normal'?'selected':''} onClick={()=>showFunTip('mode')}>Normal</button><button type="button" className={mode==='interactive'?'selected':''} onClick={()=>showFunTip('mode')}><Sparkles size={14}/> Interactive</button>{funTip === 'mode' && <div className="fun-tip" role="status" onClick={() => setFunTip(null)}>😂 Plot twist! This button is just here to look important. It doesn't actually do anything!</div>}</div></div>
      <div className="studio">
        <div className="seg" role="group" aria-label="Display mode">
          <button className={displayMode==='face'?'selected':''} onClick={()=>chooseMode('face')}><Video size={14}/> Direct Face</button>
          <button className={displayMode==='avatar'?'selected':''} onClick={()=>chooseMode('avatar')}><Smile size={14}/> Living Avatar</button>
        </div>
        <div className="avatar-picker-wrap" ref={avatarPickerRef}>
          <button
            type="button"
            className={`avatar-trigger-btn${avatarPickerOpen ? ' open' : ''}`}
            aria-label="Choose avatar"
            aria-expanded={avatarPickerOpen}
            onClick={() => setAvatarPickerOpen(prev => !prev)}
          >
            <Avatar avatarId={avatarId} params={NEUTRAL} />
            <span>{(AVATARS.find(a => a.id === avatarId) || AVATARS[0]).name}</span>
            <span className="avatar-trigger-caret" aria-hidden="true">{avatarPickerOpen ? '▲' : '▼'}</span>
          </button>
          {avatarPickerOpen && (
            <div className="avatar-picker" role="dialog" aria-label="Choose avatar">
              <div className="avatar-picker-head">
                <div>
                  <b>Choose Avatar</b>
                  <span> · {AVATARS.length} styles</span>
                </div>
                <button
                  type="button"
                  className="avatar-picker-close"
                  onClick={() => setAvatarPickerOpen(false)}
                >
                  Close
                </button>
              </div>
              <div className="avatar-picker-grid">
                {AVATARS.map(a => (
                  <button
                    key={a.id}
                    type="button"
                    title={`${a.name} — ${a.role}`}
                    aria-label={`${a.name} (${a.role})`}
                    aria-pressed={avatarId === a.id}
                    className={`avatar-option${avatarId === a.id ? ' selected' : ''}`}
                    onClick={() => {
                      setAvatarId(a.id)
                      if (displayMode !== 'avatar') chooseMode('avatar')
                      setAvatarPickerOpen(false)
                    }}
                  >
                    <Avatar avatarId={a.id} params={NEUTRAL} />
                    <span className="avatar-option-name">{a.name}</span>
                    <span className="avatar-option-role">{a.role}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <label className="fx-toggle"><input type="checkbox" checked={effectsOn} onChange={e=>setEffectsOn(e.target.checked)}/> Shared effects</label>
        <label className="sens" onClick={() => showFunTip('sens')}>Sensitivity <input type="range" min="0.6" max="1.6" step="0.1" value={sensitivity} onChange={() => showFunTip('sens')}/>{funTip === 'sens' && <div className="fun-tip fun-tip-sens" role="status" onClick={(e) => { e.stopPropagation(); setFunTip(null) }}> 😋Hehee!! This sensitivity slider is currently running on pure decoration.</div>}</label>
        <div className="ts-snap-group">
          <button
            type="button"
            className={`together-btn ${togetherOpen ? 'active' : ''}`}
            onClick={() => {
              setReturnHint('')
              if (togetherOpen) {
                setTogetherOpen(false)
                setTogetherFullscreen(false)
                if (typeof document !== 'undefined' && document.fullscreenElement) {
                  document.exitFullscreen?.().catch?.(() => {})
                }
                setReturnHint('Miss the hangout? You can jump back into Together Space anytime by tapping the button again!')
                return
              }
              if (togetherState?.approved) {
                socketRef.current?.emit('together-request', { room: roomCode, tab: togetherState?.tab || 'browse' })
              } else if (togetherState?.active) {
                setTogetherOpen(true)
                setTogetherFullscreen(true)
                requestAnimationFrame(() => {
                  togetherRootRef.current?.requestFullscreen?.().catch?.(() => {})
                })
              } else {
                socketRef.current?.emit('together-request', { room: roomCode, tab: 'browse' })
              }
            }}
          >
            <Layers size={15} /> Together Space
          </button>
          <button
            type="button"
            className={`snap-btn fp-glow-btn ${snapOpen ? 'active' : ''}`}
            title="Capture the moment together!"
            onClick={() => {
              if (snapState?.active) {
                setSnapOpen(true)
              } else {
                socketRef.current?.emit('snap-request', { room: roomCode })
              }
            }}
          >
            <Camera size={15} /> SnapTogether — Photo Booth 📸
          </button>
        </div>
        {welcomeTipVisible && (
          <div className="fp-welcome-tooltip" role="status">
            <span>✨ New here? Try <b>Together Space</b> to watch, browse &amp; play games, or <b>SnapTogether — Photo Booth 📸</b> for group pics!</span>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setWelcomeTipVisible(false)
                try { window.localStorage.setItem('faceplay_welcome_tip_seen', '1') } catch {}
              }}
            >
              Got it
            </button>
          </div>
        )}
      </div>
      <div className={`stage-workspace ${togetherOpen ? 'together-active' : ''}`}>
      <div className={togetherOpen ? 'ts-expanded-top-row' : 'ts-normal-grid-wrap'}>
        {togetherOpen && (
          <div className="ts-tabs ts-top-tabs" role="tablist">
            {[
              { id: 'browse', label: 'Browse Together', icon: Globe },
              { id: 'watch', label: 'Watch Together', icon: Tv },
              { id: 'listen', label: 'Share Your Screen', icon: MonitorUp },
              { id: 'games', label: 'Games', icon: Gamepad2 },
            ].map((t) => {
              const Icon = t.icon
              const isHost = Boolean(togetherState?.hostId && togetherState.hostId === socketRef.current?.id)
              return (
                <button
                  key={t.id}
                  type="button"
                  className={(togetherState?.tab || 'browse') === t.id ? 'active' : ''}
                  onClick={() => {
                    if (isHost || togetherState?.approved) socketRef.current?.emit('together-update', { room: roomCode, tab: t.id })
                    else socketRef.current?.emit('together-request', { room: roomCode, tab: t.id })
                  }}
                >
                  <Icon size={14} /> {t.label}
                </button>
              )
            })}
          </div>
        )}
      <div className={`video-grid ${togetherOpen ? 'together-strip' : ''}`}>
        <div
          className={`video-tile local-tile ${activeSpeakerIds.includes(socketRef.current?.id) || activeSpeakerIds.includes(name) ? 'speaking-active' : ''}`}
          ref={localTileRef}
        >
          <video ref={videoRef} className={!cameraOn ? 'local-video is-hidden' : (displayMode==='avatar' || hasCameraEffect) ? 'local-video video-offscreen' : 'local-video'} autoPlay muted playsInline/>
          {displayMode==='face' && cameraOn && (
            <canvas ref={fxCanvasRef} className={hasCameraEffect ? 'local-video' : 'local-video is-hidden'} />
          )}
          {displayMode==='face' && (
            <div className="tile-menu-wrap" ref={videoMenuRef}>
              <input
                ref={cameraFileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                style={{ display: 'none' }}
                onChange={handleCustomCameraBgFile}
              />
              <button
                type="button"
                className="tile-menu-btn"
                aria-label="Camera backgrounds and filters"
                aria-expanded={videoMenuOpen}
                onClick={() => {
                  setVideoMenuOpen((o) => !o)
                  setVideoMenuSection(null)
                }}
              >
                <MoreVertical size={16} />
              </button>
              {videoMenuOpen && (
                <div className="tile-menu-dropdown" role="menu">
                  {videoMenuSection === null && (
                    <>
                      <button type="button" className="tile-menu-item" onClick={() => setVideoMenuSection('backgrounds')}>
                        <span>Backgrounds</span>
                        <span className="tile-menu-val">{BACKGROUND_OPTIONS.find(b => b.id === bgEffect)?.label || 'Original'}</span>
                      </button>
                      <button type="button" className="tile-menu-item" onClick={() => setVideoMenuSection('filters')}>
                        <span>Filters</span>
                        <span className="tile-menu-val">{FILTER_OPTIONS.find(f => f.id === filterEffect)?.label || 'Normal'}</span>
                      </button>
                    </>
                  )}
                  {videoMenuSection === 'backgrounds' && (
                    <>
                      <button type="button" className="tile-menu-back" onClick={() => setVideoMenuSection(null)}>
                        ← Backgrounds
                      </button>
                      {BACKGROUND_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`tile-menu-item ${bgEffect === opt.id ? 'active' : ''}`}
                          onClick={() => {
                            if (opt.id === 'custom') {
                              cameraFileInputRef.current?.click()
                            } else {
                              setBgEffect(opt.id)
                              setVideoMenuOpen(false)
                              setVideoMenuSection(null)
                            }
                          }}
                        >
                          <span>{opt.label}</span>
                          {bgEffect === opt.id && <Check size={14} />}
                        </button>
                      ))}
                      {customCameraBgUrl && (
                        <button
                          type="button"
                          className="tile-menu-item"
                          onClick={() => cameraFileInputRef.current?.click()}
                        >
                          <span>Change custom image…</span>
                        </button>
                      )}
                    </>
                  )}
                  {videoMenuSection === 'filters' && (
                    <>
                      <button type="button" className="tile-menu-back" onClick={() => setVideoMenuSection(null)}>
                        ← Filters
                      </button>
                      {FILTER_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`tile-menu-item ${filterEffect === opt.id ? 'active' : ''}`}
                          onClick={() => {
                            setFilterEffect(opt.id)
                            setVideoMenuOpen(false)
                            setVideoMenuSection(null)
                          }}
                        >
                          <span>{opt.label}</span>
                          {filterEffect === opt.id && <Check size={14} />}
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          )}
          {displayMode==='avatar' && (
            <>
              <canvas ref={avatarBgCanvasRef} className={avatarBg !== 'none' ? 'avatar-bg-canvas' : 'avatar-bg-canvas is-hidden'} />
              <input
                ref={avatarFileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                style={{ display: 'none' }}
                onChange={handleCustomAvatarBgFile}
              />
              <div className="tile-menu-wrap" ref={avatarMenuRef}>
                <button
                  type="button"
                  className="tile-menu-btn"
                  aria-label="Avatar backgrounds"
                  aria-expanded={avatarMenuOpen}
                  onClick={() => {
                    setAvatarMenuOpen((o) => !o)
                    setAvatarMenuSection(null)
                  }}
                >
                  <MoreVertical size={16} />
                </button>
                {avatarMenuOpen && (
                  <div className="tile-menu-dropdown" role="menu">
                    {avatarMenuSection === null && (
                      <>
                        <button type="button" className="tile-menu-item" onClick={() => setAvatarMenuSection('backgrounds')}>
                          <span>Backgrounds</span>
                          <span className="tile-menu-val">{AVATAR_BACKGROUND_OPTIONS.find(b => b.id === avatarBg)?.label || 'Original'}</span>
                        </button>
                        {avatarBg !== 'none' && (
                          <button
                            type="button"
                            className="tile-menu-item"
                            onClick={() => {
                              setAvatarBg('none')
                              setAvatarMenuOpen(false)
                              setAvatarMenuSection(null)
                            }}
                          >
                            <span>Restore default</span>
                          </button>
                        )}
                      </>
                    )}
                    {avatarMenuSection === 'backgrounds' && (
                      <>
                        <button type="button" className="tile-menu-back" onClick={() => setAvatarMenuSection(null)}>
                          ← Backgrounds
                        </button>
                        {AVATAR_BACKGROUND_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className={`tile-menu-item ${avatarBg === opt.id ? 'active' : ''}`}
                            onClick={() => {
                              if (opt.id === 'custom') {
                                avatarFileInputRef.current?.click()
                              } else {
                                setAvatarBg(opt.id)
                                setAvatarMenuOpen(false)
                                setAvatarMenuSection(null)
                              }
                            }}
                          >
                            <span>{opt.label}</span>
                            {avatarBg === opt.id && <Check size={14} />}
                          </button>
                        ))}
                        {customAvatarBgUrl && (
                          <button
                            type="button"
                            className="tile-menu-item"
                            onClick={() => avatarFileInputRef.current?.click()}
                          >
                            <span>Change custom image…</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
          {displayMode==='avatar' ? (
            <div className="avatar-stage">
              <div
                ref={localAvatarBoxRef}
                className="avatar-framing-box"
                style={{
                  width: localAvatarSize.width,
                  height: localAvatarSize.height,
                  transform: `translate3d(${clamp(localParams.posX || 0, -0.5, 0.5) * 14}%, ${clamp(localParams.posY || 0, -0.35, 0.35) * 10}%, 0)`
                }}
              >
                <Avatar avatarId={avatarId} params={localParams}/>
              </div>
              {!analysisOn && <span className="avatar-hint">{cameraOn ? 'Enable reactions to animate' : 'Camera off'}</span>}
            </div>
          ) : !cameraOn && <div className="camera-placeholder"><div className="placeholder-avatar">{name.slice(0,1).toUpperCase()}</div><span>Camera off</span></div>}
          <span className="tile-name">You</span>
{reaction && <div className="reaction-burst" key={reaction.id}>{reaction.emoji}</div>}
      {analysisOn && isConnected && connectionState !== 'disconnected' && <div className="tracking-pill">Tracking live</div>}
        </div>
        {participants.filter(p=>p.id!==socketRef.current?.id).map(p=>{
  const remoteVideoStream = remoteStreams.find(s=>(s.participantIdentity===p.id || s.participantIdentity===p.name) && s.kind==='video' && !s.isScreenShare)
  const remoteAudioStream = remoteStreams.find(s=>(s.participantIdentity===p.id || s.participantIdentity===p.name) && s.kind==='audio' && !s.isScreenShare)
  const avatar = remoteAvatars[p.id]
  const camState = remoteCameraStates[p.id] ?? remoteCameraStates[p.name]
  const isSpeaking = activeSpeakerIds.includes(p.id) || activeSpeakerIds.includes(p.name)
  return <RemoteVideoTile key={p.id} p={p} stream={remoteVideoStream} audioStream={remoteAudioStream} avatar={avatar} cameraState={camState} isSpeaking={isSpeaking} />
})}
        {fx && <div className={`fx-layer fx-${fx.type}`} key={fx.id} aria-hidden="true">{fx.type==='smile' && Array.from({length:18},(_,i)=><i key={i} style={{'--x':`${(i*37)%100}%`,'--d':`${(i%6)*0.18}s`,'--s':`${6+(i%4)*3}px`}}/>)}{fx.type==='surprised' && <><b/><b/><b/></>}{fx.type==='blink' && Array.from({length:6},(_,i)=><i key={i} style={{'--x':`${15+i*14}%`,'--d':`${i*0.1}s`}}/>)}</div>}
        {participants.length===0 && !togetherOpen && <div className="invite-tile"><div className="invite-icon"><Users size={25}/></div><b>You Can Share Room Code to Your friends, After You Join the Room. 
          </b><span>You can use this code to invite your friends.</span>
          <button className="secondary" onClick={()=>copyToClipboard(`${window.location.origin}/join/${roomCode}`, setStatus, 'Link copied!') }><Copy size={15}/> Copy link</button></div>}
      </div>
        {togetherOpen && (() => {
          const isHost = Boolean(togetherState?.hostId && togetherState.hostId === socketRef.current?.id)
          return (
            <div className="ts-top-right-controls">
              <div className="ts-top-right-row">
                {togetherState?.hostName && (
                  <span className="ts-host-badge">
                    <Shield size={12} /> Host: {togetherState.hostName}
                  </span>
                )}
                {!isHost && togetherState?.active && (
                  <button type="button" className="secondary" onClick={() => socketRef.current?.emit('together-request-stop', { room: roomCode })}>
                    <Hand size={13} /> Request to Stop
                  </button>
                )}
                {isHost && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={async () => {
                      await stopScreenShare()
                      socketRef.current?.emit('together-stop', { room: roomCode })
                    }}
                  >
                    Stop Sharing
                  </button>
                )}
                <button type="button" className="secondary" onClick={toggleTogetherFullscreen} title="Toggle fullscreen">
                  {togetherFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                </button>
              </div>
              <div className="ts-top-right-row">
                <button
                  type="button"
                  className="primary ts-return-btn"
                  onClick={() => {
                    setTogetherOpen(false)
                    setTogetherFullscreen(false)
                    if (typeof document !== 'undefined' && document.fullscreenElement) {
                      document.exitFullscreen?.().catch?.(() => {})
                    }
                    setReturnHint('Miss the hangout? You can jump back into Together Space anytime by tapping the button again!')
                  }}
                >
                  <ArrowLeft size={14} /> Return to Room
                </button>
              </div>
            </div>
          )
        })()}
      </div>
      {togetherOpen && (
        <TogetherSpace
          socket={socketRef.current}
          roomCode={roomCode}
          myId={socketRef.current?.id}
          togetherState={togetherState}
          gameState={gameState}
          gameError={gameError}
          localScreenStream={localScreenStream}
          remoteScreenStream={remoteStreams.find((s) => s.kind === 'video' && s.isScreenShare)}
          remoteScreenAudioStream={remoteStreams.find((s) => s.kind === 'audio' && s.isScreenShare)}
          startScreenShare={startScreenShare}
          stopScreenShare={stopScreenShare}
          isFullscreen={togetherFullscreen}
          onToggleFullscreen={toggleTogetherFullscreen}
          hideTopBar={true}
          onClose={() => {
            setTogetherOpen(false)
            setTogetherFullscreen(false)
            if (typeof document !== 'undefined' && document.fullscreenElement) {
              document.exitFullscreen?.().catch?.(() => {})
            }
            setReturnHint('Miss the hangout? You can jump back into Together Space anytime by tapping the button again!')
          }}
        />
      )}
      </div>

      {!togetherOpen && (
        <div className="control-bar">
          <div className="control">
            <button onClick={toggleCamera} className={`live-btn ${cameraOn ? 'active' : ''}`} title="Toggle camera (V)">
              {cameraOn ? <Video size={18}/> : <VideoOff size={18}/>}
            </button>
            <span>{cameraOn ? 'Camera' : 'Camera off'}</span>
          </div>
          <div className="control">
            <button onClick={toggleMic} className={`live-btn ${micOn ? 'active' : ''}`} title="Toggle microphone (M)">
              {micOn ? <Mic size={18}/> : <MicOff size={18}/>}
            </button>
            <span>{micOn ? 'Mic' : 'Mic off'}</span>
          </div>
          <div className="quick-reactions-bar" role="group" aria-label="Quick reactions">
            {['😂', '❤️', '🔥', '👏', '🎉'].map((em) => (
              <button
                key={em}
                type="button"
                className="quick-react-btn"
                title={`Send ${em}`}
                onClick={() => sendQuickReaction(em)}
              >
                {em}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="secondary fp-shortcuts-btn"
            title="Keyboard shortcuts (?)"
            onClick={() => setShortcutsOpen(true)}
          >
            ? Shortcuts
          </button>
          <div className="fp-feedback-btn-wrap">
            {feedbackHintVisible && (
              <div className="fp-feedback-hint" role="status" onClick={() => setFeedbackHintVisible(false)}>
                Enjoying FacePlay? We'd love to hear what you think! ↓
              </div>
            )}
            <button
              type="button"
              className="secondary fp-feedback-trigger"
              onClick={() => {
                setFeedbackHintVisible(false)
                setFeedbackResult('')
                setFeedbackError('')
                setFeedbackOpen(true)
              }}
            >
              💬 Feedback
            </button>
          </div>
          <button className="leave-btn" onClick={() => leaveRoom()} title="Leave room">
            Leave
          </button>
        </div>
      )}
      {floatingReactions.length > 0 && (
        <div className="floating-reactions-layer" aria-hidden="true">
          {floatingReactions.map((r) => (
            <div key={r.id} className="floating-reaction-item" style={{ left: `${r.left}%` }}>
              <span className="floating-reaction-emoji">{r.emoji}</span>
              <span className="floating-reaction-name">{r.name}</span>
            </div>
          ))}
        </div>
      )}
    </section>
    {/* Meeting controls below video stage */}
    <aside className="sidebar">
      <div className="side-tabs" role="tablist" aria-label="Sidebar tabs">
        <span
          role="tab"
          tabIndex={0}
          aria-selected={activeTab === 'chat'}
          className={activeTab === 'chat' ? 'tab-active' : ''}
          onClick={() => setActiveTab('chat')}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveTab('chat') } }}
        >
          Chat
        </span>
        <span
          role="tab"
          tabIndex={0}
          aria-selected={activeTab === 'participants'}
          className={activeTab === 'participants' ? 'tab-active' : ''}
          onClick={() => setActiveTab('participants')}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveTab('participants') } }}
        >
          Participants ({participants.length})
        </span>
      </div>
      {/* Room Information */}
      <div className="room-info">
        <div className="room-code-label">Invite Friends</div>
        <div className="room-share-actions">
          <button type="button" className="secondary room-share-btn" onClick={copyRoomCodeOnly}>
            <Copy size={13} /> Copy Room Code
          </button>
          <button type="button" className="secondary room-share-btn" onClick={copyRoomInviteLink}>
            <Copy size={13} /> Copy Room Link
          </button>
        </div>
        {copyToast.text && (
          <div className={`room-copy-toast ${copyToast.error ? 'error' : ''}`} role="status">
            {copyToast.text}
          </div>
        )}
        <div>Participants: <span>{participants.length}</span></div>
      </div>
      {activeTab === 'participants' ? (
        /* Participant List */
        <div className="participant-list" role="tabpanel">
          <div className="participant-list-header">Participants</div>
          {participants.length === 0 ? (
            <div className="no-participants">No participants yet. Share the room code to invite friends.</div>
          ) : (
            participants.map(p => {
              const isSelf = p.id === socketRef.current?.id
              const isCamOn = isSelf ? cameraOn : Boolean(remoteCameraStates[p.id] ?? remoteCameraStates[p.name])
              return (
                <div key={p.id} className="participant-item">
                  <span className="placeholder-avatar">{p.name?.slice(0,1).toUpperCase()}</span>
                  <span>{p.name}{isSelf ? ' (You)' : ''}</span>
                  {p.isOwner && <span className="owner-badge" title="Room Owner"><Crown size={12} /></span>}
                  <span className={`participant-cam-status ${isCamOn ? 'on' : 'off'}`} title={isCamOn ? 'Camera ON' : 'Camera OFF'}>
                    {isCamOn ? <Video size={13}/> : <VideoOff size={13}/>}
                  </span>
                  {isRoomOwner && !isSelf && (
                    <button
                      type="button"
                      className="owner-kick-btn"
                      title={`Remove ${p.name}`}
                      onClick={() => socketRef.current?.emit('owner-remove-participant', { room: roomCode, targetId: p.id })}
                    >
                      <UserMinus size={13} />
                    </button>
                  )}
                </div>
              )
            })
          )}
        </div>
      ) : (
        /* Chat Section */
        <div className="chat-section" role="tabpanel">
          <div className="section-header">Chat</div>
          <div ref={chatRef} className="chat-messages">
            {messages.length === 0 && (
              <div className="empty-chat-state">
                <span>No messages yet. Be the first to start a conversation.</span>
              </div>
            )}
            {messages.map((msg, idx) => {
              const isSystem = msg.system || !msg.name
              return (
                <div key={idx} className={isSystem ? 'system-message' : 'chat-message'}>
                  {isSystem ? (
                    msg.gameInvite?.type ? (
                      <div className="chat-invite-card">
                        <div className="chat-invite-head">
                          <strong>{msg.gameInvite.label || 'Game'}</strong>
                          <span>Host: {msg.name}</span>
                        </div>
                        <p>{msg.text}</p>
                        {gameState?.type === msg.gameInvite.type && gameState?.state ? (
                          <span className="chat-invite-status">Match in progress ({gameState.lobby?.length || 2} players)</span>
                        ) : (
                          <div className="chat-invite-foot">
                            <span>
                              {gameState?.type === msg.gameInvite.type
                                ? `${gameState.lobby?.length || 1}/2+ players`
                                : 'Min 2 players'}
                            </span>
                            <button
                              type="button"
                              className="primary chat-join-game-btn"
                              onClick={() => {
                                socketRef.current?.emit('game-join', { room: roomCode, type: msg.gameInvite.type })
                                setTogetherOpen(true)
                              }}
                            >
                              Join Game
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p>{msg.text}</p>
                    )
                  ) : (
                    <>
                      <b>{msg.name}</b>
                      <p>{msg.text}</p>
                    </>
                  )}
                </div>
              )
            })}
          </div>
          {/* Connection status banners */}
          {(connectionState === 'connecting' || connectionState === 'joining') && (
            <div className="reconnecting-banner">
              <span>{connectionState === 'joining' ? 'Joining room…' : 'Connecting to backend…'}</span>
            </div>
          )}
          {connectionState === 'reconnecting' && (
            <div className="reconnecting-banner">
              <span>Reconnecting to backend…</span>
            </div>
          )}
          {(connectionState === 'error' || connectionState === 'failed') && (
            <div className="chat-error-state" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span>{connectionState === 'failed' ? 'Connection failed — backend unavailable.' : 'Backend waking up or unavailable…'}</span>
              <button type="button" className="secondary" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => enterRoom(roomCode)}>Retry</button>
            </div>
          )}
          {connectionState === 'connected' && liveKitError && (
            <div className="chat-error-state" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span>Media: {liveKitError}</span>
              <button
                type="button"
                className="secondary"
                style={{ padding: '4px 10px', fontSize: 11, flexShrink: 0 }}
                onClick={() => startLiveKit({
                  roomCode: roomRef.current || roomCode,
                  participantIdentity: socketRef.current?.id || name,
                  stream: streamRef.current,
                  publishRawVideo: modeRef.current === 'face'
                })}
              >
                Retry
              </button>
            </div>
          )}
          {chatForm()}
        </div>
      )}
    </aside>
    </div>
    <SnapTogether
      open={snapOpen}
      roomCode={roomCode}
      myName={name}
      myId={socketRef.current?.id}
      cameraOn={cameraOn}
      remoteCameraStates={remoteCameraStates}
      participants={Array.from(
        new Map(
          (participants.length ? participants : [{ id: socketRef.current?.id || 'local', name: name || 'You' }]).map((p) => [
            p.id,
            {
              ...p,
              isMe: socketRef.current?.id ? p.id === socketRef.current.id : p.id === 'local',
            },
          ])
        ).values()
      )}
      remoteStreams={remoteStreams}
      remoteAvatars={remoteAvatars}
      localVideoRef={videoRef}
      localStream={streamRef.current || localStream}
      localAvatarStream={avatarStreamRef.current}
      localAvatarId={avatarId}
      localParams={localParams}
      displayMode={displayMode}
      snapState={snapState}
      onEmit={(event, payload) => socketRef.current?.emit(event, payload)}
      onClose={() => setSnapOpen(false)}
    />
    {snapOpen && snapCamPromptOpen && (
      <div className="ts-approval-overlay" role="dialog" aria-modal="true" aria-label="Enable live camera for Photo Booth">
        <div className="ts-approval-card">
          <h3>Switch to Live Camera? 📸</h3>
          <p>
            {!cameraOn && displayMode === 'avatar'
              ? 'Your camera is off and you are in Living Avatar mode. Turn on your camera and switch to Live Camera for the Photo Booth?'
              : !cameraOn
                ? 'Your camera is currently off. Turn on your camera for the Photo Booth?'
                : 'You are in Living Avatar mode. Switch to Live Camera (Direct Face) for the Photo Booth?'}
          </p>
          <div className="ts-approval-actions">
            <button
              type="button"
              className="primary"
              onClick={() => {
                if (modeRef.current !== 'face') chooseMode('face')
                if (!cameraOnRef.current) toggleCamera()
                setSnapCamPromptOpen(false)
              }}
            >
              Okay, Turn On
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => setSnapCamPromptOpen(false)}
            >
              Keep Current
            </button>
          </div>
        </div>
      </div>
    )}
    {scubaLoading && (
      <div className="scuba-loader-overlay" role="dialog" aria-label="Entering room">
        <div className="scuba-loader-card">
          <div className="scuba-media-box">
            {!scubaVideoFailed ? (
              <video
                src="/assets/scuba-cat.mp4"
                autoPlay
                loop
                muted
                playsInline
                className="scuba-video"
                onError={() => setScubaVideoFailed(true)}
              />
            ) : (
              <div className="scuba-fallback-stage" aria-hidden="true">
                <div className="scuba-bubble b1" />
                <div className="scuba-bubble b2" />
                <div className="scuba-bubble b3" />
                <div className="scuba-cat-diver">🤿🐱</div>
              </div>
            )}
          </div>
          <div className="scuba-loader-title">
            {scubaError ? 'Connection Issue' : 'Preparing your FacePlay room…'}
          </div>
          <p className="scuba-loader-msg">
            {scubaError || SCUBA_MESSAGES[scubaMsgIdx]}
          </p>
          {!scubaError && scubaPromptStage !== 'hidden' && (
            <div className="scuba-interaction-slot">
              {scubaPromptStage === 'question' ? (
                <>
                  <p className="scuba-question-text">Is the backend not started yet? 🤧</p>
                  <div className="scuba-question-btns">
                    <button
                      type="button"
                      className="secondary scuba-answer-btn"
                      onClick={() => setScubaPromptStage('patience')}
                    >
                      YES 😭
                    </button>
                    <button
                      type="button"
                      className="secondary scuba-answer-btn"
                      onClick={() => setScubaPromptStage('patience')}
                    >
                      NO 😌
                    </button>
                  </div>
                </>
              ) : (
                <p className="scuba-patience-text">Then wait da... Have Some patience 😌</p>
              )}
            </div>
          )}
          {scubaError && (
            <div className="scuba-error-actions">
              <button
                type="button"
                className="primary"
                onClick={() =>
                  enterRoom(roomCode, {
                    replaceUrl: true,
                    name: nameRef.current || name,
                    showScubaLoader: true,
                  })
                }
              >
                Retry
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  clearScubaTimers()
                  scubaActiveRef.current = false
                  setScubaError('')
                  setScubaLoading(false)
                  leaveRoom()
                }}
              >
                Back to Home
              </button>
            </div>
          )}
        </div>
      </div>
    )}
    {renderFeedbackAndShortcuts()}
  </main>
}
