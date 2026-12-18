import React, { useEffect, useRef, useState } from 'react'
import {
  Globe, Tv, Music, Gamepad2, MonitorUp, Play, Pause, Volume2,
  Shield, Hand, Maximize2, Minimize2, ArrowLeft, RotateCcw, FastForward, AlertCircle, Search, ExternalLink
} from 'lucide-react'
import MultiplayerGames from './MultiplayerGames.jsx'
import { getBackendUrl } from './config.js'

const YOUTUBE_DEMO_URL = 'https://www.youtube.com/watch?v=ptwUYrguUI8&list=RDptwUYrguUI8&start_radio=1'
const YOUTUBE_DEMO_ID = 'ptwUYrguUI8'
const YOUTUBE_DEMO_START = 28

function extractYouTubeId(raw) {
  if (!raw || typeof raw !== 'string') return null
  const trimmed = raw.trim()
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    const u = new URL(withProto)
    const host = u.hostname.toLowerCase()
    if (host.includes('youtube.com')) {
      if (u.searchParams.get('v')) return u.searchParams.get('v')
      if (u.pathname.startsWith('/shorts/') || u.pathname.startsWith('/embed/')) {
        return u.pathname.split('/')[2] || null
      }
    }
    if (host === 'youtu.be') {
      return u.pathname.slice(1).split('/')[0] || null
    }
  } catch {}
  return null
}

function toEmbedUrl(raw) {
  if (!raw || typeof raw !== 'string') return ''
  const trimmed = raw.trim()
  if (!trimmed || /^(javascript|data|vbscript|file|blob):/i.test(trimmed)) return null
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    const u = new URL(withProto)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    const ytId = extractYouTubeId(trimmed)
    if (ytId) return `https://www.youtube.com/embed/${ytId}?enablejsapi=1&rel=0`
    return u.toString()
  } catch {
    return null
  }
}

let ytApiPromise = null
function loadYouTubeIframeAPI() {
  if (typeof window === 'undefined') return Promise.resolve(null)
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (ytApiPromise) return ytApiPromise
  ytApiPromise = new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]')
    const prevReady = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.()
      resolve(window.YT)
    }
    if (!existing) {
      const tag = document.createElement('script')
      tag.src = 'https://www.youtube.com/iframe_api'
      document.head.appendChild(tag)
    }
  })
  return ytApiPromise
}

const PRESET_URLS = {
  browse: [
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Cat' },
    { label: 'Archive.org', url: 'https://archive.org' },
  ],
  watch: [
    {
      label: 'YouTube Demo',
      url: YOUTUBE_DEMO_URL,
      videoId: YOUTUBE_DEMO_ID,
      startSeconds: YOUTUBE_DEMO_START,
      title: 'YouTube Demo',
    },
  ],
  listen: [
    { label: 'Track 1 — RUSH E', url: '/assets/rush-e.mp3', startSeconds: 1.02, title: 'RUSH E', artist: 'Sheet Music Boss' },
  ],
}

