// Server-authoritative multiplayer game engine for FacePlay Together Space.
// Supports: ttt (Tic-Tac-Toe), chess, carrom, snakes (Snakes & Ladders), snake (Multiplayer Snake).

export const GAME_TYPES = new Set(['ttt', 'chess', 'checkers', 'carrom', 'snakes', 'snake', 'ludo'])

export const GAME_LABELS = {
  ttt: 'TIC-TAC-TOE',
  chess: 'CHESS',
  checkers: 'CHECKERS',
  carrom: 'CARROM',
  snakes: 'SNAKES & LADDERS',
  snake: 'SNAKE',
  ludo: 'LUDO',
}

// --- TIC-TAC-TOE ---
function createTtt(players) {
  return {
    type: 'ttt',
    board: Array(9).fill(null),
    players: players.slice(0, 2).map((p, i) => ({ ...p, symbol: i === 0 ? 'X' : 'O' })),
    turnIndex: 0,
    winner: null,
    draw: false,
    status: players.length >= 2 ? "X's turn" : 'Waiting for 2nd player…',
  }
}

function handleTttAction(g, socketId, action) {
  if (g.winner || g.draw || g.players.length < 2) return false
  const cur = g.players[g.turnIndex]
  if (!cur || cur.id !== socketId) return false
  const idx = Number(action?.index)
  if (!Number.isInteger(idx) || idx < 0 || idx > 8 || g.board[idx] !== null) return false

  g.board[idx] = cur.symbol
  const wins = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
  ]
  const won = wins.some(([a, b, c]) => g.board[a] && g.board[a] === g.board[b] && g.board[a] === g.board[c])
  if (won) {
    g.winner = cur.name
    g.status = `${cur.name} (${cur.symbol}) wins!`
    return true
  }
  if (g.board.every(Boolean)) {
    g.draw = true
    g.status = 'Draw!'
    return true
  }
  g.turnIndex = (g.turnIndex + 1) % 2
  const next = g.players[g.turnIndex]
  g.status = `${next.name} (${next.symbol})'s turn`
  return true
}

// --- CHESS ---
function initialChessBoard() {
  return [
    ['bR', 'bN', 'bB', 'bQ', 'bK', 'bB', 'bN', 'bR'],
    ['bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP'],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    ['wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP'],
    ['wR', 'wN', 'wB', 'wQ', 'wK', 'wB', 'wN', 'wR'],
  ]
}

function inBounds(r, c) {
  return r >= 0 && r < 8 && c >= 0 && c < 8
}

function isSquareAttacked(board, tr, tc, byColor) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c]
      if (!p || p[0] !== byColor) continue
      if (canPiecePseudoMove(board, r, c, tr, tc, true)) return true
    }
  }
  return false
}

function canPiecePseudoMove(board, fr, fc, tr, tc, attackOnly = false) {
  if (!inBounds(fr, fc) || !inBounds(tr, tc) || (fr === tr && fc === tc)) return false
  const p = board[fr][fc]
  if (!p) return false
  const color = p[0]
  const kind = p[1]
  const target = board[tr][tc]
  if (target && target[0] === color) return false

  const dr = tr - fr
  const dc = tc - fc
  const adr = Math.abs(dr)
  const adc = Math.abs(dc)

  if (kind === 'P') {
    const dir = color === 'w' ? -1 : 1
    const startRow = color === 'w' ? 6 : 1
    if (adc === 1 && dr === dir) {
      return attackOnly || Boolean(target && target[0] !== color)
    }
    if (attackOnly) return false
    if (dc === 0 && dr === dir && !target) return true
    if (dc === 0 && fr === startRow && dr === 2 * dir && !target && !board[fr + dir][fc]) return true
    return false
  }
  if (kind === 'N') return (adr === 2 && adc === 1) || (adr === 1 && adc === 2)
  if (kind === 'K') return adr <= 1 && adc <= 1
  if (kind === 'R' || kind === 'B' || kind === 'Q') {
    const isStraight = dr === 0 || dc === 0
    const isDiag = adr === adc
    if (kind === 'R' && !isStraight) return false
    if (kind === 'B' && !isDiag) return false
    if (kind === 'Q' && !isStraight && !isDiag) return false
    const sr = Math.sign(dr)
    const sc = Math.sign(dc)
    let r = fr + sr
    let c = fc + sc
    while (r !== tr || c !== tc) {
      if (board[r][c]) return false
      r += sr
      c += sc
    }
    return true
  }
  return false
}

