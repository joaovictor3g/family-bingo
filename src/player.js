import NoSleep from 'nosleep.js'
import { $, COLORS, LETTERS, bean, bigLetters, column, esc, langButton, listen, post, REVEAL_MS, setHTML, store, t, winnersText, withReveal } from './shared.js'

const app = $('app')
let id = store.get('player')
let state = null
let stop = null

// Keep the phone awake while the card is open. Browsers only allow this after a tap.
const noSleep = new NoSleep()
document.addEventListener('click', () => Promise.resolve(noSleep.enable()).catch(() => {}), { once: true })

function showJoin() {
  app.innerHTML = `
    <main class="mx-auto max-w-lg pb-10">
      <h1 class="poster grid h-[34dvh] grid-cols-5 border-b-2 border-ink text-[min(35vw,30dvh,12rem)]" aria-label="Bingo">${bigLetters}</h1>
      <form id="form" class="px-5 pt-8" novalidate>
        <label for="name" class="text-xl font-bold">${t.yourName}</label>
        <input id="name" maxlength="18" autocomplete="given-name" autocapitalize="words" enterkeyhint="go"
          class="poster mt-1 h-20 w-full rounded-none border-b-4 border-ink text-6xl leading-none outline-none" />
        <p id="error" role="alert" class="min-h-9 pt-2 text-lg font-bold"></p>
        <button class="mt-2 w-full bg-ink py-5 text-2xl font-bold text-paper">${t.join}</button>
      </form>
      <p class="px-5 pt-4 text-lg">${langButton}</p>
    </main>`
  $('form').onsubmit = async (e) => {
    e.preventDefault()
    const name = $('name').value.trim()
    if (!name) return ($('error').textContent = t.noName)
    try {
      const res = await post('join', { name })
      if (res.error) return ($('error').textContent = { taken: t.taken, full: t.tooMany }[res.error] ?? t.noName)
      id = res.id
      store.set('player', id)
      start()
    } catch {
      $('error').textContent = t.failed
    }
  }
}

function showGame() {
  app.innerHTML = `
    <main id="game" class="mx-auto flex h-dvh min-h-[30rem] max-w-lg flex-col">
      <section id="calls" aria-live="polite" class="h-32 shrink-0 overflow-hidden"></section>
      <div class="poster grid shrink-0 grid-cols-5 border-y-2 border-ink text-center text-4xl" aria-hidden="true">
        ${LETTERS.map((l, i) => `<div class="pt-2 pb-1 ${COLORS[i]} ${i ? 'border-l-2' : ''}">${l}</div>`).join('')}
      </div>
      <div class="@container-size min-h-0 flex-1">
        <div id="card" class="grid h-full grid-cols-5 grid-rows-5"></div>
      </div>
      <button id="bingo" class="poster shrink-0 border-t-2 border-ink py-4 text-6xl">BINGO!</button>
      <div class="flex shrink-0 items-center justify-between gap-3 bg-ink px-4 pb-[max(0.25rem,env(safe-area-inset-bottom))] text-paper">
        <label class="flex items-center gap-2 py-2.5">
          <input id="auto" type="checkbox" class="size-5 accent-i" />${t.auto}
        </label>
        ${langButton}
      </div>
    </main>
    <p id="note" role="status" class="sr-only"></p>`

  $('card').onclick = (e) => {
    const cell = e.target.closest('[data-cell]')
    if (cell) tap(cell, Number(cell.dataset.cell))
  }
  $('auto').onchange = (e) => post('auto', { id, on: e.target.checked }).catch(() => note(t.failed))
  $('bingo').onclick = async () => {
    try {
      const res = await post('claim', { id })
      if (!res.ok) note(t.toGo(res.left))
    } catch {
      note(t.failed)
    }
  }
}

let noteTimer
let flash = ''
function note(message) {
  flash = message
  clearTimeout(noteTimer)
  noteTimer = setTimeout(() => { flash = ''; renderNote() }, 2500)
  renderNote()
}

let online = true
function renderNote() {
  if (!state || !$('calls')) return
  const { me, called, paused } = state
  const last = called.at(-1)
  const goal = `<p class="flex justify-between gap-3 px-4 pt-2 text-base font-bold"><span class="truncate">${esc(me.name)}</span><span class="shrink-0">${state.pattern === 'full' ? t.aimFull : t.aimLine}</span></p>`
  const say = (big, small = '', size = 'text-[2.6rem] leading-[0.9]') => `${goal}<div class="px-4 pt-3"><p class="poster ${size} text-balance">${esc(big)}</p><p class="pt-1 text-base leading-tight font-bold">${small}</p></div>`

  // One strip, one message: trouble first, then a reply to a tap, then the win, then the number.
  const message = !online ? t.offline : flash
  $('note').textContent = message
  let html
  if (message) html = say(message)
  else if (paused) html = me.won ? say(t.youWon, '', 'text-[5.4rem]') : say(winnersText(state), me.left === 0 ? t.tie : '')
  else if (state.rolling) html = say(t.rolling, '', 'text-[5.4rem]')
  else if (!last) html = say(t.wait)
  else html = `${goal}
    <div class="flex items-end justify-between px-4 pt-2">
      <p data-n="${last}" class="poster flex origin-left animate-stamp gap-[0.12em] text-[6.6rem]"><span>${LETTERS[column(last)]}</span><span>${last}</span></p>
      <p class="poster grid grid-cols-2 gap-x-4 gap-y-2 text-right text-3xl">${called.slice(-5, -1).reverse().map((n) => `<span>${LETTERS[column(n)]} ${n}</span>`).join('')}</p>
    </div>`
  $('calls').className = `h-32 shrink-0 overflow-hidden ${last ? COLORS[column(last)] : 'bg-i'}`
  setHTML($('calls'), html)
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

  if ($('card')._cards !== me.card.join()) {
    $('card')._cards = me.card.join()
    $('card').innerHTML = me.card.map((n, i) => `<button data-cell="${i}" class="poster relative grid place-items-center border-ink text-[min(19cqw,17cqh)] ${i % 5 ? 'border-l-2' : ''} ${i > 4 ? 'border-t-2' : ''}"></button>`).join('')
  }
  ;[...$('card').children].forEach((el, i) => {
    const marked = me.marks.includes(i)
    const n = me.card[i]
    el.setAttribute('aria-pressed', marked)
    el.setAttribute('aria-label', n ? `${LETTERS[i % 5]} ${n}` : 'Free')
    setHTML(el, marked
      ? `<span class="absolute inset-0 animate-stamp">${bean(i)}</span><span class="relative text-[0.64em] text-paper">${n || ''}</span>`
      : `<span>${n}</span>`)
  })

  const ready = me.left === 0 && !me.won
  $('game').dataset.won = me.won && state.paused
  $('bingo').dataset.ready = ready
  $('bingo').className = `poster shrink-0 border-t-2 border-ink py-4 text-6xl ${ready ? 'bg-b' : 'bg-paper'}`
  renderNote()
}

function start() {
  stop?.()
  state = null
  const untilTheBallIsOut = () => new Promise((done) => setTimeout(done, REVEAL_MS))
  stop = listen(`id=${encodeURIComponent(id)}`, withReveal(untilTheBallIsOut, (next) => {
    if (next.gone) {
      stop()
      store.set('player', null)
      return showJoin()
    }
    if (!state) showGame()
    if (state && next.round !== state.round) flash = ''
    state = next
    render()
  }), (ok) => {
    online = ok
    renderNote()
  })
}

id ? start() : showJoin()
