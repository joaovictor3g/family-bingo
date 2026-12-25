// The game's web API, the same at home and on Vercel. `store` decides where the game is kept.
import QRCode from 'qrcode'
import * as bingo from '../game.js'

const ROLL_MS = Number(process.env.BINGO_ROLL_MS ?? 2000) // how long the cage turns before a ball drops

const playerActions = {
  mark: (game, b, p) => ({ ok: bingo.mark(game, p, b.cell) }),
  auto: (game, b, p) => (bingo.setAuto(game, p, b.on), { ok: true }),
  claim: (game, b) => bingo.claim(game, b.id),
  // In a tie-break the players pull the lever themselves, each in turn.
  pull: (game, b) => {
    const duel = bingo.duel(game)
    return { ok: duel?.entrants[duel.turn]?.id === b.id && bingo.pull(game, duel.turn, Date.now() + ROLL_MS) }
  },
}
const hostActions = {
  draw: (game, b) => ({ ok: bingo.pull(game, b.count, Date.now() + ROLL_MS) }),
  pattern: (game, b) => (bingo.setPattern(game, b.pattern), {}),
  untie: (game) => (bingo.untie(game), {}),
  playOn: (game) => (bingo.playOn(game), {}),
  newRound: (game) => (bingo.newRound(game), {}),
  kick: (game, b) => (delete game.players[b.player], {}),
}

function act(game, action, body) {
  if (action === 'join') return bingo.join(game, body.name)
  if (Object.hasOwn(playerActions, action)) {
    if (!Object.hasOwn(game.players, body.id)) return { gone: true }
    return playerActions[action](game, body, game.players[body.id])
  }
  if (Object.hasOwn(hostActions, action) && body.key === game.hostKey) return hostActions[action](game, body)
  return null
}

// The line somebody is closest to, as [cell, marked] pairs. Not worth showing for a full card.
const near = (game, p) => (game.pattern === 'line' && !p.waiting ? bingo.nearest(game, p).cells.map((i) => [i, p.marks.includes(i)]) : null)

function viewFor(game, { id, host }, online, joinUrl, screens) {
  const { round, pattern, called, winners } = game
  const duel = bingo.duel(game)
  const base = { round, pattern, called, paused: bingo.paused(game), rolling: Boolean(game.rollAt), winners: winners.map(({ id: _, ...w }) => w), duel: duel && { ...duel, entrants: duel.entrants.map(({ id: _, ...e }) => e) } }
  if (host) {
    const players = Object.entries(game.players).map(([pid, p]) => ({
      id: pid, name: p.name, wins: p.wins, left: bingo.missing(game, p), online: online.has(pid),
      streak: bingo.streak(game, p), near: near(game, p), needs: bingo.needs(game, p), waiting: Boolean(p.waiting),
    }))
    return { ...base, players, joinUrl, screens }
  }
  const p = Object.hasOwn(game.players, id) ? game.players[id] : null
  if (!p) return { gone: true }
  const claimed = winners.some((w) => w.id === id && w.pattern === pattern)
  const seat = duel ? duel.entrants.findIndex((e) => e.id === id) : -1
  const won = claimed && (duel?.turn !== -1 || duel.best === seat)
  return { ...base, me: { name: p.name, card: p.card, marks: p.marks, auto: p.auto, left: bingo.missing(game, p), near: near(game, p), streak: bingo.streak(game, p), won, claimed, waiting: Boolean(p.waiting), myTurn: seat >= 0 && duel.turn === seat } }
}

async function readBody(req) {
  let text = ''
  for await (const chunk of req) {
    text += chunk
    if (text.length > 2000) throw new Error('too big')
  }
  const body = JSON.parse(text || '{}')
  return body && typeof body === 'object' ? body : {}
}

