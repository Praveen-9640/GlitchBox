import React, { useEffect, useRef, useState } from 'react'
import {
  Globe, Tv, Music, Gamepad2, MonitorUp, Play, Pause, Volume2,
  Shield, Hand, Maximize2, Minimize2, ArrowLeft, RotateCcw, FastForward, AlertCircle
} from 'lucide-react'
import MultiplayerGames from './MultiplayerGames.jsx'

function toEmbedUrl(raw) {
  if (!raw || typeof raw !== 'string') return ''
  const trimmed = raw.trim()
  if (!trimmed || /^(javascript|data|vbscript|file|blob):/i.test(trimmed)) return null
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    const u = new URL(withProto)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    const host = u.hostname.toLowerCase()
    if (host.includes('youtube.com')) {
      const v = u.searchParams.get('v')
      if (v) return `https://www.youtube.com/embed/${v}?enablejsapi=1&rel=0`
      if (u.pathname.startsWith('/shorts/')) {
        const id = u.pathname.split('/')[2]
        if (id) return `https://www.youtube.com/embed/${id}?enablejsapi=1&rel=0`
      }
    }
    if (host === 'youtu.be') {
      const id = u.pathname.slice(1)
      if (id) return `https://www.youtube.com/embed/${id}?enablejsapi=1&rel=0`
    }
    return u.toString()
  } catch {
    return null
  }
}

