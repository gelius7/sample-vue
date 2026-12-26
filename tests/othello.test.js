const assert = require('node:assert/strict')
const fs = require('node:fs')

;(async () => {
  const rules = await import('../src/othello.mjs')
  const { SIZE, EMPTY, BLACK, WHITE, createGame, flipsFor, legalMoves, countDiscs, playMove, chooseComputerMove } = rules
  const initial = createGame()
  assert.deepEqual(countDiscs(initial.board), { black: 2, white: 2, empty: 60 })
  assert.equal(initial.turn, BLACK)
  assert.deepEqual(legalMoves(initial.board, BLACK), [19, 26, 37, 44])
  for (const index of [-1, 64, 27, 0, 19.5]) assert.equal(playMove(initial, index), initial, 'invalid move is a no-op')
  const first = playMove(initial, 19)
  assert.equal(first.board[27], BLACK)
  assert.deepEqual(countDiscs(first.board), { black: 4, white: 1, empty: 59 })
  assert.equal(first.turn, WHITE)
  assert.equal(initial.board[27], WHITE, 'input board is not mutated')
  assert.deepEqual(legalMoves(first.board, WHITE), [18, 20, 34])

  const eight = Array(SIZE * SIZE).fill(EMPTY)
  for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) {
    if (!dx && !dy) continue
    eight[(3 + dy) * 8 + 3 + dx] = WHITE
    eight[(3 + 2 * dy) * 8 + 3 + 2 * dx] = BLACK
  }
  const flipped = flipsFor(eight, 27, BLACK)
  assert.equal(flipped.length, 8)
  const all = playMove({ ...createGame(), board: eight }, 27)
  assert.ok(flipped.every(index => all.board[index] === BLACK))
  const edge = Array(64).fill(EMPTY); edge[8] = WHITE; edge[9] = BLACK
  assert.deepEqual(flipsFor(edge, 7, BLACK), [], 'no row wrap')

  const tie = Array(64).fill(WHITE); tie[0] = EMPTY; tie[2] = tie[8] = tie[9] = BLACK
  for (let i = 10; countDiscs(tie).black < 30; i++) tie[i] = BLACK
  const drawn = playMove({ ...createGame(), board: tie }, 0)
  assert.equal(drawn.status, 'finished')
  assert.deepEqual(countDiscs(drawn.board), { black: 32, white: 32, empty: 0 })
  assert.equal(drawn.winner, 0)
  assert.equal(playMove(drawn, 0), drawn)
  const win = Array(64).fill(BLACK); win[0] = EMPTY; win[1] = WHITE; win[63] = EMPTY
  const won = playMove({ ...createGame(), board: win }, 0)
  assert.equal(won.status, 'finished', 'both without legal moves ends even with an empty cell')
  assert.equal(won.winner, BLACK)
  assert.equal(won.turn, null)
  assert.equal(chooseComputerMove(won), null)

  // Play many deterministic complete games, checking every move and forced pass.
  let seed = 17, passes = 0, earlyEnds = 0
  function random() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  for (let round = 0; round < 30; round++) {
    let game = createGame(), turns = 0
    while (game.status === 'playing') {
      const legal = legalMoves(game.board, game.turn)
      assert.ok(legal.length, 'playing player must have a legal move')
      const move = round === 0 ? chooseComputerMove(game) : legal[Math.floor(random() * legal.length)]
      assert.ok(legal.includes(move))
      const count = countDiscs(game.board)
      const next = playMove(game, move)
      assert.equal(countDiscs(next.board).empty, count.empty - 1)
      if (next.passed !== null) {
        passes++
        assert.equal(next.turn, game.turn)
        assert.equal(next.passed, -game.turn)
        assert.equal(legalMoves(next.board, next.passed).length, 0)
      }
      game = next; assert.ok(++turns <= 60)
    }
    assert.equal(legalMoves(game.board, BLACK).length, 0)
    assert.equal(legalMoves(game.board, WHITE).length, 0)
    const count = countDiscs(game.board)
    assert.equal(game.winner, Math.sign(count.black - count.white))
    if (count.empty) earlyEnds++
  }
  assert.ok(passes > 0 && earlyEnds > 0, 'simulation exercises pass and early end')

  // Test the actual component controller with controllable time and visibility.
  const source = fs.readFileSync('src/components/OthelloGame.vue', 'utf8').split('<script setup>')[1].split('</script>')[0].replace(/^import .+$/gm, '')
  const mounts = [], unmounts = [], timers = new Map(), listeners = new Map()
  let timerId = 0, focused = null, prevented = false
  const document = {
    hidden: false,
    addEventListener: (event, fn) => listeners.set(event, fn),
    removeEventListener: (event, fn) => { assert.equal(listeners.get(event), fn); listeners.delete(event) },
  }
  const args = {
    ...rules, document, ref: value => ({ value }), computed: fn => ({ get value() { return fn() } }),
    nextTick: fn => fn(), onMounted: fn => mounts.push(fn), onUnmounted: fn => unmounts.push(fn),
    setTimeout: fn => { timers.set(++timerId, fn); return timerId }, clearTimeout: id => timers.delete(id),
  }
  const app = new Function(...Object.keys(args), source + '\nreturn { game, mode, boardElement, focusIndex, statusText, canPlay, act, changeMode, restart, boardKey, scheduleComputer }')(...Object.values(args))
  function fire() { const [id, fn] = [...timers.entries()][0]; timers.delete(id); fn() }
  app.boardElement.value = { querySelector: selector => ({ focus: () => { focused = selector } }) }
  mounts.forEach(fn => fn())
  assert.equal(app.mode.value, 'computer')
  assert.equal(app.canPlay(19), true)
  app.boardKey({ key: 'ArrowRight', preventDefault: () => { prevented = true } })
  assert.equal(app.focusIndex.value, 20); assert.equal(focused, '[data-cell="20"]'); assert.ok(prevented)
  app.act(0); assert.equal(countDiscs(app.game.value.board).empty, 60)
  app.act(19); assert.equal(timers.size, 1); assert.equal(app.game.value.turn, WHITE)
  const frozen = app.game.value; app.act(18); assert.equal(app.game.value, frozen, 'human cannot move for computer')
  document.hidden = true; listeners.get('visibilitychange')(); assert.equal(timers.size, 0)
  document.hidden = false; listeners.get('visibilitychange')(); assert.equal(timers.size, 1)
  app.scheduleComputer(); assert.equal(timers.size, 1)
  fire(); assert.equal(app.game.value.turn, BLACK); assert.equal(countDiscs(app.game.value.board).empty, 58)
  app.act(legalMoves(app.game.value.board, BLACK)[0]); assert.equal(timers.size, 1)
  const stale = [...timers.values()][0]; app.restart(); stale()
  assert.equal(timers.size, 0); assert.equal(countDiscs(app.game.value.board).empty, 60)
  app.act(19); assert.equal(timers.size, 1)
  const pending = [...timers.values()][0]; app.changeMode('local'); pending()
  assert.equal(timers.size, 0); assert.equal(countDiscs(app.game.value.board).empty, 60)
  app.act(19); app.act(18); assert.equal(app.game.value.turn, BLACK); assert.equal(timers.size, 0)
  app.changeMode('computer'); app.act(19)
  const unmountedCallback = [...timers.values()][0]; unmounts.forEach(fn => fn()); unmountedCallback()
  assert.equal(timers.size, 0); assert.equal(listeners.size, 0)
  assert.match(fs.readFileSync('src/games.js', 'utf8'), /id: 'othello'/)
  console.log('Othello passed: legal opening, eight-direction flips, boundaries, invalid moves, automatic pass, terminal ties and wins, computer legality, local play, keyboard, timers, restart, visibility and unmount.')
})().catch(error => { console.error(error); process.exitCode = 1 })
