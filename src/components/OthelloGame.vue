<template>
  <section class="othello" aria-labelledby="othello-title">
    <header class="intro">
      <span>FLIP THE BOARD</span>
      <h1 id="othello-title">오델로 <em>한 판!</em></h1>
      <p>한 수로 판세를 뒤집어 보세요.</p>
    </header>
    <div class="shell">
      <div class="mode" aria-label="대전 방식 (변경하면 새 게임)">
        <button :aria-pressed="mode === 'computer'" @click="changeMode('computer')">🤖 컴퓨터 대전</button>
        <button :aria-pressed="mode === 'local'" @click="changeMode('local')">👥 2인 대전</button>
      </div>
      <div class="scoreboard" aria-label="현재 점수">
        <div :class="['score', { active: game.turn === BLACK }]">
          <span class="mini-disc black" aria-hidden="true"></span>
          <div><span>{{ mode === 'computer' ? '나 · 흑돌' : '흑돌' }}</span><strong data-testid="othello-black">{{ scores.black }}</strong></div>
        </div>
        <div class="middle"><span>남은 칸</span><strong>{{ scores.empty }}</strong></div>
        <div :class="['score', { active: game.turn === WHITE }]">
          <div><span>{{ mode === 'computer' ? '컴퓨터 · 백돌' : '백돌' }}</span><strong data-testid="othello-white">{{ scores.white }}</strong></div>
          <span class="mini-disc white" aria-hidden="true"></span>
        </div>
      </div>
      <div class="turn-banner" role="status" aria-live="polite">
        <strong data-testid="othello-status">{{ statusText }}</strong>
        <span v-if="game.passed !== null">{{ colorName(game.passed) }}의 놓을 곳이 없어 차례를 건너뛰었어요.</span>
        <span v-else-if="game.status === 'playing'">{{ computerTurn ? '컴퓨터가 수를 생각하고 있어요.' : '표시된 칸을 골라 돌을 놓으세요.' }}</span>
        <span v-else>흑 {{ scores.black }} · 백 {{ scores.white }}</span>
      </div>
      <div class="board-frame">
        <div class="column-labels" aria-hidden="true"><span v-for="c in columns" :key="c">{{ c }}</span></div>
        <div class="board-area">
          <div class="row-labels" aria-hidden="true"><span v-for="r in SIZE" :key="r">{{ r }}</span></div>
          <div ref="boardElement" class="board" aria-label="오델로 8×8 바둑판" @keydown="boardKey">
            <button v-for="(disc, index) in game.board" :key="index" type="button"
              :data-cell="index" :data-testid="'othello-cell-' + index" :class="['cell', { playable: legalSet.has(index) && !computerTurn, last: game.lastMove === index }]"
              :aria-label="cellLabel(index, disc)" :aria-disabled="!canPlay(index)" :tabindex="focusIndex === index ? 0 : -1"
              @focus="focusIndex = index" @click="act(index)">
              <span v-if="disc" :class="['disc', disc === BLACK ? 'black' : 'white']" aria-hidden="true"></span>
              <span v-else-if="legalSet.has(index) && !computerTurn" class="hint" aria-hidden="true"></span>
            </button>
          </div>
        </div>
      </div>
      <div class="actions">
        <p><span class="hint-key" aria-hidden="true"></span> 놓을 수 있는 칸</p>
        <button class="restart" @click="restart">↻ {{ game.status === 'finished' ? '한 판 더' : '새 게임' }}</button>
      </div>
    </div>
    <p class="help">상대 돌을 가로·세로·대각선으로 둘러싸면 내 색으로 뒤집혀요.<br>놓을 수 없는 차례는 자동으로 넘기고, 둘 다 놓을 곳이 없으면 더 많은 돌을 가진 쪽이 이겨요.<br>터치 또는 방향키 · Enter로 선택</p>
  </section>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { SIZE, BLACK, WHITE, createGame, legalMoves, playMove, countDiscs, chooseComputerMove } from '../othello.mjs'

