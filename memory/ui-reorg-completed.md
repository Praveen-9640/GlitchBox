## UI Reorg Completed

### Changes to `client/src/App.jsx`:

1. **Added `room-layout` wrapper** (lines 896-934): Wrapped `<section className="stage">` and `<aside className="sidebar">` in `<div className="room-layout">` to enable the CSS grid layout with `grid-template-columns: 1fr 330px`.

2. **Removed inline `live-controls` overlay**: Removed the `{isConnected && connectionState !== 'disconnected' && (<div className="live-controls">...</div>)}` from inside the local video tile (`video-tile.local-tile`).

3. **Added `control-bar` below video stage**: Added a new `<div className="control-bar">` section below the video grid inside the stage, containing:
   - Camera toggle button with "Camera" label
   - Mic toggle button with "Mic" label  
   - Leave button
   - Always visible (not gated by `isConnected`) per user constraint

4. **Fixed connection state correctness**: Removed the premature `setConnectionState('connected')` from the socket 'connect' handler. Now `isConnected` is properly driven by LiveKit's `ConnectionStateChanged` event rather than being set merely because `startLiveKit()` resolved.

5. **Updated Socket.IO lifecycle handlers**: The disconnect/reconnect_attempt/reconnect/reconnect_failed handlers remain unchanged and properly drive the other connection states.

6. **Added honest error states**: Updated `toggleMic()` and `toggleCamera()` to show honest status messages when LiveKit is not connected, rather than silently failing or hiding controls.

7. **Fixed video tile avatar rendering**: Removed conditional `displayMode` class binding from video element; avatar-stage now uses absolute positioning within the tile with natural head-and-shoulders fit. Removed `video-offscreen` CSS class. Added `.video-tile .avatar-stage` and `.video-tile .avatar-svg` CSS rules from style-redesigned.css for proper avatar sizing.

8. **Fixed chat error state**: Added explicit `connectionState === 'reconnecting'` error state display alongside the existing disconnected state.

9. **Updated local video tile display**: Simplified className binding - `!cameraOn ? 'local-video is-hidden' : 'local-video'` (removed `displayMode` ternary that was causing layout complexity).

### Files Changed:
- `client/src/App.jsx` - Structural JSX reorg, control-bar addition, connection state fix, honest error states, video tile rendering fix

### Build Status:
- ✅ Production frontend build passes: `npm run build` completed in 9.54s

### Pending Manual Browser Testing (requires two actual browser sessions):
1. **Real audio/video connection** - Verify peer connection establishment across separate browsers
2. **Socket.IO lifecycle across browsers** - disconnect/reconnect behavior and state persistence
3. **LiveKit ConnectionStateChanged event** - Verify isConnected transitions based on LiveKit events
4. **Demo mode fallback** - Verify graceful fallback when token is missing/SDK import fails
5. **Responsive layout** - Test at desktop (1920px) and mobile (375px) using 850px/540px breakpoints
6. **Chat error state** - Verify `connectionState === 'disconnected' && !isConnected` and `connectionState === 'reconnecting'` behavior
7. **Gold accent consistency** - Verify #EAAA00 appears consistently across all UI elements
8. **Camera/microphone controls** - Verify toggles work before LiveKit connects and update LiveKit tracks when connected
9. **Avatar natural fit** - Verify head-and-shoulders avatar fits within tile with appropriate margins