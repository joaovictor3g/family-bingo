// The music, which follows the game, and the voice that calls the numbers.
import calm from './audio/calm.mp3'
import tense from './audio/tense.mp3'
import party from './audio/party.mp3'
import streak2 from './audio/streak2.mp3'
import streak3 from './audio/streak3.mp3'
import streak4 from './audio/streak4.mp3'
import streak5 from './audio/streak5.mp3'
import verge from './audio/verge.mp3'
import bingo from './audio/bingo.mp3'
import voicePt from './audio/voice-pt.mp3'
import voiceEn from './audio/voice-en.mp3'
import marksPt from './audio/voice-pt.json'
import marksEn from './audio/voice-en.json'
import { lang } from './shared.js'
import { desk, whenUnlocked } from './sound.js'

const BAR = 2 // seconds, the same in every loop, so they can change over on a downbeat
const RUN_UP = 0.5 // of each file, before the loop begins
const LOOPS = { calm: [calm, 64], tense: [tense, 32], party: [party, 32] }
const STINGS = { streak2, streak3, streak4, streak5, verge, bingo }
const [voiceFile, marks] = lang === 'pt' ? [voicePt, marksPt] : [voiceEn, marksEn]

const kept = new Map()
const load = (url) => {
  if (!kept.has(url)) {
    const sound = fetch(url).then((res) => res.arrayBuffer()).then((data) => desk.ctx.decodeAudioData(data))
    sound.catch(() => kept.delete(url)) // try again next time
    kept.set(url, sound)
  }
  return kept.get(url)
}

let mood = null // what should be playing
let playing = null // what is: { name, source, gain }
let started = 0 // when the running beat began
let musicOn = false
let soundOn = true
let changes = 0

async function play(name, wait) {
  const mine = ++changes
  const { ctx } = desk
  const old = playing
  const fade = (track, at, seconds) => {
    track.gain.gain.cancelScheduledValues(at)
    track.gain.gain.setValueAtTime(track.gain.gain.value, at)
    track.gain.gain.linearRampToValueAtTime(0, at + seconds)
    track.source.stop(at + seconds + 0.05)
  }
  if (!name) {
    if (old) fade(old, ctx.currentTime, 0.4)
    playing = null
    return
  }
  // Another feeling on the way: let the current one go at once when there is a sting to bridge the gap.
  if (old && wait) fade(old, ctx.currentTime, 0.25)
  const [url, seconds] = LOOPS[name]
  const buffer = await load(url)
  if (mine !== changes) return
  const now = ctx.currentTime + 0.03
  let at = now + wait
  if (old && !wait) {
    at = started + Math.ceil((now - started) / BAR) * BAR
    fade(old, at, 0.15)
  }
  const source = new AudioBufferSourceNode(ctx, { buffer, loop: true, loopStart: RUN_UP, loopEnd: RUN_UP + seconds })
  const gain = new GainNode(ctx, { gain: 1 })
  source.connect(gain).connect(desk.music)
  source.start(at, RUN_UP)
  playing = { name, source, gain }
  started = at
}

// `wait` leaves room for a sting before the new loop starts.
export function setMood(name, wait = 0) {
  if (name === mood) return
  mood = name
  if (musicOn && soundOn) whenUnlocked(() => mood === name && play(name, wait).catch(() => {}))
}

const refresh = () => whenUnlocked(() => {
  const want = musicOn && soundOn ? mood : null
  if ((playing?.name ?? null) !== want) play(want, 0).catch(() => {})
})
export function setMusic(on) {
  musicOn = on
  refresh()
}
export function setSound(on) {
  soundOn = on
  if (!on) hush()
  refresh()
}

function duck(level, seconds) {
  const { ctx, music } = desk
  const now = ctx.currentTime
  music.gain.cancelScheduledValues(now)
  music.gain.setTargetAtTime(0.55 * level, now, 0.04)
  music.gain.setTargetAtTime(0.55, now + seconds, 0.25)
}

export function sting(name) {
  if (!soundOn || !musicOn) return
  whenUnlocked(async () => {
    const buffer = await load(STINGS[name])
    const source = new AudioBufferSourceNode(desk.ctx, { buffer })
    source.connect(desk.music)
    source.start()
  })
}

let speaking = null
let queue = Promise.resolve()
let turn = 0
export function hush() {
  turn++
  speaking?.stop()
  speaking = null
}
const speak = (name) => new Promise((done) => {
  if (!soundOn || !marks[name] || desk.ctx?.state !== 'running') return done()
  load(voiceFile).then((buffer) => {
    const [from, length] = marks[name]
    // A shade early and late: mp3 can shift things by a few hundredths.
    speaking = new AudioBufferSourceNode(desk.ctx, { buffer })
    speaking.connect(desk.voice)
    speaking.onended = done
    speaking.start(0, from - 0.03, length + 0.12)
    duck(0.28, length + 0.1)
  }).catch(done)
})
// Says a number or a line. A new number cuts in; everything else waits its turn.
export function say(name, { cut = false } = {}) {
  if (cut) {
    hush()
    queue = Promise.resolve()
  }
  const mine = turn
  queue = queue.then(() => mine === turn && speak(name))
}

// Everything is small, so fetch it as soon as sound is allowed and nothing arrives late.
export function prepare() {
  whenUnlocked(() => [voiceFile, tense, party, ...Object.values(STINGS)].forEach((url) => load(url).catch(() => {})))
}