function findKing(board, color) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c] === `${color}K`) return [r, c]
    }
  }
  return null
}

function isLegalChessMove(board, fr, fc, tr, tc, color) {
  const p = board[fr]?.[fc]
  if (!p || p[0] !== color) return false
  if (!canPiecePseudoMove(board, fr, fc, tr, tc, false)) return false
  const copy = board.map((row) => [...row])
  copy[tr][tc] = p
  copy[fr][fc] = null
  if (p === 'wP' && tr === 0) copy[tr][tc] = 'wQ'
  if (p === 'bP' && tr === 7) copy[tr][tc] = 'bQ'
  const king = findKing(copy, color)
  if (!king) return false
  const opp = color === 'w' ? 'b' : 'w'
  return !isSquareAttacked(copy, king[0], king[1], opp)
}

function hasAnyLegalChessMove(board, color) {
  for (let fr = 0; fr < 8; fr++) {
    for (let fc = 0; fc < 8; fc++) {
      if (!board[fr][fc] || board[fr][fc][0] !== color) continue
      for (let tr = 0; tr < 8; tr++) {
        for (let tc = 0; tc < 8; tc++) {
          if (isLegalChessMove(board, fr, fc, tr, tc, color)) return true
        }
      }
    }
  }
  return false
}

function createChess(players) {
  return {
    type: 'chess',
    board: initialChessBoard(),
    players: players.slice(0, 2).map((p, i) => ({ ...p, color: i === 0 ? 'w' : 'b' })),
    turn: 'w',
    winner: null,
    draw: false,
    inCheck: false,
    lastMove: null,
    status: players.length >= 2 ? "White's turn" : 'Waiting for Black player…',
  }
}

function handleChessAction(g, socketId, action) {
  if (g.winner || g.draw || g.players.length < 2) return false
  const player = g.players.find((p) => p.id === socketId)
  if (!player || player.color !== g.turn) return false
  const fr = Number(action?.from?.[0])
  const fc = Number(action?.from?.[1])
  const tr = Number(action?.to?.[0])
  const tc = Number(action?.to?.[1])
  if (![fr, fc, tr, tc].every(Number.isInteger)) return false
  if (!isLegalChessMove(g.board, fr, fc, tr, tc, g.turn)) return false

  const piece = g.board[fr][fc]
  g.board[tr][tc] = piece
  g.board[fr][fc] = null
  if (piece === 'wP' && tr === 0) g.board[tr][tc] = 'wQ'
  if (piece === 'bP' && tr === 7) g.board[tr][tc] = 'bQ'
  g.lastMove = { from: [fr, fc], to: [tr, tc] }

  const nextColor = g.turn === 'w' ? 'b' : 'w'
  const oppKing = findKing(g.board, nextColor)
  const inCheck = oppKing ? isSquareAttacked(g.board, oppKing[0], oppKing[1], g.turn) : false
  const hasMove = hasAnyLegalChessMove(g.board, nextColor)

  g.turn = nextColor
  g.inCheck = inCheck
  if (!hasMove) {
    if (inCheck) {
      g.winner = player.name
      g.status = `Checkmate! ${player.name} wins!`
    } else {
      g.draw = true
      g.status = 'Stalemate — Draw!'
    }
  } else {
    const nextP = g.players.find((p) => p.color === nextColor)
    g.status = `${nextColor === 'w' ? 'White' : 'Black'} (${nextP?.name || ''})'s turn${inCheck ? ' — Check!' : ''}`
  }
  return true
}

// --- SNAKES & LADDERS ---
const SNAKES_LADDERS_JUMPS = {
  4: 14, 9: 31, 20: 38, 28: 84, 40: 59, 51: 67, 63: 81, 71: 91, // Ladders
  17: 7, 54: 34, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 99: 78, // Snakes
}

