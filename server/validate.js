// Pure validation helpers for realtime events (no dependencies, unit-testable).
export const AVATAR_IDS = [
  'kai', 'aria', 'leo', 'zoe', 'marcus', 'maya',
  'soren', 'nia', 'axel', 'luna', 'dev', 'chloe'
]
const MODES = new Set(['face', 'avatar'])
const AVATAR_BGS = new Set(['none', 'blur', 'office', 'library', 'cafe', 'beach', 'custom'])
const FX_TYPES = new Set(['smile', 'surprised', 'angry', 'sad', 'laughing', 'confused', 'blink'])
const num = (n, lo, hi) => {
  n = Number(n)
  if (!Number.isFinite(n)) n = 0
  return Math.round(Math.min(hi, Math.max(lo, n)) * 100) / 100
}

// Only animation parameters are accepted: never images, never arbitrary payloads.
export function sanitizeAvatarState(d) {
  if (!d || typeof d !== 'object') return null
  if (!MODES.has(d.mode) || !AVATAR_IDS.includes(d.avatarId)) return null
  const p = d.p && typeof d.p === 'object' ? d.p : {}
  return {
    mode: d.mode,
    avatarId: d.avatarId,
    bg: AVATAR_BGS.has(d.bg) ? d.bg : 'none',
    p: {
      blinkL: num(p.blinkL, 0, 1),
      blinkR: num(p.blinkR, 0, 1),
      smile: num(p.smile, 0, 1),
      jaw: num(p.jaw, 0, 1),
      brow: num(p.brow, -0.6, 1),
      frown: num(p.frown, 0, 1),
      wide: num(p.wide, 0, 1),
      yaw: num(p.yaw, -1, 1),
      pitch: num(p.pitch, -1, 1),
      posX: num(p.posX, -0.5, 0.5),
      posY: num(p.posY, -0.35, 0.35)
    }
  }
}

export function sanitizeReaction(d) {
  if (!d || typeof d !== 'object') return null
  const type = d.type == null ? undefined : d.type
  if (type !== undefined && !FX_TYPES.has(type)) return null
  if (typeof d.emoji !== 'string' || d.emoji.length === 0 || d.emoji.length > 8) return null
  return { type, emoji: d.emoji }
}

export function createLimiter(minMs) {
  let last = 0
  return () => {
    const n = Date.now()
    if (n - last < minMs) return false
    last = n
    return true
  }
}

export const TOGETHER_TABS = new Set(['browse', 'watch', 'listen', 'games'])

export function sanitizeSafeUrl(raw) {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim().slice(0, 1024)
  if (!trimmed) return ''
  if (/^(javascript|data|vbscript|file|blob):/i.test(trimmed)) return null
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    const parsed = new URL(withProto)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    return parsed.toString()
  } catch {
    return null
  }
}

export function sanitizeTogetherPayload(d) {
  if (!d || typeof d !== 'object') return null
  const tab = TOGETHER_TABS.has(d.tab) ? d.tab : undefined
  const mode = d.mode === 'screen' || d.mode === 'embed' ? d.mode : undefined
  const url = d.url !== undefined ? sanitizeSafeUrl(d.url) : undefined
  if (d.url !== undefined && url === null) return null
  const playing = typeof d.playing === 'boolean' ? d.playing : undefined
  const volume = d.volume !== undefined ? num(d.volume, 0, 1) : undefined
  const currentTime = d.currentTime !== undefined ? num(d.currentTime, 0, 86400) : undefined
  const title = typeof d.title === 'string' ? d.title.trim().slice(0, 120) : undefined
  const artist = typeof d.artist === 'string' ? d.artist.trim().slice(0, 80) : undefined
  return { tab, mode, url, playing, volume, currentTime, title, artist }
}
