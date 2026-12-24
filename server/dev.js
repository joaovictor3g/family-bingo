// Dev mode: sets the table for any situation and decides which ball drops next. Never loaded in a real game.
import * as bingo from '../game.js'
import { SCENES } from './scenes.js'

const NAMES = ['Ana', 'Bia', 'Theo', 'Tio Beto', 'Vó Lúcia']
const CUT_MS = 5000
const devId = (i) => `dev-${i + 1}`
const isDev = (id) => id.startsWith('dev-')

const shuffle = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v)

// Puts `n` in a cell of its own column, keeping every number on the card once.
function place(card, cell, n) {
  const at = card.indexOf(n)
  if (at >= 0) card[at] = card[cell]
  card[cell] = n
}

function deal({ focus, fill, all }, players) {
  for (const p of players) p.card = bingo.dealCard()
  const cards = focus.map((_, i) => players[i].card)
  if (all) {
    const called = shuffle(Array.from({ length: 75 }, (_, i) => i + 1))
    return { next: called.pop(), called }
  }
  const lead = focus.findIndex((f) => f.last !== undefined)
  focus.forEach((f, i) => {
    if (f.twin) f.cells.forEach((cell) => place(cards[i], cell, cards[0][cell]))
    if (lead >= 0 && i !== lead && f.last !== undefined) place(cards[i], f.last, cards[lead][focus[lead].last])
  })
  const hits = [...new Set(focus.flatMap((f, i) => f.cells.map((cell) => cards[i][cell])))]
  const run = (focus[0]?.streak ?? 1) - 1
  const tail = run ? focus[0].cells.slice(-run).map((cell) => cards[0][cell]) : []
  const next = lead >= 0 ? cards[lead][focus[lead].last] : undefined
  // The number before the run is on none of these cards, so the run has the length that was asked for.
  const misses = shuffle(Array.from({ length: 75 }, (_, i) => i + 1).filter((n) => !cards.some((c) => c.includes(n))))
  const rest = shuffle([...hits.filter((n) => !tail.includes(n)), ...misses.slice(1, fill)])
  return { next: next ?? misses[fill], called: fill ? [...rest, misses[0], ...tail] : [] }
}

// Is it really what was asked for, and only that?
function fits({ focus, all }, table, next) {
  if (all) return true
  const { players } = table
  const cover = () => Object.values(players).forEach((p) => bingo.setAuto(table, p, true))
  const left = (i) => bingo.missing(table, players[i])
  const every = (test) => Object.keys(players).every((i) => test(focus[i], Number(i)))
  cover()
  if (!every((f, i) => (f?.left === undefined ? left(i) > 1 : left(i) === f.left + (f.last === undefined ? 0 : 1)))) return false
  table.called = [...table.called, next]
  cover()
  return every((f, i) => (f?.left === undefined ? left(i) > 1 : left(i) === f.left)
    && (f?.streak ? bingo.streak(table, players[i]) === f.streak : bingo.streak(table, players[i]) <= 1))
}

export function build(scene) {
  const { pattern = 'line', fill = 0, focus = [], names = [], crowd = 5, all = false } = scene.stage
  const people = Array.from({ length: crowd }, (_, i) => ({ name: names[i] ?? NAMES[i] ?? `Convidado ${i + 1}` }))
  for (let tries = 0; tries < 5000; tries++) {
    const { called, next } = deal({ focus, fill, all }, people)
    const table = { pattern, called, players: people.map((p) => ({ card: p.card, marks: [] })) }
    if (crowd && !fits({ focus, all }, table, next)) continue
    return { pattern, called, next, people: people.map((p) => ({ ...p })), claims: focus.flatMap((f, i) => (f.left === 0 ? devId(i) : [])) }
  }
  throw new Error(`No cards found for "${scene.id}"`)
}

export function createDev() {
  let rigged = null // { round, count, n }: the ball for that pull only
  let asleep = []
  let downUntil = 0

  function stage(game, scene, online) {
    const { pattern, called, next, people, claims } = build(scene)
    // Real phones that are connected keep their seat.
    const guests = scene.stage.crowd === 0 ? [] : Object.entries(game.players).filter(([id]) => !isDev(id) && online.has(id))
    bingo.newRound(game)
    game.startWith = 'line'
    game.pattern = pattern
    game.called = called
    game.players = Object.fromEntries([
      ...people.map((p, i) => [devId(i), { name: p.name, card: p.card, marks: [12], auto: false, wins: 0 }]),
      ...guests.map(([id, p]) => [id, { ...p, wins: 0 }]),
    ])
    for (const [id, p] of Object.entries(game.players)) if (isDev(id) || p.auto) bingo.setAuto(game, p, true)
    if (scene.stage.byHand) game.players[devId(0)].auto = false
    asleep = (scene.stage.asleep ?? []).map(devId)
    rigged = { round: game.round, count: called.length, n: next }
    return { ok: true, claims, next, late: scene.stage.late ? devId(1) : null }
  }

  return {
    run(game, body, online) {
      if (body.cut) return (downUntil = Date.now() + CUT_MS), { ok: true }
      const scene = SCENES.find((s) => s.id === body.scene)
      return scene ? stage(game, scene, online) : { error: 'scene' }
    },
    pick(game) {
      return rigged?.round === game.round && rigged.count === game.called.length ? rigged.n : undefined
    },
    online: (game) => Object.keys(game.players).filter((id) => isDev(id) && !asleep.includes(id)),
    down: () => Date.now() < downUntil,
  }
}
