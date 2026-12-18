import { useEffect, useMemo, useRef, useState } from 'react'
import { Camera, Download, Edit3, Redo2, RotateCcw, RotateCw, Sparkles, Timer, Trash2, Type, Undo2, VideoOff, X } from 'lucide-react'
import Avatar, { NEUTRAL } from './Avatar.jsx'

const TEMPLATE_CATEGORIES = ['All', 'Classic Strips', 'Studio', 'Filter Booths', 'Special Formats']

const TEMPLATES = [
  {
    id: 'classic-4-strip',
    name: '4-Photo Classic Strip',
    category: 'Classic Strips',
    badge: 'CLASSIC',
    slots: 4,
    cols: 1,
    aspect: '2 × 6 in',
    bg: '#ffffff',
    accent: '#18181b',
  },
  {
    id: 'four-photo-grid',
    name: '2×2 Grid',
    category: 'Studio',
    badge: '2×2 GRID',
    slots: 4,
    cols: 2,
    aspect: '6 × 4 in',
    bg: '#fff1f2',
    accent: '#db2777',
  },
  {
    id: 'vertical-1x3',
    name: '1×3 Vertical Strip',
    category: 'Classic Strips',
    badge: '1×3',
    slots: 3,
    cols: 1,
    aspect: '2 × 6 in',
    bg: '#fef3c7',
    accent: '#92400e',
    defaultFilter: 'vintage',
  },
  {
    id: 'horizontal-3x1',
    name: '3×1 Horizontal Strip',
    category: 'Classic Strips',
    badge: '3×1',
    slots: 3,
    cols: 3,
    aspect: '6 × 2 in',
    bg: '#fdf2f8',
    accent: '#be185d',
  },
  {
    id: 'six-photo-strip',
    name: '6-Photo Strip',
    category: 'Filter Booths',
    badge: '6 SHOTS',
    slots: 6,
    cols: 2,
    aspect: '4 × 6 in',
    bg: '#ede9fe',
    accent: '#6d28d9',
  },
  {
    id: 'studio-portrait',
    name: 'Single Portrait',
    category: 'Studio',
    badge: 'PORTRAIT',
    slots: 1,
    cols: 1,
    aspect: '4 × 5 in',
    bg: '#18181b',
    accent: '#f5c451',
  },
  {
    id: 'two-person-strip',
    name: 'Two-Photo Strip',
    category: 'Filter Booths',
    badge: 'DUO',
    slots: 2,
    cols: 2,
    aspect: '4 × 3 in',
    bg: '#f0fdf4',
    accent: '#166534',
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

const CARD_COLORS = [
  { id: 'original', label: 'Original', color: null },
  { id: 'white', label: 'White', color: '#FFFFFF' },
  { id: 'black', label: 'Black', color: '#111115' },
  { id: 'rose-pink', label: 'Rose Pink', color: '#F472B6' },
  { id: 'baby-pink', label: 'Baby Pink', color: '#FCE7F3' },
  { id: 'lavender', label: 'Lavender', color: '#E9D5FF' },
  { id: 'purple', label: 'Purple', color: '#9333EA' },
  { id: 'sky-blue', label: 'Sky Blue', color: '#BAE6FD' },
  { id: 'mint-green', label: 'Mint Green', color: '#A7F3D0' },
  { id: 'peach', label: 'Peach', color: '#FED7AA' },
  { id: 'cream', label: 'Cream', color: '#FEF3C7' },
  { id: 'yellow', label: 'Yellow', color: '#FDE047' },
  { id: 'gold', label: 'Gold', color: '#F5C451' },
]

const PROCESSING_MESSAGES = [
  'Cooking up your memories... 🍳📸',
  'Adding a little magic...',
  'Making those memories look fabulous...',
  "Almost ready... don't blink!",
  'Polishing your masterpiece...',
]

function isDarkColor(hex) {
  if (!hex || typeof hex !== 'string' || !hex.startsWith('#') || hex.length < 7) return false
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return (r * 299 + g * 587 + b * 114) / 1000 < 135
}

const DEFAULT_EDITOR = {
  filterId: 'natural',
  frameId: 'white',
  cardColor: null,
  caption: 'FacePlay • SnapTogether',
  brightness: 100,
  contrast: 100,
  cropZoom: 100,
  offsetX: 0,
  offsetY: 0,
  rotation: 0,
  stickers: [],
}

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

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null)
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

export default function SnapTogether({
  open,
  roomCode,
  myName,
  cameraOn = true,
  remoteCameraStates = {},
  remoteAvatars = {},
  participants,
  remoteStreams,
  localVideoRef,
  localStream,
  localAvatarStream,
  localAvatarId = 'kai',
  localParams = NEUTRAL,
  displayMode,
  snapState,
  onEmit,
}) {
  const [category, setCategory] = useState('All')
  const [countdown, setCountdown] = useState(null)
  const [activeSlotInfo, setActiveSlotInfo] = useState(null)
  const [capturedSlots, setCapturedSlots] = useState([])
  const [lastCapturedIdx, setLastCapturedIdx] = useState(null)
  const [capturedImage, setCapturedImage] = useState(null)
  const [allowPartialSave, setAllowPartialSave] = useState(false)
  const [editing, setEditing] = useState(false)
  const [flashActive, setFlashActive] = useState(false)
  const [justCapturedMsg, setJustCapturedMsg] = useState('')
  const [processingCapture, setProcessingCapture] = useState(false)
  const [processingMsgIdx, setProcessingMsgIdx] = useState(0)
  const [processingError, setProcessingError] = useState('')
  const [textStickerOpen, setTextStickerOpen] = useState(false)
  const [textStickerInput, setTextStickerInput] = useState('')
  const [textStickerError, setTextStickerError] = useState('')
  const [textStickerTipVisible, setTextStickerTipVisible] = useState(() => {
    try {
      return window.localStorage.getItem('faceplay_text_sticker_tip_seen') !== '1'
    } catch {
      return true
    }
  })

  // Editor state with Undo / Redo history
  const [editor, setEditor] = useState(DEFAULT_EDITOR)
  const [undoStack, setUndoStack] = useState([])
  const [redoStack, setRedoStack] = useState([])
  const [editedDataUrl, setEditedDataUrl] = useState(null)
  const [selectedStickerId, setSelectedStickerId] = useState(null)
  const [draggingSticker, setDraggingSticker] = useState(null)
  const editorStageRef = useRef(null)
  const emojiFileInputRef = useRef(null)
  const stickerImgCacheRef = useRef(new Map())
  const processingTimerRef = useRef(null)
  const processingMsgTimerRef = useRef(null)

  const previewTileRefs = useRef({})
  const localPreviewVideoRef = useRef(null)
  const editorCanvasRef = useRef(null)
  const latestCaptureSlotFnRef = useRef(null)
  const countdownTimerRef = useRef(null)

  const activeTemplate = useMemo(
    () => TEMPLATES.find((t) => t.id === (snapState?.templateId || 'classic-4-strip')) || TEMPLATES[0],
    [snapState?.templateId]
  )

  const visibleTemplates = useMemo(
    () => (category === 'All' ? TEMPLATES : TEMPLATES.filter((t) => t.category === category)),
    [category]
  )

  const peopleList = useMemo(() => {
    const base = participants?.length ? participants : [{ id: 'local', name: myName || 'You', isMe: true }]
    return Array.from(new Map(base.map((p) => [p.id || p.name, p])).values())
  }, [participants, myName])

  const filledCount = useMemo(
    () => capturedSlots.slice(0, activeTemplate.slots).filter(Boolean).length,
    [capturedSlots, activeTemplate.slots]
  )
  const isComplete = filledCount === activeTemplate.slots

  // Reset slots cleanly when template changes
  useEffect(() => {
    setCapturedSlots(Array(activeTemplate.slots).fill(null))
    setLastCapturedIdx(null)
    setCapturedImage(null)
    setEditedDataUrl(null)
    setAllowPartialSave(false)
    setEditing(false)
  }, [activeTemplate.id, activeTemplate.slots])

  function findRemoteVideoStream(p) {
    if (!remoteStreams?.length) return null
    const exact = remoteStreams.find(
      (s) => s.participantIdentity === p.id && s.kind === 'video' && !s.isScreenShare
    )
    if (exact) return exact
    const sameNameCount = peopleList.filter((x) => x.name === p.name).length
    if (sameNameCount === 1) {
      return (
        remoteStreams.find(
          (s) => s.participantIdentity === p.name && s.kind === 'video' && !s.isScreenShare
        ) || null
      )
    }
    return null
  }

  function commitEditor(updater) {
    setEditor((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater }
      setUndoStack((u) => [...u.slice(-24), prev])
      setRedoStack([])
      return next
    })
  }

  function handleUndo() {
    if (!undoStack.length) return
    const prev = undoStack[undoStack.length - 1]
    setUndoStack((u) => u.slice(0, -1))
    setRedoStack((r) => [...r, editor])
    setEditor(prev)
  }

  function handleRedo() {
    if (!redoStack.length) return
    const next = redoStack[redoStack.length - 1]
    setRedoStack((r) => r.slice(0, -1))
    setUndoStack((u) => [...u, editor])
    setEditor(next)
  }

  function handleResetEditor() {
    commitEditor({
      ...DEFAULT_EDITOR,
      filterId: activeTemplate.defaultFilter || 'natural',
    })
  }

  useEffect(() => {
    const el = localPreviewVideoRef.current
    if (!el) return
    const stream =
      displayMode === 'avatar'
        ? (localAvatarStream || null)
        : (cameraOn ? (localStream || localVideoRef?.current?.srcObject || null) : null)
    if (stream) {
      if (el.srcObject !== stream) el.srcObject = stream
      el.play?.().catch(() => {})
    } else {
      el.srcObject = null
    }
  }, [localStream, localAvatarStream, localVideoRef, open, displayMode, cameraOn])

  // Capture ONE group photograph containing all consenting participants at the exact current moment
  async function captureSingleGroupFrame() {
    const count = Math.min(4, Math.max(1, peopleList.length))
    const frameCanvas = document.createElement('canvas')
    frameCanvas.width = 960
    frameCanvas.height = 540
    const ctx = frameCanvas.getContext('2d')

    ctx.fillStyle = '#18141c'
    ctx.fillRect(0, 0, frameCanvas.width, frameCanvas.height)

    const subCols = count <= 2 ? count : 2
    const subRows = Math.ceil(count / subCols)
    const subW = frameCanvas.width / subCols
    const subH = frameCanvas.height / subRows
    const serializer = new XMLSerializer()

    for (let idx = 0; idx < Math.min(4, peopleList.length); idx++) {
      const p = peopleList[idx]
      const sc = idx % subCols
      const sr = Math.floor(idx / subCols)
      const px = sc * subW
      const py = sr * subH
      const tileEl = previewTileRefs.current[p.id || p.name]
      const videoEl = tileEl?.querySelector?.('video')
      const canvasEl = tileEl?.querySelector?.('canvas')
      const svgEl = tileEl?.querySelector?.('svg.avatar-svg') || tileEl?.querySelector?.('svg')

      if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0 && videoEl.srcObject) {
        drawCoverImage(ctx, videoEl, px, py, subW, subH, Boolean(p.isMe && displayMode !== 'avatar'))
      } else if (canvasEl && canvasEl.width > 0) {
        drawCoverImage(ctx, canvasEl, px, py, subW, subH, false)
      } else if (svgEl) {
        const svgMarkup = serializer.serializeToString(svgEl)
        const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' })
        const svgUrl = URL.createObjectURL(svgBlob)
        const svgImg = await loadImage(svgUrl)
        URL.revokeObjectURL(svgUrl)
        ctx.fillStyle = '#251a2b'
        ctx.fillRect(px, py, subW, subH)
        if (svgImg) {
          const padSize = Math.min(subW, subH) * 0.85
          ctx.drawImage(svgImg, px + (subW - padSize) / 2, py + (subH - padSize) / 2, padSize, padSize)
        }
      } else {
        ctx.fillStyle = '#251a2b'
        ctx.fillRect(px, py, subW, subH)
        ctx.fillStyle = '#f5c451'
        ctx.font = '700 40px system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText((p.name || 'G').slice(0, 1).toUpperCase(), px + subW / 2, py + subH / 2 - 6)
        ctx.fillStyle = '#cbd5e1'
        ctx.font = '600 15px system-ui, sans-serif'
        ctx.fillText('Camera off', px + subW / 2, py + subH / 2 + 24)
      }

      ctx.fillStyle = 'rgba(0,0,0,0.62)'
      ctx.fillRect(px + 10, py + subH - 34, Math.min(subW - 20, 165), 24)
      ctx.fillStyle = '#ffffff'
      ctx.font = '600 13px system-ui, sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText((p.name || 'Guest').slice(0, 18), px + 16, py + subH - 17)
    }

    return frameCanvas.toDataURL('image/png')
  }

  async function composeFinalTemplateImage(slotsArr, tpl, cardColorOverride = null) {
    const slotImages = await Promise.all(slotsArr.slice(0, tpl.slots).map((src) => loadImage(src)))

    const canvas = document.createElement('canvas')
    const isVerticalStrip = tpl.cols === 1 && tpl.slots >= 3
    const isWideStrip = tpl.cols >= 3 && tpl.slots === 3
    canvas.width = isVerticalStrip ? 720 : isWideStrip ? 1440 : 1200
    canvas.height = isVerticalStrip ? (tpl.slots === 3 ? 1180 : 1480) : isWideStrip ? 560 : tpl.slots === 6 ? 1320 : 920
    const ctx = canvas.getContext('2d')

    const bgColor = cardColorOverride || tpl.bg || '#ffffff'
    const textColor = cardColorOverride
      ? (isDarkColor(cardColorOverride) ? '#F8FAFC' : '#18181B')
      : (tpl.accent || '#18181b')

    ctx.fillStyle = bgColor
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    const pad = 28
    const headerH = 54
    const footerH = 68
    const innerW = canvas.width - pad * 2
    const innerH = canvas.height - pad * 2 - headerH - footerH

    ctx.fillStyle = textColor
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

      const img = slotImages[s]
      if (img) {
        drawCoverImage(ctx, img, sx, sy, slotW, slotH, false)
      } else {
        ctx.fillStyle = '#94a3b8'
        ctx.font = '600 18px system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(`Empty Slot ${s + 1}`, sx + slotW / 2, sy + slotH / 2)
      }
    }

    ctx.fillStyle = textColor
    ctx.font = '600 18px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(`Captured with SnapTogether • ${new Date().toLocaleDateString()}`, canvas.width / 2, canvas.height - 26)

    const url = canvas.toDataURL('image/png')
    setCapturedImage(url)
    setEditedDataUrl(url)
  }

  function clearProcessingTimers() {
    if (processingTimerRef.current) {
      clearTimeout(processingTimerRef.current)
      processingTimerRef.current = null
    }
    if (processingMsgTimerRef.current) {
      clearInterval(processingMsgTimerRef.current)
      processingMsgTimerRef.current = null
    }
  }

  async function finalizeWithProcessing(slotsArr) {
    clearProcessingTimers()
    setProcessingError('')
    setProcessingMsgIdx(0)
    setProcessingCapture(true)
    processingMsgTimerRef.current = setInterval(() => {
      setProcessingMsgIdx((i) => (i + 1) % PROCESSING_MESSAGES.length)
    }, 650)

    try {
      await Promise.all([
        composeFinalTemplateImage(slotsArr, activeTemplate, null),
        new Promise((resolve) => {
          processingTimerRef.current = setTimeout(resolve, 2000)
        }),
      ])
      setEditor({ ...DEFAULT_EDITOR, filterId: activeTemplate.defaultFilter || 'natural', cardColor: null })
      setUndoStack([])
      setRedoStack([])
      clearProcessingTimers()
      setProcessingCapture(false)
    } catch {
      clearProcessingTimers()
      setProcessingError('Could not finish composing your photos. Please try again.')
    }
  }

  async function handleCaptureForSlot(slotIndex, totalSlots) {
    setFlashActive(true)
    setTimeout(() => setFlashActive(false), 240)
    setJustCapturedMsg(`Photo ${slotIndex + 1} of ${totalSlots} captured! ✓`)
    setTimeout(() => setJustCapturedMsg(''), 700)

    const frameUrl = await captureSingleGroupFrame()
    setLastCapturedIdx(slotIndex)
    setCapturedSlots((prev) => {
      const next = Array.from({ length: activeTemplate.slots }, (_, i) => prev[i] || null)
      next[slotIndex] = frameUrl
      const filledNow = next.filter(Boolean).length
      if (filledNow === activeTemplate.slots || slotIndex + 1 === totalSlots) {
        finalizeWithProcessing(next)
      }
      return next
    })
  }

  latestCaptureSlotFnRef.current = handleCaptureForSlot

  // Synchronized countdown & retake listener (registered cleanly once per open)
  useEffect(() => {
    if (!open) return
    function clearCountdownTimer() {
      if (countdownTimerRef.current) {
        clearTimeout(countdownTimerRef.current)
        countdownTimerRef.current = null
      }
    }
    function onCaptureTrigger(e) {
      clearCountdownTimer()
      const { captureAt, timerSec, slotIndex = 0, totalSlots = 1 } = e.detail || {}
      const targetAt = captureAt || Date.now() + (timerSec || 3) * 1000
      if (slotIndex === 0 && !e.detail?.singleSlotOnly) {
        setCapturedImage(null)
        setEditedDataUrl(null)
        setEditing(false)
      }
      setActiveSlotInfo({ slotIndex, totalSlots })
      const tick = () => {
        const remMs = targetAt - Date.now()
        if (remMs <= 60) {
          setCountdown(null)
          setActiveSlotInfo(null)
          latestCaptureSlotFnRef.current?.(slotIndex, totalSlots)
          return
        }
        setCountdown(Math.ceil(remMs / 1000))
        countdownTimerRef.current = setTimeout(tick, 90)
      }
      tick()
    }
    function onRetakeTrigger() {
      clearCountdownTimer()
      setCapturedSlots(Array(activeTemplate.slots).fill(null))
      setLastCapturedIdx(null)
      setCapturedImage(null)
      setEditedDataUrl(null)
      setEditing(false)
      setCountdown(null)
      setActiveSlotInfo(null)
    }
    window.addEventListener('faceplay-snap-capture', onCaptureTrigger)
    window.addEventListener('faceplay-snap-retake', onRetakeTrigger)
    return () => {
      clearCountdownTimer()
      window.removeEventListener('faceplay-snap-capture', onCaptureTrigger)
      window.removeEventListener('faceplay-snap-retake', onRetakeTrigger)
    }
  }, [open, activeTemplate.slots])

  // Re-compose template when card color changes (preserving all photos & undo/redo)
  useEffect(() => {
    if (!capturedImage || !capturedSlots.some(Boolean)) return
    composeFinalTemplateImage(capturedSlots, activeTemplate, editor.cardColor)
  }, [editor.cardColor])

  // Re-render edited canvas whenever editor state changes
  useEffect(() => {
    if (!capturedImage || !editorCanvasRef.current) return
    let cancelled = false
    const img = new Image()
    img.onload = async () => {
      if (cancelled) return
      const canvas = editorCanvasRef.current
      if (!canvas) return
      const frame = FRAMES.find((f) => f.id === editor.frameId) || FRAMES[0]
      const filterObj = FILTERS.find((f) => f.id === editor.filterId) || FILTERS[0]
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
      if (editor.brightness !== 100) filterParts.push(`brightness(${editor.brightness}%)`)
      if (editor.contrast !== 100) filterParts.push(`contrast(${editor.contrast}%)`)
      ctx.filter = filterParts.length ? filterParts.join(' ') : 'none'

      const cx = pad + img.width / 2 + editor.offsetX
      const cy = pad + img.height / 2 + editor.offsetY
      ctx.translate(cx, cy)
      ctx.rotate((editor.rotation * Math.PI) / 180)
      const z = editor.cropZoom / 100
      ctx.scale(z, z)
      ctx.drawImage(img, -img.width / 2, -img.height / 2, img.width, img.height)
      ctx.restore()

      ctx.filter = 'none'
      for (const st of editor.stickers) {
        const sx = ((draggingSticker?.id === st.id ? draggingSticker.x : st.x) / 100) * canvas.width
        const sy = ((draggingSticker?.id === st.id ? draggingSticker.y : st.y) / 100) * canvas.height
        ctx.save()
        ctx.translate(sx, sy)
        ctx.rotate(((st.rotation || 0) * Math.PI) / 180)
        if (st.type === 'text') {
          const sz = st.size || 36
          ctx.font = `800 ${sz}px system-ui, -apple-system, sans-serif`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.shadowColor = 'rgba(0, 0, 0, 0.45)'
          ctx.shadowBlur = 8
          ctx.lineWidth = Math.max(4, Math.round(sz * 0.16))
          ctx.lineJoin = 'round'
          ctx.strokeStyle = 'rgba(17, 17, 21, 0.9)'
          ctx.strokeText(st.emoji, 0, 0)
          ctx.fillStyle = st.color || '#ffffff'
          ctx.fillText(st.emoji, 0, 0)
        } else {
          ctx.font = `${st.size || 56}px system-ui, sans-serif`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(st.emoji, 0, 0)
        }
        ctx.restore()
      }

      ctx.fillStyle = frame.text
      ctx.font = '700 22px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(editor.caption || 'FacePlay • SnapTogether', canvas.width / 2, canvas.height - 20)

      setEditedDataUrl(canvas.toDataURL('image/png'))
    }
    img.src = capturedImage
    return () => { cancelled = true }
  }, [capturedImage, editor, editing, draggingSticker])

  if (!open) return null

  const sequenceRunning = Boolean(snapState?.sequenceActive) || countdown !== null

  async function handleDownload() {
    if (!isComplete && !allowPartialSave) return
    let url = editedDataUrl || capturedImage
    if (!url && filledCount > 0) {
      await composeFinalTemplateImage(capturedSlots, activeTemplate)
      return
    }
    if (!url) return
    const a = document.createElement('a')
    a.href = url
    a.download = `faceplay-snaptogether-${roomCode || 'room'}-${Date.now()}.png`
    a.click()
  }

  function addSticker(emoji) {
    const id = `${Date.now()}_${Math.random()}`
    commitEditor((prev) => ({
      ...prev,
      stickers: [
        ...prev.stickers,
        {
          id,
          type: 'emoji',
          emoji,
          x: 20 + ((prev.stickers.length * 17) % 60),
          y: 20 + ((prev.stickers.length * 13) % 60),
          size: 56,
          rotation: 0,
        },
      ],
    }))
    setSelectedStickerId(id)
  }

  function addTextSticker(e) {
    e?.preventDefault?.()
    const trimmed = textStickerInput.trim().slice(0, 48)
    if (!trimmed) {
      setTextStickerError('Type any text or emoji first!')
      return
    }
    setTextStickerError('')
    const id = `${Date.now()}_${Math.random()}`
    commitEditor((prev) => ({
      ...prev,
      stickers: [
        ...prev.stickers,
        {
          id,
          type: 'text',
          emoji: trimmed,
          color: '#ffffff',
          x: 24 + ((prev.stickers.length * 14) % 52),
          y: 24 + ((prev.stickers.length * 12) % 52),
          size: 36,
          rotation: 0,
        },
      ],
    }))
    setSelectedStickerId(id)
    setTextStickerInput('')
    setTextStickerOpen(false)
  }

  function handleStickerPointerMove(e) {
    if (!draggingSticker || !editorStageRef.current) return
    const rect = editorStageRef.current.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const x = Math.min(96, Math.max(4, ((e.clientX - rect.left) / rect.width) * 100))
    const y = Math.min(96, Math.max(4, ((e.clientY - rect.top) / rect.height) * 100))
    setDraggingSticker((prev) => (prev ? { ...prev, x, y } : null))
  }

  function handleStickerPointerUp() {
    if (!draggingSticker) return
    const { id, x, y } = draggingSticker
    setDraggingSticker(null)
    commitEditor((prev) => ({
      ...prev,
      stickers: prev.stickers.map((s) => (s.id === id ? { ...s, x, y } : s)),
    }))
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
              <X size={15} /> Close
            </button>
          </div>
        </div>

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
              <div className="snap-stage-grid">
                <div className="snap-live-panel">
                  <div className="snap-panel-label">
                    Live Booth ({peopleList.length} {peopleList.length === 1 ? 'person' : 'people'}) •{' '}
                    {activeTemplate.slots} {activeTemplate.slots === 1 ? 'photo' : 'photos'} required
                  </div>
                  <div className={`snap-participants-grid count-${Math.min(4, peopleList.length)}`}>
                    {peopleList.map((p) => {
                      const remoteVideo = !p.isMe ? findRemoteVideoStream(p) : null
                      const hasLiveRemoteVideo = Boolean(
                        remoteVideo?.stream &&
                        remoteVideo.stream.getVideoTracks().some((t) => t.readyState === 'live')
                      )
                      const remoteAvatar = !p.isMe ? remoteAvatars?.[p.id] : null
                      const remoteCamOff =
                        !p.isMe &&
                        !hasLiveRemoteVideo &&
                        (remoteCameraStates?.[p.id] === false || remoteCameraStates?.[p.name] === false)

                      return (
                        <div
                          key={p.id || p.name}
                          ref={(el) => {
                            if (el) previewTileRefs.current[p.id || p.name] = el
                          }}
                          className="snap-tile"
                        >
                          {p.isMe ? (
                            displayMode === 'avatar' ? (
                              localAvatarStream ? (
                                <video ref={localPreviewVideoRef} autoPlay playsInline muted className="snap-tile-video" />
                              ) : (
                                <div className="snap-tile-avatar">
                                  <Avatar avatarId={localAvatarId} params={localParams || NEUTRAL} />
                                </div>
                              )
                            ) : cameraOn ? (
                              <video ref={localPreviewVideoRef} autoPlay playsInline muted className="snap-tile-video mirror" />
                            ) : (
                              <div className="snap-tile-placeholder">
                                <VideoOff size={24} />
                                <span>Camera off</span>
                              </div>
                            )
                          ) : hasLiveRemoteVideo ? (
                            <RemoteStreamVideo stream={remoteVideo.stream} className="snap-tile-video" />
                          ) : remoteAvatar?.mode === 'avatar' ? (
                            <div className="snap-tile-avatar">
                              <Avatar avatarId={remoteAvatar.avatarId} params={remoteAvatar.p || NEUTRAL} />
                            </div>
                          ) : (
                            <div className="snap-tile-placeholder">
                              <span>{(p.name || 'G').slice(0, 1).toUpperCase()}</span>
                              <small>{remoteCamOff ? 'Camera off' : 'Waiting for video'}</small>
                            </div>
                          )}
                          <span className="snap-tile-name">{p.isMe ? `${p.name} (You)` : p.name}</span>
                        </div>
                      )
                    })}
                  </div>

                  {countdown !== null && (
                    <div className="snap-countdown-overlay">
                      <div className="snap-pose-banner">Get ready... Make a pose! 📸</div>
                      <div className="snap-countdown-badge">
                        <span>{countdown}</span>
                        {activeSlotInfo && (
                          <small className="snap-countdown-sub">
                            Photo {activeSlotInfo.slotIndex + 1} of {activeSlotInfo.totalSlots}
                          </small>
                        )}
                      </div>
                    </div>
                  )}
                  {justCapturedMsg && countdown === null && (
                    <div className="snap-captured-toast">{justCapturedMsg}</div>
                  )}
                  {processingCapture && (
                    <div className="snap-processing-overlay" role="status">
                      <div className="snap-processing-card">
                        <div className="snap-processing-spinner" />
                        <p className="snap-processing-msg">{PROCESSING_MESSAGES[processingMsgIdx]}</p>
                        {processingError && (
                          <button type="button" className="primary" onClick={() => finalizeWithProcessing(capturedSlots)}>
                            Retry
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="snap-controls-bar">
                    <div className="snap-timer-group">
                      <Timer size={14} />
                      {[3, 5].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          disabled={sequenceRunning}
                          className={`snap-timer-btn ${(snapState?.timerSec === 5 ? 5 : 3) === sec ? 'active' : ''}`}
                          onClick={() =>
                            onEmit?.('snap-update', {
                              room: roomCode,
                              timerSec: sec,
                              totalSlots: activeTemplate.slots,
                            })
                          }
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="snap-capture-btn"
                      disabled={sequenceRunning}
                      onClick={() =>
                        onEmit?.('snap-capture', {
                          room: roomCode,
                          timerSec: snapState?.timerSec === 5 ? 5 : 3,
                          totalSlots: activeTemplate.slots,
                        })
                      }
                    >
                      <Camera size={16} />
                      {countdown !== null
                        ? `Shot ${(activeSlotInfo?.slotIndex ?? 0) + 1}/${activeSlotInfo?.totalSlots ?? activeTemplate.slots} in ${countdown}…`
                        : sequenceRunning
                          ? 'Capturing sequence…'
                          : `Capture ${activeTemplate.slots} ${activeTemplate.slots === 1 ? 'Photo' : 'Photos'}`}
                    </button>
                    {lastCapturedIdx !== null && !sequenceRunning && (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() =>
                          onEmit?.('snap-retake-slot', {
                            room: roomCode,
                            slotIndex: lastCapturedIdx,
                            timerSec: snapState?.timerSec === 5 ? 5 : 3,
                          })
                        }
                      >
                        <RotateCcw size={14} /> Retake Current (#{lastCapturedIdx + 1})
                      </button>
                    )}
                    {filledCount > 0 && !sequenceRunning && (
                      <>
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => onEmit?.('snap-retake', { room: roomCode, mode: 'all' })}
                        >
                          <RotateCcw size={14} /> Retake Sequence
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => onEmit?.('snap-retake', { room: roomCode, mode: 'clear' })}
                        >
                          <Trash2 size={14} /> Clear All
                        </button>
                      </>
                    )}
                    {isComplete && !processingCapture && (
                      <>
                        <button type="button" className="secondary" onClick={() => setEditing(true)}>
                          <Edit3 size={14} /> Edit Photo
                        </button>
                        <button type="button" className="snap-download-btn" onClick={handleDownload}>
                          <Download size={14} /> Download Photo
                        </button>
                      </>
                    )}
                  </div>
                  {filledCount > 0 && !isComplete && !sequenceRunning && (
                    <label className="snap-partial-check">
                      <input
                        type="checkbox"
                        checked={allowPartialSave}
                        onChange={(e) => {
                          setAllowPartialSave(e.target.checked)
                          if (e.target.checked) composeFinalTemplateImage(capturedSlots, activeTemplate)
                        }}
                      />
                      <span>Allow partial save ({filledCount}/{activeTemplate.slots} captured)</span>
                      {allowPartialSave && (
                        <button type="button" className="snap-download-btn" onClick={handleDownload}>
                          <Download size={13} /> Save Partial
                        </button>
                      )}
                    </label>
                  )}
                </div>

                <div className="snap-preview-panel">
                  <div className="snap-panel-label">
                    {isComplete && capturedImage
                      ? 'Completed Composition (Private — not saved to server)'
                      : `Template Slots (${filledCount}/${activeTemplate.slots} captured)`}
                  </div>
                  {isComplete && capturedImage ? (
                    <img src={editedDataUrl || capturedImage} alt="Captured Photo Booth" className="snap-captured-img" />
                  ) : (
                    <div
                      className={`snap-composition-mockup cols-${activeTemplate.cols}`}
                      style={{ background: activeTemplate.bg, color: activeTemplate.accent }}
                    >
                      <div className="snap-mockup-head">{activeTemplate.name}</div>
                      <div className="snap-mockup-slots" style={{ gridTemplateColumns: `repeat(${activeTemplate.cols}, 1fr)` }}>
                        {Array.from({ length: activeTemplate.slots }).map((_, idx) => {
                          const slotUrl = capturedSlots[idx]
                          return (
                            <div key={idx} className="snap-mockup-slot">
                              {slotUrl ? (
                                <div className="snap-slot-filled">
                                  <img src={slotUrl} alt={`Shot ${idx + 1}`} className="snap-slot-thumb" />
                                  {!sequenceRunning && (
                                    <button
                                      type="button"
                                      className="snap-slot-retake-btn"
                                      title={`Retake photo ${idx + 1}`}
                                      onClick={() =>
                                        onEmit?.('snap-retake-slot', {
                                          room: roomCode,
                                          slotIndex: idx,
                                          timerSec: snapState?.timerSec === 5 ? 5 : 3,
                                        })
                                      }
                                    >
                                      <RotateCcw size={11} />
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <>
                                  <span>Photo {idx + 1}</span>
                                  <small>{peopleList.length} {peopleList.length === 1 ? 'person' : 'people'}</small>
                                </>
                              )}
                            </div>
                          )
                        })}
                      </div>
                      <div className="snap-mockup-foot">{activeTemplate.aspect}</div>
                    </div>
                  )}
                </div>
              </div>

              <div className="snap-templates-strip">
                {visibleTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    disabled={sequenceRunning}
                    className={`snap-template-card ${activeTemplate.id === tpl.id ? 'selected' : ''}`}
                    onClick={() =>
                      onEmit?.('snap-update', {
                        room: roomCode,
                        templateId: tpl.id,
                        totalSlots: tpl.slots,
                      })
                    }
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
                    <small className="snap-tpl-aspect">{tpl.slots} {tpl.slots === 1 ? 'photo' : 'photos'} • {tpl.aspect}</small>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="snap-editor-grid">
              <div className="snap-editor-canvas-wrap">
                <div
                  ref={editorStageRef}
                  className="snap-editor-stage"
                  onPointerMove={handleStickerPointerMove}
                  onPointerUp={handleStickerPointerUp}
                  onPointerCancel={handleStickerPointerUp}
                >
                  <canvas ref={editorCanvasRef} className="snap-editor-canvas" />
                  <div className="snap-sticker-overlay">
                    {editor.stickers.map((st) => {
                      const left = draggingSticker?.id === st.id ? draggingSticker.x : st.x
                      const top = draggingSticker?.id === st.id ? draggingSticker.y : st.y
                      return (
                        <div
                          key={st.id}
                          role="button"
                          tabIndex={0}
                          className={`snap-sticker-handle ${selectedStickerId === st.id ? 'selected' : ''}`}
                          style={{
                            left: `${left}%`,
                            top: `${top}%`,
                            transform: `translate(-50%, -50%) rotate(${st.rotation || 0}deg)`,
                          }}
                          onPointerDown={(e) => {
                            e.preventDefault()
                            e.currentTarget.setPointerCapture?.(e.pointerId)
                            setSelectedStickerId(st.id)
                            setDraggingSticker({ id: st.id, x: st.x, y: st.y })
                          }}
                          title="Drag to move sticker"
                        />
                      )
                    })}
                  </div>
                </div>
                <div className="snap-editor-bottom-actions">
                  <button type="button" className="secondary" onClick={() => setEditing(false)}>
                    Back to Preview
                  </button>
                  <button type="button" className="secondary" disabled={!undoStack.length} onClick={handleUndo}>
                    <Undo2 size={14} /> Undo
                  </button>
                  <button type="button" className="secondary" disabled={!redoStack.length} onClick={handleRedo}>
                    <Redo2 size={14} /> Redo
                  </button>
                  <button type="button" className="secondary" onClick={handleResetEditor}>
                    <RotateCcw size={14} /> Reset
                  </button>
                  <button type="button" className="snap-download-btn" onClick={handleDownload}>
                    <Download size={14} /> Download Photo
                  </button>
                </div>
              </div>

              <div className="snap-editor-tools">
                <div className="snap-tool-section">
                  <h4>🎨 Card Color</h4>
                  <div className="snap-color-grid">
                    {CARD_COLORS.map((c) => {
                      const active = (editor.cardColor || null) === c.color
                      return (
                        <button
                          key={c.id}
                          type="button"
                          className={`snap-color-swatch ${active ? 'active' : ''}`}
                          title={c.label}
                          onClick={() => commitEditor({ cardColor: c.color })}
                          style={{ background: c.color || activeTemplate.bg }}
                        >
                          {c.color === null ? 'Orig' : ''}
                        </button>
                      )
                    })}
                    <label className="snap-color-custom" title="Custom card color">
                      <span>Custom</span>
                      <input
                        type="color"
                        value={editor.cardColor || activeTemplate.bg || '#ffffff'}
                        onChange={(e) => commitEditor({ cardColor: e.target.value })}
                      />
                    </label>
                    {editor.cardColor && (
                      <button
                        type="button"
                        className="secondary snap-color-reset"
                        onClick={() => commitEditor({ cardColor: null })}
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                <div className="snap-tool-section">
                  <h4><Sparkles size={14} /> Filters</h4>
                  <div className="snap-chip-grid">
                    {FILTERS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={`snap-chip ${editor.filterId === f.id ? 'active' : ''}`}
                        onClick={() => commitEditor({ filterId: f.id })}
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
                        className={`snap-chip ${editor.frameId === fr.id ? 'active' : ''}`}
                        onClick={() => commitEditor({ frameId: fr.id })}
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
                    <div className="snap-emoji-plus-row">
                      <button
                        type="button"
                        className={`secondary snap-emoji-plus-btn ${textStickerOpen ? 'active' : ''}`}
                        onClick={() => {
                          setTextStickerError('')
                          setTextStickerOpen((o) => !o)
                          if (textStickerTipVisible) {
                            setTextStickerTipVisible(false)
                            try { window.localStorage.setItem('faceplay_text_sticker_tip_seen', '1') } catch {}
                          }
                        }}
                      >
                        <Type size={14} /> Text &amp; Stickers
                      </button>
                    </div>
                    {textStickerTipVisible && (
                      <div className="snap-text-sticker-tip" role="status">
                        <span>Make your photos more personal! Add your own text, emojis, and fun stickers anywhere on your photo. ✨</span>
                        <button
                          type="button"
                          className="fp-home-guide-close"
                          aria-label="Dismiss tip"
                          onClick={() => {
                            setTextStickerTipVisible(false)
                            try { window.localStorage.setItem('faceplay_text_sticker_tip_seen', '1') } catch {}
                          }}
                        >
                          ×
                        </button>
                      </div>
                    )}
                    {textStickerOpen && (
                      <div className="snap-text-sticker-box">
                        <div className="snap-text-sticker-title">Create Your Own Sticker ✨</div>
                        <div className="snap-text-sticker-row">
                          <input
                            type="text"
                            value={textStickerInput}
                            onChange={(e) => {
                              setTextStickerInput(e.target.value)
                              if (textStickerError) setTextStickerError('')
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault()
                                addTextSticker()
                              }
                            }}
                            placeholder="Type anything you want..."
                            maxLength={48}
                            autoFocus
                          />
                          <button type="button" className="primary" onClick={addTextSticker}>
                            Add Sticker
                          </button>
                        </div>
                        {textStickerError && <small className="fp-field-error">{textStickerError}</small>}
                      </div>
                    )}
                    {editor.stickers.length > 0 && (
                      <button type="button" className="secondary" onClick={() => { setSelectedStickerId(null); commitEditor({ stickers: [] }) }}>
                        Clear Stickers ({editor.stickers.length})
                      </button>
                    )}
                    {(() => {
                      const sel = editor.stickers.find((s) => s.id === selectedStickerId)
                      if (!sel) return editor.stickers.length > 0 ? <small className="snap-sticker-hint">Tip: Drag any sticker on the photo to move it, or tap it to resize/rotate/delete.</small> : null
                      return (
                        <div className="snap-sticker-inspector">
                          <div className="snap-sticker-inspector-head">
                            <span>Selected: {sel.emoji}</span>
                            <button
                              type="button"
                              className="secondary"
                              onClick={() => {
                                setSelectedStickerId(null)
                                commitEditor((prev) => ({
                                  ...prev,
                                  stickers: prev.stickers.filter((s) => s.id !== sel.id),
                                }))
                              }}
                            >
                              <Trash2 size={12} /> Delete
                            </button>
                          </div>
                          <label className="snap-slider-row">
                            <span>Sticker Size ({sel.size || 56}px)</span>
                            <input
                              type="range"
                              min="24"
                              max="140"
                              value={sel.size || 56}
                              onChange={(e) => {
                                const size = Number(e.target.value)
                                commitEditor((prev) => ({
                                  ...prev,
                                  stickers: prev.stickers.map((s) => (s.id === sel.id ? { ...s, size } : s)),
                                }))
                              }}
                            />
                          </label>
                          <label className="snap-slider-row">
                            <span>Sticker Rotate ({sel.rotation || 0}°)</span>
                            <input
                              type="range"
                              min="-180"
                              max="180"
                              value={sel.rotation || 0}
                              onChange={(e) => {
                                const rotation = Number(e.target.value)
                                commitEditor((prev) => ({
                                  ...prev,
                                  stickers: prev.stickers.map((s) => (s.id === sel.id ? { ...s, rotation } : s)),
                                }))
                              }}
                            />
                          </label>
                        </div>
                      )
                    })()}
                  </div>
                </div>

                <div className="snap-tool-section">
                  <h4>Caption</h4>
                  <input
                    type="text"
                    value={editor.caption}
                    onChange={(e) => commitEditor({ caption: e.target.value })}
                    placeholder="Add a photo caption..."
                    maxLength={60}
                  />
                </div>

                <div className="snap-tool-section">
                  <h4>Adjustments, Crop & Rotate</h4>
                  <label className="snap-slider-row">
                    <span>Brightness ({editor.brightness}%)</span>
                    <input
                      type="range"
                      min="60"
                      max="150"
                      value={editor.brightness}
                      onChange={(e) => commitEditor({ brightness: Number(e.target.value) })}
                    />
                  </label>
                  <label className="snap-slider-row">
                    <span>Contrast ({editor.contrast}%)</span>
                    <input
                      type="range"
                      min="60"
                      max="160"
                      value={editor.contrast}
                      onChange={(e) => commitEditor({ contrast: Number(e.target.value) })}
                    />
                  </label>
                  <label className="snap-slider-row">
                    <span>Crop / Zoom ({editor.cropZoom}%)</span>
                    <input
                      type="range"
                      min="100"
                      max="180"
                      value={editor.cropZoom}
                      onChange={(e) => commitEditor({ cropZoom: Number(e.target.value) })}
                    />
                  </label>
                  <label className="snap-slider-row">
                    <span>Reposition X ({editor.offsetX}px)</span>
                    <input
                      type="range"
                      min="-150"
                      max="150"
                      value={editor.offsetX}
                      onChange={(e) => commitEditor({ offsetX: Number(e.target.value) })}
                    />
                  </label>
                  <label className="snap-slider-row">
                    <span>Reposition Y ({editor.offsetY}px)</span>
                    <input
                      type="range"
                      min="-150"
                      max="150"
                      value={editor.offsetY}
                      onChange={(e) => commitEditor({ offsetY: Number(e.target.value) })}
                    />
                  </label>
                  <div className="snap-rotate-row">
                    <button type="button" className="secondary" onClick={() => commitEditor((p) => ({ ...p, rotation: p.rotation - 90 }))}>
                      <RotateCcw size={13} /> -90°
                    </button>
                    <span>Rotate: {editor.rotation}°</span>
                    <button type="button" className="secondary" onClick={() => commitEditor((p) => ({ ...p, rotation: p.rotation + 90 }))}>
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
