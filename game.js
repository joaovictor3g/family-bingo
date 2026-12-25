// Pure bingo rules: no network, no files. The server owns one of these objects.
import { randomInt, randomUUID } from 'node:crypto'

export const LETTERS = 'BINGO'
const FREE = 12

const LINES = [
  ...[0, 1, 2, 3, 4].map((r) => [0, 1, 2, 3, 4].map((c) => r * 5 + c)),
  ...[0, 1, 2, 3, 4].map((c) => [0, 1, 2, 3, 4].map((r) => r * 5 + c)),
  [0, 6, 12, 18, 24],
  [4, 8, 12, 16, 20],
]
const GOALS = { line: LINES, full: [[...Array(25).keys()]] }
// A game starts at one of these and may go on to the next.
const ORDER = Object.keys(GOALS)

function sample(pool, count) {
  const a = [...pool]
  for (let i = 0; i < count; i++) {
    const j = randomInt(i, a.length)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a.slice(0, count)
}

// 25 cells, row by row. Column B holds 1-15, I 16-30, and so on. 0 is the free centre.
export function dealCard() {
  const card = Array(25).fill(0)
  for (let c = 0; c < 5; c++) {
    const range = Array.from({ length: 15 }, (_, i) => c * 15 + i + 1)
    sample(range, 5).forEach((n, r) => (card[r * 5 + c] = n))
  }
  card[FREE] = 0
  return card
}

export function newGame() {
  return { hostKey: randomUUID().slice(0, 8), round: 1, startWith: 'line', pattern: 'line', called: [], rollAt: null, players: {}, winners: [], duel: null }
}

const goals = (game) => GOALS[game.pattern]

// Fewest cells still needed for the current pattern; 0 means bingo.
export const missing = (game, player) => nearest(game, player).left

// The row, column or diagonal that is closest to done.
export function nearest(game, player) {
  const marked = new Set(player.marks)
  return goals(game)
    .map((cells) => ({ cells, left: cells.filter((i) => !marked.has(i)).length }))
    .reduce((best, g) => (g.left < best.left ? g : best))
}

// The numbers that would finish this card right now, for somebody who needs only one more.
export function needs(game, player) {
  if (player.waiting) return []
  const open = goals(game).map((cells) => cells.filter((i) => !player.marks.includes(i))).filter((left) => left.length === 1)
  return [...new Set(open.map(([i]) => player.card[i]))].filter((n) => !game.called.includes(n))
}

// How many of the latest numbers in a row were on this card.
export function streak(game, player) {
  if (player.waiting) return 0
  const miss = game.called.findLastIndex((n) => !player.card.includes(n))
  return game.called.length - 1 - miss
}

// Someone has won the current pattern: no more numbers until the caller decides what's next.
export const paused = (game) => finished(game).length > 0
const finished = (game) => game.winners.filter((w) => w.pattern === game.pattern)

// Several people finished on the same number: each of them draws one ball from a full cage, and the highest wins.
// They go in the order in which they called bingo, so `balls` lines up with the winners.
export function untie(game) {
  if (!game.duel && finished(game).length > 1) game.duel = { balls: [] }
}

// `turn` is who draws next, `best` who has won. Each is -1 until, or once, it means nothing.
export function duel(game) {
  if (!game.duel) return null
  const { balls } = game.duel
  const entrants = finished(game).map(({ id, name }, i) => ({ id, name, n: balls[i] ?? null }))
  const over = balls.length === entrants.length
  return { entrants, turn: over ? -1 : balls.length, best: over ? balls.indexOf(Math.max(...balls)) : -1 }
}

function duelBall(game) {
  const { balls } = game.duel
  const left = Array.from({ length: 75 }, (_, i) => i + 1).filter((n) => !balls.includes(n))
  balls.push(left[randomInt(left.length)])
  const { entrants, best } = duel(game)
  // Only one of them keeps the star.
  if (best >= 0) entrants.forEach(({ id }, i) => i !== best && game.players[id] && game.players[id].wins--)
}

// A card dealt after the first number would know what has been called, and joining again and again would find a winner.
// So whoever comes in late sits out until the next round.
export function join(game, rawName) {
  const name = String(rawName ?? '').trim().replace(/\s+/g, ' ').slice(0, 18)
  if (!name) return { error: 'empty' }
  if (Object.keys(game.players).length >= 60) return { error: 'full' }
  const taken = Object.values(game.players).some((p) => p.name.toLowerCase() === name.toLowerCase())
  if (taken) return { error: 'taken' }
  const id = randomUUID()
  game.players[id] = { name, card: dealCard(), marks: [FREE], auto: false, wins: 0 }
  if (game.called.length) game.players[id].waiting = true
  return { id }
}

function catchUp(game, player) {
  if (player.waiting) return
  const called = new Set(game.called)
  player.marks = player.card.flatMap((n, i) => (n === 0 || called.has(n) ? [i] : []))
}

export function mark(game, player, cell) {
  if (player.waiting || !Number.isInteger(cell) || !game.called.includes(player.card[cell])) return false
  if (!player.marks.includes(cell)) player.marks.push(cell)
  return true
}

export function setAuto(game, player, on) {
  player.auto = Boolean(on)
  if (player.auto) catchUp(game, player)
}

export function claim(game, id) {
  const player = game.players[id]
  const left = missing(game, player)
  if (left > 0) return { ok: false, left }
  if (!finished(game).some((w) => w.id === id)) {
    if (duel(game)?.turn === -1) return { ok: false, left: 0 } // too late, the tie has been broken
    const cells = goals(game).find((g) => g.every((i) => player.marks.includes(i)))
    game.winners.push({ id, name: player.name, pattern: game.pattern, card: player.card, marks: [...player.marks], cells })
    player.wins++
    if (!game.duel) game.rollAt = null
  }
  return { ok: true }
}

// `count` is how many numbers the caller's screen was showing, so a double tap draws only once.
export const canDraw = (game, count) => !paused(game) && count === game.called.length && count < 75
const canDuel = (game, count) => duel(game)?.turn === count

// `wanted` picks the ball when it is still in the cage; only dev mode uses it.
export function draw(game, count, wanted) {
  if (!canDraw(game, count)) return null
  const left = Array.from({ length: 75 }, (_, i) => i + 1).filter((n) => !game.called.includes(n))
  const n = left.includes(wanted) ? wanted : left[randomInt(left.length)]
  game.called.push(n)
  for (const p of Object.values(game.players)) if (p.auto) catchUp(game, p)
  return n
}

// Pulling the lever sets when the ball will drop. Whoever notices that the time has come settles it.
export function pull(game, count, dropAt) {
  if (game.rollAt || !(game.duel ? canDuel : canDraw)(game, count)) return false
  game.rollAt = dropAt
  return true
}

export function settle(game, now, wanted) {
  if (!game.rollAt || now < game.rollAt) return
  game.rollAt = null
  if (game.duel) duelBall(game)
  else draw(game, game.called.length, wanted)
}

export function setPattern(game, pattern) {
  if (game.called.length || !ORDER.includes(pattern)) return
  game.startWith = game.pattern = pattern
}

export function playOn(game) {
  const next = ORDER[ORDER.indexOf(game.pattern) + 1]
  const tied = finished(game).length > 1 && duel(game)?.turn !== -1
  if (!next || !paused(game) || tied) return
  game.pattern = next
  game.duel = null
}

export function newRound(game) {
  game.round++
  game.pattern = game.startWith
  game.called = []
  game.rollAt = null
  game.winners = []
  game.duel = null
  for (const p of Object.values(game.players)) {
    p.card = dealCard()
    p.marks = [FREE]
    delete p.waiting
  }
}
