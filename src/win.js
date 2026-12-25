// The moment somebody wins, on the TV and on the phones: five letters, a name, and paper everywhere.
import { $, COLORS, LETTERS, bean } from './shared.js'

const still = matchMedia('(prefers-reduced-motion: reduce)')

// The letters fall one by one, stand for a moment, and lift like a curtain.
const APART = 110
const FALL = 230
export const SLAM_MS = APART * 4 + FALL // the last one has landed
const LIFT_AT = SLAM_MS + 800
export const OPEN_MS = LIFT_AT + 260 // enough of the stage can be seen to go on

// Drops B I N G O over `room`. `landed` is called for each letter, 0 to 4.
export function curtain(room, landed) {
  if (still.matches) return 0
  room.querySelector('.curtain')?.remove()
  const cloth = Object.assign(document.createElement('div'), { className: 'curtain poster pointer-events-none absolute inset-0 z-40 grid grid-cols-5 overflow-hidden' })
  cloth.setAttribute('aria-hidden', 'true')
  const { width, height } = room.getBoundingClientRect()
  cloth.style.fontSize = `${Math.min(width * 0.36, height * 0.8)}px`
  cloth.innerHTML = LETTERS.map((l, i) => `<div class="grid place-items-center border-ink ${i ? 'border-l-2' : ''} ${COLORS[i]}"><span>${l}</span></div>`).join('')
  room.append(cloth)
  const moves = [...cloth.children].map((strip, i) => {
    strip.animate([{ transform: 'translateY(-101%)' }, { transform: 'none' }], { delay: i * APART, duration: FALL, easing: 'cubic-bezier(.6,0,1,.7)', fill: 'backwards' })
    strip.firstChild.animate([{ transform: 'scaleY(1.25)' }, { transform: 'scaleY(0.84) translateY(9%)', offset: 0.35 }, { transform: 'scaleY(1.05)', offset: 0.7 }, { transform: 'none' }], { delay: i * APART + FALL - 20, duration: 300, easing: 'ease-out', fill: 'backwards' })
    setTimeout(() => landed?.(i), i * APART + FALL)
    return strip.animate([{ transform: 'none' }, { transform: 'translateY(-101%)' }], { delay: LIFT_AT + i * 60, duration: 340, easing: 'cubic-bezier(.7,0,.8,.4)', fill: 'forwards' }).finished
  })
  room.animate([{}, { transform: 'translateY(10px)' }, { transform: 'translateY(-5px)' }, {}], { delay: SLAM_MS, duration: 220 })
  Promise.allSettled(moves).then(() => cloth.remove())
  return OPEN_MS
}

// A full card is worth more than a line, and gets all five colours.
export const backdrop = (pattern) => (pattern === 'full'
  ? `<div class="pointer-events-none absolute inset-0 -z-30 grid grid-cols-5" aria-hidden="true">${COLORS.map((c) => `<i class="${c}"></i>`).join('')}</div>` : '')

// A winning card. The beans of the win land one after another, `beat` apart, once the curtain is up (--open).
export const beat = (w) => (w.pattern === 'line' ? 150 : 26)
export const winningCells = (w) => w.card.map((n, i) => {
  const turn = w.cells.indexOf(i)
  const won = turn >= 0
  const bare = w.marks.includes(i) || won ? `${bean(i)}<span class="relative text-[0.76em] text-paper">${n || ''}</span>` : n
  const wait = `style="animation-delay:calc(var(--open, 0ms) + ${turn * beat(w)}ms)"`
  return `
    <div ${won ? `data-won="${turn}"` : ''} class="poster relative grid aspect-square place-items-center border-ink text-[14cqw] ${i % 5 ? 'border-l-2' : ''} ${i > 4 ? 'border-t-2' : ''} ${won && w.pattern !== 'full' ? 'bg-i' : 'bg-paper'}">
      ${won ? `<span class="animate-leave motion-reduce:hidden" ${wait}>${n || ''}</span><span class="absolute inset-0 grid animate-land place-items-center" ${wait}>${bare}</span>` : bare}
    </div>`
}).join('')

// They keep hopping for as long as the card is on show.
export function hop(room, delay) {
  if (still.matches) return
  for (const el of room.querySelectorAll('[data-won]')) {
    const turn = Number(el.dataset.won)
    const line = el.parentElement.querySelectorAll('[data-won]').length <= 5
    el.animate([{ transform: 'none', zIndex: 10 }, { transform: 'scale(1.2)', zIndex: 10, offset: 0.07 }, { transform: 'none', zIndex: 10, offset: 0.16 }, { transform: 'none' }], { delay: delay + (line ? turn * 80 : ((turn % 5) + Math.floor(turn / 5)) * 60), duration: 2600, iterations: Infinity, easing: 'ease-out' })
  }
}

