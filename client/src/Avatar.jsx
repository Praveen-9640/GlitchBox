import React, { useId } from 'react'

// Twelve modern, 3D-shaded cartoon & gaming-style character avatars.
export const AVATARS = [
  {
    id: 'kai',
    name: 'Kai',
    role: 'Pro Gamer',
    skin: '#E6B48A',
    skinShade: '#BD8359',
    hair: '#1A2338',
    hairHi: '#34476B',
    eye: '#3B82F6',
    blush: '#E07A5F',
    shirt: '#2E1437',
    shirtHi: '#4E245B',
    accent: '#EAAA00',
    hairStyle: 'undercut',
    outfit: 'hoodie',
    accessory: 'headset'
  },
  {
    id: 'aria',
    name: 'Aria',
    role: 'Pop Star',
    skin: '#F7C9AA',
    skinShade: '#D99B78',
    hair: '#4A1942',
    hairHi: '#8D3B72',
    eye: '#9333EA',
    blush: '#F472B6',
    shirt: '#3A0F34',
    shirtHi: '#6D2863',
    accent: '#F3CB5E',
    hairStyle: 'buns',
    outfit: 'varsity',
    accessory: 'hoops'
  },
  {
    id: 'leo',
    name: 'Leo',
    role: 'Streetwear',
    skin: '#C8885A',
    skinShade: '#9A5E35',
    hair: '#241715',
    hairHi: '#4A312C',
    eye: '#5C3A21',
    blush: '#C96A4B',
    shirt: '#B45309',
    shirtHi: '#EAAA00',
    accent: '#FDE68A',
    hairStyle: 'quiff',
    outfit: 'zip',
    accessory: 'glasses'
  },
  {
    id: 'zoe',
    name: 'Zoe',
    role: 'Cyber Ace',
    skin: '#FFE1D6',
    skinShade: '#E0B2A4',
    hair: '#6B5B95',
    hairHi: '#B8B5FF',
    eye: '#06B6D4',
    blush: '#FB7185',
    shirt: '#1E1B2E',
    shirtHi: '#393256',
    accent: '#22D3EE',
    hairStyle: 'bob',
    outfit: 'turtleneck',
    accessory: 'visor'
  },
  {
    id: 'marcus',
    name: 'Marcus',
    role: 'Studio Lead',
    skin: '#7A492E',
    skinShade: '#542E1B',
    hair: '#171316',
    hairHi: '#322B30',
    eye: '#3E2723',
    blush: '#A0523D',
    shirt: '#1E3A5F',
    shirtHi: '#2E588D',
    accent: '#EAAA00',
    hairStyle: 'fade',
    outfit: 'blazer',
    accessory: 'roundGlasses'
  },
  {
    id: 'maya',
    name: 'Maya',
    role: 'Creator',
    skin: '#D69A6C',
    skinShade: '#AC6F44',
    hair: '#4B2816',
    hairHi: '#7C472B',
    eye: '#15803D',
    blush: '#E57373',
    shirt: '#9F2B48',
    shirtHi: '#C94464',
    accent: '#FBBF24',
    hairStyle: 'wavy',
    outfit: 'collar',
    accessory: 'headband'
  },
  {
    id: 'soren',
    name: 'Soren',
    role: 'Chill Nomad',
    skin: '#FCE0CE',
    skinShade: '#DAB098',
    hair: '#C9A24D',
    hairHi: '#F3D98B',
    eye: '#2563EB',
    blush: '#F28B82',
    shirt: '#27303F',
    shirtHi: '#404E66',
    accent: '#EAAA00',
    hairStyle: 'fringe',
    outfit: 'jacket',
    accessory: 'beanie'
  },
  {
    id: 'nia',
    name: 'Nia',
    role: 'Vibe Captain',
    skin: '#8F5638',
    skinShade: '#62351E',
    hair: '#1B141A',
    hairHi: '#3A2A37',
    eye: '#6D28D9',
    blush: '#C25E4A',
    shirt: '#0F5257',
    shirtHi: '#1B7B82',
    accent: '#F3CB5E',
    hairStyle: 'braids',
    outfit: 'turtleneck',
    accessory: 'hoops'
  },
  {
    id: 'axel',
    name: 'Axel',
    role: 'Racer',
    skin: '#E0AC85',
    skinShade: '#B67D56',
    hair: '#9E2A2B',
    hairHi: '#D9483B',
    eye: '#D97706',
    blush: '#E07A5F',
    shirt: '#231F28',
    shirtHi: '#3D3646',
    accent: '#F87171',
    hairStyle: 'spiky',
    outfit: 'jacket',
    accessory: 'none'
  },
  {
    id: 'luna',
    name: 'Luna',
    role: 'Streamer',
    skin: '#F9DDD5',
    skinShade: '#D7AFA6',
    hair: '#1E1E3F',
    hairHi: '#434389',
    eye: '#EC4899',
    blush: '#F472B6',
    shirt: '#311442',
    shirtHi: '#532370',
    accent: '#F3CB5E',
    hairStyle: 'long',
    outfit: 'hoodie',
    accessory: 'catHeadset'
  },
  {
    id: 'dev',
    name: 'Dev',
    role: 'Strategist',
    skin: '#B97B50',
    skinShade: '#8C5430',
    hair: '#14151B',
    hairHi: '#2F3242',
    eye: '#3E2723',
    blush: '#C96A4B',
    shirt: '#134E4A',
    shirtHi: '#1D746E',
    accent: '#FBBF24',
    hairStyle: 'sidepart',
    outfit: 'varsity',
    accessory: 'none'
  },
  {
    id: 'chloe',
    name: 'Chloe',
    role: 'Artist',
    skin: '#FBE3D3',
    skinShade: '#DBB49D',
    hair: '#B84A27',
    hairHi: '#E36D44',
    eye: '#10B981',
    blush: '#F28B82',
    shirt: '#365314',
    shirtHi: '#4D7C0F',
    accent: '#FDE047',
    hairStyle: 'ponytail',
    outfit: 'collar',
    accessory: 'roundGlasses'
  }
]