const PRESET_URLS = {
  browse: [
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Main_Page' },
    { label: 'Archive.org', url: 'https://archive.org' },
  ],
  watch: [
    { label: 'Big Buck Bunny (MP4)', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4', title: 'Big Buck Bunny' },
    { label: 'YouTube Demo', url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', title: 'YouTube Demo' },
  ],
  listen: [
    { label: 'SoundHelix Track 1', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3', title: 'SoundHelix Song 1', artist: 'SoundHelix' },
    { label: 'SoundHelix Track 2', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3', title: 'SoundHelix Song 2', artist: 'SoundHelix' },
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
  const iframeRef = useRef(null)
  const screenVideoRef = useRef(null)
  const screenAudioRef = useRef(null)
  const mediaVideoRef = useRef(null)
  const mediaAudioRef = useRef(null)
  const syncingRef = useRef(false)

  const activeTab = togetherState?.tab || 'browse'
  const isHost = Boolean(togetherState?.hostId && togetherState.hostId === myId)
  const stopReq = togetherState?.stopRequest
  const embedUrl = toEmbedUrl(togetherState?.url || '')
  const isDirectAudio = Boolean(embedUrl && /\.(mp3|wav|ogg|m4a)(\?|$)/i.test(embedUrl))
  const isDirectVideo = Boolean(embedUrl && /\.(mp4|webm|ogv)(\?|$)/i.test(embedUrl))
  const isYouTube = Boolean(embedUrl && embedUrl.includes('youtube.com/embed/'))

  useEffect(() => {
    if (togetherState?.url !== undefined) setUrlInput(togetherState.url)
  }, [togetherState?.url])

  // Sync YouTube iframe play/pause/seek/volume
  useEffect(() => {
    const frame = iframeRef.current
    if (!frame || !isYouTube) return
    const cmd = togetherState?.playing ? 'playVideo' : 'pauseVideo'
    try {
      frame.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: cmd, args: [] }), '*')
      if (typeof togetherState?.currentTime === 'number' && togetherState.currentTime > 0) {
        frame.contentWindow?.postMessage(
          JSON.stringify({ event: 'command', func: 'seekTo', args: [togetherState.currentTime, true] }),
          '*'
        )
      }
      frame.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func: 'setVolume', args: [Math.round(localVol * 100)] }),
        '*'
      )
    } catch {}
  }, [togetherState?.playing, togetherState?.currentTime, isYouTube, localVol])

  // Sync direct <video> / <audio> elements without feedback loops
  useEffect(() => {
    const el = isDirectVideo ? mediaVideoRef.current : isDirectAudio ? mediaAudioRef.current : null
    if (!el) return
    syncingRef.current = true
    el.volume = localVol
    if (typeof togetherState?.currentTime === 'number' && Math.abs((el.currentTime || 0) - togetherState.currentTime) > 1.5) {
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
    if (isHost) {
      socket?.emit('together-update', { room: roomCode, tab })
    } else {
      socket?.emit('together-request', { room: roomCode, tab })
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
        : 'Sharing screen video only (audio was not granted or is unsupported).'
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
    const el = isDirectVideo ? mediaVideoRef.current : isDirectAudio ? mediaAudioRef.current : null
    const baseTime = el ? el.currentTime : (togetherState?.currentTime || 0)
    const nextTime = Math.max(0, Math.round((baseTime + delta) * 10) / 10)
    const nextPlaying = action === 'pause' ? false : action === 'play' ? true : Boolean(togetherState?.playing)
    socket?.emit('together-playback', {
      room: roomCode,
      action,
      playing: nextPlaying,
      currentTime: nextTime,
    })
  }

  return (
    <div className="together-workspace">
      {!hideTopBar && (
        <div className="ts-topbar">
          <div className="ts-tabs" role="tablist">
            {[
              { id: 'browse', label: 'Browse Together', icon: Globe },
              { id: 'watch', label: 'Watch Together', icon: Tv },
              { id: 'listen', label: 'Listen Together', icon: Music },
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
                  <Icon size={14} /> {t.label}
                </button>
              )
            })}
          </div>

          <div className="ts-actions">
            {togetherState?.hostName && (
              <span className="ts-host-badge">
                <Shield size={12} /> Host: {togetherState.hostName}
              </span>
            )}
            {!isHost && togetherState?.active && (
              <button type="button" className="secondary" onClick={() => socket?.emit('together-request-stop', { room: roomCode })}>
                <Hand size={13} /> Request to Stop
              </button>
            )}
            {isHost && (
              <button type="button" className="secondary" onClick={handleStopSharing}>
                Stop Sharing
              </button>
            )}
            <button type="button" className="secondary" onClick={onToggleFullscreen} title="Toggle fullscreen">
              {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
            <button type="button" className="primary ts-return-btn" onClick={onClose}>
              <ArrowLeft size={14} /> Return to Room
            </button>
          </div>
        </div>
      )}

      {togetherState?.lastNotice && (
        <div className="ts-notice">{togetherState.lastNotice}</div>
      )}

      {isHost && stopReq && (
        <div className="ts-banner">
          <span><b>{stopReq.requesterName}</b> requested to stop sharing.</span>
          <button type="button" className="secondary" onClick={handleStopSharing}>Stop Now</button>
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
            <form className="ts-url-bar" onSubmit={handleLoadUrl}>
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder={
                  activeTab === 'watch'
                    ? 'Paste a YouTube or MP4 video URL…'
                    : activeTab === 'listen'
                    ? 'Paste an MP3/audio stream or YouTube music URL…'
                    : 'Enter a website URL (https://…) or share a browser tab'
                }
              />
              <button type="submit" className="primary">
                {isHost ? 'Open' : 'Request Host'}
              </button>
              <button type="button" className="secondary" onClick={handleStartScreen}>
                <MonitorUp size={15} /> Share Browser Screen
              </button>
            </form>

            <div className="ts-presets">
              {(PRESET_URLS[activeTab] || []).map((p) => (
                <button
                  key={p.url}
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setUrlInput(p.url)
                    if (isHost) {
                      socket?.emit('together-update', {
                        room: roomCode,
                        tab: activeTab,
                        mode: 'embed',
                        url: p.url,
                        playing: true,
                        currentTime: 0,
                        title: p.title || p.label,
                        artist: p.artist || '',
                      })
                    }
                  }}
                >
                  {p.label}
                </button>
              ))}

              {/* Global Watch/Listen Playback Controls (any participant can Pause/Play/Seek!) */}
              {embedUrl && togetherState?.mode !== 'screen' && (activeTab === 'watch' || activeTab === 'listen') && (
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
                  <span className="ts-host-badge">
                    {togetherState?.playing ? 'Playing' : 'Paused'}
                  </span>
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

            {urlError && <div className="ts-notice error"><AlertCircle size={14} /> {urlError}</div>}
            {screenNotice && <div className="ts-notice">{screenNotice}</div>}
            {activeTab === 'watch' && (
              <div className="ts-watch-tip">
                💡 Want everyone to watch together? Use the playback controls provided instead of tapping directly on the video. Play and Pause actions will stay synchronized for everyone!
              </div>
            )}

            <div className="ts-stage-frame">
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
                      onPlay={() => { if (!syncingRef.current && !togetherState?.playing) emitGlobalPlayback('play') }}
                      onPause={() => { if (!syncingRef.current && togetherState?.playing) emitGlobalPlayback('pause') }}
                    />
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
                  <Globe size={30} />
                  <p>Enter a URL above to browse/watch/listen together, or click <b>Share Browser Screen</b> for any website.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
