import NoSleep from 'nosleep.js'
import { $, COLORS, LETTERS, disc, bean, bigLetters, column, esc, langButton, listen, post, version, REVEAL_MS, VERDICT_MS, balls, leader, setHTML, store, t, winnersText, withReveal, currentWinners, direction } from './shared.js'
import { SLAM_MS, backdrop, beat, burst, calm, clearCurtain, curtain, drizzle, fill, hop, stamp, winningCells } from './win.js'

const app = $('app')
const borrowed = new URLSearchParams(location.search).get('as') // dev mode shows several players in one browser
let id = borrowed ?? store.get('player')
const remember = (value) => borrowed ?? store.set('player', value)
let state = null
let stop = null

// Keep the phone awake while the card is open. Browsers only allow this after a tap.
const noSleep = new NoSleep()
document.addEventListener('click', () => Promise.resolve(noSleep.enable()).catch(() => {}), { once: true })

function showJoin() {
  app.innerHTML = `
    <main class="mx-auto max-w-lg pb-10">
      <h1 class="poster grid h-[34dvh] grid-cols-5 border-b-2 border-ink text-[min(29vw,30dvh,10rem)]" aria-label="Bingo">${bigLetters}</h1>
      <form id="form" class="px-5 pt-8" novalidate>
        <label for="name" class="text-xl font-bold">${t.yourName}</label>
        <input id="name" maxlength="18" autocomplete="given-name" autocapitalize="words" enterkeyhint="go"
          class="poster mt-1 h-20 w-full rounded-none border-b-4 border-ink text-6xl leading-none outline-none" />
        <p id="error" role="alert" class="min-h-9 pt-2 text-lg font-bold"></p>
        <button class="mt-2 w-full bg-ink py-5 text-2xl font-bold text-paper">${t.join}</button>
      </form>
      <p class="flex items-center justify-between px-5 pt-4 text-lg">${langButton}<span class="text-base text-faint">${version}</span></p>
    </main>`
  $('form').onsubmit = async (e) => {
    e.preventDefault()
    const name = $('name').value.trim()
    if (!name) return ($('error').textContent = t.noName)
    try {
      const res = await post('join', { name })
      if (res.error) return ($('error').textContent = { taken: t.taken, full: t.tooMany }[res.error] ?? t.noName)
      id = res.id
      remember(id)
      start()
    } catch {
      $('error').textContent = t.failed
    }
  }
}

function showGame() {
  app.innerHTML = `
    <main id="game" class="relative overflow-x-clip mx-auto flex h-dvh min-h-[30rem] max-w-lg flex-col">
      <section id="calls" aria-live="polite" class="h-32 shrink-0 overflow-hidden"></section>
      <div class="poster grid shrink-0 grid-cols-5 border-y-2 border-ink text-center text-4xl" aria-hidden="true">
        ${LETTERS.map((l, i) => `<div class="pt-2 pb-1 ${COLORS[i]} ${i ? 'border-l-2' : ''}">${l}</div>`).join('')}
      </div>
      <div class="@container-size min-h-0 flex-1">
        <div id="card" class="grid h-full grid-cols-5 grid-rows-5"></div>
      </div>
      <div class="relative flex shrink-0">
        <button id="bingo" class="poster"><span class="inline-block">BINGO!</span></button>
        <p id="reply" class="absolute inset-0 grid place-items-center bg-ink poster px-4 text-center text-[min(2.5rem,10vw)] text-balance text-paper" aria-hidden="true" hidden></p>
      </div>
      <div class="flex shrink-0 items-center justify-between gap-3 bg-ink px-4 text-[min(1rem,4.3vw)] whitespace-nowrap pb-[max(0.25rem,env(safe-area-inset-bottom))] text-paper">
        <label class="flex items-center gap-2 py-2.5">
          <input id="auto" type="checkbox" class="size-5 accent-i" />${t.auto}
        </label>
        ${langButton}
      </div>
      <section id="late" class="absolute inset-x-0 top-32 bottom-11 z-20 flex flex-col justify-center border-t-2 border-ink bg-paper px-4" hidden>
        <p class="poster text-7xl leading-none text-balance">${t.nextRound}</p>
        <p class="pt-4 text-xl font-bold">${t.nextRoundWhy}</p>
      </section>
      <section id="duel" class="absolute inset-x-0 top-32 bottom-11 z-20 flex flex-col border-t-2 border-ink bg-paper" hidden></section>
      <section id="win" class="absolute inset-x-0 top-0 bottom-11 z-30" hidden></section>
    </main>
    <p id="note" role="status" class="sr-only"></p>`

  $('card').onclick = (e) => {
    const cell = e.target.closest('[data-cell]')
    if (cell) tap(cell, Number(cell.dataset.cell))
  }
  $('auto').onchange = (e) => post('auto', { id, on: e.target.checked }).catch(() => note(t.failed))
  $('duel').onclick = (e) => {
    if (e.target.closest('#mine')) post('pull', { id }).catch(() => note(t.failed))
    if (e.target.closest('#metoo')) $('bingo').click()
  }
  $('bingo').onclick = async () => {
    try {
      const res = await post('claim', { id })
      if (!res.ok) note(res.left ? t.toGo(res.left) : t.tooLate)
    } catch {
      note(t.failed)
    }
  }
}

