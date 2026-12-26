// Standard 8×8 Othello. A move returns a new position; invalid moves are no-ops.
export const SIZE = 8
export const EMPTY = 0
export const BLACK = 1
export const WHITE = -1
const directions = [-1, 0, 1].flatMap(y => [-1, 0, 1].map(x => [x, y])).filter(([x, y]) => x || y)
const inside = (x, y) => x >= 0 && x < SIZE && y >= 0 && y < SIZE

export function createGame() {
  const board = Array(SIZE * SIZE).fill(EMPTY)
  board[27] = board[36] = WHITE
  board[28] = board[35] = BLACK
  return { board, turn: BLACK, status: 'playing', winner: null, passed: null, lastMove: null }
}

export function flipsFor(board, index, player) {
  if (!Number.isInteger(index) || index < 0 || index >= board.length || board[index] !== EMPTY || ![BLACK, WHITE].includes(player)) return []
  const x = index % SIZE, y = Math.floor(index / SIZE), flips = []
  for (const [dx, dy] of directions) {
    let cx = x + dx, cy = y + dy
    const line = []
    while (inside(cx, cy) && board[cy * SIZE + cx] === -player) {
      line.push(cy * SIZE + cx)
      cx += dx; cy += dy
    }
    if (line.length && inside(cx, cy) && board[cy * SIZE + cx] === player) flips.push(...line)
  }
  return flips
}

export function legalMoves(board, player) {
  return board.flatMap((disc, index) => disc === EMPTY && flipsFor(board, index, player).length ? [index] : [])
}

export function countDiscs(board) {
  return board.reduce((count, disc) => {
    if (disc === BLACK) count.black++
    else if (disc === WHITE) count.white++
    else count.empty++
    return count
  }, { black: 0, white: 0, empty: 0 })
}

export function playMove(game, index) {
  if (game.status !== 'playing') return game
  const { board, turn } = game
  const flips = flipsFor(board, index, turn)
  if (!flips.length) return game
  const nextBoard = board.slice()
  nextBoard[index] = turn
  flips.forEach(i => { nextBoard[i] = turn })
  const next = { board: nextBoard, turn: -turn, status: 'playing', lastMove: index, winner: null, passed: null }
  if (legalMoves(nextBoard, -turn).length) return next
  if (legalMoves(nextBoard, turn).length) return { ...next, turn, passed: -turn }
  const { black, white } = countDiscs(nextBoard)
  return { ...next, turn: null, status: 'finished', winner: Math.sign(black - white) }
}

// Bounded two-ply search. Corners and mobility matter more than raw disc count
// early on; the endgame uses the actual score. No network or dependencies.
const weights = [
  120,-25,20,8,8,20,-25,120,
  -25,-45,-4,-4,-4,-4,-45,-25,
  20,-4,12,3,3,12,-4,20,
  8,-4,3,3,3,3,-4,8,
  8,-4,3,3,3,3,-4,8,
  20,-4,12,3,3,12,-4,20,
  -25,-45,-4,-4,-4,-4,-45,-25,
  120,-25,20,8,8,20,-25,120
]
function evaluate(game, player) {
  const count = countDiscs(game.board)
  const difference = (count.black - count.white) * player
  if (game.status === 'finished') return Math.sign(difference) * 10000 + difference
  const position = game.board.reduce((sum, disc, i) => sum + disc * player * weights[i], 0)
  const mobility = legalMoves(game.board, player).length - legalMoves(game.board, -player).length
  return position + 8 * mobility + difference * (count.empty <= 12 ? 5 : -0.5)
}

export function chooseComputerMove(game) {
  if (game.status !== 'playing') return null
  const player = game.turn
  let best = null, highest = -Infinity
  for (const index of legalMoves(game.board, player)) {
    const after = playMove(game, index)
    const replies = after.status === 'playing' && after.turn === -player ? legalMoves(after.board, -player) : []
    const value = replies.length
      ? Math.min(...replies.map(reply => evaluate(playMove(after, reply), player)))
      : evaluate(after, player)
    if (value > highest) { highest = value; best = index }
  }
  return best
}