const game = ref(createGame()), mode = ref('computer'), focusIndex = ref(19), boardElement = ref(null)
const columns = 'ABCDEFGH'.split('')
const scores = computed(() => countDiscs(game.value.board))
const legalSet = computed(() => new Set(game.value.status === 'playing' ? legalMoves(game.value.board, game.value.turn) : []))
const computerTurn = computed(() => mode.value === 'computer' && game.value.status === 'playing' && game.value.turn === WHITE)
const statusText = computed(() => {
  if (game.value.status === 'finished') {
    if (game.value.winner === 0) return '무승부예요!'
    if (mode.value === 'computer') return game.value.winner === BLACK ? '승리했어요! 🎉' : '컴퓨터 승리! 다시 도전해요.'
    return colorName(game.value.winner) + ' 승리! 🎉'
  }
  if (mode.value === 'computer') return computerTurn.value ? '컴퓨터 차례' : '내 차례 · 흑돌'
  return colorName(game.value.turn) + ' 차례'
})
function colorName(player) { return player === BLACK ? '흑돌' : '백돌' }
function canPlay(index) { return !computerTurn.value && legalSet.value.has(index) }
function cellLabel(index, disc) {
  const coordinate = columns[index % SIZE] + (Math.floor(index / SIZE) + 1)
  return coordinate + ' · ' + (disc ? colorName(disc) : canPlay(index) ? '놓을 수 있는 빈 칸' : '빈 칸')
}

let timer = null, disposed = false, generation = 0
function cancelComputer() { generation++; clearTimeout(timer); timer = null }
function scheduleComputer() {
  cancelComputer()
  if (disposed || document.hidden || !computerTurn.value) return
  const expected = generation
  timer = setTimeout(() => {
    timer = null
    if (disposed || document.hidden || expected !== generation || !computerTurn.value) return
    const move = chooseComputerMove(game.value)
    if (move === null) return
    game.value = playMove(game.value, move)
    scheduleComputer() // a forced pass can give the computer a second turn
  }, 350)
}
function act(index) {
  if (!canPlay(index)) return
  game.value = playMove(game.value, index)
  scheduleComputer()
}
function restart() {
  cancelComputer()
  game.value = createGame()
  focusIndex.value = 19
}
function changeMode(next) {
  if (next === mode.value) return
  mode.value = next
  restart()
}
function boardKey(event) {
  const x = focusIndex.value % SIZE, y = Math.floor(focusIndex.value / SIZE)
  const offsets = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
  const delta = offsets[event.key]
  if (!delta) return
  event.preventDefault()
  const nx = Math.max(0, Math.min(SIZE - 1, x + delta[0]))
  const ny = Math.max(0, Math.min(SIZE - 1, y + delta[1]))
  focusIndex.value = ny * SIZE + nx
  nextTick(() => boardElement.value?.querySelector('[data-cell="' + focusIndex.value + '"]')?.focus({ preventScroll: true }))
}
onMounted(() => { document.addEventListener('visibilitychange', scheduleComputer) })
onUnmounted(() => { disposed = true; cancelComputer(); document.removeEventListener('visibilitychange', scheduleComputer) })
</script>

