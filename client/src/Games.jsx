import React, { useState, useEffect, useRef } from 'react'
import { Sparkles, Trophy, RefreshCw } from 'lucide-react'

// Simple skeleton for multiplayer mini‑games. Currently supports four placeholder games.
// Real game logic is implemented on the server side via Socket.IO events.

export default function Games({ socket, roomCode, name }) {
  const [currentGame, setCurrentGame] = useState(null) // { id, type, round, scores }
  const [availableGames] = useState([
    { id: 'mirror', label: 'Mirror Me' },
    { id: 'battle', label: 'Expression Battle' },
    { id: 'guess', label: 'Guess the Expression' },
    { id: 'race', label: 'Reaction Race' },
  ])

  // Listen for server‑side game updates
  useEffect(() => {
    if (!socket) return
    const onGameUpdate = (data) => setCurrentGame(data)
    socket.on('game-update', onGameUpdate)
    socket.on('game-end', () => setCurrentGame(null))
    return () => {
      socket.off('game-update', onGameUpdate)
      socket.off('game-end')
    }
  }, [socket])

  const startGame = (gameId) => {
    if (!socket) return
    socket.emit('game-start', { room: roomCode, type: gameId, name })
  }

  const quitGame = () => {
    if (!socket) return
    socket.emit('game-quit', { room: roomCode })
  }

  // Render UI based on current game state
  if (currentGame) {
    return (
      <section className="games-section">
        <header className="games-header">
          <h3>{availableGames.find(g => g.id === currentGame.type)?.label || 'Game'}</h3>
          <button className="icon-btn" onClick={quitGame} title="Quit game"><RefreshCw size={15} /></button>
        </header>
        <div className="game-info">
          <p>Round: {currentGame.round}</p>
          <ul className="scoreboard">
            {Object.entries(currentGame.scores || {}).map(([player, pts]) => (
              <li key={player}>{player}: {pts} 🏆</li>
            ))}
          </ul>
          <p className="game-notice">Gameplay logic runs on the server. Watch the chat for prompts.</p>
        </div>
      </section>
    )
  }

  // No active game – show list of games to start
  return (
    <section className="games-section">
      <h3><Sparkles size={16}/> Games</h3>
      <ul className="games-list">
        {availableGames.map(g => (
          <li key={g.id} className="game-item">
            <button className="primary" onClick={() => startGame(g.id)}>{g.label}</button>
          </li>
        ))}
      </ul>
    </section>
  )
}