function createSnakesAndLadders(players) {
  return {
    type: 'snakes',
    players: players.slice(0, 4).map((p, i) => ({ ...p, pos: 1, colorIdx: i })),
    turnIndex: 0,
    lastRoll: null,
    lastEvent: '',
    winner: null,
    status: players.length >= 2 ? `${players[0].name}'s turn to roll` : 'Waiting for players (2–4)…',
  }
}

function handleSnakesAction(g, socketId, action) {
  if (g.winner || g.players.length < 2 || action?.kind !== 'roll') return false
  const cur = g.players[g.turnIndex]
  if (!cur || cur.id !== socketId) return false
  const roll = Math.floor(Math.random() * 6) + 1
  g.lastRoll = roll
  let nextPos = cur.pos + roll
  let evt = `${cur.name} rolled ${roll}`
  if (nextPos > 100) {
    nextPos = cur.pos
    evt += ' (needs exact roll)'
  } else if (SNAKES_LADDERS_JUMPS[nextPos]) {
    const dest = SNAKES_LADDERS_JUMPS[nextPos]
    evt += dest > nextPos ? ` → Ladder to ${dest}!` : ` → Snake to ${dest}!`
    nextPos = dest
  }
  cur.pos = nextPos
  g.lastEvent = evt
  if (nextPos === 100) {
    g.winner = cur.name
    g.status = `${cur.name} reached 100 and wins!`
    return true
  }
  g.turnIndex = (g.turnIndex + 1) % g.players.length
  g.status = `${g.players[g.turnIndex].name}'s turn to roll`
  return true
}

// --- CARROM ---
function createCarrom(players) {
  const pieces = []
  // Queen at center (200, 200)
  pieces.push({ id: 'q', x: 200, y: 200, vx: 0, vy: 0, r: 9, kind: 'queen', pocketed: false })
  // Inner & outer ring of 6 + 12 coins
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    pieces.push({
      id: `c1_${i}`,
      x: 200 + Math.cos(a) * 20,
      y: 200 + Math.sin(a) * 20,
      vx: 0,
      vy: 0,
      r: 9,
      kind: i % 2 === 0 ? 'white' : 'black',
      pocketed: false,
    })
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    pieces.push({
      id: `c2_${i}`,
      x: 200 + Math.cos(a) * 39,
      y: 200 + Math.sin(a) * 39,
      vx: 0,
      vy: 0,
      r: 9,
      kind: i % 2 === 0 ? 'white' : 'black',
      pocketed: false,
    })
  }
  return {
    type: 'carrom',
    size: 400,
    players: players.slice(0, 4).map((p, i) => ({ ...p, score: 0, side: i })),
    turnIndex: 0,
    pieces,
    strikerX: 200,
    winner: null,
    status: players.length >= 2 ? `${players[0].name}'s shot` : 'Waiting for players (2–4)…',
  }
}

