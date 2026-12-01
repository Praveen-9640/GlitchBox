name: 00-hand-gestures
description: Hand gesture tracking implementation using MediaPipe Hand Landmarker - COMPLETED
metadata:
  type: project
---

Hand gesture tracking is complete. Features implemented:

- **Finger counting (0-5)**: Using y-coordinate comparison of finger tips (8,12,16,20) vs pip joints (6,10,14,18) with threshold -0.05
- **Thumb detection**: x-coordinate comparison (thumb tip vs ip joint) 
- **Gesture classification**:
  - Fist (0 fingers raised)
  - Peace sign (index+middle raised, right hand only)
  - Thumbs-up (all 5 + thumb spread check > 0.05)
  - Open palm (all 5 + thumb spread ≤ 0.05)
  - Pointing (1 finger extended)
- **Handedness tracking**: Uses handResult.handedness for correct peace sign detection (right hand only)
- **Primary gesture**: Determined by most frequent gesture across both detected hands
- **Throttled emission**: sendAvatarState() called every 80ms (~12Hz) with { handGesture, handedness }
- **Both hands supported**: Processes each detected hand and counts gestures

Code location: client/src/App.jsx
- Line 5-6: HandLandmarker and FilesetResolver imports
- Lines 38-40: State variables handCount, handGesture, handedness
- Lines 164-168: Hand landmarker initialization in enableAnalysis()
- Lines 256-331: Hand gesture detection within detect() useEffect
- Memory file created as project reference