// A tie-break covers the card. Whoever is in it pulls the lever from here.
let verdict = false // the last ball is out, the winner is about to be named
function renderDuel() {
  const { me, duel, rolling } = state
  $('duel').hidden = !duel
  if (!duel) return setHTML($('duel'), '')
  const over = duel.turn < 0 && !verdict
  const ahead = leader(duel)
  const next = duel.entrants[duel.turn]
  const mine = me.myTurn && !rolling
  setHTML($('duel'), `
    <p class="border-b-2 border-ink bg-ink px-4 py-2 text-xl font-bold text-paper">${t.highest}</p>
    <ul class="min-h-0 flex-1 overflow-y-auto">${duel.entrants.map((e, i) => `
      <li class="poster flex items-center justify-between gap-3 border-b-2 border-ink px-4 pt-4 pb-3 text-5xl ${e === ahead ? 'bg-i' : ''} ${!e.n && i !== duel.turn ? 'text-faint' : ''}">
        <span class="min-w-0 truncate pt-1">${esc(e.name)}</span><span class="shrink-0 ${i === duel.turn && !rolling ? 'animate-pulse' : ''}">${e.n ? `${LETTERS[column(e.n)]} ${e.n}` : i === duel.turn ? '?' : '–'}</span>
      </li>`).join('')}</ul>
    ${mine ? `<button id="mine" class="poster min-h-[38%] border-t-2 border-ink bg-b px-4 text-7xl leading-[0.86] text-balance">${t.pullMine}</button>`
      : me.left === 0 && !me.claimed && !over && next ? `<button id="metoo" class="poster border-t-2 border-ink bg-b py-6 text-5xl">${t.meToo}</button>`
      : next && !rolling ? `<p class="poster truncate border-t-2 border-ink px-4 pt-7 pb-6 text-center text-5xl">${esc(t.turnOf(next.name))}</p>` : ''}`)
}

// The tie is still open: nobody has won yet, whatever the phone thought a second ago.
const tied = () => state.paused && !state.duel && currentWinners(state).length > 1
const champion = () => state.paused && state.me.won && !tied() && !(state.duel && (state.duel.turn >= 0 || verdict))

// The winner's phone says so from edge to edge, to be held up for the whole room.
function renderWin() {
  const { me, pattern, called, duel } = state
  const won = champion()
  $('win').hidden = !won
  if (!won) return setHTML($('win'), '')
  const n = duel ? duel.entrants[duel.best].n : called.at(-1)
  const cells = pattern === 'full' ? me.card.map((_, i) => i) : me.near.map(([i]) => i)
  const title = fill(t.youWon, '92cqw', '32cqh', 1.4)
  setHTML($('win'), `
    <div class="@container-size relative isolate flex h-full flex-col justify-between gap-4 overflow-hidden px-4 pt-3 pb-5 ${COLORS[column(n)]}">
      ${backdrop(pattern)}
      <p class="truncate text-base font-bold">${esc(me.name)}</p>
      <div id="winner" class="origin-left">
        <p class="poster leading-[0.86]" style="font-size:${title.size}">${title.lines.map((l) => `<span class="block whitespace-nowrap">${esc(l)}</span>`).join('')}</p>
        <p class="pt-3 text-[min(1.5rem,6.2cqw)] leading-tight font-bold">${duel ? t.tieWin(`${LETTERS[column(n)]} ${n}`) : `${t.way[pattern === 'full' ? 'full' : direction(cells)]}<br>${t.after(called.length)}`}</p>
      </div>
      <div class="@container-size grid min-h-0 flex-1 place-items-center">
        <div class="@container w-[min(100cqw,100cqh)] border-2 border-ink bg-paper"><div class="grid grid-cols-5">${winningCells({ card: me.card, marks: me.marks, cells, pattern })}</div></div>
      </div>
    </div>`)
}