// store: { read(), update(change), poll?(playerIds) -> { game, online } }
//   `poll` is for stores that other servers write to as well.
// streamMs: end each live connection after this long, for hosts with a time limit.
// dev: from dev.js, to stage situations; left out in a real game.
export function createApp({ store, joinUrl, pollMs = 0, streamMs = 0, dev = null }) {
  const streams = new Set() // { res, id } for a player, { res, host: true } for the caller
  let elsewhere = new Set() // players connected through other servers
  let dropTimer = null
  let polling = false

  const connected = () => new Set([...elsewhere, ...[...streams].map((s) => s.id)])

  function send(stream, game) {
    const online = connected()
    dev?.online(game).forEach((id) => online.add(id))
    const message = JSON.stringify(viewFor(game, stream, online, joinUrl(), [...streams].filter((s) => s.host).length))
    if (message === stream.last) return
    stream.last = message
    stream.res.write(`data: ${message}\n\n`)
  }

  function show(game) {
    streams.forEach((s) => send(s, game))
    clearTimeout(dropTimer)
    if (game.rollAt) dropTimer = setTimeout(() => change((g) => bingo.settle(g, Date.now(), dev?.pick(g))).catch(report), Math.max(0, game.rollAt - Date.now()) + 1)
  }

  async function change(edit) {
    const { result, game } = await store.update(edit)
    show(game)
    return result
  }

  const report = (err) => console.error(err)

  async function poll() {
    if (polling) return
    polling = true
    while (streams.size) {
      try {
        const { game, online } = await store.poll([...streams].flatMap((s) => s.id ?? []))
        elsewhere = online
        show(game)
      } catch (err) {
        report(err)
      }
      await new Promise((done) => setTimeout(done, pollMs))
    }
    polling = false
  }

  setInterval(() => streams.forEach((s) => s.res.write('event: ping\ndata: 1\n\n')), 15000).unref()

  // Answers `route` ('/events', '/qr.svg' or '/api/<action>'); false when it is something else.
  return async function handle(req, res, route, query) {
    const json = (code, data) => res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(data))
    try {
      if (dev && route === '/api/dev') {
        const body = await readBody(req)
        const result = await change((game) => (body.key === game.hostKey ? dev.run(game, body, connected()) : null))
        if (dev.down()) streams.forEach((s) => s.res.end())
        return result ? json(200, { ...result, rollMs: ROLL_MS }) : json(403, { error: 'not allowed' })
      }
      if (dev?.down() && (route === '/events' || route.startsWith('/api/'))) return json(503, { error: 'down' })
      if (route === '/events') {
        const game = await store.read()
        const key = query.get('key')
        if (key !== null && key !== game.hostKey) return json(403, { error: 'key' })
        const stream = key !== null ? { res, host: true } : { res, id: query.get('id') ?? '' }
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no' })
        streams.add(stream)
        show(game)
        if (pollMs) poll()
        return await new Promise((done) => {
          const end = () => {
            clearTimeout(limit)
            if (!streams.delete(stream)) return
            done()
            store.read().then(show).catch(report)
          }
          const limit = streamMs && setTimeout(() => {
            res.end('event: again\ndata: 1\n\n')
            end()
          }, streamMs)
          req.on('close', end)
          res.on('close', end)
        })
      }
      if (route === '/qr.svg') {
        const svg = await QRCode.toString(joinUrl(), { type: 'svg', margin: 2, color: { dark: '#1b1614', light: '#ffffff' } })
        return res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'no-store' }).end(svg)
      }
      if (route.startsWith('/api/') && req.method === 'POST') {
        const body = await readBody(req)
        const result = await change((game) => act(game, route.slice(5), body))
        return result ? json(200, result) : json(403, { error: 'not allowed' })
      }
      return false
    } catch (err) {
      const mine = !(err instanceof SyntaxError) && err.message !== 'too big'
      if (mine) report(err)
      if (res.headersSent) return res.end()
      json(mine ? 500 : 400, { error: 'bad request' })
    }
  }
}
