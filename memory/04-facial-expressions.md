name: 04-facial-expressions
description: Enhanced facial expressions implementation
metadata:
  type: project
---
## Facial Expressions (Requirement 4) - IMPLEMENTED

### Implementation Approach
- Expanded blendshape-based facial expression classification beyond the existing smile/surprised/blink
- Uses MediaPipe face blendshape scores to detect: smile, surprised, angry, sad, laughing, confused
- Expression events are emitted via Socket.IO for remote participants

### Code Changes in `client/src/App.jsx`

1. **Updated `reactions` object** with new expression types:
   ```javascript
   const reactions = {
     smile: { emoji: '😊', label: 'Big smile', text: 'is smiling' },
     surprised: { emoji: '😮', label: 'Surprised', text: 'looks surprised' },
     angry: { emoji: '😠', label: 'Angry', text: 'is angry' },
     sad: { emoji: '😢', label: 'Sad', text: 'is sad' },
     laughing: { emoji: '😂', label: 'Laughing', text: 'is laughing' },
     confused: { emoji: '😕', label: 'Confused', text: 'is confused' },
     blink: { emoji: '😉', label: 'Wink', text: 'blinked' },
     neutral: { emoji: '✨', label: 'Sparkle', text: 'is here' }
   }
   ```

2. **Enhanced facial expression classification** in the `detect()` function:
   ```javascript
   // Facial expression classification using blendshape scores
   if (smileScore > 1.0 / sens && jawScore < 0.3) type = 'smile'
   else if (jawScore > 0.55 / sens && browScore < 0.3) type = 'surprised'
   else if (jawScore > 0.55 / sens && browScore > 0.65 / sens) type = 'angry'
   else if (browScore > 0.6 / sens && smileScore < 0.3) type = 'sad'
   else if (browScore > 0.6 / sens && smileScore > 0.8 / sens) type = 'laughing'
   else if (blinkL > 0.7 && blinkR > 0.7 && t - (lastReactionRef.blink || 0) > 5000) { lastReactionRef.blink = t; type = 'blink' }
   else if (jawScore > 0.4 / sens && browScore > 0.5 / sens && !smileScore > 1.0 / sens) type = 'confused'
   ```

### Expression Detection Logic
- **smile**: High mouth corner scores with low jaw opening
- **surprised**: Open jaw with neutral/brow lowering
- **angry**: Open jaw with furrowed brows
- **sad**: Lowered brows with neutral mouth
- **laughing**: Lowered brows with smile (simultaneous)
- **confused**: Furrowed brows without smile

### Socket.IO Integration
- Expression events include `type` and `emoji` for remote participant display
- Throttled at existing ~12Hz rate alongside other avatar state
- Remote avatars update their facial expressions when receiving `reaction` events

### Limitations
- Classification relies on blendshape score thresholds
- Some expressions may be confused under low lighting or partial face occlusion
- Does not replace full blendshape-driven avatar morphing, but provides discrete emotion states