// Every phone in the room gets the letters at the same time as the TV.
function celebrate() {
  const { me, duel, pattern } = state
  // Somebody with the same number has a button to tap, and no time to lose.
  if (!duel && me.left === 0 && !me.claimed) return
  const open = duel ? 0 : curtain($('game'))
  if (!champion()) return
  setTimeout(() => navigator.vibrate?.([80, 50, 80, 50, 240]), duel ? 0 : SLAM_MS)
  if (calm()) return
  const room = $('win').firstElementChild
  const last = open + (pattern === 'full' ? 24 : 4) * beat({ pattern })
  room.style.setProperty('--open', `${open}ms`)
  if (open) for (const el of room.children) el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: open - 200 })
  stamp($('winner'), last + 120)
  hop(room, last + 900)
  burst(room, { delay: last + 150, count: 70 })
  drizzle(room, last + 2500, 12)
}

let noteTimer
let flash = ''
function note(message) {
  flash = message
  clearTimeout(noteTimer)
  noteTimer = setTimeout(() => { flash = ''; renderNote() }, 2500)
  renderNote()
  if (!still.matches) $('reply').animate([{}, { transform: 'translateX(-10px)' }, { transform: 'translateX(9px)' }, { transform: 'translateX(-5px)' }, {}], { duration: 280 })
}

let online = true
function renderNote() {
  if (!state || !$('calls')) return
  const { me, called, paused, duel } = state
  const last = balls(state).at(-1) ?? called.at(-1)
  const goal = `<p class="flex justify-between gap-3 px-4 pt-2 text-base font-bold"><span class="truncate">${esc(me.name)}</span><span class="shrink-0">${t.aim[state.pattern]}</span></p>`
  const say = (big, small = '', size = 'text-[2.6rem] leading-[0.9]') => `${goal}<div class="px-4 pt-3"><p class="poster ${size} text-balance">${esc(big)}</p><p class="pt-1 text-base leading-tight font-bold">${small}</p></div>`

  // Two lines of names still leave room for the line below them.
  const result = (small) => say(winnersText(state), small, winnersText(state).length > 24 ? 'text-[1.9rem] leading-[0.9]' : undefined)

  // A tap is answered where the thumb is, so that the number stays in sight. In a tie-break there is only the strip.
  const covered = Boolean(duel) || me.waiting
  $('reply').hidden = !flash || covered
  $('reply').textContent = flash

  // One strip, one message: trouble first, then the win, then the number.
  const message = !online ? t.offline : covered ? flash : ''
  $('note').textContent = message || flash
  let html
  if (message) html = say(message)
  else if (duel && (duel.turn >= 0 || verdict)) {
    const big = state.rolling ? t.rolling : verdict ? `${LETTERS[column(last)]} ${last}` : me.myTurn ? t.myTurn : t.duel
    html = say(big, '', 'text-[min(5rem,17vw)] whitespace-nowrap')
  } else if (duel && !me.won) html = say(t.untied(duel.entrants[duel.best].name))
  else if (paused && me.left === 0 && !me.claimed) html = say(t.tie)
  else if (tied()) html = me.claimed ? say(t.tiedShort, t.highest, 'text-[4rem] whitespace-nowrap') : result(t.tied)
  else if (paused) html = me.won ? say(t.youWon) : result(me.waiting ? '' : t.missed(me.left))
  else if (state.rolling) html = say(t.rolling, '', 'text-[min(5rem,17vw)] whitespace-nowrap')
  else if (!last) html = say(t.wait)
  else html = `${goal}
    <div class="flex items-end justify-between px-4 pt-2">
      <p data-n="${last}" class="poster flex origin-left animate-stamp gap-[0.12em] text-[6.6rem]"><span>${LETTERS[column(last)]}</span><span>${last}</span></p>
      <p class="poster grid grid-cols-2 gap-x-4 gap-y-2 text-right text-3xl">${called.slice(-5, -1).reverse().map((n) => `<span>${LETTERS[column(n)]} ${n}</span>`).join('')}</p>
    </div>`
  $('calls').className = `h-32 shrink-0 overflow-hidden ${last ? COLORS[column(last)] : 'bg-i'}`
  setHTML($('calls'), html)
}

