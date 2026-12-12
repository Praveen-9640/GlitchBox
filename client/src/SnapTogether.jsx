import { useEffect, useMemo, useRef, useState } from 'react'
import { Camera, Download, Edit3, RotateCcw, RotateCw, Sparkles, Timer, X } from 'lucide-react'

const TEMPLATE_CATEGORIES = ['All', 'Classic Strips', 'Studio', 'Filter Booths', 'Special Formats']

const TEMPLATES = [
  {
    id: 'classic-4-strip',
    name: 'Classic 4-Photo Strip',
    category: 'Classic Strips',
    badge: 'CLASSIC',
    slots: 4,
    cols: 1,
    aspect: '2 × 6 in',
    bg: '#ffffff',
    accent: '#18181b',
  },
  {
    id: 'two-person-strip',
    name: 'Two-Person Photo Strip',
    category: 'Classic Strips',
    badge: 'DUO',
    slots: 2,
    cols: 2,
    aspect: '4 × 3 in',
    bg: '#fdf2f8',
    accent: '#be185d',
  },
  {
    id: 'four-photo-grid',
    name: 'Four-Photo Grid',
    category: 'Studio',
    badge: 'NEW LAYOUT',
    slots: 4,
    cols: 2,
    aspect: '6 × 4 in',
    bg: '#fff1f2',
    accent: '#db2777',
  },
  {
    id: 'studio-portrait',
    name: 'Studio Portrait',
    category: 'Studio',
    badge: 'STUDIO',
    slots: 1,
    cols: 1,
    aspect: '4 × 5 in',
    bg: '#18181b',
    accent: '#f5c451',
  },
  {
    id: 'vintage-strip',
    name: 'Vintage Photo Strip',
    category: 'Filter Booths',
    badge: 'RETRO',
    slots: 3,
    cols: 1,
    aspect: '6 × 2 in',
    bg: '#fef3c7',
    accent: '#92400e',
    defaultFilter: 'vintage',
  },
  {
    id: 'multi-collage',
    name: 'Multi-Person Collage',
    category: 'Filter Booths',
    badge: 'GROUP',
    slots: 4,
    cols: 2,
    aspect: '6 × 4 in',
    bg: '#ede9fe',
    accent: '#6d28d9',
  },
  {
    id: 'special-polaroid',
    name: 'Special Polaroid Frame',
    category: 'Special Formats',
    badge: 'SPECIAL',
    slots: 2,
    cols: 1,
    aspect: '4 × 5 in',
    bg: '#f8fafc',
    accent: '#0f172a',
  },
]

const FILTERS = [
  { id: 'natural', label: 'Natural', css: 'none' },
  { id: 'vintage', label: 'Vintage', css: 'sepia(0.45) contrast(1.08) brightness(0.96)' },
  { id: 'retro', label: 'Retro', css: 'sepia(0.3) saturate(1.45) hue-rotate(-10deg) contrast(1.1)' },
  { id: 'warm', label: 'Warm', css: 'sepia(0.22) saturate(1.25) brightness(1.04)' },
  { id: 'cool', label: 'Cool', css: 'saturate(0.9) hue-rotate(14deg) brightness(1.03) contrast(1.05)' },
  { id: 'bw', label: 'Black & White', css: 'grayscale(1) contrast(1.15)' },
  { id: 'soft-glow', label: 'Soft Glow', css: 'brightness(1.12) contrast(0.95) saturate(1.12)' },
  { id: 'cinematic', label: 'Cinematic', css: 'contrast(1.22) saturate(0.88) brightness(0.95)' },
]

const FRAMES = [
  { id: 'white', label: 'Clean White', bg: '#ffffff', text: '#18181b', border: '#e4e4e7' },
  { id: 'black', label: 'Classic Black', bg: '#111115', text: '#f4f4f5', border: '#3f3f46' },
  { id: 'pink', label: 'Pastel Pink', bg: '#fce7f3', text: '#831843', border: '#f9a8d4' },
  { id: 'gold', label: 'Gold Luxe', bg: '#1e1320', text: '#f5c451', border: '#f5c451' },
  { id: 'retro', label: 'Retro Film', bg: '#fef3c7', text: '#78350f', border: '#d97706' },
  { id: 'starry', label: 'Starry Night', bg: '#0f172a', text: '#e0e7ff', border: '#6366f1' },
]

