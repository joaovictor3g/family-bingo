import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as b from '../game.js'

const setup = (n = 1) => {
  const g = b.newGame()
  const ids = Array.from({ length: n }, (_, i) => b.join(g, `P${i}`).id)
  return { g, ids, ps: ids.map((id) => g.players[id]) }
}
const callCells = (g, p, cells) => cells.forEach((i) => {
  if (!p.card[i]) return
  if (!g.called.includes(p.card[i])) g.called.push(p.card[i])
  b.mark(g, p, i)
})

test('cards: right columns, no repeats, free centre, all different', () => {
  const seen = new Set()
  for (let k = 0; k < 2000; k++) {
    const card = b.dealCard()
    assert.equal(card[12], 0)
    card.forEach((n, i) => i !== 12 && assert.equal(Math.floor((n - 1) / 15), i % 5))
    assert.equal(new Set(card).size, 25)
    seen.add(card.join())
  }
  assert.equal(seen.size, 2000)
})

test('all 75 numbers come out once, then it stops', () => {
  const { g } = setup()
  for (let i = 0; i < 75; i++) assert.ok(b.draw(g, i))
  assert.deepEqual([...g.called].sort((x, y) => x - y), Array.from({ length: 75 }, (_, i) => i + 1))
  assert.equal(b.draw(g, 75), null)
})

test('a double tap draws one number', () => {
  const { g } = setup()
  b.draw(g, 0)
  assert.equal(b.draw(g, 0), null)
  assert.equal(g.called.length, 1)
})

test('only called numbers can be marked', () => {
  const { g, ps: [p] } = setup()
  assert.equal(b.mark(g, p, 0), false)
  g.called.push(p.card[0])
  assert.equal(b.mark(g, p, 0), true)
  assert.equal(b.mark(g, p, '0'), false)
})

test('rows, columns and diagonals win; a false claim does not', () => {
  for (const cells of [[0, 1, 2, 3, 4], [10, 11, 12, 13, 14], [3, 8, 13, 18, 23], [0, 6, 12, 18, 24], [4, 8, 12, 16, 20]]) {
    const { g, ids: [id], ps: [p] } = setup()
    callCells(g, p, cells.slice(0, 4))
    assert.deepEqual(b.claim(g, id), { ok: false, left: 1 })
    callCells(g, p, cells.slice(4))
    assert.deepEqual(b.claim(g, id), { ok: true })
  }
})

test('line, tie, then full card, then a new round', () => {
  const { g, ids, ps } = setup(2)
  ps.forEach((p) => callCells(g, p, [0, 1, 2, 3, 4]))
  b.claim(g, ids[0]); b.claim(g, ids[0]); b.claim(g, ids[1])
  assert.equal(g.winners.length, 2)
  assert.equal(b.draw(g, g.called.length), null, 'no draws while a win is on screen')
  b.playOn(g)
  assert.equal(g.pattern, 'line', 'a tie has to be broken first')
  b.untie(g)
  for (const i of [0, 1]) {
    assert.equal(b.pull(g, i, 1), true)
    b.settle(g, 2)
  }
  const { best } = b.duel(g)
  ps[0].wins = 1 // whoever won, the rest of this test follows the first player
  assert.ok(best >= 0)
  b.playOn(g)
  assert.equal(g.duel, null)
  assert.equal(b.claim(g, ids[0]).ok, false)
  assert.ok(b.draw(g, g.called.length))
  b.setAuto(g, ps[0], true)
  while (b.missing(g, ps[0])) assert.ok(b.draw(g, g.called.length))
  assert.equal(b.claim(g, ids[0]).ok, true)
  assert.equal(ps[0].wins, 2)
  const old = ps[0].card
  b.newRound(g)
  assert.equal(g.pattern, 'line')
  assert.deepEqual([g.called, g.winners, ps[0].marks], [[], [], [12]])
  assert.notDeepEqual(ps[0].card, old)
})

test('names: blank and repeated are refused', () => {
  const { g } = setup()
  assert.equal(b.join(g, '  ').error, 'empty')
  assert.equal(b.join(g, 'p0').error, 'taken')
})