function handleCarromAction(g, socketId, action) {
  if (g.winner || g.players.length < 2) return false
  const cur = g.players[g.turnIndex]
  if (!cur || cur.id !== socketId) return false
  if (action?.kind === 'aim') {
    g.strikerX = Math.min(315, Math.max(85, Number(action.strikerX) || 200))
    return true
  }
  if (action?.kind !== 'shoot') return false

  const sx = Math.min(315, Math.max(85, Number(action.strikerX) || g.strikerX))
  g.strikerX = sx
  const sy = cur.side % 2 === 0 ? 338 : 62
  const angle = Number(action.angle) || -Math.PI / 2
  const power = Math.min(22, Math.max(4, Number(action.power) || 12))

  const striker = { id: 'striker', x: sx, y: sy, vx: Math.cos(angle) * power, vy: Math.sin(angle) * power, r: 12, kind: 'striker', pocketed: false }
  const active = [striker, ...g.pieces.filter((p) => !p.pocketed)]
  const pockets = [[22, 22], [378, 22], [22, 378], [378, 378]]
  let pocketedCoins = 0
  let foul = false

  for (let step = 0; step < 95; step++) {
    let moving = false
    for (const p of active) {
      if (p.pocketed) continue
      p.x += p.vx
      p.y += p.vy
      p.vx *= 0.96
      p.vy *= 0.96
      if (Math.hypot(p.vx, p.vy) > 0.12) moving = true

      // Wall bounce
      const minB = 18 + p.r
      const maxB = 382 - p.r
      if (p.x < minB) { p.x = minB; p.vx = Math.abs(p.vx) * 0.85 }
      if (p.x > maxB) { p.x = maxB; p.vx = -Math.abs(p.vx) * 0.85 }
      if (p.y < minB) { p.y = minB; p.vy = Math.abs(p.vy) * 0.85 }
      if (p.y > maxB) { p.y = maxB; p.vy = -Math.abs(p.vy) * 0.85 }

      // Pocket check
      for (const [px, py] of pockets) {
        if (Math.hypot(p.x - px, p.y - py) < 17) {
          p.pocketed = true
          p.vx = 0
          p.vy = 0
          if (p.kind === 'striker') foul = true
          else {
            pocketedCoins++
            cur.score += p.kind === 'queen' ? 3 : 1
          }
          break
        }
      }
    }
    // Pairwise elastic collisions
    for (let i = 0; i < active.length; i++) {
      const a = active[i]
      if (a.pocketed) continue
      for (let j = i + 1; j < active.length; j++) {
        const b = active[j]
        if (b.pocketed) continue
        const dx = b.x - a.x
        const dy = b.y - a.y
        const d = Math.hypot(dx, dy)
        const minD = a.r + b.r
        if (d > 0 && d < minD) {
          const nx = dx / d
          const ny = dy / d
          const overlap = (minD - d) * 0.5
          a.x -= nx * overlap
          a.y -= ny * overlap
          b.x += nx * overlap
          b.y += ny * overlap
          const dvx = a.vx - b.vx
          const dvy = a.vy - b.vy
          const dot = dvx * nx + dvy * ny
          if (dot > 0) {
            a.vx -= dot * nx * 0.92
            a.vy -= dot * ny * 0.92
            b.vx += dot * nx * 0.92
            b.vy += dot * ny * 0.92
          }
        }
      }
    }
    if (!moving) break
  }

  if (foul && cur.score > 0) cur.score -= 1
  const remaining = g.pieces.filter((p) => !p.pocketed)
  if (remaining.length === 0) {
    const top = [...g.players].sort((a, b) => b.score - a.score)[0]
    g.winner = top.name
    g.status = `Board cleared! ${top.name} wins (${top.score} pts)!`
    return true
  }
  if (pocketedCoins === 0 || foul) {
    g.turnIndex = (g.turnIndex + 1) % g.players.length
  }
  g.status = `${g.players[g.turnIndex].name}'s shot${foul ? ' (Foul!)' : pocketedCoins > 0 ? ' (Bonus turn!)' : ''}`
  return true
}

// --- MULTIPLAYER SNAKE ---
const SNAKE_W = 24
const SNAKE_H = 18
const SNAKE_COLORS = ['#EAAA00', '#38BDF8', '#FB7185', '#4ADE80']

function spawnFood(snakes) {
  const occupied = new Set()
  snakes.forEach((s) => s.body.forEach(([x, y]) => occupied.add(`${x},${y}`)))
  for (let i = 0; i < 60; i++) {
    const x = Math.floor(Math.random() * SNAKE_W)
    const y = Math.floor(Math.random() * SNAKE_H)
    if (!occupied.has(`${x},${y}`)) return [x, y]
  }
  return [12, 9]
}

function createSnakeGame(players) {
  const starts = [
    { body: [[4, 4], [3, 4], [2, 4]], dir: [1, 0] },
    { body: [[19, 13], [20, 13], [21, 13]], dir: [-1, 0] },
    { body: [[19, 4], [20, 4], [21, 4]], dir: [-1, 0] },
    { body: [[4, 13], [3, 13], [2, 13]], dir: [1, 0] },
  ]
  const snakes = players.slice(0, 4).map((p, i) => ({
    id: p.id,
    name: p.name,
    color: SNAKE_COLORS[i % SNAKE_COLORS.length],
    body: starts[i].body.map((pt) => [...pt]),
    dir: [...starts[i].dir],
    nextDir: [...starts[i].dir],
    alive: true,
    score: 0,
  }))
  return {
    type: 'snake',
    width: SNAKE_W,
    height: SNAKE_H,
    players: players.slice(0, 4),
    snakes,
    food: spawnFood(snakes),
    winner: null,
    gameOver: false,
    status: snakes.length >= 1 ? 'Use Arrow keys / WASD to steer' : 'Waiting for players…',
  }
}