// A cheer across the bottom, clear of the number and the card.
function cheer(message, look = 'bg-ink text-i') {
  document.querySelector('.cheer')?.remove()
  const band = Object.assign(document.createElement('p'), { textContent: message, className: `cheer poster pointer-events-none absolute -inset-x-3 bottom-9 z-10 -rotate-2 border-y-4 border-ink pt-6 pb-5 text-center text-6xl ${look}` })
  $('game').append(band)
  navigator.vibrate?.([40, 60, 40])
  if (still.matches) return setTimeout(() => band.remove(), 1600)
  band.animate([
    { transform: 'translateX(-110%) rotate(-2deg)', easing: 'cubic-bezier(.2,.8,.3,1)' }, { transform: 'rotate(-2deg) scale(1.06)', offset: 0.16 }, { transform: 'rotate(-2deg)', offset: 0.24 },
    { transform: 'rotate(-2deg)', offset: 0.86, easing: 'ease-in' }, { transform: 'translateX(110%) rotate(-2deg)' },
  ], { duration: 1900 }).onfinish = () => band.remove()
}
const still = matchMedia('(prefers-reduced-motion: reduce)')

// A finished line lights up cell by cell, in the direction it runs.
function lightUp(cells) {
  if (still.matches) return
  cells.forEach((i, k) => hit($('card').children[i], k * 90))
}
function hit(el, delay = 0) {
  if (still.matches) return
  el.animate([{}, { transform: 'scale(1.28)', zIndex: 10, offset: 0.4 }, {}], { delay, duration: 420, easing: 'ease-out' })
  const box = el.getBoundingClientRect()
  const ring = Object.assign(document.createElement('i'), { className: 'pointer-events-none fixed z-10 rounded-full border-4 border-ink' })
  Object.assign(ring.style, { left: `${box.left + box.width / 2 - 40}px`, top: `${box.top + box.height / 2 - 40}px`, width: '80px', height: '80px' })
  document.body.append(ring)
  ring.animate([{ transform: 'scale(0.4)', opacity: 1 }, { transform: 'scale(2.6)', opacity: 0 }], { duration: 520, delay, easing: 'ease-out', fill: 'both' }).onfinish = () => ring.remove()
}

// The phone marks this number itself: its ball falls from the call into its cell.
const FLIGHT_MS = 460
function dropIn(n) {
  const cell = state.me.card.indexOf(n)
  const from = $('calls').querySelector('[data-n]')
  if (cell < 0 || !state.me.auto || state.me.waiting) return false
  const el = $('card').children[cell]
  if (still.matches || !from) return true
  const a = from.getBoundingClientRect()
  const b = el.getBoundingClientRect()
  const size = Math.min(b.width, b.height) * 0.94
  const ball = Object.assign(document.createElement('div'), { className: 'pointer-events-none fixed z-20', innerHTML: disc(n) })
  Object.assign(ball.style, { left: `${b.left + (b.width - size) / 2}px`, top: `${b.top + (b.height - size) / 2}px`, fontSize: `${size}px` })
  document.body.append(ball)
  const dx = a.left + a.width / 2 - b.left - b.width / 2
  const dy = a.top + a.height / 2 - b.top - b.height / 2
  // Until it lands the cell looks as it did.
  const plain = Object.assign(document.createElement('span'), { className: 'absolute inset-0 grid place-items-center', textContent: n })
  for (const part of el.children) part.animate([{ opacity: 0 }, { opacity: 0 }], { duration: FLIGHT_MS })
  el.append(plain)
  ball.animate([
    { transform: `translate(${dx}px, ${dy}px) scale(0.5)`, easing: 'cubic-bezier(.2,.6,.4,1)' },
    { transform: `translate(${dx * 0.75}px, ${dy * 0.8 - 26}px) scale(1.25)`, offset: 0.35, easing: 'cubic-bezier(.6,0,.9,.6)' },
    { transform: 'none' },
  ], { duration: FLIGHT_MS }).onfinish = () => {
    ball.remove()
    plain.remove()
    hit(el)
    navigator.vibrate?.(30)
  }
  return true
}

