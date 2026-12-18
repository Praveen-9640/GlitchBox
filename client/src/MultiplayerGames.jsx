import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Crown, Dice5, RotateCcw, Trophy, Users, X, ArrowRight } from 'lucide-react'

const GAME_LIST = [
  { id: 'chess', label: 'Chess', desc: '2 players + spectators' },
  { id: 'checkers', label: 'Checkers', desc: '2 players, diagonal & jumps' },
  { id: 'carrom', label: 'Carrom', desc: '2–4 players, physics board' },
  { id: 'ttt', label: 'Tic-Tac-Toe (XOX)', desc: '2 players, quick match' },
  { id: 'snakes', label: 'Snakes & Ladders', desc: '2–4 players, dice board' },
  { id: 'snake', label: 'Snake Game', desc: '2–4 players, shared arena' },
  { id: 'ludo', label: 'Ludo', desc: '2–4 players, classic dice & tokens' },
]

// 52-square outer Ludo path (row, col on a 15x15 grid), starting at Red's entry (6,1)
const LUDO_OUTER_PATH = [
  [6,1],[6,2],[6,3],[6,4],[6,5],
  [5,6],[4,6],[3,6],[2,6],[1,6],[0,6],
  [0,7],[0,8],
  [1,8],[2,8],[3,8],[4,8],[5,8],
  [6,9],[6,10],[6,11],[6,12],[6,13],[6,14],
  [7,14],[8,14],
  [8,13],[8,12],[8,11],[8,10],[8,9],
  [9,8],[10,8],[11,8],[12,8],[13,8],[14,8],
  [14,7],[14,6],
  [13,6],[12,6],[11,6],[10,6],[9,6],
  [8,5],[8,4],[8,3],[8,2],[8,1],[8,0],
  [7,0],[6,0],
]
const LUDO_HOME_PATHS = [
  [[7,1],[7,2],[7,3],[7,4],[7,5]],       // Red
  [[1,7],[2,7],[3,7],[4,7],[5,7]],       // Green
  [[7,13],[7,12],[7,11],[7,10],[7,9]],   // Yellow
  [[13,7],[12,7],[11,7],[10,7],[9,7]],   // Blue
]
const LUDO_YARD_SLOTS = [
  [[2,2],[2,3],[3,2],[3,3]],             // Red (top-left)
  [[2,11],[2,12],[3,11],[3,12]],         // Green (top-right)
  [[11,11],[11,12],[12,11],[12,12]],     // Yellow (bottom-right)
  [[11,2],[11,3],[12,2],[12,3]],         // Blue (bottom-left)
]
const LUDO_START_OFFSETS = [0, 13, 26, 39]
const LUDO_SAFE_GLOBAL = new Set([0, 8, 13, 21, 26, 34, 39, 47])
const LUDO_HEX = ['#ef4444', '#22c55e', '#eab308', '#3b82f6']

function getLudoTokenCoords(colorIdx, tokenIdx, pos) {
  if (pos === -1) return LUDO_YARD_SLOTS[colorIdx][tokenIdx]
  if (pos >= 0 && pos <= 50) return LUDO_OUTER_PATH[(LUDO_START_OFFSETS[colorIdx] + pos) % 52]
  if (pos >= 51 && pos <= 55) return LUDO_HOME_PATHS[colorIdx][pos - 51]
  return [7, 7]
}

const CHESS_GLYPHS = {
  wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟',
}

const TOKEN_COLORS = ['#EAAA00', '#38BDF8', '#FB7185', '#4ADE80']

