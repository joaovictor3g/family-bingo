import { $, COLORS, LETTERS, VERDICT_MS, balls, bigLetters, column, currentWinners, direction, esc, langButton, leader, listen, oneMore, post, setHTML, store, t, version, winnersParts, withReveal } from './shared.js'
import { createCage } from './cage.js'
import { goalIcon, isRare, lineIcon, list, quiet, setTension, shout, stageLayers } from './moments.js'
import { OPEN_MS, SLAM_MS, backdrop, beat, burst, calm, clearCurtain, curtain, drizzle, fill, hop, stamp, winningCells } from './win.js'
import * as track from './soundtrack.js'
import * as noise from './sound.js'

const key = location.hash.slice(1)
let state = null
let mine = false // this screen pulled the lever
let voice = store.get('voice') !== 'off'
// The big screen is where the sound comes from. A phone stays quiet unless there is no other screen.
const big = matchMedia('(min-width: 1024px)')
let music = (store.get('music') ?? (big.matches ? 'on' : 'off')) === 'on'
const speaks = () => (big.matches ? mine || !document.hidden : mine && state.screens < 2)

const primary = 'bg-ink px-8 py-5 text-3xl font-bold text-paper not-disabled:hover:text-i disabled:opacity-35'
const secondary = 'border-2 border-ink bg-paper px-6 py-4 text-xl font-bold'

