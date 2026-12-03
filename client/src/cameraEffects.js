import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision'

export const BACKGROUND_OPTIONS = [
  { id: 'none', label: 'Original / No Background' },
  { id: 'blur', label: 'Background Blur' },
  { id: 'office', label: 'Office' },
  { id: 'library', label: 'Library' },
  { id: 'cafe', label: 'Cafe' },
  { id: 'beach', label: 'Beach' },
  { id: 'custom', label: 'Custom BG' },
]

export const AVATAR_BACKGROUND_OPTIONS = [
  { id: 'none', label: 'Original / Default' },
  { id: 'blur', label: 'Background Blur' },
  { id: 'office', label: 'Office' },
  { id: 'library', label: 'Library' },
  { id: 'cafe', label: 'Cafe' },
  { id: 'beach', label: 'Beach' },
  { id: 'custom', label: 'Custom BG' },
]

export const FILTER_OPTIONS = [
  { id: 'normal', label: 'Normal', css: 'none' },
  { id: 'warm', label: 'Warm', css: 'sepia(0.28) saturate(1.35) brightness(1.04)' },
  { id: 'cool', label: 'Cool', css: 'hue-rotate(14deg) saturate(1.1) contrast(1.04) brightness(1.02)' },
  { id: 'vintage', label: 'Vintage', css: 'sepia(0.45) contrast(1.12) brightness(0.95) saturate(0.85)' },
  { id: 'grayscale', label: 'Grayscale', css: 'grayscale(1) contrast(1.06)' },
  { id: 'bright', label: 'Bright', css: 'brightness(1.18) contrast(1.06) saturate(1.1)' },
]

export function getFilterCss(filterId) {
  return FILTER_OPTIONS.find((f) => f.id === filterId)?.css || 'none'
}

