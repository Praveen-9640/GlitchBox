# Claude Free — FacePlay build prompt

You are a senior full-stack engineer. Work inside this existing FacePlay repository. The user is a beginner and has limited time (2–3 hours). Do not regenerate the project from scratch and do not change the chosen stack without a strong reason.

## Product
FacePlay is a social video-chat experience with two modes:
- Normal mode: ordinary private group video/chat.
- Interactive mode: participants explicitly opt in to local facial-movement tracking; detected visible movements trigger playful reactions/animations for the room.

Facial movements are not proof of actual emotions. Never label participants as happy, sad, angry, etc. Do not store camera frames, face images, face templates or emotional profiles. Camera and face tracking must be separate permissions and must be visibly active only after consent.

## Current repository
- `client/`: React + Vite UI, Socket.IO client, MediaPipe Face Landmarker local detection.
- `server/`: Express + Socket.IO signaling server, room presence, chat and reaction events.
- The UI and signaling work, but remote audio/video is NOT implemented yet.

## Task 1 — inspect before editing
1. Read README.md and inspect all existing files.
2. Run/build the app if tools allow.
3. Fix existing errors before adding features.
4. Preserve the current visual design and working features.

## Task 2 — implement real remote video
Preferred approach: LiveKit.
- Integrate LiveKit React components/client in the frontend.
- Add a backend endpoint that issues short-lived LiveKit room tokens.
- Read LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET from server environment variables only.
- Never expose the API secret in Vite variables or browser code.
- Add `.env.example` files and setup instructions.
- If credentials are unavailable, retain the existing local demo mode and provide a clear setup message. Do not fake remote video.

If LiveKit integration is not feasible without credentials, implement only the best safe incremental improvement possible and explain the limitation. Do not attempt a fragile full mesh WebRTC implementation for group video.

## Task 3 — improve MVP reliability
- Fix room participant list and join/leave state.
- Ensure chat messages are not duplicated for sender.
- Add reconnect/error/loading states.
- Ensure camera and microphone toggles actually control their respective tracks.
- Stop all media tracks and close MediaPipe resources when leaving.
- Avoid repeated reaction spam; add per-user cooldown and deduplication.
- Add a visible indicator when face tracking is active.
- Make mobile layout usable.
- Add clear empty/error states.

## Task 4 — verify
- Run npm install if needed.
- Run frontend production build.
- Run basic server startup/health check.
- Fix all errors you can reproduce.
- Update README with exact commands and configuration.
- Do not claim a feature works unless you tested it.

## Output required
1. Summarize changed files.
2. Give exact PowerShell commands to run.
3. List features that are genuinely working.
4. List features requiring credentials or deployment.
5. Keep the solution beginner-friendly and avoid unnecessary architecture.

## Time constraint
Prioritize a working, demonstrable MVP over adding many features. Do not add AI APIs, subscriptions, payment features, or unrelated features. Keep the current scope.