$('app').innerHTML = `
  <p id="status" role="status" class="inset-x-0 top-0 z-20 lg:absolute bg-ink px-6 py-3 text-xl font-bold text-paper empty:hidden"></p>
  <main id="main" class="lg:grid lg:h-dvh lg:grid-cols-[minmax(0,1fr)_var(--side)]" style="--side:clamp(19rem,19vw,40rem)" hidden>
    <div id="stage" class="relative flex min-w-0 flex-col lg:h-dvh">
      <section id="cageview" class="relative h-[80dvh] min-h-0 overflow-hidden lg:h-auto lg:flex-1" hidden>
        <div id="flood" class="absolute inset-0" hidden></div>
        ${stageLayers}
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
      <p class="flex justify-between gap-2 border-t-2 border-ink px-5 pt-1 lg:text-sm"><span id="round" class="py-1"></span><span class="py-1 text-faint">${version}</span></p>
      <p class="flex justify-between gap-2 px-5 pb-1 lg:text-sm">
        <button id="voice" class="py-2 underline-offset-4 not-aria-pressed:text-faint not-aria-pressed:line-through aria-pressed:underline">${t.sound}</button>
        <button id="music" class="py-2 underline-offset-4 not-aria-pressed:text-faint not-aria-pressed:line-through aria-pressed:underline">${t.music}</button>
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
const sound = Object.fromEntries(['clack', 'tick', 'thunk', 'roll', 'stamp'].map((name) => [name, (amount) => {
  if (buzz[name] && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(buzz[name])
  // biome-ignore lint/performance/noDynamicNamespaceImportAccess: the names are the five listed above
  if (voice) noise[name](amount)
}]))
const cage = createCage($('cage'), {
  flood: $('flood'), shelf: $('shelf'), sound,
  limit: () => ($('draw')?.getBoundingClientRect().left ?? $('cage').clientWidth) - 12,
})
track.setSound(voice)
track.setMusic(music)
track.prepare()
for (const event of ['pointerdown', 'keydown']) document.addEventListener(event, () => noise.unlock().then(render), { capture: true })

const host = (action, body = {}) => post(action, { key, ...body }).catch(() => status(t.failed))
const status = (msg) => ($('status').textContent = msg)

const canPull = () => state && !state.rolling && (state.duel ? state.duel.turn >= 0 : !state.paused && state.called.length < 75 && state.players.length > 0)

// A tie-break stays on stage until its last ball has been seen.
let verdict = false // that ball is out, the winner is about to be named
const dueling = () => Boolean(state.duel) && (state.duel.turn >= 0 || verdict)
const tied = () => state?.paused && !state.duel && currentWinners(state).length > 1
const untie = () => tied() && host('untie')

async function pullLever() {
  if (tied()) return untie()
  if (!canPull()) return
  mine = true
  quiet()
  state.rolling = true // move at once, the server confirms
  render()
  const res = await host('draw', { count: balls(state).length })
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

const qr = (size) => `<img src="/qr.svg?u=${encodeURIComponent(state.joinUrl)}" alt="QR code: ${esc(state.joinUrl)}" class="aspect-square ${size}" />`
const address = () => esc(state.joinUrl.replace(/^https?:\/\//, ''))

function lobby() {
  const option = (value) => `
    <label class="flex cursor-pointer items-center gap-3 py-1 text-xl">
      <input type="radio" id="pattern-${value}" name="pattern" value="${value}" class="size-5 accent-ink" ${state.pattern === value ? 'checked' : ''} />${goalIcon(value, 'size-7')}${t.startWith[value]}
    </label>`
  return `
    <h1 class="poster grid h-[27vh] shrink-0 grid-cols-5 border-b-2 border-ink text-[min(29vw,30vh)]" aria-label="Bingo">${bigLetters}</h1>
    <div class="flex flex-1 flex-wrap items-center gap-x-10 gap-y-4 p-5 lg:flex-nowrap lg:px-8">
      ${qr('w-[min(39vh,100%)] lg:w-[44vh] shrink-0')}
      <div class="min-w-0">
        <p class="poster text-[min(5.5rem,14vw)] leading-[0.86] text-balance lg:text-[min(13vh,6.6vw)]">${t.scan}</p>
        <p class="mt-4 text-xl lg:text-[min(3vh,1.7vw)] lg:leading-snug">${t.sameWifi} <b>${address()}</b></p>
      </div>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-5 border-t-2 border-ink p-5 lg:px-8 lg:py-4">
      <fieldset>
        <legend class="font-bold">${t.firstTo}</legend>
        ${['line', 'full'].map(option).join('')}
      </fieldset>
      <div>
        <button id="draw" data-do="draw" class="${primary} flex items-center gap-4" ${state.players.length ? '' : 'disabled'}>${t.start} ${kbd(t.keySpace)}</button>
        <p class="pt-1.5 text-base ${music && voice && noise.locked() ? '' : 'invisible'}">♪ ${t.wakeSound}</p>
      </div>
    </div>`
}

// The winner's real card, so the whole room can check it.
const winnerCard = (w, _, all) => `
  <div class="@container ${all.length > 1 ? 'w-[42vw] lg:w-[min(46vh,17vw)]' : 'w-[min(46vh,82vw)] lg:w-[min(64vh,31vw)]'} shrink-0 border-2 border-ink bg-paper">
    <div class="grid grid-cols-5">${winningCells(w)}</div>
  </div>`

// Who won, as big as it goes next to what is on the right, `beside` wide.
function headline(names, how, beside, note = '') {
  const tv = fill(names, `(100vw - var(--side) - ${beside} - 8rem)`, '48vh', 1.9)
  const phone = fill(names, '(100vw - 2.5rem)', '40vh', 1.1)
  const lines = (el, show) => `<span class="${show}" style="font-size:${el.size}">${el.lines.map((l) => `<span class="block whitespace-nowrap">${esc(l)}</span>`).join('')}</span>`
  return `
    <p id="winner" class="origin-left"><span class="sr-only">${esc(names)} ${how}</span>
      <span class="poster block leading-[0.86]" aria-hidden="true">${lines(phone, 'block lg:hidden')}${lines(tv, 'hidden lg:block')}</span>
    </p>
    <div id="how" class="origin-left">
      <p class="poster mt-4 text-[min(9vh,11vw)] leading-[0.86] text-balance lg:mt-[2.5vh] lg:text-[min(9vh,4.6vw)]" aria-hidden="true">${how}</p>
      ${note ? `<p class="mt-3 text-2xl font-bold lg:mt-[1.6vh] lg:text-[min(3.4vh,1.9vw)]">${note}</p>` : ''}`
}

// Everybody who takes part, their ball, and who is ahead.
function standings({ entrants, turn }) {
  const ahead = leader({ entrants })
  const last = balls(state).length - 1
  return `<ul class="grid gap-2 lg:gap-[1vh]" style="--n:${Math.max(3, entrants.length)}">${entrants.map((e, i) => `
    <li class="poster flex items-center justify-between gap-4 border-2 border-ink px-4 pt-[0.18em] pb-[0.1em] text-[min(2.6rem,calc(14dvh/var(--n)))] lg:px-6 lg:text-[min(13vh,calc(46vh/var(--n)),var(--most,100vw))] ${i === turn ? 'bg-ink text-paper' : e === ahead ? 'bg-i' : 'bg-paper'}">
      <span class="min-w-0 truncate pt-[0.06em]">${esc(e.name)}</span>
      <span ${e.n && i === last ? 'id="number"' : ''} class="shrink-0">${e.n ? `${LETTERS[column(e.n)]} ${e.n}` : i === turn ? '?' : '–'}</span>
    </li>`).join('')}</ul>`
}

function duel() {
  const { entrants, turn } = state.duel
  const next = entrants[turn]
  return `
    <p class="text-lg font-bold max-lg:hidden lg:text-[min(3.4vh,2vw)]">${t.highest}</p>
    <div class="text-left lg:ml-[14%]">${standings(state.duel)}</div>
    <div class="flex min-h-[4.5rem] lg:justify-end">${next ? `<button id="draw" data-do="draw" class="${primary} pointer-events-auto flex min-w-0 items-center justify-center gap-4 max-lg:w-full max-lg:text-2xl lg:max-2xl:px-5 lg:max-2xl:py-4 lg:max-2xl:text-xl" ${state.rolling ? 'disabled' : ''}><span class="truncate">${state.rolling ? t.rolling : esc(t.drawFor(next.name))}</span> ${state.rolling ? '' : kbd(t.keySpace)}</button>` : ''}</div>`
}

const stageOf = 'relative isolate flex min-h-[70dvh] flex-1 flex-wrap items-center justify-between gap-8 overflow-hidden p-5 lg:min-h-0 lg:flex-nowrap lg:p-12'

// The end of a tie-break: the highest ball on top.
function duelWin() {
  const { entrants, best } = state.duel
  const more = t.playOn[state.pattern]
  return `
    <div id="won" class="${stageOf} ${COLORS[column(entrants[best].n)]}">
      ${backdrop(state.pattern)}
      <div class="min-w-0 flex-1">
        ${headline(entrants[best].name, t.untied('').trim(), '27vw')}
        <div class="mt-7 flex flex-wrap gap-3 lg:mt-[4vh]">
          ${more ? `<button data-do="playOn" class="${primary} flex items-center gap-4">${more} ${kbd('C')}</button>` : ''}
          <button data-do="newRound" class="${more ? secondary : primary} flex items-center gap-4">${t.newRound} ${kbd('N')}</button>
        </div></div>
      </div>
      <div class="w-full shrink-0 lg:w-[27vw] lg:[--most:4.4vw]">${standings({ entrants: [...entrants].sort((a, b) => b.n - a.n), turn: -1 })}</div>
    </div>`
}

function win() {
  const winners = currentWinners(state)
  const { names, how } = winnersParts(state)
  const beside = ['', 'min(64vh, 31vw)', '(2 * min(46vh, 17vw) + 0.75rem)'][winners.length] ?? '0rem'
  return `
    <div id="won" class="${stageOf} ${COLORS[column(state.called.at(-1))]}">
      ${backdrop(state.pattern)}
      <div class="min-w-0 flex-1">
        ${headline(names, how, beside, tied() ? t.tied : t.after(state.called.length))}
        <div class="mt-7 flex flex-wrap gap-3 lg:mt-[4vh]">
          ${tied() ? `<button data-do="untie" class="${primary} flex items-center gap-4">${t.untie} ${kbd(t.keySpace)}</button>`
            : t.playOn[state.pattern] ? `<button data-do="playOn" class="${primary} flex items-center gap-4">${t.playOn[state.pattern]} ${kbd('C')}</button>` : ''}
          <button data-do="newRound" class="${tied() || t.playOn[state.pattern] ? secondary : primary} flex items-center gap-4">${t.newRound} ${kbd('N')}</button>
        </div></div>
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
      <p class="text-xl lg:text-[min(3.2vh,1.8vw)] lg:leading-snug max-lg:absolute max-lg:inset-x-5 max-lg:top-3 max-lg:flex max-lg:justify-between"><b class="inline-flex items-center gap-2">${t.aim[pattern]}${goalIcon(pattern, 'size-[1.2em]')}</b><br class="max-lg:hidden" /> ${t.called(called.length)}</p>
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
  const hot = new Set(state.players.flatMap((p) => p.needs)) // somebody wins with this one
  return `
    <div class="poster grid shrink-0 grid-cols-5 border-t-2 border-ink text-center text-2xl lg:grid-cols-1 lg:text-[min(3.9vh,2.6vw)]">
      ${LETTERS.map((l, c) => `
        <div class="grid border-ink lg:grid-cols-16 ${c ? 'max-lg:border-l-2 lg:border-t-2' : ''}">
          <div class="pt-[0.2em] pb-[0.1em] ${COLORS[c]}">${l}</div>
          ${Array.from({ length: 15 }, (_, i) => c * 15 + i + 1).map((n) => `
            <div class="border-ink pt-[0.2em] pb-[0.1em] max-lg:border-t-2 lg:border-l-2 ${n === last ? 'bg-ink text-paper' : set.has(n) ? COLORS[c] : hot.has(n) ? 'relative' : 'text-faint'}">${hot.has(n) ? `<i class="absolute top-1/2 left-1/2 -mt-[0.58em] -ml-[0.7em] h-[1.16em] w-[1.4em] animate-hot rounded-[50%] border-[0.1em] border-b"></i>` : ''}${n}</div>`).join('')}
        </div>`).join('')}
    </div>`
}