// Parameters: blinkL/blinkR/smile/jaw/frown/wide in 0..1, brow in -0.6..1, yaw/pitch in -1..1, posX/posY in -0.5..0.5
export const NEUTRAL = { blinkL: 0, blinkR: 0, smile: 0, jaw: 0, brow: 0, frown: 0, wide: 0, yaw: 0, pitch: 0, posX: 0, posY: 0 }

const REST_LEFT_HAND = { p: 1, x: 0.14, y: 0.94, r: -0.15, f: [0.65, 0.7, 0.7, 0.65, 0.6] }
const REST_RIGHT_HAND = { p: 1, x: 0.86, y: 0.94, r: 0.15, f: [0.65, 0.7, 0.7, 0.65, 0.6] }

function renderArmAndHand(side, hand, a) {
  if (!hand || !hand.p) return null
  const isLeft = side === 'left'
  const sx = isLeft ? 30 : 170
  const sy = 194
  const wx = 18 + Math.min(1, Math.max(0, hand.x ?? (isLeft ? 0.25 : 0.75))) * 164
  const wy = 34 + Math.min(1, Math.max(0, hand.y ?? 0.65)) * 170
  const ex = (sx + wx) * 0.5 + (isLeft ? -14 : 14)
  const ey = Math.max(sy, wy) * 0.62 + Math.min(sy, wy) * 0.38 + 16
  const mx = (sx + ex) * 0.52
  const my = (sy + ey) * 0.52
  const deg = ((hand.r || 0) * 180) / Math.PI
  const f = Array.isArray(hand.f) ? hand.f : [0.8, 0.8, 0.8, 0.8, 0.8]
  const thumbDir = isLeft ? 1 : -1

  const fingerSpecs = [
    { x: -6.8 * thumbDir, ext: f[1] ?? 0.8, maxLen: 12.5, w: 4.1 },
    { x: -2.2 * thumbDir, ext: f[2] ?? 0.8, maxLen: 14, w: 4.2 },
    { x: 2.4 * thumbDir, ext: f[3] ?? 0.8, maxLen: 12.5, w: 4.0 },
    { x: 6.8 * thumbDir, ext: f[4] ?? 0.8, maxLen: 10, w: 3.6 },
  ]
  const thumbExt = f[0] ?? 0.8

  return (
    <g key={`hand-${side}`} pointerEvents="none">
      {/* Upper arm sleeve */}
      <path
        d={`M${sx} ${sy} Q${(sx + mx) * 0.5} ${(sy + my) * 0.5 + 4} ${mx} ${my}`}
        fill="none"
        stroke={a.shirt}
        strokeWidth="17"
        strokeLinecap="round"
      />
      {/* Forearm */}
      <path
        d={`M${mx} ${my} Q${ex} ${ey} ${wx} ${wy}`}
        fill="none"
        stroke={a.skinShade}
        strokeWidth="12.5"
        strokeLinecap="round"
      />
      <path
        d={`M${mx} ${my} Q${ex} ${ey} ${wx} ${wy}`}
        fill="none"
        stroke={a.skin}
        strokeWidth="10"
        strokeLinecap="round"
      />
      {/* Articulated Hand + 5 Fingers */}
      <g transform={`translate(${wx} ${wy}) rotate(${deg})`}>
        {/* Thumb */}
        <g transform={`translate(${8.5 * thumbDir} -3) rotate(${thumbDir * (22 + thumbExt * 28)})`}>
          <rect
            x={-2.3}
            y={-(5.5 + thumbExt * 8.5)}
            width={4.6}
            height={6.5 + thumbExt * 8.5}
            rx={2.3}
            fill={a.skin}
            stroke="#1E1020"
            strokeOpacity="0.4"
            strokeWidth="1.3"
          />
        </g>
        {/* Index, Middle, Ring, Pinky */}
        {fingerSpecs.map((spec, idx) => {
          const len = 5 + spec.ext * spec.maxLen
          return (
            <rect
              key={idx}
              x={spec.x - spec.w / 2}
              y={-9 - len}
              width={spec.w}
              height={len + 2}
              rx={spec.w / 2}
              fill={a.skin}
              stroke="#1E1020"
              strokeOpacity="0.4"
              strokeWidth="1.25"
            />
          )
        })}
        {/* Palm */}
        <rect
          x={-10.5}
          y={-11}
          width={21}
          height={17.5}
          rx={7.5}
          fill={a.skin}
          stroke="#1E1020"
          strokeOpacity="0.4"
          strokeWidth="1.4"
        />
      </g>
    </g>
  )
}