const STICKER_GROUPS = [
  { group: 'Hearts', items: ['❤️', '💖', '💕', '🫶'] },
  { group: 'Stars', items: ['⭐', '✨', '🌟', '💫'] },
  { group: 'Sunglasses', items: ['🕶️', '😎', '🤓'] },
  { group: 'Funny', items: ['😜', '🥳', '🤩', '😂'] },
  { group: 'Celebrate', items: ['🎉', '🥂', '🎊', '🎈'] },
  { group: 'Cute', items: ['🌸', '🦋', '🐾', '👑'] },
]

function RemoteStreamVideo({ stream, muted = true, className = '' }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (stream) {
      if (el.srcObject !== stream) el.srcObject = stream
      el.play?.().catch(() => {})
    } else {
      el.srcObject = null
    }
  }, [stream])
  return <video ref={ref} autoPlay playsInline muted={muted} className={className} />
}

function drawCoverImage(ctx, source, dx, dy, dw, dh, mirror = false) {
  const sw = source.videoWidth || source.naturalWidth || source.width || 640
  const sh = source.videoHeight || source.naturalHeight || source.height || 480
  if (!sw || !sh) return
  const scale = Math.max(dw / sw, dh / sh)
  const cw = dw / scale
  const ch = dh / scale
  const sx = (sw - cw) / 2
  const sy = (sh - ch) / 2
  ctx.save()
  if (mirror) {
    ctx.translate(dx + dw, dy)
    ctx.scale(-1, 1)
    ctx.drawImage(source, sx, sy, cw, ch, 0, 0, dw, dh)
  } else {
    ctx.drawImage(source, sx, sy, cw, ch, dx, dy, dw, dh)
  }
  ctx.restore()
}

