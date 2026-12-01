
import React from 'react'

const HAND_CONNECTIONS = [
  // Thumb
  [0, 1], [1, 2], [2, 3], [3, 4],

  // Index
  [0, 5], [5, 6], [6, 7], [7, 8],

  // Middle
  [0, 9], [9, 10], [10, 11], [11, 12],

  // Ring
  [0, 13], [13, 14], [14, 15], [15, 16],

  // Pinky
  [0, 17], [17, 18], [18, 19], [19, 20],

  // Palm connections
  [5, 9], [9, 13], [13, 17], [17, 0]
]

function HandRenderer({
  handLandmarks = [],
  videoWidth = 640,
  videoHeight = 480,
  mirror = false,
  showConnections = true,
  showLandmarks = true,
  landmarkColor = '#FF0000',
  connectionColor = '#FF000044',
  landmarkRadius = 6,
  connectionWidth = 2
}) {
  if (!handLandmarks.length) return null

  return (
    <svg
      viewBox={`0 0 ${videoWidth} ${videoHeight}`}
      preserveAspectRatio="none"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 5
      }}
    >
      {handLandmarks.slice(0, 2).map((landmarks, handIndex) => {
        if (!landmarks || landmarks.length < 21) return null

        const getPoint = (index) => {
          const lm = landmarks[index]

          return {
            x: (mirror ? 1 - lm.x : lm.x) * videoWidth,
            y: lm.y * videoHeight
          }
        }

        return (
          <g key={`hand-${handIndex}`}>
            {showConnections &&
              HAND_CONNECTIONS.map(([a, b], index) => {
                const p1 = getPoint(a)
                const p2 = getPoint(b)

                return (
                  <line
                    key={`line-${index}`}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={connectionColor}
                    strokeWidth={connectionWidth}
                    strokeLinecap="round"
                  />
                )
              })}

            {showLandmarks &&
              landmarks.map((lm, index) => {
                const point = getPoint(index)

                return (
                  <circle
                    key={`point-${index}`}
                    cx={point.x}
                    cy={point.y}
                    r={landmarkRadius}
                    fill={landmarkColor}
                  />
                )
              })}
          </g>
        )
      })}
    </svg>
  )
}

export default HandRenderer