export default function Avatar({ avatarId = 'kai', params = NEUTRAL, hands = null }) {
  const rawId = useId()
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '')
  const a = AVATARS.find(x => x.id === avatarId) || AVATARS[0]
  const p = { ...NEUTRAL, ...params }

  const yaw = p.yaw || 0
  const pitch = p.pitch || 0
  const frown = p.frown || 0
  const wide = p.wide || 0

  // Mouth geometry driven by smile, frown & jaw
  const eyeY = 95
  const mouthY = 127
  const mw = 22 + p.smile * 18 - frown * 3
  const lift = p.smile * 9 - frown * 7
  const L = 100 - mw / 2
  const R = 100 + mw / 2
  const upper = mouthY + 3 + p.smile * 11 - frown * 9 - lift * 0.25
  const lower = upper + 2 + p.jaw * 34
  const mouthPath = `M${L} ${mouthY - lift} Q100 ${upper} ${R} ${mouthY - lift} Q100 ${lower} ${L} ${mouthY - lift}Z`

  const renderEye = (cx, blink) => {
    const ry = Math.max(1.2, (9.2 + wide * 3.8) * (1 - blink * 0.92))
    const px = cx + yaw * 3.5
    const py = eyeY + pitch * 2.5
    return (
      <g key={`eye-${cx}`}>
        <ellipse cx={cx} cy={eyeY} rx="9.5" ry={ry} fill="#FFFFFF" stroke="#1E1020" strokeWidth="2.2" />
        {ry > 3.5 && (
          <>
            <circle cx={px} cy={py} r={Math.min(5.2, ry * 0.68)} fill={a.eye} />
            <circle cx={px} cy={py} r={Math.min(2.8, ry * 0.38)} fill="#150B18" />
            <circle cx={px - 1.6} cy={py - 1.8} r={Math.min(1.5, ry * 0.22)} fill="#FFFFFF" />
          </>
        )}
      </g>
    )
  }

  const renderBrow = (cx, dir) => {
    const y = 78 - p.brow * 11 + frown * 4
    const tilt = dir * (p.brow * 2.5 - frown * 4.5)
    return (
      <path
        key={`brow-${cx}`}
        d={`M${cx - 11} ${y + tilt} Q${cx} ${y - 4 - p.brow * 3 + frown * 2} ${cx + 11} ${y - tilt}`}
        stroke={a.hair}
        strokeWidth="3.6"
        strokeLinecap="round"
        fill="none"
      />
    )
  }

  const skinGradId = `skin-${uid}`
  const hairGradId = `hair-${uid}`
  const shirtGradId = `shirt-${uid}`

  return (
    <svg className="avatar-svg" viewBox="0 0 200 220" role="img" aria-label={`${a.name} avatar`}>
      <defs>
        <radialGradient id={skinGradId} cx="38%" cy="32%" r="68%">
          <stop offset="0%" stopColor={a.skin} />
          <stop offset="72%" stopColor={a.skin} />
          <stop offset="100%" stopColor={a.skinShade} />
        </radialGradient>
        <linearGradient id={hairGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={a.hairHi} />
          <stop offset="55%" stopColor={a.hair} />
          <stop offset="100%" stopColor="#0E0910" />
        </linearGradient>
        <linearGradient id={shirtGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={a.shirtHi} />
          <stop offset="100%" stopColor={a.shirt} />
        </linearGradient>
      </defs>

      <g>
        {/* Shoulders & Clothing */}
        <g transform={`translate(${yaw * 3} ${pitch * 2})`}>
          <path d="M14 224 C20 162 56 148 100 148 C144 148 180 162 186 224 Z" fill={`url(#${shirtGradId})`} />

          {a.outfit === 'hoodie' && (
            <>
              <path d="M58 156 Q100 174 142 156 Q132 146 100 148 Q68 146 58 156 Z" fill={a.shirt} opacity="0.85" />
              <line x1="88" y1="165" x2="86" y2="192" stroke={a.accent} strokeWidth="2.8" strokeLinecap="round" />
              <line x1="112" y1="165" x2="114" y2="192" stroke={a.accent} strokeWidth="2.8" strokeLinecap="round" />
            </>
          )}

          {a.outfit === 'varsity' && (
            <>
              <path d="M76 150 L100 198 L124 150 Z" fill="#F4F1F6" opacity="0.92" />
              <path d="M58 156 Q100 170 142 156" fill="none" stroke={a.accent} strokeWidth="3.5" strokeLinecap="round" />
            </>
          )}

          {a.outfit === 'zip' && (
            <>
              <path d="M68 152 L100 174 L132 152" fill="none" stroke="#1E0E1C" strokeWidth="4" strokeLinejoin="round" />
              <line x1="100" y1="172" x2="100" y2="205" stroke={a.accent} strokeWidth="2.5" />
            </>
          )}

          {a.outfit === 'turtleneck' && (
            <rect x="78" y="138" width="44" height="26" rx="10" fill={a.shirtHi} stroke={a.accent} strokeOpacity="0.45" strokeWidth="1.5" />
          )}

          {a.outfit === 'blazer' && (
            <>
              <path d="M84 150 L100 196 L116 150 Z" fill="#E9EEF2" />
              <path d="M72 152 L92 184 L82 154 Z" fill={a.shirt} />
              <path d="M128 152 L108 184 L118 154 Z" fill={a.shirt} />
            </>
          )}

          {(a.outfit === 'collar' || a.outfit === 'jacket') && (
            <>
              <path d="M74 150 L100 176 L126 150" fill="none" stroke={a.accent} strokeWidth="2.4" opacity="0.8" />
              <path d="M82 152 L100 172 L118 152 Z" fill="#F5F3F7" opacity="0.9" />
            </>
          )}

          {/* Neck + ambient occlusion */}
          <rect x="85" y="128" width="30" height="30" rx="12" fill={a.skinShade} />
          <ellipse cx="100" cy="138" rx="16" ry="7" fill="#1C0B18" opacity="0.24" />
        </g>

        {/* Animated Head & Hair */}
        <g transform={`translate(${yaw * 10} ${pitch * 7}) rotate(${yaw * 7} 100 100)`}>
          {/* Back hair layers */}
          {a.hairStyle === 'wavy' && (
            <path d="M44 82 C36 115 40 156 54 170 L146 170 C160 156 164 115 156 82 C148 40 52 40 44 82 Z" fill={`url(#${hairGradId})`} />
          )}
          {a.hairStyle === 'long' && (
            <path d="M46 78 C38 118 42 162 52 178 L148 178 C158 162 162 118 154 78 C144 36 56 36 46 78 Z" fill={`url(#${hairGradId})`} />
          )}
          {a.hairStyle === 'bob' && (
            <path d="M46 84 C40 112 45 142 60 148 L140 148 C155 142 160 112 154 84 C144 38 56 38 46 84 Z" fill={`url(#${hairGradId})`} />
          )}
          {a.hairStyle === 'braids' && (
            <>
              <rect x="42" y="78" width="16" height="86" rx="8" fill={`url(#${hairGradId})`} />
              <rect x="142" y="78" width="16" height="86" rx="8" fill={`url(#${hairGradId})`} />
              <rect x="42" y="132" width="16" height="5" rx="2" fill={a.accent} />
              <rect x="142" y="132" width="16" height="5" rx="2" fill={a.accent} />
            </>
          )}
          {a.hairStyle === 'buns' && (
            <>
              <circle cx="52" cy="48" r="19" fill={`url(#${hairGradId})`} />
              <circle cx="148" cy="48" r="19" fill={`url(#${hairGradId})`} />
              <circle cx="48" cy="42" r="6" fill={a.hairHi} opacity="0.45" />
              <circle cx="144" cy="42" r="6" fill={a.hairHi} opacity="0.45" />
            </>
          )}
          {a.hairStyle === 'ponytail' && (
            <path d="M136 58 C164 56 174 88 164 128 C154 114 146 98 140 82 Z" fill={`url(#${hairGradId})`} />
          )}

          {/* Ears */}
          <ellipse cx="48" cy="98" rx="9" ry="12" fill={a.skinShade} />
          <ellipse cx="49" cy="98" rx="4.5" ry="6.5" fill="#1C0B18" opacity="0.16" />
          <ellipse cx="152" cy="98" rx="9" ry="12" fill={a.skinShade} />
          <ellipse cx="151" cy="98" rx="4.5" ry="6.5" fill="#1C0B18" opacity="0.16" />

          {/* Ear accessories */}
          {a.accessory === 'hoops' && (
            <>
              <circle cx="46" cy="112" r="6" fill="none" stroke={a.accent} strokeWidth="2.6" />
              <circle cx="154" cy="112" r="6" fill="none" stroke={a.accent} strokeWidth="2.6" />
            </>
          )}

          {/* Sculpted 3D Head */}
          <path
            d="M50 86 C50 48 150 48 150 86 C150 122 132 146 100 146 C68 146 50 122 50 86 Z"
            fill={`url(#${skinGradId})`}
          />

          {/* Subtle nose + blush */}
          <path d="M98 98 Q102 108 97 112" fill="none" stroke={a.skinShade} strokeWidth="2.6" strokeLinecap="round" />
          <ellipse cx="69" cy="111" rx="9.5" ry="5.5" fill={a.blush} opacity={0.22 + p.smile * 0.42} />
          <ellipse cx="131" cy="111" rx="9.5" ry="5.5" fill={a.blush} opacity={0.22 + p.smile * 0.42} />

          {/* Facial expressions */}
          {renderBrow(75, 1)}
          {renderBrow(125, -1)}
          {renderEye(75, p.blinkL)}
          {renderEye(125, p.blinkR)}

          {/* Mouth with teeth/tongue hint on open jaw */}
          <path
            d={mouthPath}
            fill={p.jaw > 0.08 ? '#3B0F26' : 'none'}
            stroke="#240A1E"
            strokeWidth="3.2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {p.jaw > 0.22 && (
            <path d={`M${L + 5} ${mouthY - lift + 2} Q100 ${upper + 3} ${R - 5} ${mouthY - lift + 2}`} stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" fill="none" />
          )}

          {/* Glasses & Visor */}
          {a.accessory === 'glasses' && (
            <g stroke="#1E1320" strokeWidth="2.8" fill="#FFFFFF18">
              <rect x="57" y="83" width="35" height="22" rx="7" />
              <rect x="108" y="83" width="35" height="22" rx="7" />
              <line x1="92" y1="93" x2="108" y2="93" />
            </g>
          )}
          {a.accessory === 'roundGlasses' && (
            <g stroke={a.accent} strokeWidth="2.4" fill="#FFFFFF14">
              <circle cx="75" cy="95" r="15" />
              <circle cx="125" cy="95" r="15" />
              <line x1="90" y1="94" x2="110" y2="94" />
            </g>
          )}
          {a.accessory === 'visor' && (
            <g>
              <rect x="55" y="82" width="90" height="22" rx="10" fill={a.accent} fillOpacity="0.26" stroke={a.accent} strokeWidth="2.2" />
              <line x1="63" y1="88" x2="88" y2="88" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="2.2" strokeLinecap="round" />
            </g>
          )}

          {/* Front Hair Styles */}
          {a.hairStyle === 'undercut' && (
            <path d="M48 82 C44 40 82 26 118 32 C142 36 154 56 152 80 C138 62 116 54 90 60 C72 64 58 68 48 82 Z" fill={`url(#${hairGradId})`} />
          )}
          {a.hairStyle === 'quiff' && (
            <path d="M50 82 C44 48 64 26 104 24 C138 22 154 44 150 80 C136 58 112 52 88 56 C70 59 58 68 50 82 Z" fill={`url(#${hairGradId})`} />
          )}
          {a.hairStyle === 'fade' && (
            <path d="M50 76 C50 42 74 30 100 30 C126 30 150 42 150 76 C136 56 116 52 100 52 C84 52 64 56 50 76 Z" fill={`url(#${hairGradId})`} />
          )}
          {a.hairStyle === 'spiky' && (
            <path d="M48 80 L44 50 L66 56 L78 24 L98 46 L118 22 L130 50 L154 44 L152 80 C134 62 118 58 100 58 C82 58 66 62 48 80 Z" fill={`url(#${hairGradId})`} />
          )}
          {a.hairStyle === 'sidepart' && (
            <path d="M49 80 C46 42 74 28 104 30 C132 32 152 48 151 80 C138 62 122 52 96 58 C78 62 62 66 49 80 Z" fill={`url(#${hairGradId})`} />
          )}
          {(a.hairStyle === 'buns' || a.hairStyle === 'wavy' || a.hairStyle === 'long' || a.hairStyle === 'ponytail') && (
            <path d="M48 84 C48 40 78 32 100 34 C122 32 152 40 152 84 C136 64 114 58 100 66 C86 58 64 64 48 84 Z" fill={`url(#${hairGradId})`} />
          )}
          {a.hairStyle === 'bob' && (
            <path d="M48 84 C48 40 76 32 100 32 C124 32 152 40 152 84 C136 66 116 62 96 66 C76 70 60 72 48 84 Z" fill={`url(#${hairGradId})`} />
          )}
          {a.hairStyle === 'braids' && (
            <path d="M49 82 C48 42 76 32 100 32 C124 32 152 42 151 82 C136 58 118 54 100 54 C82 54 64 58 49 82 Z" fill={`url(#${hairGradId})`} />
          )}
          {a.hairStyle === 'fringe' && (
            <path d="M50 78 C54 56 76 50 100 52 C124 50 146 56 150 78 C134 66 116 64 98 68 C78 72 64 68 50 78 Z" fill={`url(#${hairGradId})`} />
          )}

          {/* Hair Sheen Highlight */}
          <path d="M74 44 Q100 36 126 44" fill="none" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="3.5" strokeLinecap="round" />

          {/* Headband / Beanie / Headsets */}
          {a.accessory === 'headband' && (
            <path d="M50 74 Q100 44 150 74" fill="none" stroke={a.accent} strokeWidth="6" strokeLinecap="round" />
          )}
          {a.accessory === 'beanie' && (
            <g>
              <path d="M48 66 C48 30 74 20 100 20 C126 20 152 30 152 66 Z" fill={a.shirtHi} />
              <rect x="46" y="56" width="108" height="16" rx="8" fill={a.accent} />
            </g>
          )}
          {(a.accessory === 'headset' || a.accessory === 'catHeadset') && (
            <g>
              <path d="M44 92 C40 40 72 24 100 24 C128 24 160 40 156 92" fill="none" stroke="#221728" strokeWidth="7" strokeLinecap="round" />
              {a.accessory === 'catHeadset' && (
                <>
                  <path d="M54 44 L48 20 L74 32 Z" fill="#221728" stroke={a.accent} strokeWidth="2.5" strokeLinejoin="round" />
                  <path d="M146 44 L152 20 L126 32 Z" fill="#221728" stroke={a.accent} strokeWidth="2.5" strokeLinejoin="round" />
                </>
              )}
              <rect x="36" y="80" width="14" height="32" rx="7" fill="#221728" stroke={a.accent} strokeWidth="2.2" />
              <rect x="150" y="80" width="14" height="32" rx="7" fill="#221728" stroke={a.accent} strokeWidth="2.2" />
              <path d="M43 110 Q48 130 76 130" fill="none" stroke="#221728" strokeWidth="3" strokeLinecap="round" />
              <circle cx="78" cy="130" r="3.2" fill={a.accent} />
            </g>
          )}
        </g>
        {renderArmAndHand('left', hands?.left || REST_LEFT_HAND, a)}
        {renderArmAndHand('right', hands?.right || REST_RIGHT_HAND, a)}
      </g>
    </svg>
  )
}
