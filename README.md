# FacePlay MVP

A rapid prototype for **Option C**: normal private social rooms plus an opt-in interactive reaction mode.

## Included in this starter

- React + Vite landing page and room UI
- Create/join room codes
- Socket.IO room presence, text chat and reaction-event signaling
- Local camera preview using browser permissions
- Optional MediaPipe Face Landmarker blendshape detection
- Local smile/surprise reactions and manual emoji reactions
- Normal / Interactive mode switch
- Responsive dark UI

## Important current limitations

This starter is **not yet a complete multi-person video-call product**. It currently has local camera preview and Socket.IO signaling for room presence, chat and reaction events, but it does not yet implement WebRTC/LiveKit media transport. Other participants appear as placeholders. The next development task is to add LiveKit (recommended) or WebRTC with an SFU.

Facial expression signals are playful interaction triggers, not reliable measurements of emotion. Face analysis is opt-in and runs in the browser. Do not store face images, face templates or inferred emotional profiles.

## Requirements

- Node.js 20 or newer
- npm
- Modern browser with camera support
- Internet access on first run to load MediaPipe WASM/model assets and Google Fonts

## Run on Windows PowerShell

Open PowerShell in the extracted `faceplay-mvp` folder:

```powershell
npm install
npm install --prefix client
npm install --prefix server
npm run dev
```

Open `http://localhost:5173`.

The signaling server runs at `http://localhost:3001`. Test chat/reaction signaling by opening the site in two browser windows and joining the same room code.

Camera access works on `localhost`. For friends on other devices, deploy the client and signaling server with HTTPS/WSS. For actual group video, configure LiveKit Cloud and ask Claude to implement the integration using the prompt in `CLAUDE_PROMPT.md`.

## Quick test

1. Open two browser windows at `http://localhost:5173`.
2. In window 1 create a room and copy the room code.
3. In window 2 enter the same display name or another name and join with that code.
4. Send chat messages and quick reactions.
5. Turn on camera and enable reactions to test local face tracking.

## Suggested next milestone

Implement LiveKit room connection for actual remote audio/video. Use a server-side endpoint to mint short-lived LiveKit access tokens; never expose the LiveKit API secret in the browser.

## Living Avatars and shared effects (added)

**Implemented and tested (headless Chromium with a fake camera and a stubbed face tracker / socket):**

- **Direct Face / Living Avatar switch** in the room, without leaving it.
- **6 selectable SVG avatars** (Goldie, Plum, Mochi, Bolt, Fern, Bruno) animated by blink, smile, mouth open/close, eyebrow raise and approximate head turn/tilt.
- **Local-only tracking**: MediaPipe Face Landmarker blendshapes are mapped to 7 numbers (`blinkL, blinkR, smile, jaw, brow, yaw, pitch`). Only those numbers (about 12 messages per second, avatar mode only) are sent. No images or video are sent.
- **Avatar sync**: other participants see your avatar, and newcomers receive your current mode/avatar.
- **Shared expression effects**: smile gives golden particles and a glow, surprise (mouth open or brows raised) gives expanding rings, and a blink gives a small sparkle. Effects appear for everyone in the room.
- **Cooldowns**: 2.5 s for smile/surprise, 5 s for blink. A **Sensitivity** slider and a **Shared effects** on/off checkbox are provided.
- **Server validation** (`server/validate.js`): the sender must be a member of the room, the payload is whitelisted and clamped (animation numbers only), and events are rate limited. Chat now also requires room membership.

These are playful reactions to observable facial movements, not detection of emotion.

**NOT implemented yet:** LiveKit/WebRTC remote video (remote Direct Face tiles remain placeholders), multiplayer mini-games, registration/login, and head-movement environment effects.

**Not verified:** the real MediaPipe model, the real Socket.IO server with two live browsers, and the real `vite build`. The sandbox had no network. Head-turn direction and pitch calibration are approximations that need checking with a real face.

## Run

```bash
npm run install:all
npm run dev        # server :3001, client :5173
```
