## UI Reorg Plan

### Structural Changes to client/src/App.jsx

1. **room-layout wrapper**: Wrapped `<section className="stage">` and `<aside className="sidebar">` in `<div className="room-layout">` to enable CSS grid layout with `grid-template-columns: 1fr 330px` from style-redesigned.css.

2. **Removed inline live-controls**: Removed the `{isConnected && connectionState !== 'disconnected' && (<div className="live-controls">...</div>)}` overlay from inside the local video tile.

3. **Added control-bar below video stage**: New `<div className="control-bar">` section containing:
   - Camera toggle button with "Camera" label
   - Mic toggle button with "Mic" label
   - Leave button
   - Gated on `isConnected && connectionState !== 'disconnected'`

4. **Connection state correctness fix**: Removed premature `setConnectionState('connected')` from socket 'connect' handler. Now `isConnected` is driven by LiveKit's `ConnectionStateChanged` event rather than startLiveKit() resolving.

### CSS Classes Used (from style-redesigned.css):
- `.room-layout` — grid container with `grid-template-columns: 1fr 330px`
- `.control-bar` — control bar with gap:12px, padding:18px 0 10px
- `.control` — individual control button styling
- `.leave-btn` — red leave button styling
- Mobile breakpoints at 850px and 540px remain unchanged

### Verification:
- ✅ `npm run build` passes
- ✅ Dist CSS contains redesigned selectors
- ⏳ Manual browser testing required (two-browser sessions) for:
  - Real audio/video connection
  - Socket.IO lifecycle
  - LiveKit ConnectionStateChanged event
  - Demo mode fallback
  - Responsive layout at desktop/mobile
  - Chat error state
  - Gold accent consistency