function drawScene(ctx, bgId, w, h) {
  if (bgId === 'office') {
    const wall = ctx.createLinearGradient(0, 0, 0, h)
    wall.addColorStop(0, '#e9edf2')
    wall.addColorStop(1, '#cfd7e3')
    ctx.fillStyle = wall
    ctx.fillRect(0, 0, w, h)

    // Large daylight window
    const winX = w * 0.08
    const winY = h * 0.08
    const winW = w * 0.44
    const winH = h * 0.56
    const sky = ctx.createLinearGradient(winX, winY, winX, winY + winH)
    sky.addColorStop(0, '#c8e3ff')
    sky.addColorStop(1, '#eef6ff')
    ctx.fillStyle = sky
    ctx.fillRect(winX, winY, winW, winH)
    ctx.strokeStyle = '#9aa6b8'
    ctx.lineWidth = 6
    ctx.strokeRect(winX, winY, winW, winH)
    ctx.beginPath()
    ctx.moveTo(winX + winW * 0.5, winY)
    ctx.lineTo(winX + winW * 0.5, winY + winH)
    ctx.stroke()

    // Shelving & indoor plant
    ctx.fillStyle = '#9b7b5b'
    ctx.fillRect(w * 0.62, h * 0.24, w * 0.3, h * 0.025)
    ctx.fillRect(w * 0.62, h * 0.44, w * 0.3, h * 0.025)
    ctx.fillStyle = '#53687e'
    ctx.fillRect(w * 0.65, h * 0.14, w * 0.04, h * 0.1)
    ctx.fillStyle = '#8b5e3c'
    ctx.fillRect(w * 0.71, h * 0.16, w * 0.035, h * 0.08)
    ctx.fillStyle = '#3d7a5a'
    ctx.beginPath()
    ctx.arc(w * 0.86, h * 0.19, w * 0.035, 0, Math.PI * 2)
    ctx.fill()

    // Desk surface
    ctx.fillStyle = '#b48a64'
    ctx.fillRect(0, h * 0.78, w, h * 0.22)
    return
  }

  if (bgId === 'library') {
    const bg = ctx.createLinearGradient(0, 0, 0, h)
    bg.addColorStop(0, '#2c1e16')
    bg.addColorStop(1, '#1a110c')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)

    const bookColors = ['#8c3b32', '#355c7d', '#c06c84', '#6c5b7b', '#a87e41', '#4d6b53']
    for (let row = 0; row < 4; row++) {
      const y = h * (0.14 + row * 0.21)
      ctx.fillStyle = '#4a3121'
      ctx.fillRect(0, y, w, h * 0.028)
      let x = w * 0.03
      let i = row * 7
      while (x < w * 0.96) {
        const bw = w * (0.022 + ((i * 13) % 14) * 0.0014)
        const bh = h * (0.12 + ((i * 7) % 5) * 0.012)
        ctx.fillStyle = bookColors[i % bookColors.length]
        ctx.fillRect(x, y - bh, bw, bh)
        x += bw + 3
        i++
      }
    }

    // Warm lamp glow
    const glow = ctx.createRadialGradient(w * 0.8, h * 0.26, 8, w * 0.8, h * 0.26, w * 0.34)
    glow.addColorStop(0, 'rgba(255, 210, 130, 0.36)')
    glow.addColorStop(1, 'rgba(255, 210, 130, 0)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, w, h)
    return
  }

  if (bgId === 'cafe') {
    const wall = ctx.createLinearGradient(0, 0, 0, h)
    wall.addColorStop(0, '#3a2a24')
    wall.addColorStop(1, '#221713')
    ctx.fillStyle = wall
    ctx.fillRect(0, 0, w, h)

    // Warm brick/wood panels
    ctx.fillStyle = '#4c362c'
    ctx.fillRect(0, h * 0.58, w, h * 0.42)

    // Pendant lights
    ;[0.22, 0.5, 0.78].forEach((px) => {
      const cx = w * px
      ctx.strokeStyle = '#1b120e'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(cx, 0)
      ctx.lineTo(cx, h * 0.18)
      ctx.stroke()

      const glow = ctx.createRadialGradient(cx, h * 0.24, 4, cx, h * 0.24, w * 0.22)
      glow.addColorStop(0, 'rgba(255, 214, 140, 0.55)')
      glow.addColorStop(1, 'rgba(255, 214, 140, 0)')
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, w, h)

      ctx.fillStyle = '#241914'
      ctx.beginPath()
      ctx.arc(cx, h * 0.21, w * 0.045, Math.PI, 0)
      ctx.fill()
    })

    // Menu chalkboard on left
    ctx.fillStyle = '#1d2421'
    ctx.fillRect(w * 0.06, h * 0.32, w * 0.22, h * 0.34)
    ctx.strokeStyle = '#7a5438'
    ctx.lineWidth = 5
    ctx.strokeRect(w * 0.06, h * 0.32, w * 0.22, h * 0.34)
    return
  }

  if (bgId === 'beach') {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.58)
    sky.addColorStop(0, '#4fa9e8')
    sky.addColorStop(1, '#bfe6ff')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h * 0.58)

    // Sun glow
    const sun = ctx.createRadialGradient(w * 0.78, h * 0.2, 6, w * 0.78, h * 0.2, w * 0.24)
    sun.addColorStop(0, '#fff7cc')
    sun.addColorStop(0.25, 'rgba(255, 236, 160, 0.75)')
    sun.addColorStop(1, 'rgba(255, 236, 160, 0)')
    ctx.fillStyle = sun
    ctx.fillRect(0, 0, w, h)

    // Ocean
    const ocean = ctx.createLinearGradient(0, h * 0.52, 0, h * 0.74)
    ocean.addColorStop(0, '#1484b8')
    ocean.addColorStop(1, '#3ec4d6')
    ctx.fillStyle = ocean
    ctx.fillRect(0, h * 0.52, w, h * 0.22)

    // Sand
    const sand = ctx.createLinearGradient(0, h * 0.72, 0, h)
    sand.addColorStop(0, '#f3dba8')
    sand.addColorStop(1, '#dfc084')
    ctx.fillStyle = sand
    ctx.fillRect(0, h * 0.72, w, h * 0.28)
  }
}

