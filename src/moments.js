// The things worth a cheer: streaks, one to go, and what is being played for.
import { $, disc, esc, t } from './shared.js'
import { measure } from './win.js'

const still = matchMedia('(prefers-reduced-motion: reduce)')
const ACROSS = [10, 11, 12, 13, 14]
const DOWN = [2, 7, 12, 17, 22]
const ASLANT = [0, 6, 12, 18, 24]
const spot = (i) => `x="${1 + (i % 5) * 10}" y="${1 + Math.floor(i / 5) * 10}" width="10" height="10"`
const tiny = (size, inside) => `
  <svg viewBox="0 0 52 52" class="${size} shrink-0" aria-hidden="true">
    <rect x="1" y="1" width="50" height="50" class="fill-paper stroke-ink" stroke-width="2"/>${inside}
  </svg>`
const cells = (list, look) => list.map((i) => `<rect ${spot(i)} class="${look}"/>`).join('')

// What wins, on a tiny card. For a line it shows all three ways in turn.
export const goalIcon = (pattern, size = 'size-9', look = 'fill-ink') => tiny(size, pattern === 'full'
  ? cells([...Array(25).keys()], look)
  : [ACROSS, DOWN, ASLANT].map((line, k) => `<g class="animate-ways ${k ? 'opacity-0' : ''}" style="animation-delay:${k * 0.8}s">${cells(line, look)}</g>`).join(''))

// The line somebody is closest to: covered cells solid, the ones still open in outline, or blinking when it is the last.
export const lineIcon = (near, size = 'size-7') => {
  const open = near.filter(([, on]) => !on)
  return tiny(size, near.map(([i, on]) => `<rect ${spot(i)} class="${on ? 'fill-ink' : open.length === 1 ? 'animate-blink fill-b' : 'fill-ink/25'}"/>`).join(''))
}

export const stageLayers = `
  <div id="rays" class="pointer-events-none absolute inset-0 overflow-hidden opacity-0 transition-opacity duration-300 data-on:opacity-100" aria-hidden="true">
    <div class="absolute top-[45%] left-1/2 size-[260vmax] animate-turn rounded-full bg-[repeating-conic-gradient(rgb(255_255_255/0.3)_0_9deg,transparent_9deg_18deg)] lg:left-[26%]"></div>
  </div>`

let queue = []
let current = null
let raysStay = false
const rays = (on) => $('rays').toggleAttribute('data-on', on || raysStay)

// The rays keep turning for as long as somebody needs only one more.
export function setTension(on) {
  raysStay = on
  if (!current) rays(false)
}

// How rare a streak has to be to stop the room. A number is on a card about one time in three, so with ten people
// somebody has two in a row on most balls. The band is for what happens about once in four; the rest gets a badge.
export const isRare = (streak, players) => players * 0.32 ** streak < 0.35

// Every kind of news has a look of its own.
const LOOKS = {
  streak: ['bg-ink text-paper', 'text-i'],
  party: ['animate-parade bg-[linear-gradient(100deg,var(--color-b)_0_20%,var(--color-i)_0_40%,var(--color-n)_0_60%,var(--color-g)_0_80%,var(--color-o)_0)] bg-size-[50%_100%] border-y-6 border-ink', 'bg-ink text-i px-[0.16em]'],
  verge: ['bg-i border-y-6 border-ink', 'bg-ink text-i px-[0.16em]'],
  goal: ['bg-paper border-y-6 border-ink', ''],
}
const HIGH = ['', 9.5, 11, 13, 15.5] // of the screen, for each size

// `size`: 1 to 4. `mark` is the part that jumps. `numbers` are shown as balls, popping in one by one.
export function shout({ title, mark = '', icon = '', look = 'streak', numbers = [], size = 1, ms = 2000, begin, pop }) {
  queue.push({ title, mark, icon, look, numbers, size, ms, begin, pop })
  if (!current) next()
}

export function quiet() {
  queue = []
  current?.stop()
}

