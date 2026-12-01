import express from 'express'
import { createServer } from 'node:http'
import './livekit.js'

const app = express()
app.use(express.json())

app.get('/health', (_, res) => res.json({ ok: true, service: 'faceplay-signaling' }))

app.get('/api/livekit/token', async (req, res) => {
  try {
    const result = await generateLiveKitToken(req.query.room, req.query.participantIdentity, req.query.participantName)
    console.log('Token result:', JSON.stringify(result))
    console.log('Result type:', typeof result, 'isJSON:', typeof result === 'object')
    res.json(result)
  } catch (e) {
    console.error('Token error:', e)
    res.status(500).json({ error: 'Failed to generate LiveKit token' })
  }
})

// Catch-all 404 handler
app.use((req, res) => {
  console.log('404 caught for:', req.method, req.url)
  res.status(404).send('<html><body>Not Found</body></html>')
})

const httpServer = createServer(app)
httpServer.listen(0, () => {
  const port = httpServer.address().port
  console.log('Test server running on port', port)

  // Test the token endpoint
  fetch(`http://localhost:${port}/api/livekit/token?room=test&participantIdentity=test`)
    .then(r => {
      console.log('Response status:', r.status)
      return r.text()
    })
    .then(text => {
      console.log('Response body:', text.substring(0, 300))
      console.log('Content-Type:', r.headers.get('content-type'))
    })
    .then(() => {
      // Also test with browser-acceptable headers
      fetch(`http://localhost:${port}/api/livekit/token?room=test&participantIdentity=test`, {
        headers: { 'Accept': 'application/json' }
      })
        .then(r => {
          console.log('JSON accept response status:', r.status)
          return r.text()
        })
        .then(text => {
          console.log('JSON accept response body:', text.substring(0, 300))
          console.log('JSON accept Content-Type:', r.headers.get('content-type'))
        })
        .then(() => httpServer.close())
        .then(() => console.log('Test complete'))
    })
})