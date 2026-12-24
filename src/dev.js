// Dev mode: the TV and two phones side by side, and a button for every situation in the game.
import { GROUPS, SCENES } from '../server/scenes.js'
import { $, COLORS, REVEAL_MS, esc, lang, langButton, post, version } from './shared.js'

const key = location.hash.slice(1)
const say = (pt, en) => (lang === 'pt' ? pt : en)
const label = (pair) => say(...pair)
const SCREENS = { tv: [1920, 1080, 'TV'], laptop: [1366, 768, 'Notebook'], phone: [390, 844, say('Celular', 'Phone')] }
const PHONE = [390, 780]
const PHONES = [['dev-1', 'Ana'], ['dev-2', 'Bia']]
const chip = 'border-2 border-ink px-2.5 py-1 text-left leading-tight font-bold hover:bg-ink hover:text-paper aria-pressed:bg-ink aria-pressed:text-paper'

$('app').innerHTML = `
  <main class="grid min-h-dvh lg:h-dvh lg:grid-rows-[minmax(0,1fr)_auto]">
    <div class="grid min-h-0 gap-4 bg-faint/25 p-4 lg:grid-cols-[minmax(0,1fr)_auto]">
      <div id="tvbox" class="relative min-h-[40vh] min-w-0"><iframe id="tv" title="TV" allow="fullscreen; autoplay" class="absolute origin-top-left border-0 bg-paper outline-2 outline-ink"></iframe></div>
      <div id="phones" class="flex min-h-0 gap-4 max-lg:h-[60vh]">
        ${PHONES.map(([id, name]) => `<div class="relative h-full"><iframe id="${id}" title="${name}" class="absolute origin-top-left border-0 bg-paper outline-2 outline-ink"></iframe></div>`).join('')}
      </div>
    </div>
    <div class="border-t-2 border-ink">
      <div class="flex flex-wrap items-center gap-x-5 gap-y-2 border-b-2 border-ink px-4 py-2">
        <h1 class="poster text-3xl">BINGO dev</h1>
        <button id="tour" class="${chip}"></button>
        <p id="now" role="status" class="min-w-0 flex-1 truncate font-bold"></p>
        <label class="flex items-center gap-2">${say('Quem sorteia usa', 'Caller uses')}
          <select id="screen" class="border-2 border-ink bg-paper px-2 py-1 font-bold">${Object.entries(SCREENS).map(([id, [, , name]]) => `<option value="${id}">${name}</option>`).join('')}</select>
        </label>
        ${langButton}<span class="text-faint">${version}</span>
      </div>
      <div class="grid gap-x-5 gap-y-3 px-4 pt-3 pb-4 sm:grid-cols-2 lg:grid-cols-7">
        ${Object.entries(GROUPS).map(([group, name], i) => `
          <section>
            <h2 class="mb-2 border-2 border-ink px-2.5 py-0.5 font-bold ${COLORS[i] ?? 'bg-paper'}">${label(name)}</h2>
            <div class="flex flex-wrap gap-1.5 text-sm">
              ${SCENES.filter((s) => s.group === group).map((s) => `<button data-scene="${s.id}" aria-pressed="false" class="${chip}">${esc(label(s.name))}</button>`).join('')}
            </div>
          </section>`).join('')}
      </div>
    </div>
  </main>`

// Every screen is shown at its real size and shrunk to fit, so it lays itself out as it would for real.
function fit() {
  const [w, h] = SCREENS[$('screen').value]
  const box = $('tvbox').getBoundingClientRect()
  const scale = Math.min(box.width / w, box.height / h)
  Object.assign($('tv').style, { width: `${w}px`, height: `${h}px`, transform: `scale(${scale})`, left: `${(box.width - w * scale) / 2}px`, top: `${(box.height - h * scale) / 2}px` })
  const tall = $('phones').clientHeight / PHONE[1]
  for (const [id] of PHONES) {
    Object.assign($(id).style, { width: `${PHONE[0]}px`, height: `${PHONE[1]}px`, transform: `scale(${tall})` })
    $(id).parentElement.style.width = `${PHONE[0] * tall}px`
  }
}
new ResizeObserver(fit).observe($('tvbox'))
new ResizeObserver(fit).observe($('phones'))
$('screen').onchange = fit

// The number in the address makes the frame load again even when only the key differs.
const openTV = (withKey) => new Promise((done) => {
  $('tv').onload = done
  $('tv').src = `/host?${Date.now()}#${withKey}`
})
const openPhone = (id) => ($(id).src = `/?as=${id}`)

let run = 0 // goes up with every click, so an older sequence knows to stop
let tvBroken = true
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const phone = () => $('dev-1').contentDocument

