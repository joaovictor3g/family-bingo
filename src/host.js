import { $, COLORS, LETTERS, bean, bigLetters, column, currentWinners, esc, lang, langButton, listen, post, setHTML, store, t, winnersText, withReveal } from './shared.js'
import { createCage } from './cage.js'
import * as noise from './sound.js'

const key = location.hash.slice(1)
let state = null
let mine = false // this screen pulled the lever, so this one speaks
let voice = store.get('voice') !== 'off'

const primary = 'bg-ink px-8 py-5 text-3xl font-bold text-paper disabled:opacity-35'
const secondary = 'border-2 border-ink px-6 py-4 text-xl font-bold'

$('app').innerHTML = `
  <p id="status" role="status" class="bg-ink px-6 py-3 text-xl font-bold text-paper empty:hidden"></p>
  <main id="main" class="lg:grid lg:h-dvh lg:grid-cols-[minmax(0,1fr)_19rem]" hidden>
    <div id="stage" class="flex min-w-0 flex-col lg:h-dvh">
      <section id="cageview" class="relative h-[80dvh] min-h-0 overflow-hidden lg:h-auto lg:flex-1" hidden>
        <div id="flood" class="absolute inset-0" hidden></div>
        <div id="shelf" class="absolute inset-x-0 h-0.5 bg-ink lg:hidden"></div>
        <canvas id="cage" class="absolute inset-0 h-full w-full" aria-hidden="true"></canvas>
        <button id="lever" data-do="draw" aria-label="${t.lever}" class="absolute cursor-grab touch-none active:cursor-grabbing disabled:cursor-default"></button>
        <div id="call" class="pointer-events-none absolute inset-0 flex flex-col justify-end gap-4 p-5 lg:left-[50%] lg:justify-between lg:pr-8 lg:text-right"></div>
      </section>
      <div id="scene" class="contents"></div>
      <div id="board" hidden></div>
    </div>
    <aside class="flex min-w-0 flex-col border-ink max-lg:border-t-2 lg:h-dvh lg:border-l-2">
      <h2 class="flex items-baseline justify-between border-b-2 border-ink px-5 py-3 text-xl font-bold">${t.players} <span id="count"></span></h2>
      <ul id="players" class="min-h-0 flex-1 overflow-y-auto"></ul>
      <div id="qr"></div>
      <p class="flex justify-between gap-2 border-t-2 border-ink px-5 py-1 lg:px-3 lg:text-sm">
        <span id="round" class="py-2"></span>
        <button id="voice" class="py-2 underline underline-offset-4"></button>
        <button id="help" class="hidden py-2 underline underline-offset-4 lg:block">${t.keys}</button>
        ${langButton}
      </p>
    </aside>
  </main>
  <dialog id="keys" class="m-auto w-[min(34rem,92vw)] border-2 border-ink bg-paper p-6 text-ink backdrop:bg-ink/60">
    <h2 class="poster text-5xl">${t.keys}</h2>
    <dl id="keylist" class="mt-5"></dl>
    <form method="dialog" class="mt-5"><button class="bg-ink px-6 py-3 text-xl font-bold text-paper">${t.close}</button></form>
  </dialog>`

const kbd = (k) => `<kbd class="hidden min-w-8 shrink-0 border-2 border-current px-2 text-center font-sans text-base leading-6 font-bold lg:inline-block">${k}</kbd>`

