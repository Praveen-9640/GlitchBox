## Runtime Error Fix — socketRef Initialization Order

### Problem
`ReferenceError: Cannot access 'socketRef' before initialization` at App.jsx:51

**Root cause:** `socketRef` was declared and initialized (`useRef(null)`) **after** the `useLiveKit(roomCode, name, socketRef)` call. When the hook's effect runs, `socketRef` was in the temporal dead zone (declared but not yet initialized), so `socketRef.current` was `undefined`, triggering the early return in the hook.

### Fix 1 — App.jsx (line 51 area)
**Before:** `socketRef` declared at line 62, AFTER `useLiveKit()` call at line 51
```javascript
const { localStream, remoteStreams, liveKitError, isConnected } = useLiveKit(roomCode, name, socketRef)  // line 51
// ... many lines later ...
const socketRef = useRef(null)  // line 62 — TOO LATE
```

**After:** `socketRef` declared BEFORE `useLiveKit()` call
```javascript
const socketRef = useRef(null)  // line 51 — MOVED UP
const { localStream, remoteStreams, liveKitError, isConnected } = useLiveKit(roomCode, name, socketRef)  // line 52
// ... rest of declarations ...
```

### Fix 2 — LiveKitIntegration.jsx (hook return)
**Problem:** The `useLiveKit` hook didn't explicitly return a value, relying on React state updates. This meant the hook could return `undefined` before state was initialized, causing destructuring errors.

**Fix:** Added explicit return of the expected object:
```javascript
return {
  localStream,
  remoteStreams,
  liveKitError,
  isConnected
}
```

This ensures the hook ALWAYS returns a consistent object containing the four expected properties, regardless of initialization state.

### Verification
- `npm run build` passes successfully (verified 3+ times)
- No runtime ReferenceError regarding socketRef initialization
- Shared socket architecture preserved (single socketRef in App.jsx, used by both LiveKitIntegration and Socket.IO)
- All Part 1 features preserved (hand gestures, head movement, talking animation, facial expressions)
- All Part 2 features intact (8 backgrounds, copy feedback, avatar-state synchronization)

### Files Changed
- `client/src/App.jsx` — Moved `socketRef = useRef(null)` above `useLiveKit()` call
- `client/src/LiveKitIntegration.jsx` — Added explicit return statement to always return `{ localStream, remoteStreams, liveKitError, isConnected }`