function handleSnakeAction(g, socketId, action) {
  if (g.gameOver || action?.kind !== 'dir') return false
  const s = g.snakes.find((sn) => sn.id === socketId && sn.alive)
  if (!s) return false
  const dirs = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
  const d = dirs[action.dir]
  if (!d) return false
  // Prevent 180-degree reversal
  if (d[0] === -s.dir[0] && d[1] === -s.dir[1]) return false
  s.nextDir = d
  return true
}

export function stepSnakeGame(g) {
  if (!g || g.type !== 'snake' || g.gameOver) return false
  const aliveSnakes = g.snakes.filter((s) => s.alive)
  if (aliveSnakes.length === 0) {
    g.gameOver = true
    const best = [...g.snakes].sort((a, b) => b.score - a.score)[0]
    g.winner = best ? best.name : 'Draw'
    g.status = `Game Over! Winner: ${g.winner}`
    return true
  }

  for (const s of aliveSnakes) {
    s.dir = s.nextDir
    const nh = [s.body[0][0] + s.dir[0], s.body[0][1] + s.dir[1]]
    if (nh[0] < 0 || nh[0] >= SNAKE_W || nh[1] < 0 || nh[1] >= SNAKE_H) {
      s.alive = false
      continue
    }
    const hitBody = g.snakes.some((other) =>
      other.alive && other.body.some(([bx, by]) => bx === nh[0] && by === nh[1])
    )
    if (hitBody) {
      s.alive = false
      continue
    }
    s.body.unshift(nh)
    if (nh[0] === g.food[0] && nh[1] === g.food[1]) {
      s.score += 10
      g.food = spawnFood(g.snakes)
    } else {
      s.body.pop()
    }
  }

  const stillAlive = g.snakes.filter((s) => s.alive)
  if ((g.snakes.length > 1 && stillAlive.length <= 1) || stillAlive.length === 0) {
    g.gameOver = true
    const winner = stillAlive[0] || [...g.snakes].sort((a, b) => b.score - a.score)[0]
    g.winner = winner ? winner.name : 'Draw'
    g.status = `Game Over! ${g.winner} wins!`
  }
  return true
}

// --- CHECKERS ---
function initialCheckersBoard() {
  const b = Array.from({ length: 8 }, () => Array(8).fill(null))
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) {
        if (r < 3) b[r][c] = 'bM'
        else if (r > 4) b[r][c] = 'rM'
      }
    }
  }
  return b
}

function getCheckersPieceMoves(board, r, c) {
  const p = board[r]?.[c]
  if (!p) return { moves: [], captures: [] }
  const color = p[0]
  const isKing = p[1] === 'K'
  const dirs = isKing
    ? [[-1, -1], [-1, 1], [1, -1], [1, 1]]
    : color === 'r'
    ? [[-1, -1], [-1, 1]]
    : [[1, -1], [1, 1]]
  const moves = []
  const captures = []
  for (const [dr, dc] of dirs) {
    const nr = r + dr
    const nc = c + dc
    if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      if (!board[nr][nc]) {
        moves.push([nr, nc])
      } else if (board[nr][nc][0] !== color) {
        const jr = nr + dr
        const jc = nc + dc
        if (jr >= 0 && jr < 8 && jc >= 0 && jc < 8 && !board[jr][jc]) {
          captures.push([jr, jc])
        }
      }
    }
  }
  return { moves, captures }
}

function hasAnyCheckersCapture(board, color) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c]?.[0] === color && getCheckersPieceMoves(board, r, c).captures.length > 0) {
        return true
      }
    }
  }
  return false
}