export function createCameraEffectProcessor() {
  let segmenter = null
  let segmenterPromise = null
  let closed = false

  const sceneCache = new Map()
  const maskCanvas = document.createElement('canvas')
  const maskCtx = maskCanvas.getContext('2d')
  const personCanvas = document.createElement('canvas')
  const personCtx = personCanvas.getContext('2d')
  const blurCanvas = document.createElement('canvas')
  const blurCtx = blurCanvas.getContext('2d')
  let maskImageData = null

  async function ensureSegmenter() {
    if (closed) return null
    if (segmenter) return segmenter
    if (segmenterPromise) return segmenterPromise

    segmenterPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
      )
      const baseModel =
        'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite'
      let instance = null
      try {
        instance = await ImageSegmenter.createFromOptions(vision, {
          baseOptions: { modelAssetPath: baseModel, delegate: 'GPU' },
          runningMode: 'VIDEO',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        })
      } catch {
        instance = await ImageSegmenter.createFromOptions(vision, {
          baseOptions: { modelAssetPath: baseModel, delegate: 'CPU' },
          runningMode: 'VIDEO',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        })
      }
      if (closed) {
        instance?.close()
        return null
      }
      segmenter = instance
      return segmenter
    })().catch((err) => {
      console.warn('ImageSegmenter initialization failed:', err)
      segmenterPromise = null
      return null
    })

    return segmenterPromise
  }

  function getCachedScene(bgId, w, h) {
    const key = `${bgId}:${w}x${h}`
    let cached = sceneCache.get(key)
    if (!cached) {
      cached = document.createElement('canvas')
      cached.width = w
      cached.height = h
      const sCtx = cached.getContext('2d')
      sCtx.filter = 'blur(3px)'
      drawScene(sCtx, bgId, w, h)
      sCtx.filter = 'none'
      sceneCache.set(key, cached)
    }
    return cached
  }

  function renderFrame(outCtx, video, w, h, bgId, filterId, timestampMs, customImg) {
    if (closed || !video || video.readyState < 2) return
    const filterCss = getFilterCss(filterId)

    // Filter-only fast path (no segmentation needed)
    if (bgId === 'none') {
      outCtx.save()
      outCtx.filter = filterCss
      outCtx.drawImage(video, 0, 0, w, h)
      outCtx.restore()
      return
    }

    // Ensure segmenter is loading in background if not ready yet
    if (!segmenter) {
      ensureSegmenter()
      // Fallback frame while segmenter loads
      outCtx.save()
      outCtx.filter = bgId === 'blur' ? `blur(10px) ${filterCss === 'none' ? '' : filterCss}`.trim() : filterCss
      outCtx.drawImage(video, 0, 0, w, h)
      outCtx.restore()
      return
    }

    let result = null
    try {
      result = segmenter.segmentForVideo(video, timestampMs)
      const masks = result?.confidenceMasks
      if (!masks || masks.length === 0) {
        outCtx.save()
        outCtx.filter = filterCss
        outCtx.drawImage(video, 0, 0, w, h)
        outCtx.restore()
        return
      }

      // Select person confidence mask (index 1 if [background, person], else index 0)
      const labels = typeof segmenter.getLabels === 'function' ? segmenter.getLabels() : []
      const personIdx = masks.length > 1 && labels[1]?.toLowerCase() === 'person' ? 1 : masks.length > 1 ? 1 : 0
      const mask = masks[personIdx]
      const mw = mask.width
      const mh = mask.height
      const probs = mask.getAsFloat32Array()

      if (maskCanvas.width !== mw || maskCanvas.height !== mh) {
        maskCanvas.width = mw
        maskCanvas.height = mh
        maskImageData = maskCtx.createImageData(mw, mh)
      }
      if (personCanvas.width !== w || personCanvas.height !== h) {
        personCanvas.width = w
        personCanvas.height = h
      }

      const data = maskImageData.data
      for (let i = 0; i < probs.length; i++) {
        // Smoothstep around 0.4..0.65 for clean edges
        const p = probs[i]
        const t = p <= 0.38 ? 0 : p >= 0.66 ? 1 : (p - 0.38) / (0.66 - 0.38)
        const alpha = Math.round(t * t * (3 - 2 * t) * 255)
        const off = i * 4
        data[off] = 255
        data[off + 1] = 255
        data[off + 2] = 255
        data[off + 3] = alpha
      }
      maskCtx.putImageData(maskImageData, 0, 0)

      // 1. Draw background onto output canvas
      if (bgId === 'blur') {
        if (blurCanvas.width !== w || blurCanvas.height !== h) {
          blurCanvas.width = w
          blurCanvas.height = h
        }
        blurCtx.save()
        blurCtx.filter = `blur(14px)${filterCss !== 'none' ? ` ${filterCss}` : ''}`
        blurCtx.drawImage(video, 0, 0, w, h)
        blurCtx.restore()
        outCtx.drawImage(blurCanvas, 0, 0, w, h)
      } else if (bgId === 'custom' && customImg && customImg.naturalWidth > 0) {
        const iw = customImg.naturalWidth
        const ih = customImg.naturalHeight
        const scale = Math.max(w / iw, h / ih)
        const dw = iw * scale
        const dh = ih * scale
        outCtx.drawImage(customImg, (w - dw) / 2, (h - dh) / 2, dw, dh)
      } else if (bgId === 'office' || bgId === 'library' || bgId === 'cafe' || bgId === 'beach') {
        const scene = getCachedScene(bgId, w, h)
        outCtx.drawImage(scene, 0, 0, w, h)
      } else {
        outCtx.save()
        outCtx.filter = filterCss
        outCtx.drawImage(video, 0, 0, w, h)
        outCtx.restore()
      }

      // 2. Cut out foreground person with soft mask & optional filter
      personCtx.save()
      personCtx.globalCompositeOperation = 'source-over'
      personCtx.clearRect(0, 0, w, h)
      personCtx.filter = filterCss
      personCtx.drawImage(video, 0, 0, w, h)
      personCtx.filter = 'blur(1.5px)'
      personCtx.globalCompositeOperation = 'destination-in'
      personCtx.drawImage(maskCanvas, 0, 0, w, h)
      personCtx.restore()

      // 3. Composite foreground person over background
      outCtx.drawImage(personCanvas, 0, 0, w, h)
    } catch {
      outCtx.save()
      outCtx.filter = filterCss
      outCtx.drawImage(video, 0, 0, w, h)
      outCtx.restore()
    } finally {
      try {
        result?.close()
      } catch {}
    }
  }

  function renderAvatarBackground(outCtx, bgId, w, h, video, customImg) {
    if (!outCtx || w <= 0 || h <= 0) return
    if (bgId === 'custom' && customImg && customImg.naturalWidth > 0) {
      const iw = customImg.naturalWidth
      const ih = customImg.naturalHeight
      const scale = Math.max(w / iw, h / ih)
      const dw = iw * scale
      const dh = ih * scale
      outCtx.drawImage(customImg, (w - dw) / 2, (h - dh) / 2, dw, dh)
      return
    }
    if (bgId === 'blur' && video && video.readyState >= 2) {
      outCtx.save()
      outCtx.filter = 'blur(16px)'
      outCtx.drawImage(video, 0, 0, w, h)
      outCtx.restore()
      return
    }
    if (bgId === 'office' || bgId === 'library' || bgId === 'cafe' || bgId === 'beach') {
      const scene = getCachedScene(bgId, w, h)
      outCtx.drawImage(scene, 0, 0, w, h)
      return
    }
    outCtx.fillStyle = '#170F16'
    outCtx.fillRect(0, 0, w, h)
  }

  function close() {
    closed = true
    try {
      segmenter?.close()
    } catch {}
    segmenter = null
    segmenterPromise = null
    sceneCache.clear()
  }

  return {
    ensureSegmenter,
    renderFrame,
    renderAvatarBackground,
    close,
  }
}