const buzz = { tick: 6, thunk: 35 } // felt in the hand on phones that can
const sound = Object.fromEntries(['clack', 'tick', 'thunk', 'roll', 'stamp', 'fanfare'].map((name) => [name, (amount) => {
  if (buzz[name] && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(buzz[name])
  if (voice) noise[name](amount)
}]))
const cage = createCage($('cage'), {
  flood: $('flood'), shelf: $('shelf'), sound,
  limit: () => ($('draw')?.getBoundingClientRect().left ?? $('cage').clientWidth) - 12,
})

const host = (action, body = {}) => post(action, { key, ...body }).catch(() => status(t.failed))
const status = (msg) => ($('status').textContent = msg)

function say(n) {
  if (!voice || !window.speechSynthesis) return
  speechSynthesis.cancel()
  const line = new SpeechSynthesisUtterance(`${LETTERS[column(n)]}, ${n}.`)
  line.lang = lang === 'pt' ? 'pt-BR' : 'en-US'
  line.rate = 0.85
  speechSynthesis.speak(line)
}

const canPull = () => state && !state.rolling && !state.paused && state.called.length < 75 && state.players.length > 0

async function pullLever() {
  if (!canPull()) return
  noise.unlock()
  mine = true
  state.rolling = true // move at once, the server confirms
  render()
  const res = await host('draw', { count: state.called.length })
  if (res?.ok) return
  mine = false
  state.rolling = false
  render()
}

// The lever can be tapped, or dragged down like the real one.
{
  const lever = $('lever')
  let from = null
  let dragged = false
  const place = () => {
    for (const side of ['left', 'top', 'width', 'height']) lever.style[side] = `${cage.lever?.[side] ?? 0}px`
  }
  new ResizeObserver(() => requestAnimationFrame(place)).observe($('cage'))
  lever.onpointerdown = (e) => {
    dragged = false
    if (!canPull()) return
    from = e.clientY
    lever.setPointerCapture(e.pointerId)
  }
  lever.onpointermove = (e) => {
    if (from === null) return
    const amount = (e.clientY - from) / cage.lever.travel
    if (Math.abs(e.clientY - from) > 6) dragged = true
    if (!dragged) return
    cage.hold(Math.min(1, Math.max(0, amount)))
    if (amount >= 1) release(true) // all the way down: it goes, without waiting for the hand to let go
  }
  const release = (go) => {
    from = null
    cage.hold(null)
    if (!go) return
    sound.thunk()
    pullLever()
  }
  lever.onpointerup = lever.onpointercancel = (e) => {
    if (from === null) return
    const far = e.clientY - from > cage.lever.travel * 0.5
    release(dragged && far && e.type === 'pointerup')
  }
  lever.onpointerenter = () => cage.hover(canPull())
  lever.onpointerleave = () => cage.hover(false)
  // The click that ends a drag has been dealt with already.
  lever.addEventListener('click', (e) => dragged && e.stopPropagation())
}

const qr = (size) => `<img src="/qr.svg?u=${encodeURIComponent(state.joinUrl)}" alt="QR code: ${esc(state.joinUrl)}" class="${size}" />`
const address = () => esc(state.joinUrl.replace(/^https?:\/\//, ''))

function lobby() {
  const option = (value, label) => `
    <label class="flex cursor-pointer items-center gap-3 py-1 text-xl">
      <input type="radio" id="pattern-${value}" name="pattern" value="${value}" class="size-5 accent-ink" ${state.pattern === value ? 'checked' : ''} />${label}
    </label>`
  return `
    <h1 class="poster grid h-[30vh] shrink-0 grid-cols-5 border-b-2 border-ink text-[min(36vw,34vh)]" aria-label="Bingo">${bigLetters}</h1>
    <div class="flex flex-1 flex-wrap items-center gap-x-10 gap-y-4 p-5 lg:flex-nowrap lg:px-8">
      ${qr('w-[min(44vh,100%)] shrink-0')}
      <div class="min-w-0">
        <p class="poster text-[min(5.5rem,14vw)] leading-[0.86] text-balance">${t.scan}</p>
        <p class="mt-4 text-xl">${t.sameWifi} <b>${address()}</b></p>
      </div>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-5 border-t-2 border-ink p-5 lg:px-8">
      <fieldset>
        <legend class="font-bold">${t.firstTo}</legend>
        ${option('line', t.line)}${option('full', t.full)}
      </fieldset>
      <button id="draw" data-do="draw" class="${primary} flex items-center gap-4" ${state.players.length ? '' : 'disabled'}>${t.start} ${kbd(t.keySpace)}</button>
    </div>`
}

// The winning beans land one after another; `beat` is the time between two of them.
const beat = (w) => (w.pattern === 'line' ? 130 : 45)
function mark(w, n, i) {
  const bare = `${bean(i)}<span class="relative text-[0.76em] text-paper">${n || ''}</span>`
  if (!w.marks.includes(i)) return n
  const turn = w.cells.includes(i) ? w.cells.indexOf(i) : -1
  if (turn < 0) return bare
  const wait = `style="animation-delay:${turn * beat(w)}ms"`
  return `<span class="animate-leave motion-reduce:hidden" ${wait}>${n || ''}</span><span class="absolute inset-0 grid animate-land place-items-center" ${wait}>${bare}</span>`
}

// The winner's real card, so the whole room can check it.
const winnerCard = (w, _, all) => `
  <div class="@container ${all.length > 1 ? 'w-[42vw] lg:w-[min(30vh,16vw)]' : 'w-[min(46vh,82vw)] lg:w-[min(46vh,27vw)]'} shrink-0 border-2 border-ink bg-paper">
    <div class="grid grid-cols-5">
      ${w.card.map((n, i) => `
        <div class="poster relative grid aspect-square place-items-center border-ink text-[14cqw] ${i % 5 ? 'border-l-2' : ''} ${i > 4 ? 'border-t-2' : ''} ${w.pattern === 'line' && w.cells.includes(i) ? 'bg-i' : ''}">
          ${mark(w, n, i)}
        </div>`).join('')}
    </div>
  </div>`

function win() {
  const winners = currentWinners(state)
  const size = ['', 'text-[15vw] lg:text-[min(13vh,6.4vw)]', 'text-[12vw] lg:text-[min(9vh,4.4vw)]'][winners.length] ?? 'text-[11vw] lg:text-[min(8vh,5vw)]'
  return `
    <div id="won" class="relative isolate flex min-h-0 flex-1 flex-wrap items-center justify-between gap-6 overflow-hidden p-5 lg:flex-nowrap lg:px-8 ${COLORS[column(state.called.at(-1))]}">
      <div class="min-w-0 flex-1">
        <p id="winner" class="poster origin-left ${size} leading-[0.86] text-balance break-words">${esc(winnersText(state))}</p>
        <div class="mt-7 flex flex-wrap gap-3">
          ${state.pattern === 'line' ? `<button data-do="playOn" class="${primary} flex items-center gap-4">${t.playOn} ${kbd('C')}</button>` : ''}
          <button data-do="newRound" class="${state.pattern === 'line' ? secondary : primary} flex items-center gap-4">${t.newRound} ${kbd('N')}</button>
        </div>
      </div>
      ${winners.length < 3 ? `<div class="flex shrink-0 gap-3 max-lg:flex-wrap">${winners.map(winnerCard).join('')}</div>` : ''}
    </div>`
}

function call() {
  const { called, pattern, rolling } = state
  const last = called.at(-1)
  const before = rolling ? called.slice(-3) : called.slice(-4, -1)
  return `
    <div>
      <p class="text-xl max-lg:absolute max-lg:inset-x-5 max-lg:top-3 max-lg:flex max-lg:justify-between"><b>${pattern === 'full' ? t.aimFull : t.aimLine}</b><br class="max-lg:hidden" /> ${t.called(called.length)}</p>
      <p class="poster flex gap-5 text-4xl whitespace-nowrap [word-spacing:0.08em] lg:hidden">${before.reverse().map((n) => `<span>${LETTERS[column(n)]} ${n}</span>`).join('')}</p>
    </div>
    <p aria-live="assertive" class="poster flex h-[0.8em] origin-left items-center gap-[0.1em] text-[min(38vw,24dvh)] lg:origin-right lg:justify-end lg:text-[min(52vh,18vw)] xl:text-[min(52vh,21.5vw)]">
      ${last && !rolling ? `<span id="number" data-n="${last}" class="flex gap-[0.1em]"><span>${LETTERS[column(last)]}</span><span>${last}</span></span>` : ''}
    </p>
    ${called.length < 75
      ? `<div class="flex lg:justify-end"><button id="draw" data-do="draw" class="${primary} pointer-events-auto flex items-center justify-center gap-4 max-lg:w-full ${rolling && !cage.plain ? 'lg:invisible' : 'lg:animate-late'} lg:whitespace-nowrap lg:max-2xl:gap-3 lg:max-2xl:px-5 lg:max-2xl:py-4 lg:max-2xl:text-xl" ${rolling ? 'disabled' : ''}>${rolling ? t.rolling : t.draw} ${rolling ? '' : kbd(t.keySpace)}</button></div>`
      : `<p class="text-2xl font-bold">${t.allOut}</p>`}`
}

function board() {
  const last = state.called.at(-1)
  const set = new Set(state.called)
  return `
    <div class="poster grid shrink-0 grid-cols-5 border-t-2 border-ink text-center text-2xl lg:grid-cols-1 lg:text-[min(3.9vh,2.6vw)]">
      ${LETTERS.map((l, c) => `
        <div class="grid border-ink lg:grid-cols-16 ${c ? 'max-lg:border-l-2 lg:border-t-2' : ''}">
          <div class="pt-[0.2em] pb-[0.1em] ${COLORS[c]}">${l}</div>
          ${Array.from({ length: 15 }, (_, i) => c * 15 + i + 1).map((n) => `
            <div class="border-ink pt-[0.2em] pb-[0.1em] max-lg:border-t-2 lg:border-l-2 ${n === last ? 'bg-ink text-paper' : set.has(n) ? COLORS[c] : 'text-faint'}">${n}</div>`).join('')}
        </div>`).join('')}
    </div>`
}

function render() {
  const { called, players, paused } = state
  const playing = called.length > 0 || state.rolling
  $('main').hidden = false
  setHTML($('round'), playing && !paused ? `<button data-do="newRound" class="underline underline-offset-4">${t.newRound}</button>` : `${t.round} ${state.round}`)
  $('voice').textContent = voice ? t.voiceOn : t.voiceOff
  $('cageview').hidden = !playing || paused
  $('board').hidden = !playing
  setHTML($('scene'), !playing ? lobby() : paused ? win() : '')
  setHTML($('board'), playing ? board() : '')
  if (playing && !paused) {
    if (state.rolling) sendOff()
    setHTML($('call'), call())
    cage.set(state)
    $('lever').disabled = !canPull()
  }
  setHTML($('qr'), playing ? `<div class="flex items-center gap-3 border-t-2 border-ink p-2">${qr('w-28')}<b class="min-w-0 break-all">${address()}</b></div>` : '')
  $('count').textContent = players.length || ''

  const list = playing ? [...players].sort((a, b) => a.left - b.left || a.name.localeCompare(b.name)) : players
  setHTML($('players'), list.map((p) => `
    <li class="flex items-center gap-2 border-b-2 border-ink pl-5 text-xl ${playing && p.left <= 1 ? 'bg-i' : ''}">
      <span class="min-w-0 truncate py-2.5 font-bold ${p.online ? '' : 'text-faint'}">${esc(p.name)}</span>
      ${p.wins ? `<span class="shrink-0 text-base" aria-label="${p.wins} ${t.wins}">★${p.wins}</span>` : ''}
      <span class="ml-auto shrink-0 text-base">${!p.online ? t.asleep : playing ? (p.left ? t.toGoShort(p.left) : t.ready) : ''}</span>
      <button data-kick="${p.id}" data-name="${esc(p.name)}" aria-label="${t.remove} ${esc(p.name)}" class="shrink-0 self-stretch px-3">✕</button>
    </li>`).join('') || `<li class="px-5 py-3 text-xl">${t.nobody}</li>`)
}

// The number leaves downwards when the lever comes down, and the next one flies out of its ball.
const still = matchMedia('(prefers-reduced-motion: reduce)')
function sendOff() {
  const old = $('number')
  if (!old || still.matches) return
  const box = old.getBoundingClientRect()
  const within = $('cageview').getBoundingClientRect()
  const ghost = old.cloneNode(true)
  ghost.removeAttribute('id')
  ghost.removeAttribute('data-n')
  ghost.setAttribute('aria-hidden', 'true')
  Object.assign(ghost.style, { position: 'absolute', left: `${box.left - within.left}px`, top: `${box.top - within.top}px`, fontSize: getComputedStyle(old).fontSize })
  ghost.classList.add('poster')
  $('cageview').append(ghost)
  ghost.animate([{ clipPath: 'inset(-5% 0 0 0)' }, { transform: 'translateY(105%)', clipPath: 'inset(-5% 0 105% 0)' }], { duration: 260, easing: 'cubic-bezier(.6,0,.9,.5)', fill: 'forwards' }).onfinish = () => ghost.remove()
}
function flyIn() {
  const number = $('number')
  sound.stamp()
  if (!number || !cage.spot || still.matches) return
  const box = number.getBoundingClientRect()
  const within = $('cageview').getBoundingClientRect()
  const dx = within.left + cage.spot.x - (box.left + box.width / 2)
  const dy = within.top + cage.spot.y - (box.top + box.height / 2)
  number.animate([
    { transform: `translate(${dx}px, ${dy}px) scale(0.08)` },
    { transform: 'scale(1.07)', offset: 0.62, easing: 'ease-in-out' },
    { transform: 'scale(0.985)', offset: 0.82, easing: 'ease-in-out' },
    { transform: 'none' },
  ], { duration: 520, easing: 'cubic-bezier(.2,.7,.3,1)' })
}

// Paper dots in the five colours, once, behind the name and the card.
function celebrate() {
  const w = currentWinners(state)[0]
  const last = w ? (w.cells.length - 1) * beat(w) : 0
  if (still.matches) return sound.fanfare()
  if (w) w.cells.forEach((_, i) => setTimeout(() => sound.clack(6), i * beat(w)))
  $('winner')?.animate([{ transform: 'scale(1.5)', opacity: 0 }, { transform: 'scale(0.97)', opacity: 1, offset: 0.7 }, { transform: 'none' }], { delay: last + 120, duration: 260, easing: 'ease-in', fill: 'backwards' })
  setTimeout(() => (sound.stamp(), sound.fanfare()), last + 290)
  const room = $('won')
  if (!room) return
  const paper = Object.assign(document.createElement('div'), { className: 'pointer-events-none absolute inset-0 -z-10 overflow-hidden' })
  paper.setAttribute('aria-hidden', 'true')
  room.prepend(paper)
  const { width, height } = room.getBoundingClientRect()
  const colours = [...COLORS.filter((c) => !room.classList.contains(c)), 'bg-paper']
  const falls = Array.from({ length: 90 }, (_, i) => {
    const size = 12 + Math.random() * 26
    const dot = Object.assign(document.createElement('i'), { className: `absolute top-0 rounded-full border-2 border-ink ${colours[i % colours.length]}` })
    Object.assign(dot.style, { width: `${size}px`, height: `${size}px`, left: `${Math.random() * width}px` })
    paper.append(dot)
    const drift = (Math.random() - 0.5) * 160
    const flips = 2 + Math.random() * 4
    return dot.animate(
      [{ transform: `translate(0, ${-size - 10}px) rotateX(0)` }, { transform: `translate(${drift}px, ${height + 10}px) rotateX(${flips}turn) rotateZ(${drift}deg)` }],
      { delay: last + 250 + Math.random() * 1300, duration: 1700 + Math.random() * 1500, easing: 'cubic-bezier(.3,.2,.7,.8)', fill: 'both' },
    ).finished
  })
  Promise.allSettled(falls).then(() => paper.remove())
}

const playOn = () => state?.paused && state.pattern === 'line' && host('playOn')
const newRound = () => state?.called.length && (state.paused || confirm(t.sureNew)) && host('newRound')
const pickPattern = (pattern) => state && !state.called.length && !state.rolling && host('pattern', { pattern })
function toggleSound() {
  voice = !voice
  store.set('voice', voice ? 'on' : 'off')
  if (voice) noise.unlock()
  else window.speechSynthesis?.cancel()
  render()
}
const fullScreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())
const help = () => ($('keys').open ? $('keys').close() : $('keys').showModal())

// PageDown is what slide clickers send, so one of those works as a remote lever.
const SHORTCUTS = [
  { show: [t.keySpace, '↓'], keys: [' ', 'arrowdown', 'pagedown'], label: t.keyDraw, run: pullLever },
  { show: ['R'], keys: ['r'], label: t.keyRepeat, run: () => !state.rolling && state.called.length && say(state.called.at(-1)) },
  { show: ['C'], keys: ['c'], label: t.keyPlayOn, run: playOn },
  { show: ['N'], keys: ['n'], label: t.keyNew, run: newRound },
  { show: ['1', '2'], keys: ['1', '2'], label: t.keyPattern, run: (key) => pickPattern(key === '1' ? 'line' : 'full') },
  { show: ['S'], keys: ['s'], label: t.keySound, run: toggleSound },
  { show: ['F'], keys: ['f'], label: t.keyFull, run: fullScreen },
  { show: ['?'], keys: ['?'], label: t.keyHelp, run: help },
]
$('keylist').innerHTML = SHORTCUTS.map((s) => `
  <div class="flex items-center justify-between gap-6 border-t-2 border-ink py-2 text-lg">
    <dt>${s.label}</dt><dd class="flex shrink-0 gap-2">${s.show.map(kbd).join('')}</dd>
  </div>`).join('')

document.addEventListener('keydown', (e) => {
  if (!state || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
  const key = e.key.toLowerCase()
  const shortcut = SHORTCUTS.find((s) => s.keys.includes(key))
  if (!shortcut || ($('keys').open && key !== '?')) return
  // Space and arrows keep their normal job on a focused control, unless it is the lever itself.
  if ([' ', 'arrowdown'].includes(key) && e.target.closest('button:not([data-do=draw]), input')) return
  e.preventDefault()
  shortcut.run(key)
})

document.addEventListener('click', (e) => {
  const button = e.target.closest('button')
  if (!button) return
  if (button.dataset.do === 'draw') pullLever()
  if (button.dataset.do === 'playOn') playOn()
  if (button.dataset.do === 'newRound') newRound()
  if (button.dataset.kick && confirm(t.sureKick(button.dataset.name))) host('kick', { player: button.dataset.kick })
  if (button.id === 'voice') toggleSound()
  if (button.id === 'help') help()
})
document.addEventListener('change', (e) => e.target.name === 'pattern' && pickPattern(e.target.value))

const onState = withReveal((n) => cage.eject(n), (next) => {
  const called = state && next.called.length === state.called.length + 1
  const won = state && next.paused && !state.paused
  state = next
  render()
  if (won) celebrate()
  if (called && !next.paused) flyIn()
  if (called && mine) say(next.called.at(-1))
  if (called || next.paused) mine = false
})

fetch(`/events?key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout?.(3000) })
  .then((res) => {
    res.body?.cancel()
    if (res.status === 403) return status(t.badKey)
    listen(`key=${encodeURIComponent(key)}`, onState, (ok) => status(ok ? '' : t.offline))
  })
  .catch(() => status(t.failed))