// Client-side legal move preview matching server/games.js
function inBounds(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8 }
function canPseudo(board, fr, fc, tr, tc, attackOnly = false) {
  if (!inBounds(fr, fc) || !inBounds(tr, tc) || (fr === tr && fc === tc)) return false
  const p = board[fr][fc]
  if (!p) return false
  const color = p[0], kind = p[1], target = board[tr][tc]
  if (target && target[0] === color) return false
  const dr = tr - fr, dc = tc - fc, adr = Math.abs(dr), adc = Math.abs(dc)
  if (kind === 'P') {
    const dir = color === 'w' ? -1 : 1, startRow = color === 'w' ? 6 : 1
    if (adc === 1 && dr === dir) return attackOnly || Boolean(target && target[0] !== color)
    if (attackOnly) return false
    if (dc === 0 && dr === dir && !target) return true
    if (dc === 0 && fr === startRow && dr === 2 * dir && !target && !board[fr + dir][fc]) return true
    return false
  }
  if (kind === 'N') return (adr === 2 && adc === 1) || (adr === 1 && adc === 2)
  if (kind === 'K') return adr <= 1 && adc <= 1
  if (kind === 'R' || kind === 'B' || kind === 'Q') {
    const isS = dr === 0 || dc === 0, isD = adr === adc
    if (kind === 'R' && !isS) return false
    if (kind === 'B' && !isD) return false
    if (kind === 'Q' && !isS && !isD) return false
    const sr = Math.sign(dr), sc = Math.sign(dc)
    let r = fr + sr, c = fc + sc
    while (r !== tr || c !== tc) {
      if (board[r][c]) return false
      r += sr; c += sc
    }
    return true
  }
  return false
}

function getLegalChessTargets(board, fr, fc, color) {
  const res = []
  const p = board?.[fr]?.[fc]
  if (!p || p[0] !== color) return res
  const opp = color === 'w' ? 'b' : 'w'
  for (let tr = 0; tr < 8; tr++) {
    for (let tc = 0; tc < 8; tc++) {
      if (!canPseudo(board, fr, fc, tr, tc, false)) continue
      const copy = board.map((row) => [...row])
      copy[tr][tc] = p
      copy[fr][fc] = null
      let kr = -1, kc = -1
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          if (copy[r][c] === `${color}K`) { kr = r; kc = c }
        }
      }
      if (kr < 0) continue
      let attacked = false
      for (let r = 0; r < 8 && !attacked; r++) {
        for (let c = 0; c < 8 && !attacked; c++) {
          if (copy[r][c]?.[0] === opp && canPseudo(copy, r, c, kr, kc, true)) attacked = true
        }
      }
      if (!attacked) res.push({ r: tr, c: tc, capture: Boolean(board[tr][tc]) })
    }
  }
  return res
}

function getCheckersTargets(board, fr, fc, color, mustJumpFrom) {
  const p = board?.[fr]?.[fc]
  if (!p || p[0] !== color) return []
  if (mustJumpFrom && (mustJumpFrom[0] !== fr || mustJumpFrom[1] !== fc)) return []
  let anyCap = false
  const capsFor = (r, c) => {
    const pc = board[r][c]
    const isK = pc[1] === 'K'
    const dirs = isK ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : pc[0] === 'r' ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]]
    const out = []
    for (const [dr, dc] of dirs) {
      const nr = r + dr, nc = c + dc, jr = nr + dr, jc = nc + dc
      if (inBounds(jr, jc) && board[nr][nc] && board[nr][nc][0] !== pc[0] && !board[jr][jc]) {
        out.push({ r: jr, c: jc, capture: true })
      }
    }
    return out
  }
  for (let r = 0; r < 8 && !anyCap; r++) {
    for (let c = 0; c < 8 && !anyCap; c++) {
      if (board[r][c]?.[0] === color && capsFor(r, c).length > 0) anyCap = true
    }
  }
  const captures = capsFor(fr, fc)
  if (anyCap) return captures
  const isK = p[1] === 'K'
  const dirs = isK ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : color === 'r' ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]]
  const moves = []
  for (const [dr, dc] of dirs) {
    const nr = fr + dr, nc = fc + dc
    if (inBounds(nr, nc) && !board[nr][nc]) moves.push({ r: nr, c: nc, capture: false })
  }
  return moves
}

