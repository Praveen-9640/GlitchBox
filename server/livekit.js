// LiveKit token generation server endpoint
// API secrets are NEVER exposed to the browser - only used here on the server
// The LiveKit SDK is imported dynamically to handle missing package gracefully
let AccessToken
try {
  AccessToken = (await import('livekit-server-sdk')).AccessToken
} catch (importErr) {
  console.warn('LiveKit server-sdk not available:', importErr.message)
  AccessToken = null
}

let liveKitSDK
if (AccessToken) {
  try {
    const apiKey = process.env.LIVEKIT_API_KEY
    const apiSecret = process.env.LIVEKIT_API_SECRET
    if (apiKey && apiSecret) {
      liveKitSDK = new AccessToken(apiKey, apiSecret)
    }
  } catch (e) {
    console.warn('LiveKit SDK initialization failed:', e)
    liveKitSDK = null
  }
} else {
  console.warn('LiveKit server-sdk import failed - token endpoint will use demo mode')
}

export async function generateLiveKitToken(roomName, participantIdentity, participantName) {
  const apiKey = process.env.LIVEKIT_API_KEY
  const apiSecret = process.env.LIVEKIT_API_SECRET

  // If LiveKit SDK or credentials are not configured, return demo mode message
  if (!AccessToken || !apiKey || !apiSecret) {
    return {
      success: false,
      message: 'LiveKit not configured - use demo mode',
      token: null
    }
  }

  try {
    // Create a fresh AccessToken per request so concurrent users never overwrite each other
    const token = new AccessToken(apiKey, apiSecret, {
      identity: participantIdentity,
      name: participantName || participantIdentity
    })
    token.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canUpdateOwnMetadata: true,
      canDeleteOwnMetadata: true,
    })

    return {
      success: true,
      token: await token.toJwt(),
      message: 'LiveKit token generated'
    }
  } catch (err) {
    console.error('LiveKit token generation error:', err)
    return {
      success: false,
      message: 'Failed to generate LiveKit token',
      token: null
    }
  }
}