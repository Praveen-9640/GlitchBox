// LiveKit token generation helper
// API secrets are NEVER exposed to the browser - only used here on the server.
let AccessToken = null
try {
  AccessToken = (await import('livekit-server-sdk')).AccessToken
} catch (importErr) {
  console.warn('LiveKit server-sdk not available:', importErr.message)
}

export function getLiveKitConfigStatus() {
  const url = process.env.LIVEKIT_URL?.trim() || ''
  const key = process.env.LIVEKIT_API_KEY?.trim() || ''
  const secret = process.env.LIVEKIT_API_SECRET?.trim() || ''
  const missing = []
  if (!url) missing.push('LIVEKIT_URL')
  if (!key) missing.push('LIVEKIT_API_KEY')
  if (!secret) missing.push('LIVEKIT_API_SECRET')
  let livekitHost = null
  try {
    if (url) livekitHost = new URL(url).host
  } catch {
    livekitHost = 'invalid-url'
  }
  return {
    configured: Boolean(AccessToken) && missing.length === 0,
    sdkAvailable: Boolean(AccessToken),
    hasUrl: Boolean(url),
    hasKey: Boolean(key),
    hasSecret: Boolean(secret),
    livekitHost,
    keyPrefix: key ? `${key.slice(0, 4)}...` : null,
    missing
  }
}

export async function generateLiveKitToken(roomName, participantIdentity, participantName) {
  const livekitUrl = process.env.LIVEKIT_URL?.trim()
  const apiKey = process.env.LIVEKIT_API_KEY?.trim()
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim()

  if (!AccessToken) {
    return {
      success: false,
      statusCode: 500,
      message: 'LiveKit server SDK is not installed on the backend',
      token: null,
      url: null
    }
  }

  const missing = []
  if (!livekitUrl) missing.push('LIVEKIT_URL')
  if (!apiKey) missing.push('LIVEKIT_API_KEY')
  if (!apiSecret) missing.push('LIVEKIT_API_SECRET')

  if (missing.length > 0) {
    return {
      success: false,
      statusCode: 503,
      message: `LiveKit is not configured on the backend (missing: ${missing.join(', ')})`,
      token: null,
      url: null
    }
  }

  if (!/^wss?:\/\/.+/i.test(livekitUrl)) {
    return {
      success: false,
      statusCode: 500,
      message: 'Invalid LIVEKIT_URL format on backend (expected wss:// or ws://)',
      token: null,
      url: null
    }
  }

  try {
    // Create a fresh AccessToken per request so concurrent users never overwrite each other
    const token = new AccessToken(apiKey, apiSecret, {
      identity: String(participantIdentity),
      name: String(participantName || participantIdentity),
      ttl: '2h'
    })
    token.addGrant({
      roomJoin: true,
      room: String(roomName),
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
      canUpdateOwnMetadata: true,
      canDeleteOwnMetadata: true
    })

    return {
      success: true,
      statusCode: 200,
      token: await token.toJwt(),
      url: livekitUrl,
      message: 'LiveKit token generated'
    }
  } catch (err) {
    console.error('LiveKit token generation error:', err?.message || 'Unknown error')
    return {
      success: false,
      statusCode: 500,
      message: 'Failed to generate LiveKit token',
      token: null,
      url: null
    }
  }
}
