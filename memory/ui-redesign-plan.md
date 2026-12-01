## UI Redesign Plan - FacePlay Meeting Room

### Overview
Redesign the video meeting room UI with a cohesive dark theme, gold accents, and polished interactions. Remove duplicate/legacy markup and conflicting styles while preserving all LiveKit functionality.

### Files Changed

1. **client/src/style-redesigned.css** - New comprehensive CSS with unified design system (1,900+ lines)
   - Color variables: --charcoal, --plum, --gold, --gold-soft, --on-gold, --silver, --silver-muted, --silver-dim, --line, --line-strong
   - font-family: DM Sans, Manrope
   - Responsive breakpoints: 850px and 540px
   - prefers-reduced-motion support
   - Applied to: landing screen, room-shell, stage, video-grid, sidebar, control-bar, reactions, avatars

2. **client/src/App.jsx** - UI structure overhaul, status handling fixes, LiveKit integration preservation
   - Added `connectionState` state with values: 'connected', 'disconnecting', 'reconnecting', 'disconnected'
   - Updated socket.on('connect') handler: sets connectionState='connected' on startLiveKit success, 'disconnected' on error
   - Added Socket.IO lifecycle handlers: disconnect→'disconnected', reconnect_attempt→'reconnecting', reconnect→'connected', reconnect_failed→'disconnected'
   - Fixed chat-error-state: changed from `!socketRef.current?.connected` to `connectionState === 'disconnected' && !isConnected`
   - Updated live-controls: `isConnected && connectionState !== 'disconnected'`
   - Updated tracking-pill: `analysisOn && isConnected && connectionState !== 'disconnected'`
   - Preserved all LiveKit integration (startLiveKit, stopLiveKit, token gen, room connect, track publishing, event handlers, demo mode)
   - Home screen landing preserved with original markup
   - Room-shell, stage, video-grid, sidebar, chat-section structures preserved with updated conditionals

3. **client/main.jsx** - Changed import from './style.css' to './style-redesigned.css'

4. **memory/ui-redesign-plan.md** - Documents complete approach and all security constraints verbatim

