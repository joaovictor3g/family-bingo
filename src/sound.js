// The sounds of the machine, made on the spot, and the desk everything is mixed on.
let noise, hiss
let lastClack = 0

export const desk = { ctx: null, music: null, voice: null, effects: null }
const waiting = []
export const whenUnlocked = (run) => (desk.ctx?.state === 'running' ? run() : waiting.push(run))
export const locked = () => desk.ctx?.state !== 'running'

// Browsers only allow sound after a tap or key press, so call this from one.
export async function unlock() {
  try {
    if (!desk.ctx) build(new AudioContext())
    if (desk.ctx.state !== 'running') await desk.ctx.resume()
    if (desk.ctx.state === 'running') while (waiting.length) waiting.shift()()
  } catch {}
}

function build(ctx) {
  // One limiter at the very end, so voice, music and clatter together never crackle.
  const limit = new DynamicsCompressorNode(ctx, { threshold: -4, knee: 2, ratio: 16, attack: 0.002, release: 0.12 })
  limit.connect(ctx.destination)
  desk.ctx = ctx
  for (const [name, level] of [['music', 0.55], ['voice', 1.5], ['effects', 0.8]]) {
    desk[name] = new GainNode(ctx, { gain: level })
    desk[name].connect(limit)
  }
  noise = ctx.createBuffer(1, ctx.sampleRate * 0.03, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.005))
  hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const long = hiss.getChannelData(0)
  for (let i = 0; i < long.length; i++) long[i] = Math.random() * 2 - 1
}

const ready = () => desk.ctx?.state === 'running'

function knock(frequency, volume, q = 5) {
  const { ctx } = desk
  const hit = ctx.createBufferSource()
  const tone = ctx.createBiquadFilter()
  const level = ctx.createGain()
  hit.buffer = noise
  tone.type = 'bandpass'
  tone.Q.value = q
  tone.frequency.value = frequency
  level.gain.value = volume
  hit.connect(tone).connect(level).connect(desk.effects)
  hit.start()
}

// A low note that drops, for things with weight.
function thump(from, to, volume, seconds) {
  const { ctx } = desk
  const now = ctx.currentTime
  const note = ctx.createOscillator()
  const level = ctx.createGain()
  note.frequency.setValueAtTime(from, now)
  note.frequency.exponentialRampToValueAtTime(to, now + seconds)
  level.gain.setValueAtTime(volume, now)
  level.gain.exponentialRampToValueAtTime(0.001, now + seconds)
  note.connect(level).connect(desk.effects)
  note.start()
  note.stop(now + seconds)
}

// Two balls meet.
export function clack(force) {
  if (!ready() || desk.ctx.currentTime - lastClack < 0.022) return
  lastClack = desk.ctx.currentTime
  knock(900 + Math.random() * 1500, Math.min(0.5, force * 0.08))
}

// The lever's ratchet, and its stop.
export const tick = () => ready() && knock(3200, 0.35, 9)
export function thunk() {
  if (!ready()) return
  thump(170, 60, 0.4, 0.13)
  knock(700, 0.7, 2)
}

// The ball runs through the pipe, faster and faster.
export function roll(seconds) {
  if (!ready()) return
  const { ctx } = desk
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
  run.connect(tone).connect(level).connect(desk.effects)
  run.start()
  run.stop(now + seconds + 0.13)
}

// The number lands.
export function stamp() {
  if (!ready()) return
  thump(120, 42, 0.55, 0.24)
  knock(420, 0.5, 1.5)
}
