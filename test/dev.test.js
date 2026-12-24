import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as b from '../game.js'
import { build, createDev } from '../server/dev.js'
import { GROUPS, SCENES } from '../server/scenes.js'

test('every scene can be dealt, and its ball does what the scene says', () => {
  for (const scene of SCENES) {
    assert.ok(GROUPS[scene.group], scene.id)
    for (let k = 0; k < 15; k++) {
      const dev = createDev()
      const g = b.newGame()
      const { claims } = dev.run(g, { scene: scene.id }, new Set())
      for (const p of Object.values(g.players)) {
        p.card.forEach((n, i) => i !== 12 && assert.equal(Math.floor((n - 1) / 15), i % 5, scene.id))
        assert.equal(new Set(p.card).size, 25, scene.id)
      }
      if (!scene.steps?.includes('pull')) continue
      assert.equal(b.paused(g), false)
      b.pull(g, g.called.length, 1)
      b.settle(g, 2, dev.pick(g))
      ;(scene.stage.focus ?? []).forEach((f, i) => {
        const p = g.players[`dev-${i + 1}`]
        if (scene.stage.byHand) b.setAuto(g, p, true)
        if (f.left !== undefined) assert.equal(b.missing(g, p), f.left, scene.id)
        if (f.streak) assert.equal(b.streak(g, p), f.streak, scene.id)
      })
      for (const id of claims) assert.ok(b.claim(g, id).ok, scene.id)
    }
  }
})

test('dev mode rigs one ball only, and phones that are connected keep their seat', () => {
  const dev = createDev()
  const g = b.newGame()
  const here = b.join(g, 'Real').id
  const gone = b.join(g, 'Gone').id
  dev.run(g, { scene: 'streak-3' }, new Set([here]))
  assert.ok(g.players[here])
  assert.equal(g.players[gone], undefined)
  assert.ok(dev.pick(g))
  b.draw(g, g.called.length, dev.pick(g))
  assert.equal(dev.pick(g), undefined)
})
