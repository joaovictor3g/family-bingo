// The sounds of the machine, made on the spot so there is no audio file to load.
let ctx, noise, hiss
let lastClack = 0

// Browsers only allow sound after a tap or key press, so call this from one.
export function unlock() {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') ctx.resume()
    if (noise) return
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.03, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.005))
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const long = hiss.getChannelData(0)
    for (let i = 0; i < long.length; i++) long[i] = Math.random() * 2 - 1
  } catch {}
}

const ready = () => noise && ctx.state === 'running'

function knock(frequency, volume, q = 5) {
  const hit = ctx.createBufferSource()
  const tone = ctx.createBiquadFilter()
  const level = ctx.createGain()
  hit.buffer = noise
  tone.type = 'bandpass'
  tone.Q.value = q
  tone.frequency.value = frequency
  level.gain.value = volume
  hit.connect(tone).connect(level).connect(ctx.destination)
  hit.start()
}

// A low note that drops, for things with weight.
function thump(from, to, volume, seconds) {
  const now = ctx.currentTime
  const note = ctx.createOscillator()
  const level = ctx.createGain()
  note.frequency.setValueAtTime(from, now)
  note.frequency.exponentialRampToValueAtTime(to, now + seconds)
  level.gain.setValueAtTime(volume, now)
  level.gain.exponentialRampToValueAtTime(0.001, now + seconds)
  note.connect(level).connect(ctx.destination)
  note.start()
  note.stop(now + seconds)
}

// Two balls meet.
export function clack(force) {
  if (!ready() || ctx.currentTime - lastClack < 0.022) return
  lastClack = ctx.currentTime
  knock(900 + Math.random() * 1500, Math.min(0.5, force * 0.08))
}

// The lever's ratchet, and its stop.
export const tick = () => ready() && knock(3200, 0.35, 9)
export function thunk() {
  if (!ready()) return
  thump(170, 60, 0.4, 0.13)
  knock(700, 0.7, 2)
}

// The ball runs down the rails, faster and faster.
export function roll(seconds) {
  if (!ready()) return
  const now = ctx.currentTime
  const run = ctx.createBufferSource()
  const tone = ctx.createBiquadFilter()
  const level = ctx.createGain()
  run.buffer = hiss
  tone.type = 'bandpass'
  tone.Q.value = 1.6
  tone.frequency.setValueAtTime(260, now)
  tone.frequency.linearRampToValueAtTime(620, now + seconds)
  level.gain.setValueAtTime(0.02, now)
  level.gain.linearRampToValueAtTime(0.16, now + seconds * 0.9)
  level.gain.linearRampToValueAtTime(0.0001, now + seconds + 0.12)
  run.connect(tone).connect(level).connect(ctx.destination)
  run.start()
  run.stop(now + seconds + 0.13)
}

// The number lands.
export function stamp() {
  if (!ready()) return
  thump(120, 42, 0.55, 0.24)
  knock(420, 0.5, 1.5)
}

// Somebody won. A music box, four notes up and a chord.
export function fanfare() {
  if (!ready()) return
  const notes = [[523, 0], [659, 0.13], [784, 0.26], [1047, 0.42], [784, 0.42], [1319, 0.42]]
  for (const [pitch, after] of notes) {
    const at = ctx.currentTime + after
    const note = ctx.createOscillator()
    const level = ctx.createGain()
    const long = after > 0.4 ? 1.1 : 0.35
    note.type = 'triangle'
    note.frequency.value = pitch
    level.gain.setValueAtTime(0.0001, at)
    level.gain.exponentialRampToValueAtTime(0.2, at + 0.012)
    level.gain.exponentialRampToValueAtTime(0.0001, at + long)
    note.connect(level).connect(ctx.destination)
    note.start(at)
    note.stop(at + long)
  }
}