function next() {
  const m = queue.shift()
  if (!m) return rays(false)
  const band = document.createElement('div')
  const [skin, marker] = LOOKS[m.look]
  // Everything fits on one line, however long the name.
  const ems = measure(m.title) + (m.mark ? measure(m.mark) + 0.8 : 0) + (m.icon ? 1.45 : 0) + (m.numbers.length ? m.numbers.length * 0.88 + 0.55 : 0)
  band.className = `pointer-events-none absolute -inset-x-[5%] top-[7%] z-10 flex -rotate-3 items-center justify-center gap-[0.4em] px-[8%] py-[0.2em] text-(length:--small) whitespace-nowrap lg:top-[5%] lg:text-(length:--big) ${skin}`
  band.style.setProperty('--small', `min(3.75rem, ${(90 / ems).toFixed(2)}vw)`)
  band.style.setProperty('--big', `min(${HIGH[m.size]}vh, calc((100vw - var(--side)) * 0.92 / ${ems.toFixed(2)}))`)
  band.innerHTML = `${m.icon}<span class="poster pt-[0.1em] pb-[0.04em]">${esc(m.title)}</span>${m.numbers.length ? `<span class="flex gap-[0.06em] text-[0.9em]">${m.numbers.map((n) => disc(n, m.look === 'verge' ? 'ball outline-[0.07em] outline-paper' : 'ball')).join('')}</span>` : ''}${m.mark ? `<span class="poster mark origin-left pt-[0.1em] pb-[0.04em] ${marker}">${esc(m.mark)}</span>` : ''}`
  $('cageview').append(band)
  const { matches: calm } = still
  if (!calm) {
    const slope = 'rotate(-3deg)'
    band.animate([{ transform: `translateX(-112%) ${slope} skewX(-14deg)` }, { transform: `translateX(2%) ${slope} skewX(6deg)`, offset: 0.7 }, { transform: `${slope}` }], { duration: 380, easing: 'cubic-bezier(.2,.8,.3,1)' })
    const jump = 1.06 + m.size * 0.04
    const counted = 300 + m.numbers.length * 130
    band.querySelectorAll('.ball').forEach((ball, i) => {
      ball.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.35)', offset: 0.55 }, { transform: 'none' }], { duration: 260, delay: 300 + i * 130, easing: 'ease-out', fill: 'backwards' })
      setTimeout(() => m.pop?.(i), 420 + i * 130)
    })
    if (m.numbers.length) band.querySelector('.mark')?.animate([{ transform: 'scale(0)' }, { transform: 'none' }], { duration: 120, delay: counted, fill: 'backwards' })
    band.querySelector('.mark')?.animate([{ transform: 'none' }, { transform: `scale(${jump}) rotate(-3deg)` }, { transform: 'none' }], { duration: 250, iterations: Math.max(1, Math.floor((m.ms - counted - 200) / 250)), delay: counted + 60, easing: 'ease-out' })
    if (m.size > 1) rays(true)
    // The stage takes the blow of a big one.
    if (m.size > 2) $('cageview').animate([{}, { transform: `translate(-${m.size * 3}px, ${m.size * 2}px)` }, { transform: `translate(${m.size * 3}px, -${m.size}px)` }, { transform: `translate(-${m.size}px, ${m.size}px)` }, {}], { duration: 260, delay: 200 })
  }
  m.begin?.()
  let gone = false
  const leave = (fast) => {
    if (gone) return
    gone = true
    clearTimeout(timer)
    const end = () => band.remove()
    if (calm) end()
    else band.animate([{ transform: 'rotate(-3deg)' }, { transform: 'translateX(112%) rotate(-3deg) skewX(-14deg)' }], { duration: fast ? 160 : 260, easing: 'cubic-bezier(.6,0,.9,.4)', fill: 'forwards' }).onfinish = end
    current = null
    next()
  }
  const timer = setTimeout(leave, m.ms)
  current = { stop: () => leave(true) }
}

export const list = (names) => (names.length > 3 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.length > 1 ? names.slice(0, -1).join(', ') + t.and + names.at(-1) : names[0])