function hasAnyCheckersMove(board, color) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c]?.[0] !== color) continue
      const { moves, captures } = getCheckersPieceMoves(board, r, c)
      if (moves.length > 0 || captures.length > 0) return true
    }
  }
  return false
}

function countCheckersPieces(board, color) {
  let count = 0
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c]?.[0] === color) count++
    }
  }
  return count
}

function createCheckers(players) {
  return {
    type: 'checkers',
    board: initialCheckersBoard(),
    players: players.slice(0, 2).map((p, i) => ({ ...p, color: i === 0 ? 'r' : 'b' })),
    turn: 'r',
    mustJumpFrom: null,
    winner: null,
    status: players.length >= 2 ? `Red (${players[0].name})'s turn` : 'Need at least 2 players to start!',
  }
}

function handleCheckersAction(g, socketId, action) {
  if (g.winner || g.players.length < 2) return false
  const player = g.players.find((p) => p.id === socketId)
  if (!player || player.color !== g.turn) return false
  const fr = Number(action?.from?.[0])
  const fc = Number(action?.from?.[1])
  const tr = Number(action?.to?.[0])
  const tc = Number(action?.to?.[1])
  if (![fr, fc, tr, tc].every(Number.isInteger)) return false
  if (g.mustJumpFrom && (g.mustJumpFrom[0] !== fr || g.mustJumpFrom[1] !== fc)) return false

  const piece = g.board[fr]?.[fc]
  if (!piece || piece[0] !== g.turn) return false

  const mustCapture = hasAnyCheckersCapture(g.board, g.turn)
  const { moves, captures } = getCheckersPieceMoves(g.board, fr, fc)
  const isCapture = captures.some(([r, c]) => r === tr && c === tc)
  const isQuiet = !mustCapture && moves.some(([r, c]) => r === tr && c === tc)
  if (!isCapture && !isQuiet) return false

  g.board[tr][tc] = piece
  g.board[fr][fc] = null
  if (isCapture) {
    g.board[(fr + tr) / 2][(fc + tc) / 2] = null
  }
  let promoted = false
  if (piece === 'rM' && tr === 0) { g.board[tr][tc] = 'rK'; promoted = true }
  if (piece === 'bM' && tr === 7) { g.board[tr][tc] = 'bK'; promoted = true }

  if (isCapture && !promoted && getCheckersPieceMoves(g.board, tr, tc).captures.length > 0) {
    g.mustJumpFrom = [tr, tc]
    g.status = `${player.name}: continue capture jump!`
    return true
  }

  g.mustJumpFrom = null
  const nextColor = g.turn === 'r' ? 'b' : 'r'
  if (countCheckersPieces(g.board, nextColor) === 0 || !hasAnyCheckersMove(g.board, nextColor)) {
    g.winner = player.name
    g.winnerId = player.id
    g.status = `${player.name} wins Checkers!`
    return true
  }
  g.turn = nextColor
  const nextP = g.players.find((p) => p.color === nextColor)
  g.status = `${nextColor === 'r' ? 'Red' : 'Dark'} (${nextP?.name || ''})'s turn`
  return true
}

// --- LUDO (2-4 PLAYERS) ---
const LUDO_COLORS = ['Red', 'Green', 'Yellow', 'Blue']
const LUDO_START_OFFSETS = [0, 13, 26, 39]
const LUDO_SAFE_GLOBAL = new Set([0, 8, 13, 21, 26, 34, 39, 47])

function getLudoValidTokens(tokens, dice) {
  const valid = []
  for (let i = 0; i < 4; i++) {
    const pos = tokens[i]
    if (pos === -1 && dice === 6) valid.push(i)
    else if (pos >= 0 && pos < 56 && pos + dice <= 56) valid.push(i)
  }
  return valid
}

function createLudo(players) {
  const active = players.slice(0, 4).map((p, i) => ({
    ...p,
    colorName: LUDO_COLORS[i],
    colorIdx: i,
    tokens: [-1, -1, -1, -1],
    homeCount: 0,
  }))
  return {
    type: 'ludo',
    players: active,
    turn: 0,
    phase: 'roll', // 'roll' | 'move'
    dice: null,
    validTokens: [],
    winner: null,
    winnerId: null,
    status: `${active[0]?.name || 'Red'} (${active[0]?.colorName || 'Red'})'s turn to roll!`,
  }
}