test('the lever: one pull at a time, the ball drops when due, a win stops it', () => {
  const { g, ids: [id], ps: [p] } = setup()
  assert.equal(b.pull(g, 0, 1000), true)
  assert.equal(b.pull(g, 0, 1000), false)
  b.settle(g, 999)
  assert.equal(g.called.length, 0)
  b.settle(g, 1000)
  b.settle(g, 1001)
  assert.equal(g.called.length, 1)
  callCells(g, p, [0, 1, 2, 3, 4])
  assert.equal(b.pull(g, g.called.length, 2000), true)
  assert.equal(b.claim(g, id).ok, true)
  assert.equal(g.rollAt, null)
})

test('the nearest line is found, whichever way it runs', () => {
  for (const cells of [[5, 6, 7, 8, 9], [1, 6, 11, 16, 21], [4, 8, 12, 16, 20]]) {
    const { g, ps: [p] } = setup()
    callCells(g, p, cells.slice(0, 4))
    assert.deepEqual(b.nearest(g, p), { cells, left: 1 })
  }
})

test('streaks count the latest numbers in a row that are on the card', () => {
  const { g, ps: [p] } = setup()
  const other = Array.from({ length: 75 }, (_, i) => i + 1).filter((n) => !p.card.includes(n))
  assert.equal(b.streak(g, p), 0)
  g.called.push(p.card[0], p.card[7])
  assert.equal(b.streak(g, p), 2)
  g.called.push(other[0])
  assert.equal(b.streak(g, p), 0)
  g.called.push(p.card[1], p.card[2], p.card[3])
  assert.equal(b.streak(g, p), 3)
})

test('a tie: each draws one ball in turn, the highest wins and keeps the star', () => {
  for (let k = 0; k < 200; k++) {
    const { g, ids, ps } = setup(4)
    ps.forEach((p) => callCells(g, p, [0, 1, 2, 3, 4]))
    b.claim(g, ids[0])
    b.untie(g)
    assert.equal(g.duel, null, 'one winner is no tie')
    b.claim(g, ids[1])
    b.untie(g)
    assert.equal(b.pull(g, 1, 1), false, 'not out of turn')
    assert.equal(b.pull(g, 0, 1), true)
    assert.equal(b.pull(g, 0, 1), false, 'one pull at a time')
    assert.equal(b.claim(g, ids[2]).ok, true, 'late, but in time to join')
    assert.equal(g.rollAt, 1, 'and the cage keeps turning')
    b.settle(g, 2)
    for (const i of [1, 2]) {
      b.pull(g, i, 1)
      b.settle(g, 2)
    }
    const { entrants, turn, best } = b.duel(g)
    const balls = entrants.map((e) => e.n)
    assert.equal(new Set(balls).size, 3)
    assert.equal(balls[best], Math.max(...balls))
    assert.equal(turn, -1)
    assert.deepEqual(ids.map((id) => g.players[id].wins), ids.map((_, i) => Number(i === best)))
    assert.equal(b.pull(g, 3, 1), false)
    assert.equal(b.claim(g, ids[3]).ok, false, 'too late')
    b.newRound(g)
    assert.equal(g.duel, null)
  }
})

test('joining after the first number means waiting for the next round', () => {
  const { g, ps: [first] } = setup()
  assert.equal(first.waiting, undefined)
  b.draw(g, 0)
  const { id } = b.join(g, 'Late')
  const late = g.players[id]
  while (g.called.length < 75) b.draw(g, g.called.length)
  b.setAuto(g, late, true)
  assert.equal(b.mark(g, late, 0), false)
  assert.deepEqual(late.marks, [12])
  assert.equal(b.streak(g, late), 0)
  assert.equal(b.claim(g, id).ok, false)
  b.setAuto(g, first, true)
  b.claim(g, Object.keys(g.players)[0])
  b.playOn(g)
  assert.equal(b.claim(g, id).ok, false, 'not for the full card either')
  b.newRound(g)
  assert.equal(late.waiting, undefined)
  g.called.push(late.card[0])
  assert.equal(b.mark(g, late, 0), true)
})

test('whoever needs one more needs a number that is still in the cage', () => {
  const { g: game, ps: [player] } = setup()
  // The middle row lacks one cell, and so does the falling diagonal.
  player.marks = [12, 10, 11, 13, 0, 6, 18]
  assert.deepEqual(b.needs(game, player).sort(), [player.card[14], player.card[24]].sort())
  game.called = [player.card[14]] // called, but not marked by hand yet
  assert.deepEqual(b.needs(game, player), [player.card[24]])
  player.marks = [12, 10]
  assert.deepEqual(b.needs(game, player), [])
})