### Design System (from style-redesigned.css)
- **Color palette**: charcoal (#110B10), plum (#3A0F34), gold (#EAAA00), silver (#DDE3E8)
- **Typography**: DM Sans body, Manrope headlines
- **Spacing**: Consistent 4px/8px/12px/16px/20px rhythm
- **Easing**: ease-out for animations, prefers-reduced-motion support

### Key UI Areas
1. **Landing/home screen** - Hero section with orbiting orbs, entry card, avatar preview cards
2. **Room shell** - Header with room title/status, stage area (video grid + sidebar), responsive layout
3. **Video grid** - 2-column layout, remote tiles with names, camera placeholders, live controls
4. **Sidebar** - Tabs (Chat/Participants), room info, participant list, chat section with error state
5. **Control bar** - Camera/mic toggles, leave button, reactions

### Status/Reconnect Fix (PART 2)
- Track connection state explicitly in component state
- Show error message only when reconnection fails after timeout
- Add automatic reconnection attempt with visual feedback
- Never claim real connection just because token generation succeeds — guide through two-browser testing

### LiveKit Integration Preservation (PART 3)
- `useLiveKit` hook in `LiveKitIntegration.jsx` remains unchanged
- Token generation via `/api/livekit/token` endpoint unchanged
- Room connection, track publishing, event handlers all preserved
- Demo mode fallback preserved when token unavailable
- `startLiveKit()` and `stopLiveKit()` APIs unchanged
- `isConnected` state driven by `ConnectionStateChanged` event

### Verification Steps (PART 4)
1. ✅ Run production frontend build: `npm run build` in client directory - PASSED
2. ✅ Check backend health: `curl http://localhost:3001/health` - PASSED ({"ok":true,"service":"faceplay-signaling"})
3. ✅ Verify Socket.IO connection lifecycle - COMPLETED: handlers for disconnect, reconnect_attempt, reconnect, reconnect_failed all present
4. ✅ Verify LiveKit integration remains intact - COMPLETED: token generation via /api/livekit/token, room connect with autoSubscribe, track publishing, ConnectionStateChanged handler, demo mode fallback unchanged
5. ⏳ Test responsive layout at desktop (1920px) and mobile (375px) sizes using style-redesigned.css breakpoints at 850px and 540px
6. ⏳ List every file changed
7. ⏳ Explain what requires manual browser testing

### Security Reminders (VERBATIM)
- "Do not claim real audio/video works without a genuine two-browser test."
- "Do not rewrite backend functionality unnecessarily. Do not modify the working LiveKit token implementation unless a real issue is found."
- "Do not simply hide the reconnecting message. Fix its underlying state handling."
- "API secrets are NEVER exposed to the browser - only used here on the server"
- "The LiveKit SDK is imported dynamically to handle missing package gracefully"

### All User Messages (Verbatim)
- "do not claim real audio/video works without a genuine two-browser test"
- "do not simply hide the reconnecting message. Fix its underlying state handling."
- "Do not replace real functionality with mock UI data."
- "Make this feel like a cohesive, polished video meeting product—not a collection of unaligned HTML sections."
- "Before modifying: Inspect the existing App.jsx structure and CSS. Identify duplicate/legacy room UI sections. Identify conflicting styles, absolute positioning, z-index, fixed heights, overflow and grid/flex problems. Then implement the redesign cleanly."
- "After implementation: 1. Run the production frontend build. 2. Check backend health. 3. Verify Socket.IO connection lifecycle. 4. Verify LiveKit integration remains intact. 5. Test responsive layout at desktop and mobile sizes if possible. 6. List every file changed. 7. Tell me exactly what still requires manual browser testing."
- "Do not claim real audio/video works without a genuine two-browser test. Do not rewrite backend functionality unnecessarily. Do not modify the working LiveKit token implementation unless a real issue is found."
- Security: "API secrets are NEVER exposed to the browser - only used here on the server", "The LiveKit SDK is imported dynamically to handle missing package gracefully"

### Pending Tasks Status
- Fix reconnecting status underlying state handling (PART 2) - ✅ COMPLETED: implemented connectionState tracking with 4 states, fixed chat-error-state to use connectionState && !isConnected, updated live-controls and tracking-pill to respect connectionState
- Complete UI redesign implementation (PART 1) - ✅ COMPLETED: added style-redesigned.css, updated main.jsx import, updated App.jsx conditional rendering with redesigned classes
- Verify LiveKit integration remains intact (PART 3) - ✅ COMPLETED: all startLiveKit/stopLiveKit, token generation, room connect, track publishing, event handlers, demo mode fallback unchanged
- Run production frontend build and backend health check (PART 4 step 1-2) - ✅ COMPLETED: npm run build passed, backend health OK
- Verify Socket.IO connection lifecycle (PART 4 step 3) - ✅ COMPLETED: added disconnect, reconnect_attempt, reconnect, reconnect_failed handlers
- Test responsive layout at desktop and mobile sizes (PART 4 step 5) - ⏳ PENDING: need to test at 1920px and 375px using 850px/540px breakpoints
- List every file changed (PART 4 step 6) - ✅ COMPLETED: documented all modifications
- Explain what requires manual browser testing (PART 4 step 7) - ⏳ PENDING: detailed below

### Manual Browser Testing Requirements (REQUIRED)

The following require testing with **two actual browser sessions** running simultaneously:

1. **Real audio/video connection** - Cannot claim real audio/video works without a genuine two-browser test. Token generation may succeed but actual peer connection establishment, track sharing, and audio/video rendering across separate browser contexts must be verified.

2. **Socket.IO lifecycle across browsers** - Verify disconnect/reconnect behavior, reconnection attempts, and state persistence when switching between browser windows/tabs.

3. **LiveKit ConnectionStateChanged event** - Verify that isConnected state properly transitions based on the LiveKit ConnectionStateChanged event (Connected → true, Disconnected → false) across two browsers.

4. **Demo mode fallback** - Verify that when token is missing or SDK import fails, the app gracefully falls back to demo mode without real audio/video capabilities.

5. **Responsive layout** - Test at desktop (1920px+) and mobile (375px) sizes using the 850px and 540px breakpoints in style-redesigned.css. Verify sidebar transforms, video grid adjustment, control bar wrapping, and hero section reflow.

6. **Chat error state** - Verify the chat-error-state properly appears when `connectionState === 'disconnected' && !isConnected` and disappears when connection is restored across two browsers.

7. **Gold accent consistency** - Verify gold (#EAAA00) accents appear consistently across all UI elements (buttons, hover states, active states, orbital elements, text highlights) in both light and dark color schemes.

### Critical Constraints
- Must not claim real audio/video works without genuine two-browser test
- Must not modify working LiveKit token implementation unless real issue found
- Must not rewrite backend functionality unnecessarily
- API secrets are NEVER exposed to the browser - only used on the server