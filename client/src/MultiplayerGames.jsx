import React, { useEffect, useRef, useState } from 'react'
import { Crown, Dice5, RotateCcw, Trophy, Users, X } from 'lucide-react'

const GAME_LIST = [
  { id: 'chess', label: 'Chess', desc: '2 players + spectators' },
  { id: 'carrom', label: 'Carrom', desc: '2–4 players, physics board' },
  { id: 'ttt', label: 'Tic-Tac-Toe (XOX)', desc: '2 players, quick match' },
  { id: 'snakes', label: 'Snakes & Ladders', desc: '2–4 players, dice board' },
  { id: 'snake', label: 'Snake Game', desc: '2–4 players, shared arena' },
]

const CHESS_GLYPHS = {
  wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟',
}

const TOKEN_COLORS = ['#EAAA00', '#38BDF8', '#FB7185', '#4ADE80']

export default function MultiplayerGames({ socket, roomCode, myId, isOwner, gameState }) {
  const [selectedSquare, setSelectedSquare] = useState(null)
  const [carromAngle, setCarromAngle] = useState(-Math.PI / 2)
  const [carromPower, setCarromPower] = useState(14)
  const carromCanvasRef = useRef(null)
  const snakeCanvasRef = useRef(null)

  const activeType = gameState?.type
  const state = gameState?.state
  const lobby = gameState?.lobby || []

  useEffect(() => {
    setSelectedSquare(null)
  }, [activeType, state?.turn, state?.winner])

  // Keyboard controls for Multiplayer Snake
  useEffect(() => {
    if (state?.type !== 'snake' || state?.gameOver) return
    const onKey = (e) => {
      const map = {
        ArrowUp: 'up', w: 'up', W: 'up',
        ArrowDown: 'down', s: 'down', S: 'down',
        ArrowLeft: 'left', a: 'left', A: 'left',
        ArrowRight: 'right', d: 'right', D: 'right',
      }
      const dir = map[e.key]
      if (!dir) return
      e.preventDefault()
      socket?.emit('game-action', { room: roomCode, action: { kind: 'dir', dir } })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [socket, roomCode, state?.type, state?.gameOver])

  // Render Carrom canvas
  useEffect(() => {
    if (state?.type !== 'carrom') return
    const canvas = carromCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const W = 400
    ctx.clearRect(0, 0, W, W)

    // Wood frame & playing surface
    ctx.fillStyle = '#5C3824'
    ctx.fillRect(0, 0, W, W)
    ctx.fillStyle = '#E8D5B5'
    ctx.fillRect(16, 16, W - 32, W - 32)
    ctx.strokeStyle = '#7A4A2E'
    ctx.lineWidth = 2
    ctx.strokeRect(56, 56, W - 112, W - 112)

    // Center circle
    ctx.beginPath()
    ctx.arc(200, 200, 48, 0, Math.PI * 2)
    ctx.strokeStyle = '#B84A39'
    ctx.stroke()

    // 4 Corner pockets
    ;[[24, 24], [376, 24], [24, 376], [376, 376]].forEach(([px, py]) => {
      ctx.beginPath()
      ctx.arc(px, py, 16, 0, Math.PI * 2)
      ctx.fillStyle = '#181010'
      ctx.fill()
    })

    // Coins
    ;(state.pieces || []).forEach((p) => {
      if (p.pocketed) return
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
      ctx.fillStyle = p.kind === 'queen' ? '#D92652' : p.kind === 'white' ? '#F8F4EA' : '#262228'
      ctx.fill()
      ctx.strokeStyle = '#111'
      ctx.lineWidth = 1.5
      ctx.stroke()
    })

    // Striker preview + aim line for current player
    const curPlayer = state.players?.[state.turnIndex]
    const sy = curPlayer?.side % 2 === 0 ? 338 : 62
    const sx = state.strikerX || 200
    ctx.beginPath()
    ctx.arc(sx, sy, 12, 0, Math.PI * 2)
    ctx.fillStyle = '#EAAA00'
    ctx.fill()
    ctx.strokeStyle = '#24140B'
    ctx.lineWidth = 2
    ctx.stroke()

    if (curPlayer?.id === myId && !state.winner) {
      ctx.beginPath()
      ctx.moveTo(sx, sy)
      ctx.lineTo(sx + Math.cos(carromAngle) * (24 + carromPower * 3), sy + Math.sin(carromAngle) * (24 + carromPower * 3))
      ctx.strokeStyle = 'rgba(217, 38, 82, 0.8)'
      ctx.setLineDash([4, 4])
      ctx.stroke()
      ctx.setLineDash([])
    }
  }, [state, myId, carromAngle, carromPower])

  // Render Snake Game canvas
  useEffect(() => {
    if (state?.type !== 'snake') return
    const canvas = snakeCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const cell = 18
    const W = (state.width || 24) * cell
    const H = (state.height || 18) * cell
    ctx.fillStyle = '#0D080D'
    ctx.fillRect(0, 0, W, H)

    ctx.strokeStyle = 'rgba(255,255,255,0.05)'
    ctx.lineWidth = 1
    for (let x = 0; x <= state.width; x++) {
      ctx.beginPath(); ctx.moveTo(x * cell, 0); ctx.lineTo(x * cell, H); ctx.stroke()
    }
    for (let y = 0; y <= state.height; y++) {
      ctx.beginPath(); ctx.moveTo(0, y * cell); ctx.lineTo(W, y * cell); ctx.stroke()
    }

    if (state.food) {
      ctx.fillStyle = '#FB7185'
      ctx.beginPath()
      ctx.arc(state.food[0] * cell + cell / 2, state.food[1] * cell + cell / 2, cell * 0.38, 0, Math.PI * 2)
      ctx.fill()
    }

    ;(state.snakes || []).forEach((s) => {
      ctx.globalAlpha = s.alive ? 1 : 0.35
      s.body.forEach(([bx, by], idx) => {
        ctx.fillStyle = idx === 0 ? '#FFFFFF' : s.color
        ctx.fillRect(bx * cell + 2, by * cell + 2, cell - 4, cell - 4)
      })
      ctx.globalAlpha = 1
    })
  }, [state])

  const emitJoin = (type) => socket?.emit('game-join', { room: roomCode, type })
  const emitStart = (type) => socket?.emit('game-start', { room: roomCode, type })
  const emitReset = () => socket?.emit('game-reset', { room: roomCode })
  const emitEnd = () => socket?.emit('game-end', { room: roomCode })
  const emitKick = (targetId) => socket?.emit('game-kick', { room: roomCode, targetId })

  if (!gameState) {
    return (
      <div className="ts-games-picker">
        <div className="ts-section-head">
          <h3>Multiplayer Games</h3>
          <span>Choose a game to play together in real time</span>
        </div>
        <div className="ts-games-grid">
          {GAME_LIST.map((g) => (
            <div key={g.id} className="ts-game-card">
              <div>
                <strong>{g.label}</strong>
                <p>{g.desc}</p>
              </div>
              <div className="ts-game-card-actions">
                <button type="button" className="secondary" onClick={() => emitJoin(g.id)}>
                  Join Lobby
                </button>
                <button type="button" className="primary" onClick={() => emitStart(g.id)}>
                  Start
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  const gameMeta = GAME_LIST.find((g) => g.id === activeType)

  return (
    <div className="ts-game-stage">
      <div className="ts-game-bar">
        <div className="ts-game-title">
          <strong>{gameMeta?.label || activeType}</strong>
          <span className="ts-game-status">{state?.status || `Lobby: ${lobby.length} player(s) ready`}</span>
        </div>
        <div className="ts-game-controls">
          {!lobby.some((p) => p.id === myId) && (
            <button type="button" className="secondary" onClick={() => emitJoin(activeType)}>
              <Users size={14} /> Join
            </button>
          )}
          <button type="button" className="secondary" onClick={() => (state ? emitReset() : emitStart(activeType))}>
            <RotateCcw size={14} /> {state ? 'Restart' : 'Start Game'}
          </button>
          {isOwner && (
            <button type="button" className="secondary" onClick={emitEnd}>
              <X size={14} /> End Game
            </button>
          )}
        </div>
      </div>

      {/* Lobby / Player Badges */}
      <div className="ts-player-strip">
        {lobby.map((p, idx) => (
          <span key={p.id} className="ts-player-pill">
            <i style={{ background: TOKEN_COLORS[idx % TOKEN_COLORS.length] }} />
            {p.name}{p.id === myId ? ' (You)' : ''}
            {isOwner && p.id !== myId && (
              <button type="button" className="ts-kick-btn" title="Remove inactive player" onClick={() => emitKick(p.id)}>
                ×
              </button>
            )}
          </span>
        ))}
      </div>

      {/* TIC-TAC-TOE */}
      {state?.type === 'ttt' && (
        <div className="ts-ttt-wrap">
          <div className="ts-ttt-grid">
            {state.board.map((cell, i) => (
              <button
                key={i}
                type="button"
                className={`ts-ttt-cell ${cell ? 'filled' : ''}`}
                onClick={() => socket?.emit('game-action', { room: roomCode, action: { index: i } })}
              >
                {cell || ''}
              </button>
            ))}
          </div>
          {(state.winner || state.draw) && (
            <button type="button" className="primary" onClick={emitReset}>
              <Trophy size={15} /> Rematch
            </button>
          )}
        </div>
      )}

      {/* CHESS */}
      {state?.type === 'chess' && (
        <div className="ts-chess-wrap">
          <div className="ts-chess-board">
            {state.board.map((row, r) =>
              row.map((piece, c) => {
                const isDark = (r + c) % 2 === 1
                const isSelected = selectedSquare?.[0] === r && selectedSquare?.[1] === c
                const isLast =
                  (state.lastMove?.from?.[0] === r && state.lastMove?.from?.[1] === c) ||
                  (state.lastMove?.to?.[0] === r && state.lastMove?.to?.[1] === c)
                const myColor = state.players.find((p) => p.id === myId)?.color
                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    className={`ts-chess-sq ${isDark ? 'dark' : 'light'} ${isSelected ? 'selected' : ''} ${isLast ? 'last' : ''}`}
                    onClick={() => {
                      if (!myColor || myColor !== state.turn || state.winner || state.draw) return
                      if (selectedSquare) {
                        if (selectedSquare[0] === r && selectedSquare[1] === c) {
                          setSelectedSquare(null)
                        } else if (piece && piece[0] === myColor) {
                          setSelectedSquare([r, c])
                        } else {
                          socket?.emit('game-action', {
                            room: roomCode,
                            action: { from: selectedSquare, to: [r, c] },
                          })
                          setSelectedSquare(null)
                        }
                      } else if (piece && piece[0] === myColor) {
                        setSelectedSquare([r, c])
                      }
                    }}
                  >
                    <span>{piece ? CHESS_GLYPHS[piece] : ''}</span>
                  </button>
                )
              })
            )}
          </div>
          <div className="ts-chess-legend">
            {state.players.map((p) => (
              <span key={p.id}>
                <Crown size={13} /> {p.color === 'w' ? 'White' : 'Black'}: {p.name}
              </span>
            ))}
            {!state.players.some((p) => p.id === myId) && <span>Spectator mode</span>}
          </div>
        </div>
      )}

      {/* CARROM */}
      {state?.type === 'carrom' && (
        <div className="ts-carrom-wrap">
          <canvas ref={carromCanvasRef} width={400} height={400} className="ts-carrom-canvas" />
          <div className="ts-carrom-controls">
            <div className="ts-scores-row">
              {state.players.map((p) => (
                <span key={p.id}>{p.name}: <b>{p.score}</b></span>
              ))}
            </div>
            {state.players[state.turnIndex]?.id === myId && !state.winner && (
              <div className="ts-carrom-sliders">
                <label>
                  Striker Pos
                  <input
                    type="range"
                    min="85"
                    max="315"
                    value={state.strikerX}
                    onChange={(e) =>
                      socket?.emit('game-action', {
                        room: roomCode,
                        action: { kind: 'aim', strikerX: Number(e.target.value) },
                      })
                    }
                  />
                </label>
                <label>
                  Aim Angle
                  <input
                    type="range"
                    min={-Math.PI + 0.15}
                    max={-0.15}
                    step="0.04"
                    value={carromAngle}
                    onChange={(e) => setCarromAngle(Number(e.target.value))}
                  />
                </label>
                <label>
                  Power
                  <input
                    type="range"
                    min="5"
                    max="22"
                    value={carromPower}
                    onChange={(e) => setCarromPower(Number(e.target.value))}
                  />
                </label>
                <button
                  type="button"
                  className="primary"
                  onClick={() =>
                    socket?.emit('game-action', {
                      room: roomCode,
                      action: {
                        kind: 'shoot',
                        strikerX: state.strikerX,
                        angle: state.players[state.turnIndex]?.side % 2 === 0 ? carromAngle : -carromAngle,
                        power: carromPower,
                      },
                    })
                  }
                >
                  Strike!
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SNAKES & LADDERS */}
      {state?.type === 'snakes' && (
        <div className="ts-snakes-wrap">
          <div className="ts-snakes-board">
            {Array.from({ length: 100 }, (_, idx) => {
              const rowFromTop = Math.floor(idx / 10)
              const rowFromBottom = 9 - rowFromTop
              const colInRow = idx % 10
              const cellNum =
                rowFromBottom % 2 === 0
                  ? rowFromBottom * 10 + colInRow + 1
                  : rowFromBottom * 10 + (10 - colInRow)
              const playersHere = state.players.filter((p) => p.pos === cellNum)
              return (
                <div key={cellNum} className="ts-snakes-cell">
                  <span>{cellNum}</span>
                  <div className="ts-snakes-tokens">
                    {playersHere.map((pl) => (
                      <i key={pl.id} style={{ background: TOKEN_COLORS[pl.colorIdx % TOKEN_COLORS.length] }} title={pl.name} />
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
          <div className="ts-snakes-side">
            <p>{state.lastEvent || 'Roll the dice to climb ladders and dodge snakes!'}</p>
            {state.lastRoll && <div className="ts-dice-badge">🎲 {state.lastRoll}</div>}
            {state.players[state.turnIndex]?.id === myId && !state.winner && (
              <button
                type="button"
                className="primary"
                onClick={() => socket?.emit('game-action', { room: roomCode, action: { kind: 'roll' } })}
              >
                <Dice5 size={16} /> Roll Dice
              </button>
            )}
          </div>
        </div>
      )}

      {/* MULTIPLAYER SNAKE */}
      {state?.type === 'snake' && (
        <div className="ts-snake-wrap">
          <canvas ref={snakeCanvasRef} width={432} height={324} className="ts-snake-canvas" />
          <div className="ts-snake-hud">
            <div className="ts-scores-row">
              {state.snakes.map((s) => (
                <span key={s.id} style={{ color: s.color }}>
                  {s.name}: <b>{s.score}</b> {!s.alive ? '(Out)' : ''}
                </span>
              ))}
            </div>
            <div className="ts-dpad">
              <button type="button" className="secondary" onClick={() => socket?.emit('game-action', { room: roomCode, action: { kind: 'dir', dir: 'up' } })}>▲</button>
              <div>
                <button type="button" className="secondary" onClick={() => socket?.emit('game-action', { room: roomCode, action: { kind: 'dir', dir: 'left' } })}>◀</button>
                <button type="button" className="secondary" onClick={() => socket?.emit('game-action', { room: roomCode, action: { kind: 'dir', dir: 'down' } })}>▼</button>
                <button type="button" className="secondary" onClick={() => socket?.emit('game-action', { room: roomCode, action: { kind: 'dir', dir: 'right' } })}>▶</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
