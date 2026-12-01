name: 03-talking-animation
description: Talking animation implementation - microphone audio analysis driving avatar mouth
metadata:
  type: project
---
## Talking Animation (Requirement 3) - IMPLEMENTED

### Implementation Approach
- Uses MediaStream `AnalyserNode` to capture microphone audio amplitude
- Maps audio amplitude to avatar `jaw` parameter for mouth opening/closing
- Audio processing is client-side only, no frames transmitted

### Code Changes in `client/src/App.jsx`

1. **Add audio level state** (after line 33):
   ```javascript
   const [audioLevel, setAudioLevel] = useState(0)
   ```

2. **Set up audio analyser in `enableAnalysis()`** (after hand landmarker init):
   ```javascript
   // Set up audio analysis for talking animation
   if (streamRef.current && !analyserRef.current) {
     const audioContext = new (window.AudioContext || window.webkitAudioContext)()
     const analyser = audioContext.createAnalyser()
     analyser.fftSize = 256
     analyserRef.current = analyser
     audioContext.createMediaStreamSource(streamRef.current).connect(analyser)
   }
   ```

3. **Add audio analysis loop in `detect()` function**:
   ```javascript
   // Talking animation: extract audio amplitude and drive jaw parameter
   if (analyser) {
     const dataArray = new Float32Array(analyser.frequencyBinCount)
     analyser.getFloatFrequencyData(dataArray)
     const amplitude = dataArray.reduce((sum, val) => sum + Math.abs(val), 0) / dataArray.length
     setAudioLevel(amplitude)
     const normalizedAmplitude = Math.min(amplitude * 10, 1)
     next.jaw = clamp(prev.jaw + (normalizedAmplitude - prev.jaw) * 0.1, 0, 1)
   }
   ```

4. **Cleanup in useEffect** - analyser.disconnect()

### How It Works
- Microphone audio is captured via the existing MediaStream
- An `AnalyserNode` extracts the average amplitude across all frequency bands
- The amplitude is smoothly interpolated toward the `jaw` parameter (mouth open)
- Higher amplitude = more open mouth (talking), lower amplitude = closed mouth (idle)
- The existing `jaw` parameter in the avatar renders the mouth shape

### Limitations
- Single-channel audio analysis (mono)
- Amplitude-based, not pitch/frequency-specific
- May pick up background noise