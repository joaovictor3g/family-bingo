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
  return { hostKey: randomUUID().slice(0, 8), round: 1, startWith: 'line', pattern: 'line', called: [], rollAt: null, players: {}, winners: [] }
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

// How many of the latest numbers in a row were on this card.
export function streak(game, player) {
  const miss = game.called.findLastIndex((n) => !player.card.includes(n))
  return game.called.length - 1 - miss
}

// Someone has won the current pattern: no more numbers until the caller decides what's next.
export const paused = (game) => game.winners.some((w) => w.pattern === game.pattern)

export function join(game, rawName) {
  const name = String(rawName ?? '').trim().replace(/\s+/g, ' ').slice(0, 18)
  if (!name) return { error: 'empty' }
  if (Object.keys(game.players).length >= 60) return { error: 'full' }
  const taken = Object.values(game.players).some((p) => p.name.toLowerCase() === name.toLowerCase())
  if (taken) return { error: 'taken' }
  const id = randomUUID()
  game.players[id] = { name, card: dealCard(), marks: [FREE], auto: false, wins: 0 }
  return { id }
}

function catchUp(game, player) {
  const called = new Set(game.called)
  player.marks = player.card.flatMap((n, i) => (n === 0 || called.has(n) ? [i] : []))
}

export function mark(game, player, cell) {
  if (!Number.isInteger(cell) || !game.called.includes(player.card[cell])) return false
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
  if (!game.winners.some((w) => w.id === id && w.pattern === game.pattern)) {
    const cells = goals(game).find((g) => g.every((i) => player.marks.includes(i)))
    game.winners.push({ id, name: player.name, pattern: game.pattern, card: player.card, marks: [...player.marks], cells })
    player.wins++
    game.rollAt = null
  }
  return { ok: true }
}

// `count` is how many numbers the caller's screen was showing, so a double tap draws only once.
export const canDraw = (game, count) => !paused(game) && count === game.called.length && count < 75

export function draw(game, count) {
  if (!canDraw(game, count)) return null
  const left = Array.from({ length: 75 }, (_, i) => i + 1).filter((n) => !game.called.includes(n))
  const n = left[randomInt(left.length)]
  game.called.push(n)
  for (const p of Object.values(game.players)) if (p.auto) catchUp(game, p)
  return n
}

// Pulling the lever sets when the ball will drop. Whoever notices that the time has come settles it.
export function pull(game, count, dropAt) {
  if (game.rollAt || !canDraw(game, count)) return false
  game.rollAt = dropAt
  return true
}

export function settle(game, now) {
  if (!game.rollAt || now < game.rollAt) return
  game.rollAt = null
  draw(game, game.called.length)
}

export function setPattern(game, pattern) {
  if (game.called.length || !ORDER.includes(pattern)) return
  game.startWith = game.pattern = pattern
}

export function playOn(game) {
  const next = ORDER[ORDER.indexOf(game.pattern) + 1]
  if (next && paused(game)) game.pattern = next
}

export function newRound(game) {
  game.round++
  game.pattern = game.startWith
  game.called = []
  game.rollAt = null
  game.winners = []
  for (const p of Object.values(game.players)) {
    p.card = dealCard()
    p.marks = [FREE]
  }
}
