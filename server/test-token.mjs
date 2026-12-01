import './livekit.js'

async function test() {
  const result = await generateLiveKitToken('test-room', 'test-participant', 'Test Name')
  console.log('Result:', JSON.stringify(result))
}

test().catch(e => console.error('Error:', e))