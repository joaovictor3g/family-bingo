// The things worth a cheer: streaks, one to go, and what is being played for.
import { $, esc, t } from './shared.js'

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

// `size`: 1 to 4. `mark` is the part that jumps.
export function shout({ title, mark = '', icon = '', size = 1, ms = 2000, begin }) {
  queue.push({ title, mark, icon, size, ms, begin })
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
  band.className = `pointer-events-none absolute -inset-x-[5%] top-[7%] z-10 flex -rotate-3 items-center justify-center gap-[0.45em] bg-ink px-[8%] text-paper lg:top-[5%] ${['', 'py-3 text-5xl lg:text-[9.5vh]', 'py-3 text-5xl lg:text-[11vh]', 'py-4 text-6xl lg:text-[13vh]', 'py-4 text-6xl lg:py-3 lg:text-[15.5vh]'][m.size]}`
  band.innerHTML = `${m.icon}<span class="poster min-w-0 truncate pt-[0.1em] pb-[0.04em]">${esc(m.title)}</span>${m.mark ? `<span class="poster mark shrink-0 origin-left pt-[0.1em] pb-[0.04em] text-i">${esc(m.mark)}</span>` : ''}`
  $('cageview').append(band)
  const { matches: calm } = still
  if (!calm) {
    const slope = 'rotate(-3deg)'
    band.animate([{ transform: `translateX(-112%) ${slope} skewX(-14deg)` }, { transform: `translateX(2%) ${slope} skewX(6deg)`, offset: 0.7 }, { transform: `${slope}` }], { duration: 380, easing: 'cubic-bezier(.2,.8,.3,1)' })
    const jump = 1.06 + m.size * 0.04
    band.querySelector('.mark')?.animate([{ transform: 'none' }, { transform: `scale(${jump}) rotate(-3deg)` }, { transform: 'none' }], { duration: 250, iterations: Math.floor((m.ms - 500) / 250), delay: 340, easing: 'ease-out' })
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