const STEPS = {
  async pull({ rollMs }) {
    const { ok } = await post('draw', { key, count: (await look()).called.length })
    if (ok) await wait(rollMs + REVEAL_MS + 1500)
  },
  async claim({ claims, late }) {
    for (const id of claims.filter((id) => id !== late)) {
      await post('claim', { id })
      await wait(500)
    }
    await wait(3500)
  },
  untie: () => post('untie', { key }).then(() => wait(3600)),
  // Ana and Bia tap their own phones; the caller pulls for the others.
  async duel({ rollMs, late }) {
    const mine = run
    for (let turn = 0; mine === run; turn++) {
      const { duel } = await look()
      if (!duel || duel.turn < 0) break
      const button = PHONES.map(([id]) => $(id).contentDocument?.getElementById('mine')).find(Boolean)
      if (button) button.click()
      else await post('draw', { key, count: duel.turn })
      if (late && turn === 0) {
        await wait(700)
        $(late).contentDocument.getElementById('metoo')?.click()
      }
      await wait(rollMs + REVEAL_MS + 1200)
    }
    await wait(5000)
  },
  playOn: () => post('playOn', { key }).then(() => wait(3000)),
  newRound: () => post('newRound', { key }).then(() => wait(2000)),
  kick: () => post('kick', { key, player: 'dev-2' }),
  join: () => post('join', { name: 'Caio' }),
  cut: () => post('dev', { key, cut: true }).then(() => wait(7000)),
  async badLink() {
    tvBroken = true
    await openTV('errado')
  },
  async tap({ next }) {
    const cell = [...phone().querySelectorAll('[data-cell]')].find((el) => el.textContent.trim() === String(next))
    cell?.click()
    await wait(1800)
  },
  async wrongTap() {
    const called = new Set((await look()).called)
    ;[...phone().querySelectorAll('[data-cell]')].find((el) => el.getAttribute('aria-pressed') === 'false' && !called.has(Number(el.textContent)))?.click()
  },
  bingo: () => phone().getElementById('bingo').click(),
}

// Read from the phone's own live connection, the same way the game does it.
function look() {
  return new Promise((done) => {
    const source = new EventSource('/events?id=dev-1')
    source.onmessage = (e) => {
      source.close()
      done(JSON.parse(e.data))
    }
  })
}

async function play(scene) {
  const mine = ++run
  document.querySelectorAll('[data-scene]').forEach((b) => (b.ariaPressed = b.dataset.scene === scene.id))
  $('now').textContent = `${label(GROUPS[scene.group])}: ${label(scene.name)}`
  try {
    if (tvBroken) {
      await openTV(key)
      tvBroken = false
      wake()
    }
    const staged = await post('dev', { key, scene: scene.id })
    if (staged.error) throw new Error(staged.error)
    // A phone that was sent back to the first screen gets its seat again.
    for (const [id] of PHONES) if (!$(id).contentDocument?.getElementById('game')) openPhone(id)
    await wait(1000)
    for (const step of scene.steps ?? []) {
      if (mine !== run) return false
      await STEPS[step](staged)
    }
    await wait(2200 + (scene.hold ?? 0))
  } catch (err) {
    console.error(err)
    if (mine === run) $('now').textContent = say('Não deu certo. O servidor está rodando? Abra o link que ele mostrou.', 'That did not work. Is the server running? Open the link it printed.')
    return false
  }
  return mine === run
}

let touring = false
function showTour() {
  $('tour').textContent = touring ? say('Parar', 'Stop') : say('▶ Ver todas em sequência', '▶ Play them all')
  $('tour').ariaPressed = touring
}
async function tour() {
  touring = !touring
  showTour()
  if (!touring) return void run++
  for (const scene of SCENES) if (!(await play(scene))) break
  touring = false
  showTour()
}
showTour()

// Sound is allowed after a click here, but the TV has to hear about it.
const wake = () => $('tv').contentDocument?.dispatchEvent(new PointerEvent('pointerdown'))
document.addEventListener('pointerdown', wake)

document.addEventListener('click', (e) => {
  const button = e.target.closest('button')
  if (!button) return
  if (e.detail) button.blur() // so that Space goes back to being the lever
  if (button.id === 'tour') return tour()
  const scene = SCENES.find((s) => s.id === button.dataset.scene)
  if (!scene) return
  if (touring) {
    touring = false
    showTour()
  }
  play(scene)
})
// The caller's shortcuts work from here too.
document.addEventListener('keydown', (e) => {
  if (e.target.closest('button, select') || e.metaKey || e.ctrlKey || e.altKey) return
  if ([' ', 'ArrowDown', 'PageDown'].includes(e.key)) e.preventDefault()
  $('tv').contentDocument?.body.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, repeat: e.repeat, bubbles: true }))
})

play(SCENES.find((s) => s.id === 'lobby'))
