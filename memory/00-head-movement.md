name: 00-head-movement
description: Head movement following implementation - COMPLETED
metadata:
  type: project
---

Head movement tracking is complete. Features implemented:

- **Head pose estimation**: Using MediaPipe Face Landmarker nose position relative to eyes for yaw/pitch calculation
- **Smoothing**: Exponential moving average (EMA) factor 0.1 for pitch tracking stability
- **Neutral return logic**: Gradual return to neutral (0,0) when extreme movement stops (|pitch| < 0.3 and |yaw| < 0.3)
- **Head movement parameters**: yaw (left/right) and pitch (up/down with smooth neutral return)
- **Socket.IO synchronization**: Head state included in avatar-state emission every ~12Hz
- **Remote participant support**: Other participants' head movements shared and applied to their avatars

Code changes:
- client/src/App.jsx: Added headYawRef/headPitchRef smoothing state, updated pose calculation with neutral return, included yaw/pitch in sendAvatarState()
- client/src/LiveKitIntegration.jsx: Handles incoming avatar-state with yaw/pitch for remote participants
- client/src/Avatar.jsx: Updated to use params.yaw and params.pitch in transform and eye gaze

Head movement mapping:
- Yaw: Left/right head tilt, avatar mirrors like selfie view (negated)
- Pitch: Up/down head tilt, with smooth exponential return to neutral when centered
- Emission throttled at ~12Hz (every 80ms) to match existing animation state pattern