function handleLudoAction(g, socketId, action) {
  if (g.winner || g.players.length < 2) return false
  const cur = g.players[g.turn]
  if (!cur || cur.id !== socketId) return false

  if (action?.kind === 'roll' && g.phase === 'roll') {
    const dice = Math.floor(Math.random() * 6) + 1
    g.dice = dice
    const valid = getLudoValidTokens(cur.tokens, dice)
    if (valid.length === 0) {
      g.validTokens = []
      g.phase = 'roll'
      g.turn = (g.turn + 1) % g.players.length
      const nextP = g.players[g.turn]
      g.status = `${cur.name} rolled ${dice} (no valid moves). ${nextP.name} (${nextP.colorName})'s turn!`
      return true
    }
    g.validTokens = valid
    g.phase = 'move'
    g.status = `${cur.name} rolled ${dice}! Choose a highlighted token.`
    return true
  }

  if (action?.kind === 'move' && g.phase === 'move') {
    const tokenIdx = Number(action.tokenIdx)
    if (!Number.isInteger(tokenIdx) || !g.validTokens.includes(tokenIdx)) return false
    const oldPos = cur.tokens[tokenIdx]
    const newPos = oldPos === -1 ? 0 : oldPos + g.dice
    cur.tokens[tokenIdx] = newPos

    let capturedText = ''
    let gotBonus = g.dice === 6 || newPos === 56
    if (newPos >= 0 && newPos <= 50) {
      const globalSq = (LUDO_START_OFFSETS[cur.colorIdx] + newPos) % 52
      if (!LUDO_SAFE_GLOBAL.has(globalSq)) {
        for (let oi = 0; oi < g.players.length; oi++) {
          if (oi === g.turn) continue
          const opp = g.players[oi]
          for (let ti = 0; ti < 4; ti++) {
            const oppPos = opp.tokens[ti]
            if (oppPos >= 0 && oppPos <= 50) {
              const oppGlobal = (LUDO_START_OFFSETS[opp.colorIdx] + oppPos) % 52
              if (oppGlobal === globalSq) {
                opp.tokens[ti] = -1
                gotBonus = true
                capturedText = ` Captured ${opp.name}'s token!`
              }
            }
          }
        }
      }
    }

    cur.homeCount = cur.tokens.filter((t) => t === 56).length
    if (cur.homeCount === 4) {
      g.winner = cur.name
      g.winnerId = cur.id
      g.phase = 'done'
      g.validTokens = []
      g.status = `${cur.name} (${cur.colorName}) wins Ludo!`
      return true
    }

    g.validTokens = []
    g.phase = 'roll'
    if (gotBonus) {
      g.status = `${cur.name} gets a bonus roll!${capturedText}`
    } else {
      g.turn = (g.turn + 1) % g.players.length
      const nextP = g.players[g.turn]
      g.status = `${nextP.name} (${nextP.colorName})'s turn!${capturedText}`
    }
    return true
  }

  return false
}

export function createGameState(type, players) {
  if (type === 'ttt') return createTtt(players)
  if (type === 'chess') return createChess(players)
  if (type === 'checkers') return createCheckers(players)
  if (type === 'carrom') return createCarrom(players)
  if (type === 'snakes') return createSnakesAndLadders(players)
  if (type === 'snake') return createSnakeGame(players)
  if (type === 'ludo') return createLudo(players)
  return null
}

export function applyGameAction(game, socketId, action) {
  if (!game) return false
  if (game.type === 'ttt') return handleTttAction(game, socketId, action)
  if (game.type === 'chess') return handleChessAction(game, socketId, action)
  if (game.type === 'checkers') return handleCheckersAction(game, socketId, action)
  if (game.type === 'carrom') return handleCarromAction(game, socketId, action)
  if (game.type === 'snakes') return handleSnakesAction(game, socketId, action)
  if (game.type === 'snake') return handleSnakeAction(game, socketId, action)
  if (game.type === 'ludo') return handleLudoAction(game, socketId, action)
  return false
}