function render() {
  if (!state) return
  const { called, players, paused } = state
  const playing = called.length > 0 || state.rolling
  const versus = dueling()
  $('main').hidden = false
  setHTML($('round'), playing && !paused ? `<button data-do="newRound" class="underline underline-offset-4">${t.newRound}</button>` : `${t.round} ${state.round}`)
  $('voice').ariaPressed = voice
  $('music').ariaPressed = music && voice
  $('cageview').hidden = !playing || (paused && !versus)
  $('board').hidden = !playing || versus || paused // a win has the stage to itself
  setHTML($('scene'), !playing ? lobby() : versus ? '' : state.duel ? duelWin() : paused ? win() : '')
  setHTML($('board'), playing ? board() : '')
  if (versus) {
    const out = balls(state)
    setHTML($('call'), duel())
    cage.set({ called: out, rolling: state.rolling, pour: true, beside: true })
    $('lever').disabled = !canPull()
  } else if (playing && !paused) {
    if (state.rolling) sendOff()
    setHTML($('call'), call())
    cage.set(state)
    $('lever').disabled = !canPull()
  }
  setHTML($('qr'), playing ? `<div class="flex items-center gap-3 border-t-2 border-ink p-2">${qr('w-28')}<b class="min-w-0 break-all">${address()}</b></div>` : '')
  $('count').textContent = players.length || ''

  const list = playing ? [...players].sort((a, b) => a.waiting - b.waiting || a.left - b.left || a.name.localeCompare(b.name)) : players
  setPlayers(list.map((p) => `
    <li data-id="${p.id}" class="group relative flex items-center gap-2 border-b-2 border-ink pl-5 text-xl ${list.length < 13 ? 'lg:text-[max(1.25rem,min(2.7vh,1.45vw))]' : ''} ${playing && p.left <= 1 ? 'bg-i' : ''}">
      <span class="min-w-0 truncate py-2.5 font-bold ${p.online ? '' : 'text-faint'}">${esc(p.name)}</span>
      ${p.wins && !dueling() && !tied() ? `<span class="shrink-0 text-[0.8em]" aria-label="${p.wins} ${t.wins}">★${p.wins}</span>` : ''}
      ${playing && !paused && p.streak > 1 ? `<span class="poster shrink-0 animate-badge bg-ink px-[0.3em] pt-[0.26em] pb-[0.12em] text-[1.15em] text-i" aria-label="${t.inARow(p.streak)}">${p.streak}x</span>` : ''}
      <span class="ml-auto flex shrink-0 items-center gap-2 text-[0.8em] lg:pr-4">${!p.online ? t.asleep : p.waiting ? t.waits : playing ? (!p.left ? t.ready : p.needs.length === 1 ? t.needsShort(p.needs[0]) : t.toGoShort(p.left)) : ''}${playing && p.near && p.online ? lineIcon(p.near) : ''}</span>
      <button data-kick="${p.id}" data-name="${esc(p.name)}" aria-label="${t.remove} ${esc(p.name)}" class="shrink-0 self-stretch px-3 lg:absolute lg:inset-y-0 lg:right-0 lg:bg-ink lg:text-paper lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100">✕</button>
    </li>`).join('') || `<li class="px-5 py-3 text-xl">${t.nobody}</li>`)
}