export default function SnapTogether({
  open,
  roomCode,
  myName,
  participants,
  remoteStreams,
  localVideoRef,
  localStream,
  displayMode,
  snapState,
  onEmit,
  onClose,
}) {
  const [category, setCategory] = useState('All')
  const [countdown, setCountdown] = useState(null)
  const [capturedImage, setCapturedImage] = useState(null)
  const [editing, setEditing] = useState(false)
  const [flashActive, setFlashActive] = useState(false)

  // Editor state
  const [filterId, setFilterId] = useState('natural')
  const [frameId, setFrameId] = useState('white')
  const [caption, setCaption] = useState('FacePlay • SnapTogether')
  const [brightness, setBrightness] = useState(100)
  const [contrast, setContrast] = useState(100)
  const [cropZoom, setCropZoom] = useState(100)
  const [offsetX, setOffsetX] = useState(0)
  const [offsetY, setOffsetY] = useState(0)
  const [rotation, setRotation] = useState(0)
  const [stickers, setStickers] = useState([])
  const [editedDataUrl, setEditedDataUrl] = useState(null)

  const previewTileRefs = useRef({})
  const localPreviewVideoRef = useRef(null)
  const editorCanvasRef = useRef(null)

  const activeTemplate = useMemo(
    () => TEMPLATES.find((t) => t.id === (snapState?.templateId || 'classic-4-strip')) || TEMPLATES[0],
    [snapState?.templateId]
  )

  const visibleTemplates = useMemo(
    () => (category === 'All' ? TEMPLATES : TEMPLATES.filter((t) => t.category === category)),
    [category]
  )

  useEffect(() => {
    const el = localPreviewVideoRef.current
    if (!el) return
    const stream = localStream || localVideoRef?.current?.srcObject || null
    if (stream && el.srcObject !== stream) {
      el.srcObject = stream
      el.play?.().catch(() => {})
    }
  }, [localStream, localVideoRef, open, displayMode])

  // Listen for synchronized capture & retake events from server via custom window events
  useEffect(() => {
    if (!open) return
    function onCaptureTrigger(e) {
      const { captureAt, timerSec } = e.detail || {}
      const targetAt = captureAt || Date.now() + (timerSec || 0) * 1000
      setCapturedImage(null)
      setEditing(false)
      const tick = () => {
        const remMs = targetAt - Date.now()
        if (remMs <= 60) {
          setCountdown(null)
          performLocalCompositeCapture()
          return
        }
        setCountdown(Math.ceil(remMs / 1000))
        requestAnimationFrame(() => setTimeout(tick, 120))
      }
      tick()
    }
    function onRetakeTrigger() {
      setCapturedImage(null)
      setEditedDataUrl(null)
      setEditing(false)
      setCountdown(null)
    }
    window.addEventListener('faceplay-snap-capture', onCaptureTrigger)
    window.addEventListener('faceplay-snap-retake', onRetakeTrigger)
    return () => {
      window.removeEventListener('faceplay-snap-capture', onCaptureTrigger)
      window.removeEventListener('faceplay-snap-retake', onRetakeTrigger)
    }
  }, [open, activeTemplate, participants, remoteStreams, myName])

  function performLocalCompositeCapture() {
    setFlashActive(true)
    setTimeout(() => setFlashActive(false), 260)

    const tpl = activeTemplate
    const people = participants?.length ? participants : [{ id: 'local', name: myName || 'You', isMe: true }]
    const count = Math.min(4, Math.max(1, people.length))

    const canvas = document.createElement('canvas')
    const isStrip = tpl.cols === 1 && tpl.slots >= 3
    canvas.width = isStrip ? 720 : 1200
    canvas.height = isStrip ? 1480 : 900
    const ctx = canvas.getContext('2d')

    ctx.fillStyle = tpl.bg || '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    const pad = 28
    const headerH = 54
    const footerH = 68
    const innerW = canvas.width - pad * 2
    const innerH = canvas.height - pad * 2 - headerH - footerH

    // Header text
    ctx.fillStyle = tpl.accent || '#18181b'
    ctx.font = '700 24px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(`FACEPLAY • ${tpl.name.toUpperCase()}`, canvas.width / 2, pad + 32)

    const slotRows = Math.ceil(tpl.slots / tpl.cols)
    const gap = 16
    const slotW = (innerW - gap * (tpl.cols - 1)) / tpl.cols
    const slotH = (innerH - gap * (slotRows - 1)) / slotRows

    for (let s = 0; s < tpl.slots; s++) {
      const col = s % tpl.cols
      const row = Math.floor(s / tpl.cols)
      const sx = pad + col * (slotW + gap)
      const sy = pad + headerH + row * (slotH + gap)

      ctx.fillStyle = '#18141c'
      ctx.fillRect(sx, sy, slotW, slotH)

      const subCols = count <= 2 ? count : 2
      const subRows = Math.ceil(count / subCols)
      const subW = slotW / subCols
      const subH = slotH / subRows

      people.slice(0, 4).forEach((p, idx) => {
        const sc = idx % subCols
        const sr = Math.floor(idx / subCols)
        const px = sx + sc * subW
        const py = sy + sr * subH
        const tileEl = previewTileRefs.current[p.id || p.name]
        const videoEl = tileEl?.querySelector?.('video')
        const canvasEl = tileEl?.querySelector?.('canvas')

        if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
          drawCoverImage(ctx, videoEl, px, py, subW, subH, !!p.isMe)
        } else if (canvasEl && canvasEl.width > 0) {
          drawCoverImage(ctx, canvasEl, px, py, subW, subH, false)
        } else {
          ctx.fillStyle = '#251a2b'
          ctx.fillRect(px, py, subW, subH)
          ctx.fillStyle = '#f5c451'
          ctx.font = '700 32px system-ui, sans-serif'
          ctx.textAlign = 'center'
          ctx.fillText((p.name || 'G').slice(0, 1).toUpperCase(), px + subW / 2, py + subH / 2 + 10)
        }

        // Participant name tag
        ctx.fillStyle = 'rgba(0,0,0,0.58)'
        ctx.fillRect(px + 8, py + subH - 28, Math.min(subW - 16, 130), 22)
        ctx.fillStyle = '#ffffff'
        ctx.font = '600 12px system-ui, sans-serif'
        ctx.textAlign = 'left'
        ctx.fillText((p.name || 'Guest').slice(0, 14), px + 14, py + subH - 13)
      })
    }

    // Footer caption
    ctx.fillStyle = tpl.accent || '#18181b'
    ctx.font = '600 18px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(`Captured with SnapTogether • ${new Date().toLocaleDateString()}`, canvas.width / 2, canvas.height - 26)

    const url = canvas.toDataURL('image/png')
    setCapturedImage(url)
    setEditedDataUrl(url)
    setFilterId(tpl.defaultFilter || 'natural')
  }

  // Re-render edited canvas whenever editor controls change
  useEffect(() => {
    if (!capturedImage || !editorCanvasRef.current) return
    const img = new Image()
    img.onload = () => {
      const canvas = editorCanvasRef.current
      if (!canvas) return
      const frame = FRAMES.find((f) => f.id === frameId) || FRAMES[0]
      const filterObj = FILTERS.find((f) => f.id === filterId) || FILTERS[0]
      const pad = 28
      const footer = 52
      canvas.width = img.width + pad * 2
      canvas.height = img.height + pad * 2 + footer
      const ctx = canvas.getContext('2d')

      ctx.fillStyle = frame.bg
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.strokeStyle = frame.border
      ctx.lineWidth = 6
      ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6)

      ctx.save()
      ctx.beginPath()
      ctx.rect(pad, pad, img.width, img.height)
      ctx.clip()

      const filterParts = []
      if (filterObj.css !== 'none') filterParts.push(filterObj.css)
      if (brightness !== 100) filterParts.push(`brightness(${brightness}%)`)
      if (contrast !== 100) filterParts.push(`contrast(${contrast}%)`)
      ctx.filter = filterParts.length ? filterParts.join(' ') : 'none'

      const cx = pad + img.width / 2 + offsetX
      const cy = pad + img.height / 2 + offsetY
      ctx.translate(cx, cy)
      ctx.rotate((rotation * Math.PI) / 180)
      const z = cropZoom / 100
      ctx.scale(z, z)
      ctx.drawImage(img, -img.width / 2, -img.height / 2, img.width, img.height)
      ctx.restore()

      // Stickers
      ctx.filter = 'none'
      stickers.forEach((st) => {
        ctx.font = `${st.size || 54}px system-ui, sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(st.emoji, (st.x / 100) * canvas.width, (st.y / 100) * canvas.height)
      })

      // Caption
      ctx.fillStyle = frame.text
      ctx.font = '700 22px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(caption || 'FacePlay • SnapTogether', canvas.width / 2, canvas.height - 20)

      setEditedDataUrl(canvas.toDataURL('image/png'))
    }
    img.src = capturedImage
  }, [capturedImage, filterId, frameId, caption, brightness, contrast, cropZoom, offsetX, offsetY, rotation, stickers, editing])

  if (!open) return null

  const peopleList = participants?.length
    ? participants
    : [{ id: 'local', name: myName || 'You', isMe: true }]

  function handleDownload() {
    const url = editedDataUrl || capturedImage
    if (!url) return
    const a = document.createElement('a')
    a.href = url
    a.download = `faceplay-snaptogether-${roomCode || 'room'}-${Date.now()}.png`
    a.click()
  }

  function addSticker(emoji) {
    setStickers((prev) => [
      ...prev,
      {
        id: `${Date.now()}_${Math.random()}`,
        emoji,
        x: 20 + ((prev.length * 17) % 60),
        y: 20 + ((prev.length * 13) % 60),
        size: 56,
      },
    ])
  }

  return (
    <div className="snap-overlay" role="dialog" aria-label="SnapTogether Photo Booth">
      {flashActive && <div className="snap-flash" />}
      <div className="snap-modal">
        <div className="snap-header">
          <div className="snap-title-wrap">
            <span className="snap-badge">📸 SnapTogether</span>
            <span className="snap-tagline">Capture the moment together!</span>
            {snapState?.lastNotice && <span className="snap-notice">{snapState.lastNotice}</span>}
          </div>
          <div className="snap-header-actions">
            <button
              type="button"
              className="secondary snap-exit-btn"
              onClick={() => onEmit?.('snap-stop', { room: roomCode })}
            >
              <X size={15} /> Exit Photo Booth
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        {!editing && (
          <div className="snap-categories">
            {TEMPLATE_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`snap-cat-pill ${category === cat ? 'active' : ''}`}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        <div className="snap-body">
          {!editing ? (
            <>
              {/* Live Participant Previews + Composition Preview */}
              <div className="snap-stage-grid">
                <div className="snap-live-panel">
                  <div className="snap-panel-label">Live Booth ({peopleList.length} {peopleList.length === 1 ? 'person' : 'people'})</div>
                  <div className={`snap-participants-grid count-${Math.min(4, peopleList.length)}`}>
                    {peopleList.map((p) => {
                      const remoteVideo = !p.isMe
                        ? remoteStreams?.find(
                            (s) =>
                              (s.participantIdentity === p.id || s.participantIdentity === p.name) &&
                              s.kind === 'video' &&
                              !s.isScreenShare
                          )
                        : null
                      return (
                        <div
                          key={p.id || p.name}
                          ref={(el) => {
                            if (el) previewTileRefs.current[p.id || p.name] = el
                          }}
                          className="snap-tile"
                        >
                          {p.isMe ? (
                            <video ref={localPreviewVideoRef} autoPlay playsInline muted className="snap-tile-video mirror" />
                          ) : remoteVideo?.mediaStream ? (
                            <RemoteStreamVideo stream={remoteVideo.mediaStream} className="snap-tile-video" />
                          ) : (
                            <div className="snap-tile-placeholder">{(p.name || 'G').slice(0, 1).toUpperCase()}</div>
                          )}
                          <span className="snap-tile-name">{p.isMe ? `${p.name} (You)` : p.name}</span>
                        </div>
                      )
                    })}
                  </div>

                  {countdown !== null && (
                    <div className="snap-countdown-badge">{countdown}</div>
                  )}

                  {/* Capture Controls */}
                  <div className="snap-controls-bar">
                    <div className="snap-timer-group">
                      <Timer size={14} />
                      {[0, 3, 5].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          className={`snap-timer-btn ${(snapState?.timerSec ?? 3) === sec ? 'active' : ''}`}
                          onClick={() => onEmit?.('snap-update', { room: roomCode, timerSec: sec })}
                        >
                          {sec === 0 ? 'Instant' : `${sec}s`}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="snap-capture-btn"
                      disabled={countdown !== null}
                      onClick={() =>
                        onEmit?.('snap-capture', {
                          room: roomCode,
                          timerSec: snapState?.timerSec ?? 3,
                        })
                      }
                    >
                      <Camera size={16} />
                      {countdown !== null ? `Capturing in ${countdown}…` : 'Capture Photo'}
                    </button>
                    {capturedImage && (
                      <>
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => onEmit?.('snap-retake', { room: roomCode })}
                        >
                          <RotateCcw size={14} /> Retake
                        </button>
                        <button type="button" className="secondary" onClick={() => setEditing(true)}>
                          <Edit3 size={14} /> Edit
                        </button>
                        <button type="button" className="snap-download-btn" onClick={handleDownload}>
                          <Download size={14} /> Download Photo
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Composition / Captured Preview */}
                <div className="snap-preview-panel">
                  <div className="snap-panel-label">
                    {capturedImage ? 'Captured Preview (Private — not saved to server)' : `Template Preview: ${activeTemplate.name}`}
                  </div>
                  {capturedImage ? (
                    <img src={editedDataUrl || capturedImage} alt="Captured Photo Booth" className="snap-captured-img" />
                  ) : (
                    <div
                      className={`snap-composition-mockup cols-${activeTemplate.cols}`}
                      style={{ background: activeTemplate.bg, color: activeTemplate.accent }}
                    >
                      <div className="snap-mockup-head">{activeTemplate.name}</div>
                      <div className="snap-mockup-slots" style={{ gridTemplateColumns: `repeat(${activeTemplate.cols}, 1fr)` }}>
                        {Array.from({ length: activeTemplate.slots }).map((_, idx) => (
                          <div key={idx} className="snap-mockup-slot">
                            <span>Frame {idx + 1}</span>
                            <small>{peopleList.length} {peopleList.length === 1 ? 'person' : 'people'}</small>
                          </div>
                        ))}
                      </div>
                      <div className="snap-mockup-foot">{activeTemplate.aspect}</div>
                    </div>
                  )}
                </div>
              </div>

              {/* Template Selector Strip */}
              <div className="snap-templates-strip">
                {visibleTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    className={`snap-template-card ${activeTemplate.id === tpl.id ? 'selected' : ''}`}
                    onClick={() => onEmit?.('snap-update', { room: roomCode, templateId: tpl.id })}
                  >
                    <span className="snap-tpl-badge">{tpl.badge}</span>
                    <div className="snap-tpl-mini" style={{ background: tpl.bg, borderColor: tpl.accent }}>
                      <div
                        className="snap-tpl-mini-grid"
                        style={{ gridTemplateColumns: `repeat(${tpl.cols}, 1fr)` }}
                      >
                        {Array.from({ length: tpl.slots }).map((_, i) => (
                          <span key={i} className="snap-tpl-mini-box" />
                        ))}
                      </div>
                    </div>
                    <strong className="snap-tpl-name">{tpl.name}</strong>
                    <small className="snap-tpl-aspect">{tpl.aspect}</small>
                  </button>
                ))}
              </div>
            </>
          ) : (
            /* Photo Editor View */
            <div className="snap-editor-grid">
              <div className="snap-editor-canvas-wrap">
                <canvas ref={editorCanvasRef} className="snap-editor-canvas" />
                <div className="snap-editor-bottom-actions">
                  <button type="button" className="secondary" onClick={() => setEditing(false)}>
                    Back to Booth
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      setFilterId('natural')
                      setFrameId('white')
                      setBrightness(100)
                      setContrast(100)
                      setCropZoom(100)
                      setOffsetX(0)
                      setOffsetY(0)
                      setRotation(0)
                      setStickers([])
                    }}
                  >
                    <RotateCcw size={14} /> Reset Edits
                  </button>
                  <button type="button" className="snap-download-btn" onClick={handleDownload}>
                    <Download size={14} /> Download Photo
                  </button>
                </div>
              </div>

              <div className="snap-editor-tools">
                <div className="snap-tool-section">
                  <h4><Sparkles size={14} /> Filters</h4>
                  <div className="snap-chip-grid">
                    {FILTERS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={`snap-chip ${filterId === f.id ? 'active' : ''}`}
                        onClick={() => setFilterId(f.id)}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="snap-tool-section">
                  <h4>Frames</h4>
                  <div className="snap-chip-grid">
                    {FRAMES.map((fr) => (
                      <button
                        key={fr.id}
                        type="button"
                        className={`snap-chip ${frameId === fr.id ? 'active' : ''}`}
                        onClick={() => setFrameId(fr.id)}
                      >
                        {fr.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="snap-tool-section">
                  <h4>Stickers & Emojis</h4>
                  <div className="snap-stickers-list">
                    {STICKER_GROUPS.map((g) => (
                      <div key={g.group} className="snap-sticker-row">
                        <span>{g.group}:</span>
                        {g.items.map((em) => (
                          <button key={em} type="button" className="snap-sticker-btn" onClick={() => addSticker(em)}>
                            {em}
                          </button>
                        ))}
                      </div>
                    ))}
                    {stickers.length > 0 && (
                      <button type="button" className="secondary" onClick={() => setStickers([])}>
                        Clear Stickers ({stickers.length})
                      </button>
                    )}
                  </div>
                </div>

                <div className="snap-tool-section">
                  <h4>Caption</h4>
                  <input
                    type="text"
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Add a photo caption..."
                    maxLength={60}
                  />
                </div>

                <div className="snap-tool-section">
                  <h4>Adjustments, Crop & Rotate</h4>
                  <label className="snap-slider-row">
                    <span>Brightness ({brightness}%)</span>
                    <input type="range" min="60" max="150" value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} />
                  </label>
                  <label className="snap-slider-row">
                    <span>Contrast ({contrast}%)</span>
                    <input type="range" min="60" max="160" value={contrast} onChange={(e) => setContrast(Number(e.target.value))} />
                  </label>
                  <label className="snap-slider-row">
                    <span>Crop / Zoom ({cropZoom}%)</span>
                    <input type="range" min="100" max="180" value={cropZoom} onChange={(e) => setCropZoom(Number(e.target.value))} />
                  </label>
                  <label className="snap-slider-row">
                    <span>Reposition X ({offsetX}px)</span>
                    <input type="range" min="-150" max="150" value={offsetX} onChange={(e) => setOffsetX(Number(e.target.value))} />
                  </label>
                  <label className="snap-slider-row">
                    <span>Reposition Y ({offsetY}px)</span>
                    <input type="range" min="-150" max="150" value={offsetY} onChange={(e) => setOffsetY(Number(e.target.value))} />
                  </label>
                  <div className="snap-rotate-row">
                    <button type="button" className="secondary" onClick={() => setRotation((r) => r - 90)}>
                      <RotateCcw size={13} /> -90°
                    </button>
                    <span>Rotate: {rotation}°</span>
                    <button type="button" className="secondary" onClick={() => setRotation((r) => r + 90)}>
                      <RotateCw size={13} /> +90°
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