// What changed for this card since the last update.
function react(before) {
  const { me, called, paused, pattern, round } = state
  if (before?.me.waiting && !me.waiting) navigator.vibrate?.([80, 60, 80]) // the card is here
  if (me.myTurn && !state.rolling && !before?.me.myTurn) navigator.vibrate?.([80, 60, 80])
  if (!before || paused || before.round !== round || before.pattern !== pattern) return
  const more = called.length > before.called.length
  const flying = more && dropIn(called.at(-1)) ? FLIGHT_MS + 120 : 0
  if (me.left === 0 && before.me.left > 0) {
    document.querySelector('.cheer')?.remove() // the BINGO button is what matters now
    if (me.near) setTimeout(() => lightUp(me.near.map(([i]) => i)), flying)
    setTimeout(() => navigator.vibrate?.([80, 50, 160]), flying)
    return
  }
  // Not a word before the TV says it.
  const later = (go) => setTimeout(() => state.round === round && state.called.length === called.length && !state.paused && go(), more ? 1100 : 0)
  if (me.left === 1 && before.me.left > 1) later(() => cheer(t.oneToGo, 'bg-i text-ink'))
  else if (more && me.streak > 1 && me.left > 0) later(() => {
    cheer(t.inARow(me.streak))
    lightUp(called.slice(-me.streak).map((n) => me.card.indexOf(n)))
  })
}

async function tap(el, cell) {
  const n = state.me.card[cell]
  if (!n || state.me.marks.includes(cell)) return
  if (!state.called.includes(n)) {
    el.classList.remove('animate-nope')
    void el.offsetWidth
    el.classList.add('animate-nope')
    return note(`${LETTERS[column(n)]} ${n} ${t.notCalled}`)
  }
  state.me.marks.push(cell) // show it right away, the server confirms
  navigator.vibrate?.(25)
  render()
  hit(el)
  try {
    await post('mark', { id, cell })
  } catch {
    state.me.marks = state.me.marks.filter((c) => c !== cell)
    render()
    note(t.failed)
  }
}

function render() {
  const { me } = state
  $('auto').checked = me.auto
  $('late').hidden = !me.waiting

  if ($('card')._cards !== me.card.join()) {
    $('card')._cards = me.card.join()
    $('card').innerHTML = me.card.map((_, i) => `<button data-cell="${i}" class="poster relative grid place-items-center border-ink text-[min(17.4cqw,17cqh)] ${i % 5 ? 'border-l-2' : ''} ${i > 4 ? 'border-t-2' : ''}"></button>`).join('')
  }
  ;[...$('card').children].forEach((el, i) => {
    const marked = me.marks.includes(i)
    const n = me.card[i]
    el.setAttribute('aria-pressed', marked)
    // One to go, or done: the line stands out, and the cell it is waiting for blinks.
    const inLine = me.left <= 1 && me.near?.some(([cell]) => cell === i)
    el.classList.toggle('bg-i', Boolean(inLine))
    el.classList.toggle('animate-wait', Boolean(inLine && !marked))
    el.setAttribute('aria-label', n ? `${LETTERS[i % 5]} ${n}` : 'Free')
    setHTML(el, marked
      ? `<span class="absolute inset-0 animate-stamp">${bean(i)}</span><span class="relative text-[0.64em] text-paper">${n || ''}</span>`
      : `<span>${n}</span>`)
  })

  const ready = me.left === 0 && !me.claimed
  const open = state.called.length > 0 && !state.paused // there is something to call
  $('game').dataset.won = champion()
  renderDuel()
  renderWin()
  $('bingo').dataset.ready = ready
  $('bingo').firstChild.className = `inline-block ${ready ? 'animate-throb' : ''}`
  $('bingo').className = `poster w-full border-t-2 border-ink py-4 text-6xl ${ready ? 'animate-alarm bg-b' : 'bg-paper'} ${ready || open ? '' : 'text-faint/50'}`
  $('bingo').disabled = !ready && !open
  renderNote()
}

function start() {
  stop?.()
  state = null
  const untilTheBallIsOut = () => new Promise((done) => setTimeout(done, REVEAL_MS))
  stop = listen(`id=${encodeURIComponent(id)}`, withReveal(untilTheBallIsOut, (next) => {
    if (next.gone) {
      stop()
      remember(null)
      return showJoin()
    }
    if (!state) showGame()
    if (state && next.round !== state.round) flash = ''
    const before = state
    if (!next.duel) verdict = false
    else if (before?.duel?.turn >= 0 && next.duel.turn < 0) {
      verdict = true
      setTimeout(() => {
        verdict = false
        render()
        if (state.duel) celebrate()
      }, VERDICT_MS)
    }
    state = next
    if (before && !next.paused) clearCurtain($('game'))
    render()
    if (before && next.paused && !before.paused) celebrate()
    react(before)
  }), (ok) => {
    online = ok
    renderNote()
  })
}

id ? start() : showJoin()
