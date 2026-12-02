// Pure validation helpers for realtime events (no dependencies, unit-testable).
export const AVATAR_IDS = [
  'kai', 'aria', 'leo', 'zoe', 'marcus', 'maya',
  'soren', 'nia', 'axel', 'luna', 'dev', 'chloe'
]
const MODES = new Set(['face', 'avatar'])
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