export default function MultiplayerGames({ socket, roomCode, myId, gameState, gameError }) {
  const [selectedSquare, setSelectedSquare] = useState(null)
  const [carromAngle, setCarromAngle] = useState(-Math.PI / 2)
  const [carromPower, setCarromPower] = useState(14)
  const carromCanvasRef = useRef(null)
  const snakeCanvasRef = useRef(null)

  const activeType = gameState?.type
  const state = gameState?.state
  const lobby = gameState?.lobby || []
  const history = gameState?.history || []

  useEffect(() => {
    setSelectedSquare(null)
  }, [activeType, state?.turn, state?.winner, state?.mustJumpFrom])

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

  const chessLegalTargets = useMemo(() => {
    if (state?.type !== 'chess' || !selectedSquare) return []
    const myColor = state.players.find((p) => p.id === myId)?.color
    if (!myColor || myColor !== state.turn) return []
    return getLegalChessTargets(state.board, selectedSquare[0], selectedSquare[1], myColor)
  }, [state, selectedSquare, myId])

  const checkersLegalTargets = useMemo(() => {
    if (state?.type !== 'checkers' || !selectedSquare) return []
    const myColor = state.players.find((p) => p.id === myId)?.color
    if (!myColor || myColor !== state.turn) return []
    return getCheckersTargets(state.board, selectedSquare[0], selectedSquare[1], myColor, state.mustJumpFrom)
  }, [state, selectedSquare, myId])

  // Render Carrom canvas rotated from the current player's perspective
  const myCarromPlayer = state?.type === 'carrom' ? state.players.find((p) => p.id === myId) : null
  const flipCarrom = Boolean(myCarromPlayer && myCarromPlayer.side % 2 === 1)

  useEffect(() => {
    if (state?.type !== 'carrom') return
    const canvas = carromCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const W = 400
    ctx.save()
    ctx.clearRect(0, 0, W, W)
    if (flipCarrom) {
      ctx.translate(W, W)
      ctx.rotate(Math.PI)
    }

    ctx.fillStyle = '#5C3824'
    ctx.fillRect(0, 0, W, W)
    ctx.fillStyle = '#E8D5B5'
    ctx.fillRect(16, 16, W - 32, W - 32)
    ctx.strokeStyle = '#7A4A2E'
    ctx.lineWidth = 2
    ctx.strokeRect(56, 56, W - 112, W - 112)

    ctx.beginPath()
    ctx.arc(200, 200, 48, 0, Math.PI * 2)
    ctx.strokeStyle = '#B84A39'
    ctx.stroke()

    ;[[24, 24], [376, 24], [24, 376], [376, 376]].forEach(([px, py]) => {
      ctx.beginPath()
      ctx.arc(px, py, 16, 0, Math.PI * 2)
      ctx.fillStyle = '#181010'
      ctx.fill()
    })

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
      const worldAngle = curPlayer.side % 2 === 0 ? carromAngle : -carromAngle
      ctx.beginPath()
      ctx.moveTo(sx, sy)
      ctx.lineTo(sx + Math.cos(worldAngle) * (24 + carromPower * 3), sy + Math.sin(worldAngle) * (24 + carromPower * 3))
      ctx.strokeStyle = 'rgba(217, 38, 82, 0.85)'
      ctx.setLineDash([4, 4])
      ctx.stroke()
      ctx.setLineDash([])
    }
    ctx.restore()
  }, [state, myId, flipCarrom, carromAngle, carromPower])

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
  const emitContinue = () => socket?.emit('game-continue', { room: roomCode })
  const emitEnd = () => socket?.emit('game-end', { room: roomCode })
  const emitKick = (targetId) => socket?.emit('game-kick', { room: roomCode, targetId })

  if (!gameState) {
    return (
      <div className="ts-games-picker">
        <div className="ts-section-head">
          <h3>Multiplayer Games</h3>
          <span>Minimum 2 players required to start a match</span>
        </div>
        {gameError && <div className="ts-notice error">{gameError}</div>}
        <div className="ts-games-grid">
          {GAME_LIST.map((g) => (
            <div key={g.id} className="ts-game-card">
              <div>
                <strong>{g.label}</strong>
                <p>{g.desc}</p>
              </div>
              <div className="ts-game-card-actions">
                <button type="button" className="primary" onClick={() => emitJoin(g.id)}>
                  Join Lobby
                </button>
              </div>
            </div>
          ))}
        </div>
        {history.length > 0 && (
          <div className="ts-history-box">
            <strong>Recent Room Results</strong>
            <ul>
              {history.slice(0, 5).map((h, i) => (
                <li key={i}>{h.label}: Winner <b>{h.winner}</b></li>
              ))}
            </ul>
          </div>
        )}
      </div>
    )
  }

  const gameMeta = GAME_LIST.find((g) => g.id === activeType)
  const isFinished = Boolean(state && (state.winner || state.draw || state.gameOver))
  const isStarter = gameState?.starterId === myId

  // Chess & Checkers orientation by player's assigned color
  const myChessColor = state?.type === 'chess' ? state.players.find((p) => p.id === myId)?.color : null
  const flipChess = myChessColor === 'b'
  const myCheckersColor = state?.type === 'checkers' ? state.players.find((p) => p.id === myId)?.color : null
  const flipCheckers = myCheckersColor === 'b'

  return (
    <div className="ts-game-stage">
      <div className="ts-game-bar">
        <div className="ts-game-title">
          <strong>{gameMeta?.label || activeType}</strong>
          <span className="ts-game-status">{state?.status || `Lobby: ${lobby.length} player(s) joined (need at least 2)`}</span>
        </div>
        <div className="ts-game-controls">
          {!lobby.some((p) => p.id === myId) && (
            <button type="button" className="secondary" onClick={() => emitJoin(activeType)}>
              <Users size={14} /> Join Lobby
            </button>
          )}
          {state && (
            <button type="button" className="secondary" onClick={emitReset}>
              <RotateCcw size={14} /> Restart
            </button>
          )}
          <button type="button" className="secondary" onClick={emitContinue}>
            <X size={14} /> Back to Games
          </button>
        </div>
      </div>

      {gameError && <div className="ts-notice error">{gameError}</div>}

      {/* SHARED WINNER SCORECARD & CELEBRATION (Prominent at top when finished) */}
      {isFinished && (() => {
        const contVotes = gameState?.continueVotes || {}
        const playVotes = gameState?.playAgainVotes || {}
        const contCount = lobby.filter((p) => contVotes[p.id]).length
        const playCount = lobby.filter((p) => playVotes[p.id]).length
        const iVotedCont = Boolean(contVotes[myId])
        const iVotedPlay = Boolean(playVotes[myId])
        const myParticipant = (state.players || state.snakes || lobby).find((p) => p.id === myId)
        const iAmWinner = Boolean(
          !state.draw &&
          (state.winnerId ? state.winnerId === myId : myParticipant && myParticipant.name === state.winner)
        )
        const headline = state.draw
          ? 'Match Draw! 🤝'
          : iAmWinner
            ? 'Congratulations! You won! 🎉'
            : `${state.winner} won the match! 🏆`

        return (
          <div className="ts-scoreboard-card ts-celebrate">
            {!state.draw && (
              <div className="ts-confetti-layer" aria-hidden="true">
                {Array.from({ length: 16 }).map((_, idx) => (
                  <span
                    key={idx}
                    className="ts-confetti-piece"
                    style={{
                      left: `${6 + ((idx * 6) % 88)}%`,
                      animationDelay: `${(idx % 5) * 0.14}s`,
                      background: ['#EAAA00', '#38BDF8', '#FB7185', '#4ADE80', '#A855F7'][idx % 5],
                    }}
                  />
                ))}
              </div>
            )}
            <div className="ts-scoreboard-head">
              <Trophy size={24} />
              <div>
                <strong>{headline}</strong>
                <span>{gameMeta?.label} · Official Result</span>
              </div>
            </div>
            <div className="ts-scoreboard-rows">
              {(state.players || state.snakes || lobby).map((p, idx) => {
                const isWinner = !state.draw && (state.winnerId ? p.id === state.winnerId : p.name === state.winner)
                const readyStatus = contVotes[p.id]
                  ? 'Continue Ready ✓'
                  : playVotes[p.id]
                  ? 'Play Again Ready ✓'
                  : 'Waiting…'
                const extraInfo =
                  p.score !== undefined
                    ? ` (${p.score} pts)`
                    : p.homeCount !== undefined
                      ? ` (${p.homeCount}/4 Home)`
                      : isWinner
                        ? ' · Winner'
                        : !state.draw
                          ? ' · Participant'
                          : ''
                return (
                  <div key={p.id || idx} className={`ts-scoreboard-row ${isWinner ? 'winner' : ''}`}>
                    <span>
                      {isWinner ? '🏆 ' : ''}{p.name}{extraInfo}
                    </span>
                    <span className={`ts-ready-pill ${contVotes[p.id] || playVotes[p.id] ? 'ready' : ''}`}>
                      {readyStatus}
                    </span>
                  </div>
                )
              })}
            </div>
            <div className="ts-scoreboard-actions">
              <button
                type="button"
                className={`secondary ${iVotedPlay ? 'active' : ''}`}
                onClick={emitReset}
              >
                <RotateCcw size={14} /> Play Again ({playCount}/{lobby.length})
              </button>
              <button
                type="button"
                className={`primary ${iVotedCont ? 'active' : ''}`}
                onClick={emitContinue}
              >
                {iVotedCont ? `Ready ✓ (${contCount}/${lobby.length})` : `Continue (${contCount}/${lobby.length})`} <ArrowRight size={14} />
              </button>
            </div>
          </div>
        )
      })()}

      <div className="ts-player-strip">
        {lobby.map((p, idx) => (
          <span key={p.id} className="ts-player-pill">
            <i style={{ background: TOKEN_COLORS[idx % TOKEN_COLORS.length] }} />
            {p.name}{p.id === myId ? ' (You)' : ''}
            {isStarter && p.id !== myId && (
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
        </div>
      )}

      {/* CHESS (Rotated per player color + Large Pieces + Legal Move Dots) */}
      {state?.type === 'chess' && (
        <div className="ts-chess-wrap">
          <div className="ts-chess-board">
            {Array.from({ length: 64 }, (_, idx) => {
              const dispR = Math.floor(idx / 8)
              const dispC = idx % 8
              const r = flipChess ? 7 - dispR : dispR
              const c = flipChess ? 7 - dispC : dispC
              const piece = state.board[r][c]
              const isDark = (r + c) % 2 === 1
              const isSelected = selectedSquare?.[0] === r && selectedSquare?.[1] === c
              const isLast =
                (state.lastMove?.from?.[0] === r && state.lastMove?.from?.[1] === c) ||
                (state.lastMove?.to?.[0] === r && state.lastMove?.to?.[1] === c)
              const legal = chessLegalTargets.find((t) => t.r === r && t.c === c)
              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  className={`ts-chess-sq ${isDark ? 'dark' : 'light'} ${isSelected ? 'selected' : ''} ${isLast ? 'last' : ''} ${legal?.capture ? 'legal-capture' : ''}`}
                  onClick={() => {
                    if (!myChessColor || myChessColor !== state.turn) return
                    if (selectedSquare) {
                      if (selectedSquare[0] === r && selectedSquare[1] === c) {
                        setSelectedSquare(null)
                      } else if (piece && piece[0] === myChessColor) {
                        setSelectedSquare([r, c])
                      } else if (legal) {
                        socket?.emit('game-action', {
                          room: roomCode,
                          action: { from: selectedSquare, to: [r, c] },
                        })
                        setSelectedSquare(null)
                      }
                    } else if (piece && piece[0] === myChessColor) {
                      setSelectedSquare([r, c])
                    }
                  }}
                >
                  <span>{piece ? CHESS_GLYPHS[piece] : ''}</span>
                  {legal && !legal.capture && <i className="ts-legal-dot" />}
                </button>
              )
            })}
          </div>
          <div className="ts-chess-legend">
            {state.players.map((p) => (
              <span key={p.id}>
                <Crown size={13} /> {p.color === 'w' ? 'White' : 'Black'}: {p.name}
              </span>
            ))}
            {!myChessColor && <span>Spectator mode</span>}
          </div>
        </div>
      )}

      {/* CHECKERS (Rotated per player color + Legal Move Dots) */}
      {state?.type === 'checkers' && (
        <div className="ts-chess-wrap">
          <div className="ts-chess-board">
            {Array.from({ length: 64 }, (_, idx) => {
              const dispR = Math.floor(idx / 8)
              const dispC = idx % 8
              const r = flipCheckers ? 7 - dispR : dispR
              const c = flipCheckers ? 7 - dispC : dispC
              const piece = state.board[r][c]
              const isDark = (r + c) % 2 === 1
              const isSelected = selectedSquare?.[0] === r && selectedSquare?.[1] === c
              const legal = checkersLegalTargets.find((t) => t.r === r && t.c === c)
              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  className={`ts-chess-sq ${isDark ? 'dark' : 'light'} ${isSelected ? 'selected' : ''} ${legal?.capture ? 'legal-capture' : ''}`}
                  onClick={() => {
                    if (!myCheckersColor || myCheckersColor !== state.turn) return
                    if (selectedSquare && legal) {
                      socket?.emit('game-action', {
                        room: roomCode,
                        action: { from: selectedSquare, to: [r, c] },
                      })
                      setSelectedSquare(null)
                    } else if (piece && piece[0] === myCheckersColor) {
                      setSelectedSquare([r, c])
                    } else {
                      setSelectedSquare(null)
                    }
                  }}
                >
                  {piece && (
                    <span className={`ts-checker-disc ${piece[0] === 'r' ? 'red' : 'blk'}`}>
                      {piece[1] === 'K' ? '♛' : ''}
                    </span>
                  )}
                  {legal && !legal.capture && <i className="ts-legal-dot" />}
                </button>
              )
            })}
          </div>
          <div className="ts-chess-legend">
            {state.players.map((p) => (
              <span key={p.id}>
                {p.color === 'r' ? 'Red' : 'Dark'}: {p.name}
              </span>
            ))}
            {!myCheckersColor && <span>Spectator mode</span>}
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
            {!isFinished && state.players[state.turnIndex]?.id === myId && (
              <div className="ts-carrom-sliders">
                <label>
                  Striker Pos
                  <input
                    type="range"
                    min="85"
                    max="315"
                    value={flipCarrom ? 400 - state.strikerX : state.strikerX}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      socket?.emit('game-action', {
                        room: roomCode,
                        action: { kind: 'aim', strikerX: flipCarrom ? 400 - v : v },
                      })
                    }}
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
            {!isFinished && state.players[state.turnIndex]?.id === myId && (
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

      {/* LUDO (2-4 PLAYERS) */}
      {state?.type === 'ludo' && (() => {
        const curPlayer = state.players[state.turn]
        const isMyTurn = curPlayer?.id === myId && !state.winner
        const tokenMap = new Map()
        state.players.forEach((pl) => {
          pl.tokens.forEach((pos, ti) => {
            const [r, c] = getLudoTokenCoords(pl.colorIdx, ti, pos)
            const key = `${r},${c}`
            if (!tokenMap.has(key)) tokenMap.set(key, [])
            tokenMap.get(key).push({
              playerId: pl.id,
              colorIdx: pl.colorIdx,
              colorName: pl.colorName,
              tokenIdx: ti,
              pos,
              canMove: isMyTurn && pl.id === myId && state.phase === 'move' && state.validTokens?.includes(ti),
            })
          })
        })

        return (
          <div className="ts-ludo-wrap">
            <div className="ts-ludo-board" role="grid" aria-label="Ludo board">
              {Array.from({ length: 15 }).map((_, r) =>
                Array.from({ length: 15 }).map((__, c) => {
                  const key = `${r},${c}`
                  const tokensHere = tokenMap.get(key) || []
                  let zoneClass = 'ludo-cell'
                  if (r < 6 && c < 6) zoneClass += ' yard-red'
                  else if (r < 6 && c > 8) zoneClass += ' yard-green'
                  else if (r > 8 && c > 8) zoneClass += ' yard-yellow'
                  else if (r > 8 && c < 6) zoneClass += ' yard-blue'
                  else if (r >= 6 && r <= 8 && c >= 6 && c <= 8) zoneClass += ' ludo-center'
                  else if (r === 7 && c >= 1 && c <= 5) zoneClass += ' home-red'
                  else if (c === 7 && r >= 1 && r <= 5) zoneClass += ' home-green'
                  else if (r === 7 && c >= 9 && c <= 13) zoneClass += ' home-yellow'
                  else if (c === 7 && r >= 9 && r <= 13) zoneClass += ' home-blue'

                  const pathIdx = LUDO_OUTER_PATH.findIndex(([pr, pc]) => pr === r && pc === c)
                  const isSafe = pathIdx >= 0 && LUDO_SAFE_GLOBAL.has(pathIdx)
                  const isStartCell =
                    (r === 6 && c === 1) ? 'start-red' :
                    (r === 1 && c === 8) ? 'start-green' :
                    (r === 8 && c === 13) ? 'start-yellow' :
                    (r === 13 && c === 6) ? 'start-blue' : ''

                  return (
                    <div key={key} className={`${zoneClass} ${isSafe ? 'ludo-safe' : ''} ${isStartCell}`}>
                      {isSafe && tokensHere.length === 0 && <span className="ludo-star">★</span>}
                      {r === 7 && c === 7 && tokensHere.length === 0 && <span className="ludo-home-trophy">🏆</span>}
                      {tokensHere.length > 0 && (
                        <div className="ludo-tokens-stack">
                          {tokensHere.map((tk) => (
                            <button
                              key={`${tk.colorIdx}-${tk.tokenIdx}`}
                              type="button"
                              disabled={!tk.canMove}
                              className={`ludo-token ${tk.canMove ? 'movable' : ''}`}
                              style={{ background: LUDO_HEX[tk.colorIdx] }}
                              title={`${tk.colorName || ''} token ${tk.tokenIdx + 1}`}
                              onClick={() => {
                                if (tk.canMove) {
                                  socket?.emit('game-action', {
                                    room: roomCode,
                                    action: { kind: 'move', tokenIdx: tk.tokenIdx },
                                  })
                                }
                              }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
            <div className="ts-ludo-side">
              <div className="ts-dice-badge">🎲 {state.dice ?? '—'}</div>
              <button
                type="button"
                className="primary"
                disabled={!isMyTurn || state.phase !== 'roll'}
                onClick={() => socket?.emit('game-action', { room: roomCode, action: { kind: 'roll' } })}
              >
                <Dice5 size={16} /> {isMyTurn ? (state.phase === 'roll' ? 'Roll Dice' : 'Select Token') : `${curPlayer?.name}'s Turn`}
              </button>
              <div className="ts-ludo-players">
                {state.players.map((pl) => (
                  <div key={pl.id} className={`ts-ludo-player-row ${curPlayer?.id === pl.id ? 'active' : ''}`}>
                    <span className="ludo-dot" style={{ background: LUDO_HEX[pl.colorIdx] }} />
                    <span>{pl.name} ({pl.colorName})</span>
                    <b>{pl.homeCount}/4</b>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )
      })()}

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
            {!isFinished && (
              <div className="ts-dpad">
                <button type="button" className="secondary" onClick={() => socket?.emit('game-action', { room: roomCode, action: { kind: 'dir', dir: 'up' } })}>▲</button>
                <div>
                  <button type="button" className="secondary" onClick={() => socket?.emit('game-action', { room: roomCode, action: { kind: 'dir', dir: 'left' } })}>◀</button>
                  <button type="button" className="secondary" onClick={() => socket?.emit('game-action', { room: roomCode, action: { kind: 'dir', dir: 'down' } })}>▼</button>
                  <button type="button" className="secondary" onClick={() => socket?.emit('game-action', { room: roomCode, action: { kind: 'dir', dir: 'right' } })}>▶</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  )
}
