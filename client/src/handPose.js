function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v))
}

function dist(a, b) {
  const dx = a.x - b.x
  const dy = a.y - b.y
  const dz = (a.z || 0) - (b.z || 0)
  return Math.sqrt(dx * dx + dy * dy + dz * dz)
}

function fingerExtension(wrist, mcp, pip, tip, palmSize) {
  const dTip = dist(wrist, tip)
  const dPip = dist(wrist, pip)
  const dMcp = dist(wrist, mcp)
  const base = Math.max(palmSize * 0.25, 0.02)
  // Extended finger has tip noticeably farther from wrist than pip & mcp
  const ratio = (dTip - Math.min(dPip, dMcp)) / base
  return clamp((ratio - 0.15) / 1.45, 0, 1)
}

function thumbExtension(landmarks, palmSize) {
  const thumbTip = landmarks[4]
  const thumbMcp = landmarks[2]
  const pinkyMcp = landmarks[17]
  const indexMcp = landmarks[5]
  const refWidth = Math.max(dist(indexMcp, pinkyMcp), palmSize * 0.5, 0.02)
  const spread = dist(thumbTip, pinkyMcp) / refWidth
  const tipFromMcp = dist(thumbTip, thumbMcp) / refWidth
  return clamp((spread * 0.65 + tipFromMcp * 0.35 - 0.72) / 0.85, 0, 1)
}

export function classifyHandGesture(fingers) {
  const [thumb, index, middle, ring, pinky] = fingers
  const open = (v) => v > 0.58
  const closed = (v) => v < 0.36
  const openCount = [index, middle, ring, pinky].filter(open).length

  if (closed(thumb) && closed(index) && closed(middle) && closed(ring) && closed(pinky)) {
    return 'closed_fist'
  }
  if (open(thumb) && closed(index) && closed(middle) && closed(ring) && closed(pinky)) {
    return 'thumbs_up'
  }
  if (open(index) && open(middle) && closed(ring) && closed(pinky)) {
    return 'peace'
  }
  if (open(index) && closed(middle) && closed(ring) && closed(pinky)) {
    return 'pointing'
  }
  if (openCount >= 4 && thumb > 0.45) {
    return 'open_palm'
  }
  return 'natural'
}

export function extractHandPose(landmarks) {
  if (!landmarks || landmarks.length < 21) return null
  const wrist = landmarks[0]
  const middleMcp = landmarks[9]
  const palmSize = Math.max(dist(wrist, middleMcp), 0.04)

  // Mirror X so user's physical movement matches avatar mirror view
  const wx = clamp(1 - wrist.x, 0, 1)
  const wy = clamp(wrist.y, 0, 1)
  const mx = 1 - middleMcp.x
  const my = middleMcp.y

  // 0 rad = fingers pointing straight up
  const rot = clamp(Math.atan2(my - wy, mx - wx) + Math.PI / 2, -Math.PI, Math.PI)

  const thumb = thumbExtension(landmarks, palmSize)
  const index = fingerExtension(wrist, landmarks[5], landmarks[6], landmarks[8], palmSize)
  const middle = fingerExtension(wrist, landmarks[9], landmarks[10], landmarks[12], palmSize)
  const ring = fingerExtension(wrist, landmarks[13], landmarks[14], landmarks[16], palmSize)
  const pinky = fingerExtension(wrist, landmarks[17], landmarks[18], landmarks[20], palmSize)

  const fingers = [
    Math.round(thumb * 100) / 100,
    Math.round(index * 100) / 100,
    Math.round(middle * 100) / 100,
    Math.round(ring * 100) / 100,
    Math.round(pinky * 100) / 100,
  ]

  return {
    p: 1,
    x: Math.round(clamp(1 - middleMcp.x, 0, 1) * 1000) / 1000,
    y: Math.round(clamp(middleMcp.y, 0, 1) * 1000) / 1000,
    r: Math.round(rot * 100) / 100,
    f: fingers,
    g: classifyHandGesture(fingers),
  }
}

export function mapHandsToAvatarSlots(handLandmarks = [], handednessList = []) {
  const poses = []
  for (let i = 0; i < Math.min(handLandmarks.length, 2); i++) {
    const pose = extractHandPose(handLandmarks[i])
    if (pose) poses.push(pose)
  }
  if (poses.length === 0) return { left: null, right: null }
  if (poses.length === 1) {
    const pose = poses[0]
    // Match the avatar shoulder on the same side of the tile so arms never cross awkwardly
    return pose.x < 0.5 ? { left: pose, right: null } : { left: null, right: pose }
  }
  // Two hands detected: assign left-most in mirrored view to left arm and right-most to right arm
  poses.sort((a, b) => a.x - b.x)
  return { left: poses[0], right: poses[1] }
}

export function smoothHandPose(prev, target, alpha = 0.45) {
  if (!target || !target.p) return null
  if (!prev || !prev.p) return target
  // Shortest angular interpolation
  let dr = target.r - prev.r
  while (dr > Math.PI) dr -= Math.PI * 2
  while (dr < -Math.PI) dr += Math.PI * 2
  return {
    p: 1,
    x: Math.round((prev.x + (target.x - prev.x) * alpha) * 1000) / 1000,
    y: Math.round((prev.y + (target.y - prev.y) * alpha) * 1000) / 1000,
    r: Math.round((prev.r + dr * alpha) * 100) / 100,
    f: target.f.map((v, idx) => Math.round(((prev.f?.[idx] ?? v) + (v - (prev.f?.[idx] ?? v)) * alpha) * 100) / 100),
    g: target.g,
  }
}