// How big a name can be: broken into lines so that it fills `wide` by `high`, both CSS lengths.
// `shape` is roughly how many times wider than high that is.
const pen = document.createElement('canvas').getContext('2d')
const LEADING = 0.86
// How wide a text is in the poster type, in ems.
export function measure(text) {
  pen.font = `900 100px ${getComputedStyle(document.documentElement).getPropertyValue('--font-poster')}`
  return pen.measureText(text).width / 100
}
export function fill(text, wide, high, shape) {
  const words = text.split(' ')
  let best = null
  for (let count = 1; count <= Math.min(4, words.length); count++) {
    const lines = split(words, count)
    const width = Math.max(...lines.map(measure), 0.9)
    const size = Math.min(shape / width, 1 / (count * LEADING))
    if (!best || size > best.size * 1.05) best = { size, lines, width, count }
  }
  return { lines: best.lines, size: `min(calc(${wide} / ${(best.width * 1.03).toFixed(3)}), calc(${high} / ${(best.count * LEADING).toFixed(3)}))` }
}
// Words into `count` lines, as even as they come.
function split(words, count) {
  if (count === 1) return [words.join(' ')]
  let best = null
  for (let i = 1; i <= words.length - count + 1; i++) {
    const lines = [words.slice(0, i).join(' '), ...split(words.slice(i), count - 1)]
    const width = Math.max(...lines.map(measure))
    if (!best || width < best.width) best = { lines, width }
  }
  return best.lines
}

const chance = (spread) => (Math.random() - 0.5) * spread
function dots(room, count) {
  const paper = Object.assign(document.createElement('div'), { className: 'pointer-events-none absolute inset-0 -z-10 overflow-hidden' })
  paper.setAttribute('aria-hidden', 'true')
  room.prepend(paper)
  const colours = [...COLORS.filter((c) => !room.classList.contains(c)), 'bg-paper']
  return [paper, Array.from({ length: count }, (_, i) => {
    const size = 12 + Math.random() * 26
    const dot = Object.assign(document.createElement('i'), { className: `absolute top-0 left-0 rounded-full border-2 border-ink ${colours[i % colours.length]}` })
    Object.assign(dot.style, { width: `${size}px`, height: `${size}px` })
    paper.append(dot)
    return { dot, size, i }
  })]
}

// Paper dots in the five colours. For a line they are fired from both `ends` of it; a full card gets a downpour.
export function burst(room, { ends, way, delay = 0, count = 120 }) {
  if (still.matches) return
  const { width, height } = room.getBoundingClientRect()
  const [paper, all] = dots(room, count)
  const falls = all.map(({ dot, size, i }) => {
    const flips = 2 + Math.random() * 4
    if (ends) {
      const [ex, ey] = ends[i % 2]
      const x = ex * width - (ex ? 0 : size)
      const y = ey * height - (ey ? 0 : size)
      const mx = x + (width * (0.5 - ex) * 2) * Math.random() * 0.8 + chance(width * (way === 'column' ? 0.7 : 0.1))
      const my = y + height * (0.5 - ey) * 2 * Math.random() * 0.8 + chance(height * (way === 'row' ? 0.9 : 0.2))
      return dot.animate(
        [{ transform: `translate(${x}px, ${y}px)`, easing: 'cubic-bezier(.1,.7,.3,1)' }, { transform: `translate(${mx}px, ${my}px) rotateX(${flips / 2}turn)`, offset: 0.35, easing: 'cubic-bezier(.5,0,.9,.7)' }, { transform: `translate(${mx + chance(120)}px, ${height + 40}px) rotateX(${flips}turn)` }],
        { delay: delay + Math.random() * 260 + (i > count * 0.6 ? 650 : 0), duration: 2100 + Math.random() * 1000, fill: 'both' },
      ).finished
    }
    const x = Math.random() * width
    const drift = chance(160)
    return dot.animate(
      [{ transform: `translate(${x}px, ${-size - 10}px) rotateX(0)` }, { transform: `translate(${x + drift}px, ${height + 10}px) rotateX(${flips}turn) rotateZ(${drift}deg)` }],
      { delay: delay + Math.random() * 1700, duration: 1700 + Math.random() * 1500, easing: 'cubic-bezier(.3,.2,.7,.8)', fill: 'both' },
    ).finished
  })
  Promise.allSettled(falls).then(() => paper.remove())
}

// A few keep falling until the next number, so the party on screen lasts as long as the one in the music.
export function drizzle(room, delay, count) {
  if (still.matches) return
  const { width, height } = room.getBoundingClientRect()
  const [, all] = dots(room, count)
  for (const { dot, size } of all) {
    const x = Math.random() * width
    const duration = 5000 + Math.random() * 4000
    dot.animate(
      [{ transform: `translate(${x}px, ${-size - 10}px) rotateX(0)` }, { transform: `translate(${x + chance(200)}px, ${height + 10}px) rotateX(${3 + Math.random() * 3}turn)` }],
      { delay: delay + Math.random() * duration, duration, iterations: Infinity, fill: 'backwards' },
    )
  }
}

export const stamp = (el, delay) => !still.matches && el?.animate([{ transform: 'scale(1.6)', opacity: 0 }, { transform: 'scale(0.96)', opacity: 1, offset: 0.7 }, { transform: 'none' }], { delay, duration: 260, easing: 'ease-in', fill: 'backwards' })
export const calm = () => still.matches
export const clearCurtain = (room = $('stage')) => room?.querySelector('.curtain')?.remove()
