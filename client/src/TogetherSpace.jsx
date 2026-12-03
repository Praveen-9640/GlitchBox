import React, { useEffect, useRef, useState } from 'react'
import {
  Globe, Tv, Music, Gamepad2, MonitorUp, Play, Pause, Volume2,
  Shield, Hand, Maximize2, Minimize2, ArrowLeft, Check, X, AlertCircle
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
    { label: 'YouTube Demo', url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ' },
  ],
  listen: [
    { label: 'Lofi Stream', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3' },
  ],
}

export default function TogetherSpace({
  socket,
  roomCode,
  myId,
  isOwner,
  togetherState,
  gameState,
  localScreenStream,
  remoteScreenStream,
  remoteScreenAudioStream,
  startScreenShare,
  stopScreenShare,
  onClose,
}) {
  const [urlInput, setUrlInput] = useState(togetherState?.url || '')
  const [urlError, setUrlError] = useState('')
  const [screenNotice, setScreenNotice] = useState('')
  const [fullscreen, setFullscreen] = useState(false)
  const [localVol, setLocalVol] = useState(togetherState?.volume ?? 1)
  const iframeRef = useRef(null)
  const screenVideoRef = useRef(null)
  const screenAudioRef = useRef(null)
  const mediaAudioRef = useRef(null)
  const containerRef = useRef(null)

  const activeTab = togetherState?.tab || 'browse'
  const isHost = Boolean(togetherState?.hostId && togetherState.hostId === myId)
  const canControl = isOwner || isHost
  const pendingReq = togetherState?.pendingRequest
  const stopReq = togetherState?.stopRequest
  const embedUrl = toEmbedUrl(togetherState?.url || '')
  const isDirectAudio = Boolean(embedUrl && /\.(mp3|wav|ogg|m4a)(\?|$)/i.test(embedUrl))

  useEffect(() => {
    if (togetherState?.url !== undefined) setUrlInput(togetherState.url)
  }, [togetherState?.url])

  // Sync YouTube iframe play/pause/volume via postMessage
  useEffect(() => {
    const frame = iframeRef.current
    if (!frame || !embedUrl || !embedUrl.includes('youtube.com/embed/')) return
    const cmd = togetherState?.playing ? 'playVideo' : 'pauseVideo'
    try {
      frame.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: cmd, args: [] }), '*')
      frame.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func: 'setVolume', args: [Math.round(localVol * 100)] }),
        '*'
      )
    } catch {}
  }, [togetherState?.playing, embedUrl, localVol])

  // Sync direct audio element
  useEffect(() => {
    const audio = mediaAudioRef.current
    if (!audio || !isDirectAudio) return
    audio.volume = localVol
    if (togetherState?.playing) audio.play().catch(() => {})
    else audio.pause()
  }, [togetherState?.playing, isDirectAudio, localVol])

  // Attach LiveKit screen share video (local or remote)
  useEffect(() => {
    const v = screenVideoRef.current
    if (!v) return
    const src = isHost && localScreenStream ? localScreenStream : remoteScreenStream?.stream || null
    v.srcObject = src
    if (src) v.play().catch(() => {})
  }, [isHost, localScreenStream, remoteScreenStream])

  // Attach LiveKit screen share audio (remote only to avoid local echo)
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
    if (canControl) {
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
    if (!canControl) {
      socket?.emit('together-request', { room: roomCode, tab: activeTab, url: safe })
      return
    }
    socket?.emit('together-update', {
      room: roomCode,
      tab: activeTab,
      mode: 'embed',
      url: safe,
      playing: true,
    })
  }

  const handleStartScreen = async () => {
    setScreenNotice('')
    if (!canControl) {
      socket?.emit('together-request', { room: roomCode, tab: activeTab })
      return
    }
    const res = await startScreenShare()
    if (!res.ok) {
      setScreenNotice(res.error || 'Screen sharing cancelled.')
      return
    }
    setScreenNotice(
      res.hasAudio
        ? 'Sharing browser tab video + audio.'
        : 'Sharing screen video only (tab/system audio was not shared or is unsupported).'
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
    socket?.emit('together-stop', { room: roomCode, close: false })
  }

  const toggleFullscreen = () => {
    if (!document.fullscreenElement && containerRef.current) {
      containerRef.current.requestFullscreen?.().then(() => setFullscreen(true)).catch(() => {})
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.().then(() => setFullscreen(false)).catch(() => {})
    }
  }

  return (
    <div className="together-workspace" ref={containerRef}>
      {/* Top Together Space Bar */}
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
          {isOwner && !isHost && (
            <button type="button" className="secondary" onClick={() => socket?.emit('together-takeover', { room: roomCode })}>
              Take Control
            </button>
          )}
          {!canControl && togetherState?.active && (
            <button type="button" className="secondary" onClick={() => socket?.emit('together-request-stop', { room: roomCode })}>
              <Hand size={13} /> Request to Stop
            </button>
          )}
          {canControl && (
            <button type="button" className="secondary" onClick={handleStopSharing}>
              Stop Sharing
            </button>
          )}
          <button type="button" className="secondary" onClick={toggleFullscreen} title="Toggle fullscreen">
            {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
          <button type="button" className="secondary" onClick={onClose}>
            <ArrowLeft size={14} /> Return to Room
          </button>
        </div>
      </div>

      {/* Approval / Stop Request Banners */}
      {isOwner && pendingReq && (
        <div className="ts-banner">
          <span><b>{pendingReq.requesterName}</b> wants to start <b>{pendingReq.tab}</b> in Together Space.</span>
          <div className="ts-banner-btns">
            <button type="button" className="primary" onClick={() => socket?.emit('together-approve', { room: roomCode, requesterId: pendingReq.requesterId, allow: true })}>
              <Check size={14} /> Allow
            </button>
            <button type="button" className="secondary" onClick={() => socket?.emit('together-approve', { room: roomCode, requesterId: pendingReq.requesterId, allow: false })}>
              <X size={14} /> Deny
            </button>
          </div>
        </div>
      )}

      {(isHost || isOwner) && stopReq && (
        <div className="ts-banner">
          <span><b>{stopReq.requesterName}</b> requested to stop sharing.</span>
          <button type="button" className="secondary" onClick={handleStopSharing}>Stop Now</button>
        </div>
      )}

      {/* Main 75% Activity Area */}
      <div className="ts-body">
        {activeTab === 'games' ? (
          <MultiplayerGames
            socket={socket}
            roomCode={roomCode}
            myId={myId}
            isOwner={isOwner}
            gameState={gameState}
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
                    ? 'Paste a YouTube or video URL…'
                    : activeTab === 'listen'
                    ? 'Paste an audio stream (.mp3) or YouTube music URL…'
                    : 'Enter a website URL (https://…) or share a browser tab'
                }
              />
              <button type="submit" className="primary">
                {canControl ? 'Open' : 'Request Host'}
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
                    if (canControl) {
                      socket?.emit('together-update', { room: roomCode, tab: activeTab, mode: 'embed', url: p.url, playing: true })
                    }
                  }}
                >
                  {p.label}
                </button>
              ))}
              {canControl && embedUrl && togetherState?.mode !== 'screen' && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => socket?.emit('together-update', { room: roomCode, playing: !togetherState?.playing })}
                >
                  {togetherState?.playing ? <><Pause size={13} /> Pause</> : <><Play size={13} /> Play</>}
                </button>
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

            <div className="ts-stage-frame">
              {togetherState?.mode === 'screen' ? (
                (isHost && localScreenStream) || remoteScreenStream ? (
                  <>
                    <video ref={screenVideoRef} className="ts-screen-video" autoPlay playsInline muted />
                    <audio ref={screenAudioRef} autoPlay playsInline />
                  </>
                ) : (
                  <div className="ts-empty">
                    <MonitorUp size={28} />
                    <p>Waiting for screen share stream…</p>
                  </div>
                )
              ) : embedUrl ? (
                isDirectAudio ? (
                  <div className="ts-audio-card">
                    <Music size={34} />
                    <strong>Shared Audio Player</strong>
                    <span>{embedUrl}</span>
                    <audio ref={mediaAudioRef} src={embedUrl} controls style={{ width: '100%', maxWidth: 420 }} />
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
                  <p>Enter a URL above to browse/watch together, or click <b>Share Browser Screen</b> for any website.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
