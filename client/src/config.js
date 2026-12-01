const DEFAULT_PROD_BACKEND = 'https://glitchbox-vrja.onrender.com'
const DEFAULT_LOCAL_BACKEND = 'http://localhost:3001'
const DEFAULT_PROD_LIVEKIT = 'wss://face-play-chmzr6k2.livekit.cloud'
const DEFAULT_LOCAL_LIVEKIT = 'wss://localhost:7880'

export function isLocalHost() {
  if (typeof window === 'undefined') return false
  const h = window.location.hostname
  return h === 'localhost' || h === '127.0.0.1'
}

function isLocalUrl(url) {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url) ||
    /^wss?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url)
}

export function getBackendUrl() {
  const envUrl = (import.meta.env.VITE_SOCKET_IO_URL || import.meta.env.VITE_SERVER_URL || '').trim().replace(/\/+$/, '')
  if (isLocalHost()) {
    return envUrl || DEFAULT_LOCAL_BACKEND
  }
  if (envUrl && !isLocalUrl(envUrl)) {
    return envUrl
  }
  return DEFAULT_PROD_BACKEND
}

export function getTokenEndpoint(params) {
  const query = params.toString()
  if (isLocalHost()) {
    return `/api/livekit/token?${query}`
  }
  return `${getBackendUrl()}/api/livekit/token?${query}`
}

export function getLiveKitUrl() {
  const envUrl = (import.meta.env.VITE_LIVEKIT_URL || '').trim()
  if (isLocalHost()) {
    return envUrl || DEFAULT_LOCAL_LIVEKIT
  }
  if (envUrl && !isLocalUrl(envUrl)) {
    return envUrl
  }
  return DEFAULT_PROD_LIVEKIT
}