// People slide to their new place when the order changes, and whoever joins walks in.
function setPlayers(html) {
  const ul = $('players')
  const first = ul._html === undefined
  const was = new Map([...ul.children].map((li) => [li.dataset.id, li.offsetTop]))
  if (ul._html === html) return
  setHTML(ul, html)
  if (first || still.matches) return
  for (const li of ul.children) {
    const from = was.get(li.dataset.id)
    if (from === undefined && li.dataset.id) {
      li.animate([{ transform: 'translateX(100%)' }, { transform: 'translateX(-2%)', offset: 0.7 }, { transform: 'none' }], { duration: 380, easing: 'ease-out' })
      if (!state.called.length) sound.stamp()
    } else if (from !== li.offsetTop) li.animate([{ transform: `translateY(${from - li.offsetTop}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.3,.9,.3,1)' })
  }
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

// The letters slam down, and when they lift the card fills up and the name lands.
// `joined`: somebody else has the same number, which changes the screen but not the music.
let opens = 0
function celebrate(joined = false) {
  const w = state.duel ? null : currentWinners(state)[0]
  const way = w?.pattern === 'line' ? direction(w.cells) : 'full'
  const now = performance.now()
  if (!joined) {
    // The end of a tie-break has had its suspense, so the name comes at once.
    opens = now + (w ? curtain($('stage'), () => sound.stamp()) : 0)
    const hit = calm() || !w ? 0 : SLAM_MS
    track.setMood('party', hit / 1000 + 1.95)
    setTimeout(() => {
      track.sting('bingo')
      if (speaks()) track.say(state.duel ? 'tie-win' : `bingo-${way}`)
    }, hit)
  }
  const room = $('won')
  if (!room || calm()) return
  const open = Math.max(0, opens - now)
  const last = open + (w ? (w.cells.length - 1) * beat(w) : 0)
  room.style.setProperty('--open', `${open}ms`)
  // Nothing shows between the falling letters.
  if (open) for (const el of room.children) el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: Math.min(open, OPEN_MS - 200) })
  if (w) w.cells.forEach((_, i) => setTimeout(() => sound.clack(6), open + i * beat(w)))
  stamp($('winner'), last + 120)
  stamp($('how'), last + 330)
  setTimeout(sound.stamp, last + 290)
  if (w?.pattern === 'line') beam(room, last)
  hop(room, last + 900)
  const ends = { row: [[0, 0.5], [1, 0.5]], column: [[0.72, 0], [0.72, 1]], diagonal: w?.cells[0] ? [[1, 0], [0, 1]] : [[0, 0], [1, 1]] }[way]
  burst(room, { ends, way, delay: last + 150, count: ends ? 120 : 170 })
  drizzle(room, last + 2500, 24)
}

// The winning line of every card on show runs on past it, right across the stage.
function beam(room, last) {
  const won = [...room.querySelectorAll('[data-won]')]
  for (let i = 0; i < won.length; i += 5) shoot(room, won.slice(i, i + 5), last)
}
function shoot(room, cells, last) {
  const at = room.getBoundingClientRect()
  const [a, b] = [cells[0], cells[4]].map((el) => el.getBoundingClientRect())
  const thick = a.width
  const angle = Math.atan2(b.top - a.top, b.left - a.left)
  const stripe = Object.assign(document.createElement('div'), { className: 'pointer-events-none absolute -z-20 border-y-2 border-ink bg-i' })
  stripe.setAttribute('aria-hidden', 'true')
  Object.assign(stripe.style, { width: '400vmax', height: `${thick}px`, left: `calc(${(a.left + b.right) / 2 - at.left}px - 200vmax)`, top: `${(a.top + b.bottom) / 2 - at.top - thick / 2}px` })
  room.prepend(stripe)
  stripe.animate([{ transform: `rotate(${angle}rad) scaleX(0)` }, { transform: `rotate(${angle}rad)` }], { delay: last + 160, duration: 420, easing: 'cubic-bezier(.6,0,.2,1)', fill: 'both' })
  setTimeout(() => cells.forEach((el, i) => el.animate([{}, { transform: 'scale(1.22)', zIndex: 10, offset: 0.4 }, {}], { delay: i * 70, duration: 380, easing: 'ease-out' })), last + 260)
}

const playOn = () => state?.paused && !tied() && !dueling() && t.playOn[state.pattern] && host('playOn')
const newRound = () => state?.called.length && (state.paused || confirm(t.sureNew)) && host('newRound')
const pickPattern = (pattern) => state && !state.called.length && !state.rolling && host('pattern', { pattern })
function toggleSound() {
  voice = !voice
  store.set('voice', voice ? 'on' : 'off')
  track.setSound(voice)
  render()
}
function toggleMusic() {
  if (!voice) return toggleSound()
  music = !music
  store.set('music', music ? 'on' : 'off')
  track.setMusic(music)
  render()
}
const fullScreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())
const help = () => ($('keys').open ? $('keys').close() : $('keys').showModal())

// PageDown is what slide clickers send, so one of those works as a remote lever.
const SHORTCUTS = [
  { show: [t.keySpace, '↓'], keys: [' ', 'arrowdown', 'pagedown'], label: t.keyDraw, run: pullLever },
  { show: ['R'], keys: ['r'], label: t.keyRepeat, run: () => !state.rolling && state.called.length && track.say(balls(state).at(-1) ?? state.called.at(-1), { cut: true }) },
  { show: ['C'], keys: ['c'], label: t.keyPlayOn, run: playOn },
  { show: ['N'], keys: ['n'], label: t.keyNew, run: newRound },
  { show: ['1', '2'], keys: ['1', '2'], label: t.keyPattern, run: (key) => pickPattern(['line', 'full'][key - 1]) },
  { show: ['S'], keys: ['s'], label: t.keySound, run: toggleSound },
  { show: ['M'], keys: ['m'], label: t.keyMusic, run: toggleMusic },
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
  if ([' ', 'arrowdown'].includes(key) && e.target.closest('button:not([data-do=draw], [data-do=untie]), input')) return
  e.preventDefault()
  shortcut.run(key)
})

document.addEventListener('click', (e) => {
  const button = e.target.closest('button')
  if (!button) return
  if (button.dataset.do === 'draw') pullLever()
  if (button.dataset.do === 'untie') untie()
  if (button.dataset.do === 'playOn') playOn()
  if (button.dataset.do === 'newRound') newRound()
  if (button.dataset.kick && confirm(t.sureKick(button.dataset.name))) host('kick', { player: button.dataset.kick })
  if (button.id === 'voice') toggleSound()
  if (button.id === 'music') toggleMusic()
  if (button.id === 'help') help()
})
document.addEventListener('change', (e) => e.target.name === 'pattern' && pickPattern(e.target.value))

// What is being played for, said and shown when that starts.
function announce() {
  const { pattern } = state
  shout({ title: t.goal[pattern], icon: goalIcon(pattern, 'size-[1em]', 'fill-b'), look: 'goal', size: 1, ms: 2500 })
  if (speaks()) track.say(`goal-${pattern}`)
}

// From the tie to its winner: tense music, one ball each, and a breath before the name.
function versus(before) {
  setTension(dueling())
  if (!before.duel) {
    track.setMood('tense', 2)
    track.sting('verge')
    if (speaks()) track.say('tie')
    shout({ ...(big.matches ? { title: t.duel, mark: t.highest } : { title: t.highest }), size: 1, ms: 2600 })
  }
  if (!verdict) return
  const { round } = state
  setTimeout(() => {
    if (!verdict || state.round !== round) return
    verdict = false
    setTension(false)
    quiet()
    render()
    celebrate()
  }, VERDICT_MS)
}

// Compares two moments of the same game and cheers for what changed.
function react(before, now, called) {
  const { players, pattern } = now
  const { paused } = state
  const playing = state.called.length > 0
  const close = playing && !paused && state.players.some((p) => p.left <= 1)
  setTension(close)
  if (paused) return quiet()
  const was = new Map(before.players.map((p) => [p.id, p]))
  const same = before.pattern === pattern && before.round === now.round

  const best = called ? Math.max(0, ...players.map((p) => p.streak)) : 0
  if (best > 1 && !isRare(best, players.filter((p) => !p.waiting).length)) cage.cheer(best)
  else if (best > 1) {
    const names = players.filter((p) => p.streak === best).map((p) => p.name)
    shout({
      title: list(names), mark: t.inARow(best), numbers: now.called.slice(-Math.min(best, 6)), look: best > 4 ? 'party' : 'streak', size: Math.min(4, best - 1), ms: 1900 + Math.min(best, 6) * 330,
      pop: () => sound.clack(6),
      begin() {
        cage.cheer(best)
        track.sting(`streak${Math.min(best, 5)}`)
        if (best > 2 && speaks()) track.say(`streak${Math.min(best, 6)}`)
      },
    })
  }

  const near = same ? players.filter((p) => p.left === 1 && was.get(p.id)?.left > 1) : []
  if (near.length) {
    const first = !before.players.some((p) => p.left <= 1)
    if (first) track.setMood('tense', 2)
    shout({
      title: list(near.map((p) => p.name)), mark: t.oneToGo, icon: near.length === 1 && near[0].near ? lineIcon(near[0].near, 'size-[1em]') : '',
      numbers: [...new Set(near.flatMap((p) => p.needs))].slice(0, 4), look: 'verge', size: 2, ms: 2900,
      begin() {
        if (!first) return
        track.sting('verge')
        if (speaks()) track.say('verge')
      },
    })
  }
  if (!near.length) track.setMood(close ? 'tense' : 'calm')
}

const onState = withReveal((n) => cage.eject(n), (next) => {
  const before = state
  const dropped = oneMore(before, next)
  const called = dropped && !next.duel
  const won = before && next.paused && !before.paused
  const joined = before?.paused && next.paused && next.round === before.round && currentWinners(next).length > currentWinners(before).length
  const begins = before && ((next.rolling && !next.called.length && !(before.announced && before.round === next.round)) || (before.paused && !next.paused && next.round === before.round && next.pattern !== before.pattern))
  next.announced = before?.round === next.round && !next.paused && (before.announced || begins)
  if (before?.duel?.turn >= 0 && next.duel?.turn === -1) verdict = true
  if (!next.duel) verdict = false
  state = next
  render()
  if (before && (before.round !== next.round || !next.paused)) clearCurtain()
  if (before && before.round !== next.round) quiet()
  if (won || (joined && !next.duel)) celebrate(joined)
  else if (!before) track.setMood(dueling() ? 'tense' : next.paused ? 'party' : 'calm')
  if (dropped && (next.duel || !next.paused)) flyIn()
  if (dropped && speaks()) track.say(balls(next).at(-1), { cut: true })
  if (begins) announce()
  // The number has the stage to itself first.
  if (next.duel) {
    if (before && (!before.duel || dropped)) versus(before)
  } else if (called) setTimeout(() => state.round === next.round && state.called.length === next.called.length && react(before, next, true), 1100)
  else if (before) react(before, next, false)
  if (dropped || (next.paused && !next.rolling)) mine = false
})

fetch(`/events?key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout?.(3000) })
  .then((res) => {
    res.body?.cancel()
    if (res.status === 403) return status(t.badKey)
    listen(`key=${encodeURIComponent(key)}`, onState, (ok) => status(ok ? '' : t.offline))
  })
  .catch(() => status(t.failed))