<style scoped>
.othello{max-width:550px;margin:auto;padding:12px 18px 30px}
.intro{text-align:center;margin:6px 0 18px}.intro>span{font-size:10px;font-weight:900;letter-spacing:2.8px;color:#6c8865}.intro h1{font-size:32px;letter-spacing:-1.5px;margin:8px 0 6px}.intro em{font-style:normal;color:#527653}.intro p{font-size:13px;color:#756e60;margin:0}
.shell{padding:20px;background:#fffdf7;border:1px solid #dce2cf;border-radius:24px;box-shadow:0 7px 0 #e9eadc}
.mode{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-bottom:14px;background:#edece0;padding:5px;border-radius:14px}
.mode button{border:1px solid transparent;border-radius:10px;background:transparent;padding:10px 5px;min-height:44px;font-size:13px;font-weight:800;color:#59675a}.mode button[aria-pressed=true]{background:#fffdf7;border-color:#d8dece;color:#325e40;box-shadow:0 2px 4px #425c3015}
.scoreboard{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px}.score{display:flex;align-items:center;gap:8px;justify-content:center;border:2px solid transparent;border-radius:13px;padding:8px 5px;background:#eeeee5;min-width:0}.score.active{border-color:#779c78;background:#e2efdd}.score div{display:flex;flex-direction:column;align-items:center;min-width:0}.score div>span,.middle>span{font-size:10px;color:#566455;white-space:nowrap}.score strong{font-size:29px;line-height:1.15;font-variant-numeric:tabular-nums}.middle{display:flex;flex-direction:column;align-items:center}.middle strong{font-size:19px;font-variant-numeric:tabular-nums}
.mini-disc{display:block;width:clamp(18px,5vw,35px);aspect-ratio:1;border-radius:50%;flex:none}.black{background:radial-gradient(circle at 36% 25%,#69716f,#272b2a 64%,#171b19);box-shadow:0 2px 2px #10291f70,inset 0 1px 1px #fff3}.white{background:radial-gradient(circle at 32% 27%,#ffffff,#e7e7df 70%,#b8beb4);box-shadow:0 2px 2px #17382a60,inset 0 1px 1px #fff}
.turn-banner{display:flex;flex-direction:column;align-items:center;gap:3px;text-align:center;margin:12px 0;color:#29553c;min-height:44px}.turn-banner strong{font-size:17px}.turn-banner span{font-size:11px;color:#60705a}
.board-frame{--label:19px;background:#2f654b;color:#e2efd9;margin:auto;width:min(100%,440px);border-radius:12px;padding:8px 9px 10px 4px;box-shadow:inset 0 2px 4px #234a3b,0 4px 0 #214a34}
.column-labels{display:grid;grid-template-columns:repeat(8,1fr);margin-left:var(--label);height:16px;text-align:center;font-size:10px;font-weight:800}.board-area{display:grid;grid-template-columns:var(--label) 1fr}.row-labels{display:grid;grid-template-rows:repeat(8,1fr);align-items:center;text-align:center;font-size:10px;font-weight:800}
.board{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));grid-template-rows:repeat(8,minmax(0,1fr));aspect-ratio:1;gap:1px;background:#295941;border:1px solid #234c36;overflow:hidden;border-radius:4px}
.cell{position:relative;padding:0;display:grid;place-items:center;background:#72a783;border:none;min-width:0;min-height:0;user-select:none}.cell:nth-child(16n+1),.cell:nth-child(16n+3),.cell:nth-child(16n+5),.cell:nth-child(16n+7),.cell:nth-child(16n+10),.cell:nth-child(16n+12),.cell:nth-child(16n+14),.cell:nth-child(16n+16){background:#7eaf8c}.cell[aria-disabled=true]{cursor:default}.cell.playable:hover{background:#9bcc9f}.cell.playable:active{background:#c6e0a4}.cell:focus-visible{outline:3px solid #ffe6a5;outline-offset:-3px;z-index:1}
.disc{display:block;width:77%;aspect-ratio:1;border-radius:50%}.cell.last .disc:after{content:'';width:17%;aspect-ratio:1;position:absolute;top:41.5%;left:41.5%;background:#edac56;border-radius:50%;box-shadow:0 0 0 1px #3335}.hint{width:22%;aspect-ratio:1;border-radius:50%;background:#d6edbf;border:1px solid #477b54;box-shadow:0 0 0 2px #deefc940}.hint-key{display:inline-block;width:11px;height:11px;border-radius:50%;background:#d6edbf;border:1px solid #477b54;margin-right:4px;vertical-align:middle}
.actions{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:14px 3px 0}.actions p{font-size:11px;color:#5a6c59;margin:0}.restart{background:#e6ecde;border:1px solid #ccd8c3;border-radius:11px;min-height:44px;padding:8px 15px;font-size:13px;font-weight:800;color:#355b42}.restart:active{background:#d4e4c9}.help{text-align:center;font-size:12px;line-height:1.8;color:#6c705e;margin:17px 0}
@media(max-width:420px){.othello{padding:5px 10px 18px}.intro{margin:3px 0 12px}.intro h1{font-size:26px}.intro p{font-size:11px}.shell{padding:12px}.score div>span,.middle>span{font-size:9px}.score strong{font-size:25px}.mode button{font-size:12px}.mode{margin-bottom:10px}.turn-banner{margin:9px 0}.board-frame{--label:16px;padding:5px 6px 7px 3px}.column-labels,.row-labels{font-size:9px}.help{font-size:11px}}
</style>