export default function TogetherSpace({
  socket,
  roomCode,
  myId,
  togetherState,
  gameState,
  gameError,
  localScreenStream,
  remoteScreenStream,
  remoteScreenAudioStream,
  startScreenShare,
  stopScreenShare,
  isFullscreen,
  onToggleFullscreen,
  hideTopBar = false,
  onClose,
}) {
  const [urlInput, setUrlInput] = useState(togetherState?.url || '')
  const [urlError, setUrlError] = useState('')
  const [screenNotice, setScreenNotice] = useState('')
  const [localVol, setLocalVol] = useState(togetherState?.volume ?? 1)
  const [ytSearchQuery, setYtSearchQuery] = useState('')
  const [ytSearching, setYtSearching] = useState(false)
  const [ytSearchError, setYtSearchError] = useState('')
  const [ytRelated, setYtRelated] = useState([])
  const [ytEmbedError, setYtEmbedError] = useState(null)
  const [audioLoadError, setAudioLoadError] = useState('')

  const iframeRef = useRef(null)
  const ytContainerRef = useRef(null)
  const ytStageWrapRef = useRef(null)
  const ytPlayerRef = useRef(null)
  const ytLastVideoIdRef = useRef(null)
  const ytExpectedTimeRef = useRef(0)
  const remoteSyncLockRef = useRef(false)
  const remoteSyncTimerRef = useRef(null)

  const screenVideoRef = useRef(null)
  const screenAudioRef = useRef(null)
  const mediaVideoRef = useRef(null)
  const mediaAudioRef = useRef(null)
  const syncingRef = useRef(false)
  const latestStateRef = useRef(togetherState)
  latestStateRef.current = togetherState

  const activeTab = togetherState?.tab || 'browse'
  const isHost = Boolean(togetherState?.hostId && togetherState.hostId === myId)
  const stopReq = togetherState?.stopRequest
  const controlReq = togetherState?.controlRequest
  const tabScopedUrl =
    togetherState?.tabUrls && togetherState.tabUrls[activeTab] !== undefined
      ? togetherState.tabUrls[activeTab]
      : activeTab === 'browse'
        ? (togetherState?.url && !extractYouTubeId(togetherState.url) ? togetherState.url : '')
        : activeTab === 'watch'
          ? (togetherState?.url && (extractYouTubeId(togetherState.url) || /\.(mp4|webm|ogv)(\?|$)/i.test(togetherState.url)) ? togetherState.url : '')
          : (togetherState?.url && /\.(mp3|wav|ogg|m4a)(\?|$)/i.test(togetherState.url) ? togetherState.url : '')
  const embedUrl = toEmbedUrl(tabScopedUrl || '')
  const ytVideoId = activeTab === 'watch' ? extractYouTubeId(tabScopedUrl || '') : null
  const isDirectAudio = activeTab === 'listen' && Boolean(embedUrl && /\.(mp3|wav|ogg|m4a)(\?|$)/i.test(embedUrl))
  const isDirectVideo = activeTab === 'watch' && Boolean(embedUrl && /\.(mp4|webm|ogv)(\?|$)/i.test(embedUrl))
  const isYouTube = activeTab === 'watch' && Boolean(ytVideoId && togetherState?.mode !== 'screen')

  useEffect(() => {
    setUrlInput(tabScopedUrl || '')
    setAudioLoadError('')
    if (isYouTube && ytSearchError.includes('Start YouTube Demo first')) {
      setYtSearchError('')
    }
  }, [tabScopedUrl, activeTab, isYouTube])

  function lockRemoteSync(ms = 700) {
    remoteSyncLockRef.current = true
    if (remoteSyncTimerRef.current) clearTimeout(remoteSyncTimerRef.current)
    remoteSyncTimerRef.current = setTimeout(() => {
      remoteSyncLockRef.current = false
    }, ms)
  }

  // Official YouTube IFrame Player API initialization & synchronization
  useEffect(() => {
    if (!isYouTube || !ytVideoId) {
      if (ytPlayerRef.current) {
        try { ytPlayerRef.current.destroy() } catch {}
        ytPlayerRef.current = null
        ytLastVideoIdRef.current = null
      }
      setYtEmbedError(null)
      return
    }

    let cancelled = false
    let driftInterval = null

    loadYouTubeIframeAPI().then((YT) => {
      if (cancelled || !YT?.Player || !ytContainerRef.current) return

      const st = latestStateRef.current
      const startSec = typeof st?.currentTime === 'number' ? Math.max(0, Math.floor(st.currentTime)) : 0

      if (!ytPlayerRef.current) {
        setYtEmbedError(null)
        ytLastVideoIdRef.current = ytVideoId
        ytExpectedTimeRef.current = startSec
        ytPlayerRef.current = new YT.Player(ytContainerRef.current, {
          videoId: ytVideoId,
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: st?.playing ? 1 : 0,
            controls: 1,
            rel: 0,
            playsinline: 1,
            start: startSec,
            origin: window.location.origin,
          },
          events: {
            onReady: (ev) => {
              if (cancelled) return
              lockRemoteSync(900)
              try {
                const liveSt = latestStateRef.current
                const readyStart =
                  typeof liveSt?.currentTime === 'number'
                    ? Math.max(0, liveSt.currentTime)
                    : startSec
                ev.target.setVolume(Math.round(localVol * 100))
                if (readyStart > 0) {
                  ytExpectedTimeRef.current = readyStart
                  ev.target.seekTo(readyStart, true)
                }
                if (liveSt?.playing) ev.target.playVideo()
                else ev.target.pauseVideo()
              } catch {}
            },
            onStateChange: (ev) => {
              if (cancelled || remoteSyncLockRef.current) return
              const state = ev.data
              const cur = Number((ev.target?.getCurrentTime?.() || 0).toFixed(1))
              ytExpectedTimeRef.current = cur
              if (state === YT.PlayerState.PLAYING) {
                socket?.emit('together-playback', {
                  room: roomCode,
                  action: 'play',
                  playing: true,
                  currentTime: cur,
                })
              } else if (state === YT.PlayerState.PAUSED) {
                socket?.emit('together-playback', {
                  room: roomCode,
                  action: 'pause',
                  playing: false,
                  currentTime: cur,
                })
              }
            },
            onError: (ev) => {
              if (cancelled) return
              const code = ev?.data
              setYtEmbedError(
                `YouTube restricted embedding for this video (code ${code}). You can open it directly on YouTube.`
              )
            },
          },
        })
      }

      // Detect direct user seek on YouTube progress bar
      driftInterval = setInterval(() => {
        const player = ytPlayerRef.current
        if (!player || remoteSyncLockRef.current || typeof player.getCurrentTime !== 'function') return
        const cur = player.getCurrentTime()
        const state = player.getPlayerState?.()
        if (Math.abs(cur - ytExpectedTimeRef.current) > 2.5) {
          ytExpectedTimeRef.current = cur
          socket?.emit('together-playback', {
            room: roomCode,
            action: 'seek',
            playing: state === 1,
            currentTime: Math.round(cur * 10) / 10,
          })
        } else if (state === 1) {
          ytExpectedTimeRef.current = cur
        }
      }, 1000)
    })

    return () => {
      cancelled = true
      if (driftInterval) clearInterval(driftInterval)
    }
  }, [isYouTube, ytVideoId, roomCode])

  // Apply remote YouTube video / play / pause / seek updates
  useEffect(() => {
    const player = ytPlayerRef.current
    if (!isYouTube || !player || typeof player.getPlayerState !== 'function') return

    lockRemoteSync(750)
    const targetTime =
      togetherState?.playing && typeof togetherState?.currentTime === 'number' && togetherState?.updatedAt
        ? Math.max(0, togetherState.currentTime + (Date.now() - togetherState.updatedAt) / 1000)
        : Math.max(0, togetherState?.currentTime || 0)

    try {
      if (ytVideoId && ytLastVideoIdRef.current !== ytVideoId) {
        setYtEmbedError(null)
        ytLastVideoIdRef.current = ytVideoId
        ytExpectedTimeRef.current = targetTime
        if (togetherState?.playing) {
          player.loadVideoById({ videoId: ytVideoId, startSeconds: targetTime })
        } else {
          player.cueVideoById({ videoId: ytVideoId, startSeconds: targetTime })
        }
        return
      }

      const cur = player.getCurrentTime?.() || 0
      if (Math.abs(cur - targetTime) > 1.8) {
        ytExpectedTimeRef.current = targetTime
        player.seekTo(targetTime, true)
      }
      const state = player.getPlayerState()
      if (togetherState?.playing && state !== 1 && state !== 3) {
        player.playVideo()
      } else if (!togetherState?.playing && state === 1) {
        player.pauseVideo()
      }
      player.setVolume?.(Math.round(localVol * 100))
    } catch {}
  }, [togetherState?.syncSeq, togetherState?.playing, togetherState?.currentTime, ytVideoId, isYouTube, localVol])

  // Fetch related YouTube videos when active video changes (if backend API key configured)
  useEffect(() => {
    if (!isYouTube || !ytVideoId || activeTab !== 'watch') return
    let active = true
    const q = togetherState?.title && togetherState.title !== 'YouTube Demo' ? togetherState.title : ytVideoId
    fetch(`${getBackendUrl()}/api/youtube/related?videoId=${encodeURIComponent(ytVideoId)}&q=${encodeURIComponent(q)}`)
      .then((r) => r.json())
      .then((data) => {
        if (active && data?.ok && Array.isArray(data.items)) {
          setYtRelated(data.items)
        }
      })
      .catch(() => {})
    return () => { active = false }
  }, [isYouTube, ytVideoId, activeTab, togetherState?.title])

  // Keyboard Spacebar shortcut support for Watch Together
  useEffect(() => {
    function onToggleSpace() {
      if (activeTab !== 'watch' || !embedUrl || togetherState?.mode === 'screen') return
      emitGlobalPlayback(togetherState?.playing ? 'pause' : 'play')
    }
    window.addEventListener('faceplay-watch-toggle-playback', onToggleSpace)
    return () => window.removeEventListener('faceplay-watch-toggle-playback', onToggleSpace)
  }, [activeTab, embedUrl, togetherState?.mode, togetherState?.playing])

  // Sync direct <video> / <audio> elements without feedback loops
  useEffect(() => {
    const el = isDirectVideo ? mediaVideoRef.current : isDirectAudio ? mediaAudioRef.current : null
    if (!el) return
    syncingRef.current = true
    el.volume = localVol
    if (typeof togetherState?.currentTime === 'number' && Math.abs((el.currentTime || 0) - togetherState.currentTime) > 0.6) {
      try { el.currentTime = togetherState.currentTime } catch {}
    }
    if (togetherState?.playing) el.play().catch(() => {})
    else el.pause()
    const t = setTimeout(() => { syncingRef.current = false }, 250)
    return () => clearTimeout(t)
  }, [togetherState?.playing, togetherState?.currentTime, isDirectVideo, isDirectAudio, localVol])

  // Attach LiveKit screen share video (local preview or remote participant stream)
  useEffect(() => {
    const v = screenVideoRef.current
    if (!v) return
    const src = isHost && localScreenStream ? localScreenStream : remoteScreenStream?.stream || null
    v.srcObject = src
    if (src) v.play().catch(() => {})
  }, [isHost, localScreenStream, remoteScreenStream])

  // Attach LiveKit screen share audio (remote only to prevent local echo)
  useEffect(() => {
    const a = screenAudioRef.current
    if (!a) return
    if (!isHost && remoteScreenAudioStream?.stream) {
      a.srcObject = remoteScreenAudioStream.stream
      a.volume = localVol
      a.play().catch(() => {})
    } else {
      a.srcObject = null
    }
  }, [isHost, remoteScreenAudioStream, localVol])

  const emitTab = (tab) => {
    if (isHost || togetherState?.approved) {
      socket?.emit('together-update', { room: roomCode, tab })
    } else {
      socket?.emit('together-request', { room: roomCode, tab })
    }
  }

  const loadYouTubeVideo = (videoId, title = 'YouTube Video', startSeconds = 0) => {
    const url = `https://www.youtube.com/watch?v=${videoId}`
    setUrlInput(url)
    setYtEmbedError(null)
    socket?.emit('together-playback', {
      room: roomCode,
      action: 'play',
      url,
      title,
      playing: true,
      currentTime: startSeconds,
    })
  }

  const handleYouTubeSearch = async (e) => {
    e?.preventDefault()
    const q = ytSearchQuery.trim()
    if (!q) return
    if (!isYouTube) {
      setYtSearchError('Start YouTube Demo first to activate YouTube search! 🎵')
      return
    }
    setYtSearching(true)
    setYtSearchError('')
    try {
      const r = await fetch(`${getBackendUrl()}/api/youtube/search?q=${encodeURIComponent(q)}`)
      const data = await r.json()
      if (!r.ok || !data?.ok) {
        setYtSearchError(data?.error || 'YouTube search is currently unavailable.')
        return
      }
      socket?.emit('together-search', {
        room: roomCode,
        query: q,
        items: data.items || [],
      })
    } catch {
      setYtSearchError('Could not reach backend YouTube search service.')
    } finally {
      setYtSearching(false)
    }
  }

  const handleLoadUrl = (e) => {
    e?.preventDefault()
    setUrlError('')
    const safe = toEmbedUrl(urlInput)
    if (safe === null) {
      setUrlError('Invalid or blocked URL. Only http:// and https:// URLs are allowed.')
      return
    }
    if (!isHost) {
      socket?.emit('together-request', { room: roomCode, tab: activeTab, url: safe })
      return
    }
    socket?.emit('together-update', {
      room: roomCode,
      tab: activeTab,
      mode: 'embed',
      url: safe,
      playing: true,
      currentTime: 0,
    })
  }

  const handleStartScreen = async () => {
    setScreenNotice('')
    if (!isHost) {
      socket?.emit('together-request', { room: roomCode, tab: activeTab })
      return
    }
    const res = await startScreenShare(() => {
      socket?.emit('together-stop', { room: roomCode })
    })
    if (!res.ok) {
      setScreenNotice(res.error || 'Screen sharing cancelled.')
      return
    }
    setScreenNotice(
      res.hasAudio
        ? 'Sharing screen video + tab/system audio.'
        : "Your screen is being shared without audio. To share audio too, enable 'Share tab audio' or 'Share system audio' in your browser's screen-sharing dialog, if available."
    )
    socket?.emit('together-update', {
      room: roomCode,
      tab: activeTab,
      mode: 'screen',
      playing: true,
    })
  }

  const handleStopSharing = async () => {
    await stopScreenShare()
    setScreenNotice('')
    socket?.emit('together-stop', { room: roomCode })
  }

  const emitGlobalPlayback = (action, delta = 0) => {
    let baseTime = togetherState?.currentTime || 0
    if (isYouTube && ytPlayerRef.current?.getCurrentTime) {
      baseTime = ytPlayerRef.current.getCurrentTime()
    } else {
      const el = isDirectVideo ? mediaVideoRef.current : isDirectAudio ? mediaAudioRef.current : null
      if (el) baseTime = el.currentTime
    }
    const nextTime = Math.max(0, Math.round((baseTime + delta) * 10) / 10)
    const nextPlaying = action === 'pause' ? false : action === 'play' ? true : Boolean(togetherState?.playing)
    socket?.emit('together-playback', {
      room: roomCode,
      action,
      playing: nextPlaying,
      currentTime: nextTime,
    })
  }

  const searchItems = togetherState?.searchState?.items || []
  const sidebarItems = searchItems.length > 0 ? searchItems : ytRelated

  return (
    <div className="together-workspace">
      {!hideTopBar && (
        <div className="ts-topbar">
          <div className="ts-tabs" role="tablist">
            {[
              { id: 'browse', label: 'Browse Together', icon: Globe },
              { id: 'watch', label: 'Watch Together', icon: Tv },
              { id: 'listen', label: 'Share Your Screen', icon: MonitorUp },
              { id: 'games', label: 'Games', icon: Gamepad2 },
            ].map((t) => {
              const Icon = t.icon
              return (
                <button
                  key={t.id}
                  type="button"
                  className={activeTab === t.id ? 'active' : ''}
                  onClick={() => emitTab(t.id)}
                >
                  <Icon size={15} /> {t.label}
                </button>
              )
            })}
          </div>
          <div className="ts-actions">
            {togetherState?.hostName && (
              <span className="ts-host-badge">
                <Shield size={13} /> Host: {togetherState.hostName}
              </span>
            )}
            {!isHost && togetherState?.active && (
              <button
                type="button"
                className="secondary"
                onClick={() => socket?.emit('together-request-stop', { room: roomCode })}
              >
                <Hand size={14} /> Request to Stop
              </button>
            )}
            {isHost && (
              <button type="button" className="secondary" onClick={handleStopSharing}>
                Stop Sharing
              </button>
            )}
            <button type="button" className="secondary" onClick={onToggleFullscreen} title="Toggle fullscreen">
              {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
            <button type="button" className="primary" onClick={onClose}>
              <ArrowLeft size={15} /> Return to Room
            </button>
          </div>
        </div>
      )}

      {stopReq && isHost && (
        <div className="ts-banner">
          <span>{stopReq.requesterName} requested to stop the current shared activity.</span>
          <div className="ts-banner-btns">
            <button type="button" className="primary" onClick={handleStopSharing}>Stop Sharing</button>
            <button type="button" className="secondary" onClick={() => socket?.emit('together-update', { room: roomCode })}>Keep Running</button>
          </div>
        </div>
      )}

      {controlReq && isHost && (
        <div className="ts-banner">
          <span>{controlReq.requesterName} is requesting playback control.</span>
          <div className="ts-banner-btns">
            <button type="button" className="primary" onClick={() => socket?.emit('together-grant-control', { room: roomCode, allow: true })}>Pass Control</button>
            <button type="button" className="secondary" onClick={() => socket?.emit('together-grant-control', { room: roomCode, allow: false })}>Keep Control</button>
          </div>
        </div>
      )}

      {togetherState?.lastNotice && (
        <div className="ts-notice" style={{ margin: '6px 12px 0' }}>
          <span>{togetherState.lastNotice}</span>
        </div>
      )}

      <div className="ts-body">
        {activeTab === 'games' ? (
          <MultiplayerGames
            socket={socket}
            roomCode={roomCode}
            myId={myId}
            gameState={gameState}
            gameError={gameError}
          />
        ) : (
          <div className="ts-media-wrap">
            {activeTab === 'watch' && (
              <form className="ts-url-bar yt-search-bar" onSubmit={handleYouTubeSearch}>
                <input
                  type="text"
                  value={ytSearchQuery}
                  onChange={(e) => setYtSearchQuery(e.target.value)}
                  placeholder="Search YouTube songs or videos…"
                />
                <button type="submit" className="primary" disabled={ytSearching}>
                  <Search size={14} /> {ytSearching ? 'Searching…' : 'Search YouTube'}
                </button>
              </form>
            )}

            {activeTab === 'browse' && (
              <form className="ts-url-bar" onSubmit={handleLoadUrl}>
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="Enter a website URL (https://…)"
                />
                <button type="submit" className="primary">
                  {isHost ? 'Open' : 'Request Host'}
                </button>
              </form>
            )}

            {activeTab === 'listen' && (
              <div className="ts-url-bar ts-screen-share-bar">
                <button type="button" className="primary" onClick={handleStartScreen}>
                  <MonitorUp size={15} /> {togetherState?.mode === 'screen' && isHost ? 'Change Shared Screen' : 'Start Screen Sharing'}
                </button>
                {togetherState?.mode === 'screen' && isHost && (
                  <button type="button" className="secondary" onClick={handleStopSharing}>
                    Stop Sharing
                  </button>
                )}
              </div>
            )}

            <div className="ts-presets">
              {activeTab !== 'listen' && (PRESET_URLS[activeTab] || []).map((p) => (
                <button
                  key={p.url}
                  type="button"
                  className="secondary"
                  onClick={() => {
                    if (p.videoId) {
                      loadYouTubeVideo(p.videoId, p.title || p.label, p.startSeconds || 0)
                      return
                    }
                    const resolvedUrl = p.url.startsWith('/') ? `${window.location.origin}${p.url}` : p.url
                    setUrlInput(resolvedUrl)
                    setAudioLoadError('')
                    if (isHost) {
                      socket?.emit('together-update', {
                        room: roomCode,
                        tab: activeTab,
                        mode: 'embed',
                        url: resolvedUrl,
                        playing: true,
                        currentTime: p.startSeconds || 0,
                        title: p.title || p.label,
                        artist: p.artist || '',
                      })
                    } else {
                      socket?.emit('together-playback', {
                        room: roomCode,
                        action: 'play',
                        url: resolvedUrl,
                        playing: true,
                        currentTime: p.startSeconds || 0,
                        title: p.title || p.label,
                        artist: p.artist || '',
                      })
                    }
                  }}
                >
                  {p.label}
                </button>
              ))}

              {embedUrl && togetherState?.mode !== 'screen' && activeTab === 'watch' && (
                <>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => emitGlobalPlayback(togetherState?.playing ? 'pause' : 'play')}
                  >
                    {togetherState?.playing ? <><Pause size={13} /> Pause All</> : <><Play size={13} /> Play All</>}
                  </button>
                  <button type="button" className="secondary" onClick={() => emitGlobalPlayback('seek', -10)} title="Seek back 10s">
                    <RotateCcw size={13} /> -10s
                  </button>
                  <button type="button" className="secondary" onClick={() => emitGlobalPlayback('seek', 10)} title="Seek forward 10s">
                    <FastForward size={13} /> +10s
                  </button>
                  {togetherState?.hostName && (
                    <span className="ts-host-badge">
                      🎵 Playing by {togetherState.hostName}
                    </span>
                  )}
                  {isYouTube && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => {
                        if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
                        else ytStageWrapRef.current?.requestFullscreen?.().catch(() => {})
                      }}
                      title="Toggle video fullscreen"
                    >
                      <Maximize2 size={13} /> Fullscreen
                    </button>
                  )}
                  {!isHost && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => socket?.emit('together-request-control', { room: roomCode })}
                    >
                      Request Control
                    </button>
                  )}
                </>
              )}

              <label className="ts-vol">
                <Volume2 size={14} />
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={localVol}
                  onChange={(e) => setLocalVol(Number(e.target.value))}
                />
              </label>
            </div>

            {ytSearchError && <div className="ts-notice error"><AlertCircle size={14} /> {ytSearchError}</div>}
            {urlError && <div className="ts-notice error"><AlertCircle size={14} /> {urlError}</div>}
            {screenNotice && <div className="ts-notice">{screenNotice}</div>}

            <div className={`ts-stage-frame ${activeTab === 'watch' && isYouTube && sidebarItems.length > 0 ? 'yt-layout-grid' : ''}`}>
              {togetherState?.mode === 'screen' ? (
                (isHost && localScreenStream) || remoteScreenStream ? (
                  <>
                    <video
                      key={remoteScreenStream?.id || 'local-screen'}
                      ref={screenVideoRef}
                      className="ts-screen-video"
                      autoPlay
                      playsInline
                      muted
                      onLoadedMetadata={() => screenVideoRef.current?.play().catch(() => {})}
                    />
                    <audio ref={screenAudioRef} autoPlay playsInline />
                  </>
                ) : (
                  <div className="ts-empty">
                    <MonitorUp size={28} />
                    <p>Waiting for screen share stream…</p>
                  </div>
                )
              ) : isYouTube ? (
                <>
                  <div className="yt-player-column" ref={ytStageWrapRef}>
                    {ytEmbedError ? (
                      <div className="ts-empty">
                        <AlertCircle size={28} />
                        <p>{ytEmbedError}</p>
                        <a
                          href={`https://www.youtube.com/watch?v=${ytVideoId}`}
                          target="_blank"
                          rel="noreferrer"
                          className="primary yt-external-link"
                        >
                          <ExternalLink size={14} /> Open on YouTube
                        </a>
                      </div>
                    ) : (
                      <div className="yt-iframe-box">
                        <div ref={ytContainerRef} />
                      </div>
                    )}
                  </div>
                  {sidebarItems.length > 0 && (
                    <aside className="yt-related-sidebar">
                      <div className="yt-related-title">
                        {searchItems.length > 0
                          ? `Search: "${togetherState?.searchState?.query}"`
                          : 'Related Videos'}
                      </div>
                      <div className="yt-related-list">
                        {sidebarItems.map((item) => (
                          <button
                            key={item.videoId}
                            type="button"
                            className={`yt-related-card ${ytVideoId === item.videoId ? 'active' : ''}`}
                            onClick={() => loadYouTubeVideo(item.videoId, item.title, 0)}
                          >
                            {item.thumbnail && <img src={item.thumbnail} alt="" className="yt-related-thumb" />}
                            <div className="yt-related-meta">
                              <strong>{item.title}</strong>
                              <span>{item.channelTitle}</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </aside>
                  )}
                </>
              ) : embedUrl ? (
                isDirectVideo ? (
                  <video
                    ref={mediaVideoRef}
                    src={embedUrl}
                    controls
                    playsInline
                    className="ts-screen-video"
                    onPlay={() => { if (!syncingRef.current && !togetherState?.playing) emitGlobalPlayback('play') }}
                    onPause={() => { if (!syncingRef.current && togetherState?.playing) emitGlobalPlayback('pause') }}
                  />
                ) : isDirectAudio ? (
                  <div className="ts-audio-card">
                    <Music size={34} />
                    <strong>{togetherState?.title || 'Shared Audio Player'}</strong>
                    {togetherState?.artist && <span>{togetherState.artist}</span>}
                    <small>Started by {togetherState?.hostName || 'Participant'}</small>
                    <audio
                      ref={mediaAudioRef}
                      src={embedUrl}
                      controls
                      style={{ width: '100%', maxWidth: 420 }}
                      onLoadedMetadata={(e) => {
                        const target = togetherState?.currentTime
                        if (typeof target === 'number' && target > 0 && Math.abs((e.currentTarget.currentTime || 0) - target) > 0.5) {
                          try { e.currentTarget.currentTime = target } catch {}
                        }
                        if (togetherState?.playing) e.currentTarget.play().catch(() => {})
                      }}
                      onPlay={() => { if (!syncingRef.current && !togetherState?.playing) emitGlobalPlayback('play') }}
                      onPause={() => { if (!syncingRef.current && togetherState?.playing) emitGlobalPlayback('pause') }}
                      onError={() => {
                        if (embedUrl.includes('/assets/rush-e.mp3')) {
                          setAudioLoadError('RUSH E MP3 not found at client/public/assets/rush-e.mp3. Please add rush-e.mp3 to play this track.')
                        } else {
                          setAudioLoadError('Failed to load audio stream.')
                        }
                      }}
                    />
                    {audioLoadError && <div className="ts-notice error"><AlertCircle size={14} /> {audioLoadError}</div>}
                  </div>
                ) : (
                  <>
                    <iframe
                      ref={iframeRef}
                      src={embedUrl}
                      title="Together Space Shared Browser"
                      className="ts-iframe"
                      sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-presentation"
                      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                      allowFullScreen
                    />
                    <div className="ts-embed-hint">
                      Some sites block embedding via X-Frame-Options/CSP. If blank, click <b>Share Browser Screen</b> above.
                    </div>
                  </>
                )
              ) : (
                <div className="ts-empty">
                  {activeTab === 'listen' ? <MonitorUp size={30} /> : activeTab === 'watch' ? <Tv size={30} /> : <Globe size={30} />}
                  <p>
                    {activeTab === 'listen'
                      ? 'Click Start Screen Sharing above to share your screen, window, or browser tab with everyone.'
                      : activeTab === 'watch'
                        ? 'Click YouTube Demo or search YouTube above to watch together!'
                        : 'Enter a website URL above to browse together!'}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
