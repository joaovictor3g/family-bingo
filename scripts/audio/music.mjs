// Composes and renders the soundtrack. Three loops share one beat (120 bpm, so a bar is exactly 2 s), which lets the
// game swap them on a downbeat. The short stings are for streaks and wins.
// Usage: node music.mjs <GeneralUser-GS.sf2> <folder for wav files>
import { readFileSync, writeFileSync } from 'node:fs'
import { SoundBankLoader, SpessaSynthProcessor } from 'spessasynth_core'

const [bankFile, out] = process.argv.slice(2)
const file = readFileSync(bankFile)
const bank = SoundBankLoader.fromArrayBuffer(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength))
const RATE = 44100
const BEAT = 0.5
const BAR = 4

// Repeatable randomness: played by hand, but the same hand every time.
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const human = (v, by = 7) => Math.max(1, Math.min(127, Math.round(v + (rnd() - 0.5) * 2 * by)))

const NOTE = { C: 0, 'C#': 1, Db: 1, D: 2, Eb: 3, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, Ab: 8, A: 9, Bb: 10, B: 11 }
const n = (name) => NOTE[name.slice(0, -1)] + 12 * (Number(name.at(-1)) + 1)

function song() {
  const events = []
  const setup = []
  const play = (ch, at, note, length, vel, loose = 0.012) => {
    const t = Math.max(0, at * BEAT + (rnd() - 0.5) * loose)
    events.push({ t, on: true, ch, note, vel: human(vel) }, { t: t + Math.max(0.03, length * BEAT), on: false, ch, note })
  }
  const part = (ch, program, { volume = 100, pan = 64, reverb = 40, chorus = 0 }) => setup.push({ ch, program, volume, pan, reverb, chorus })
  const swell = (ch, at, length, from, to) => {
    for (let i = 0; i <= 24; i++) events.push({ t: (at + (length * i) / 24) * BEAT, ch, cc: 11, value: Math.round(from + ((to - from) * i) / 24) })
  }
  const line = (ch, bar, text, vel, up = 0) => {
    // "beat note length, ..."
    for (const bit of text.split(',')) {
      const [at, note, length] = bit.trim().split(/\s+/)
      if (note) play(ch, bar * BAR + Number(at), n(note) + up, Number(length) * 0.92, vel + (Number(at) % 1 ? 4 : 0))
    }
  }
  return { events, setup, play, part, swell, line }
}

async function render(name, { events, setup }, seconds, loop) {
  const synth = new SpessaSynthProcessor(RATE)
  synth.soundBankManager.addSoundBank(bank, 'main')
  await synth.ready
  for (const s of setup) {
    if (s.ch !== 9) synth.programChange(s.ch, s.program)
    for (const [cc, value] of [[7, s.volume], [10, s.pan], [91, s.reverb], [93, s.chorus]]) synth.controllerChange(s.ch, cc, value)
  }
  // A loop is played twice and the second time is kept, so the ring of its end is already in its beginning.
  const times = loop ? 3 : 1
  const list = Array.from({ length: times }, (_, k) => events.map((e) => ({ ...e, t: e.t + k * seconds }))).flat().sort((a, b) => a.t - b.t || (a.on === false ? -1 : 1))
  const total = Math.round((loop ? seconds * 2 + 1 : seconds) * RATE)
  const left = new Float32Array(total + 128)
  const right = new Float32Array(total + 128)
  let next = 0
  for (let at = 0; at < total; at += 128) {
    for (; next < list.length && list[next].t * RATE < at + 64; next++) {
      const e = list[next]
      if (e.cc) synth.controllerChange(e.ch, e.cc, e.value)
      else if (e.on) synth.noteOn(e.ch, e.note, e.vel)
      else synth.noteOff(e.ch, e.note)
    }
    synth.process(left, right, at, 128)
  }
  // Half a second either side of the loop: mp3 needs run-up, and the game loops inside it.
  const start = loop ? Math.round((seconds - 0.5) * RATE) : 0
  const count = loop ? Math.round((seconds + 1) * RATE) : total
  const head = Buffer.alloc(44)
  head.write('RIFF', 0); head.writeUInt32LE(36 + count * 8, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16)
  head.writeUInt16LE(3, 20); head.writeUInt16LE(2, 22); head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 8, 28)
  head.writeUInt16LE(8, 32); head.writeUInt16LE(32, 34); head.write('data', 36); head.writeUInt32LE(count * 8, 40)
  const data = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    data[i * 2] = left[start + i] ?? 0
    data[i * 2 + 1] = right[start + i] ?? 0
  }
  writeFileSync(`${out}/${name}.wav`, Buffer.concat([head, Buffer.from(data.buffer)]))
  console.log(name, seconds, 's', events.length, 'events')
}

// Chords as [bass, guitar notes].
const CHORD = {
  Cmaj7: ['C2', 'E3 B3 D4 G4'], C6: ['C2', 'E3 A3 D4 G4'], C7: ['C2', 'E3 Bb3 D4 G4'], Dm7: ['D2', 'F3 C4 E4 A4'], D7: ['D2', 'F#3 C4 E4 A4'],
  Em7: ['E2', 'G3 D4 F#4 B4'], E7: ['E2', 'G#3 D4 F4 B4'], Fmaj7: ['F2', 'A3 E4 G4 C5'], Fm6: ['F2', 'G#3 D4 G4 C5'], G7: ['G2', 'F3 B3 E4 A4'],
  A7: ['A2', 'G3 C#4 F4 Bb4'], A9: ['A2', 'G3 C#4 E4 B4'], Am7: ['A2', 'G3 C4 E4 B4'], Bm7b5: ['B2', 'A3 D4 F4 B4'],
}
const kit = { kick: 36, stick: 37, snare: 38, clap: 39, hat: 42, foot: 44, open: 46, crash: 49, ride: 51, tamb: 54, bell: 53, bongoH: 60, conga: 63, congaL: 64, agogoH: 67, agogoL: 68, cabasa: 69, whistle: 71, whistleL: 72, block: 76, blockL: 77, cuica: 78, cuicaO: 79, triangle: 80, triangleO: 81, shaker: 82, sleigh: 83, surdoMute: 86, surdo: 87 }

// 1. Through the whole game: an easy bossa with sleigh bells.
{
  const s = song()
  s.part(0, 24, { volume: 96, pan: 50, reverb: 45 }) // nylon guitar
  s.part(1, 32, { volume: 104, pan: 64, reverb: 12 }) // upright bass
  s.part(2, 12, { volume: 108, pan: 80, reverb: 60 }) // marimba
  s.part(3, 73, { volume: 78, pan: 72, reverb: 75 }) // flute
  s.part(4, 11, { volume: 80, pan: 38, reverb: 80 }) // vibraphone
  s.part(5, 49, { volume: 72, pan: 64, reverb: 90 }) // slow strings
  s.part(9, 0, { volume: 124, reverb: 30 })
  const bars = 'Cmaj7 C6 Dm7 G7 Em7 A7 Dm7 G7 Cmaj7 C7 Fmaj7 Fm6 Em7 A7 Dm7/G7 C6/G7 Fmaj7 Fm6 Em7 Am7 Dm7 G7 Cmaj7 C7 Fmaj7 Bm7b5/E7 Am7 D7 Dm7 G7 Cmaj7/A7 Dm7/G7'.split(' ')
  bars.forEach((names, bar) => {
    const [first, second = first] = names.split('/')
    const at = (beat) => CHORD[beat < 2 ? first : second]
    const base = bar * BAR
    for (const [beat, length] of bar % 2 ? [[0.5, 0.8], [1.5, 1], [3, 0.9]] : [[0, 1.2], [1.5, 1], [2.5, 0.5], [3.5, 0.9]]) {
      at(beat)[1].split(' ').forEach((x, i) => s.play(0, base + beat + i * 0.012, n(x), length, 58 + (beat === 0 ? 8 : 0)))
    }
    for (const [beat, fifth, length, vel] of [[0, 0, 1.4, 88], [1.5, 7, 0.45, 66], [2, second === first ? 7 : 0, 1.4, 84], [3.5, 0, 0.45, 66]]) {
      const root = n(at(beat)[0])
      s.play(1, base + beat, root + (fifth && root + fifth > 47 ? fifth - 12 : fifth), length, vel)
    }
    for (let i = 0; i < 8; i++) s.play(9, base + i / 2, kit.shaker, 0.2, i % 2 ? 62 : 44)
    for (let i = 0; i < 4; i++) s.play(9, base + i, kit.sleigh, 0.3, i % 2 ? 46 : 30)
    for (const beat of bar % 2 ? [1, 2.5] : [0, 1.5, 3]) s.play(9, base + beat, kit.stick, 0.2, 58)
    for (const beat of [0, 1.5, 2, 3.5]) s.play(9, base + beat, kit.kick, 0.2, beat % 1 ? 38 : 56)
    if (bar % 4 === 3) s.play(9, base + 3, kit.triangleO, 1, 48)
    if (bar >= 16) {
      const [, notes] = at(0)
      notes.split(' ').slice(1).forEach((x) => s.play(5, base, n(x) + 12, second === first ? 3.9 : 1.9, 58))
      if (second !== first) CHORD[second][1].split(' ').slice(1).forEach((x) => s.play(5, base + 2, n(x) + 12, 1.9, 58))
    }
  })
  const tune = [
    '.5 E5 .5, 1 G5 1, 2.5 A5 .5, 3 G5 1', '.5 E5 .5, 1 D5 .5, 1.5 E5 1.5', '.5 D5 .5, 1 F5 1, 2.5 G5 .5, 3 F5 1', '.5 D5 .5, 1 B4 .5, 1.5 D5 1.5',
    '.5 E5 .5, 1 G5 1, 2.5 A5 .5, 3 B5 1', '.5 A5 .5, 1 G5 .5, 1.5 C#5 1.5', '0 D5 .5, .5 E5 .5, 1 F5 1, 2.5 A5 .5, 3 G5 .5, 3.5 F5 .5', '0 E5 .5, .5 D5 1, 2 B4 1',
    '.5 E5 .5, 1 G5 1, 2.5 A5 .5, 3 G5 1', '.5 E5 .5, 1 D5 .5, 1.5 Bb4 1.5', '.5 A4 .5, 1 C5 1, 2.5 D5 .5, 3 E5 1', '.5 F5 .5, 1 D5 .5, 1.5 Ab4 1.5',
    '0 G4 .5, .5 B4 .5, 1 D5 1, 2.5 E5 .5, 3 D5 1', '.5 C#5 .5, 1 E5 .5, 1.5 G5 1.5', '0 F5 .5, .5 E5 .5, 1 D5 .5, 1.5 A4 .5, 2.5 B4 .5, 3 D5 1', '0 C5 2',
  ]
  tune.forEach((text, bar) => s.line(2, bar, text, 78))
  const air = ['0 A5 3, 3 G5 .5, 3.5 A5 .5', '0 Ab5 3, 3 G5 .5, 3.5 F5 .5', '0 G5 3, 3 E5 .5, 3.5 G5 .5', '0 E5 2.5, 3 C5 1', '0 D5 1.5, 1.5 F5 1.5, 3 A5 1', '0 B5 1.5, 1.5 A5 .5, 2 G5 1, 3 F5 1', '0 E5 3', '.5 G4 .5, 1 C5 .5, 1.5 E5 .5, 2 Bb5 1.5',
    '0 A5 3, 3 C6 1', '0 B5 1.5, 1.5 A5 .5, 2 G#5 2', '0 A5 2, 2.5 E5 .5, 3 C5 1', '0 F#5 3', '0 F5 1.5, 1.5 E5 .5, 2 D5 1, 3 A4 1', '0 B4 1, 1 D5 1, 2 F5 1, 3 A5 1', '0 G5 3', '']
  air.forEach((text, i) => s.line(3, 16 + i, text, 74))
  // The vibraphone answers in the gaps.
  for (const [bar, text] of [[1, '3 B5 .5, 3.5 D6 .5'], [3, '3 F5 .5, 3.5 A5 .5'], [7, '3 G5 .5, 3.5 B5 .5'], [9, '3 E5 .5, 3.5 G5 .5'], [15, '2 E5 .5, 2.5 G5 .5, 3 A5 .5, 3.5 B5 .5'], [22, '3 G5 .25, 3.25 B5 .25, 3.5 D6 .5'], [27, '3 A5 .5, 3.5 C6 .5'], [30, '2.5 A5 .5, 3 C#6 .5, 3.5 E6 .5'], [31, '0 F5 .5, .5 A5 .5, 1 C6 .5, 1.5 E6 .5, 2 D6 .5, 2.5 B5 .5, 3 G5 .5, 3.5 F5 .5']]) s.line(4, bar, text, 66)
  await render('calm', s, 32 * BAR * BEAT, true)
}

// 2. Somebody needs one more number: a minor key, a low pulse and drums that do not let go.
{
  const s = song()
  s.part(0, 33, { volume: 94, pan: 64, reverb: 8 }) // finger bass
  s.part(1, 48, { volume: 127, pan: 46, reverb: 55 }) // strings, short
  s.part(2, 44, { volume: 112, pan: 84, reverb: 70 }) // strings, tremolo
  s.part(3, 12, { volume: 127, pan: 92, reverb: 40 }) // marimba clockwork
  s.part(4, 61, { volume: 92, pan: 60, reverb: 55 }) // brass
  s.part(5, 47, { volume: 88, pan: 64, reverb: 50 }) // timpani
  s.part(6, 116, { volume: 104, pan: 64, reverb: 45 }) // big drum
  s.part(9, 0, { volume: 104, reverb: 25 })
  const chords = [['A1', 'A3 C4 E4'], ['A1', 'A3 C4 E4'], ['F1', 'A3 C4 F4'], ['F1', 'A3 C4 F4'], ['D2', 'A3 D4 F4'], ['D2', 'A3 D4 F4'], ['E1', 'G#3 B3 E4'], ['E1', 'G#3 B3 D4'],
    ['A1', 'C4 E4 A4'], ['G1', 'C4 E4 A4'], ['F#1', 'C4 E4 A4'], ['F1', 'C4 F4 A4'], ['D2', 'D4 F4 A4'], ['D#2', 'C4 F#4 A4'], ['E1', 'B3 E4 G#4'], ['E1', 'D4 E4 G#4']]
  chords.forEach(([root, notes], bar) => {
    const base = bar * BAR
    const heat = bar / 16
    const tones = notes.split(' ').map(n)
    for (let i = 0; i < 8; i++) s.play(0, base + i / 2, n(root) + 12 + (i === 3 || i === 6 ? 12 : 0), 0.36, i % 2 ? 78 : 98)
    ;[0, 1, 2, 1, 0, 1, 2, 1].forEach((k, i) => s.play(1, base + i / 2, tones[k] + 12, 0.26, (i % 4 === 0 ? 92 : 70) + heat * 14))
    for (let i = 0; i < 16; i++) s.play(3, base + i / 4, tones[[0, 2, 1, 2][i % 4]] + 24, 0.2, i % 4 ? 40 + heat * 14 : 62 + heat * 14)
    tones.forEach((x) => s.play(2, base, x + 12, 3.95, 74))
    for (let i = 0; i < 4; i++) s.play(9, base + i, kit.kick, 0.3, 100)
    for (const beat of [0, 1.5, 3]) s.play(6, base + beat, 45, 0.6, beat ? 82 : 104)
    for (let i = 0; i < 16; i++) s.play(9, base + i / 4, kit.shaker, 0.1, i % 4 === 2 ? 74 : 44)
    // tamborim, telecoteco
    for (const i of [0, 2, 4, 5, 7, 9, 11, 12, 14]) s.play(9, base + i / 4, i % 4 ? kit.block : kit.blockL, 0.1, 50 + heat * 18)
    if (bar >= 4) for (let i = 0; i < 16; i++) s.play(9, base + i / 4, kit.snare, 0.1, i % 8 === 4 ? 84 : 18 + heat * 26)
  })
  for (const bar of [0, 4, 8, 12]) s.swell(2, bar * BAR, 15.5, 62, 118)
  for (const bar of [0, 8]) (s.play(5, bar * BAR, 45, 1.5, 112), s.play(9, bar * BAR, kit.crash, 3, 84))
  for (const bar of [7, 15]) for (let i = 0; i < 16; i++) s.play(5, bar * BAR + i / 4, 40, 0.25, 44 + i * 4)
  for (const [bar, text] of [[3, '1.5 A4 .4, 2.5 C5 .4, 3 E5 .9'], [7, '1.5 E4 .4, 2.5 G#4 .4, 3 B4 .9'], [11, '1.5 C5 .4, 2.5 F5 .4, 3 A5 .9'], [14, '0 G#4 .4, 1.5 B4 .4, 3 D5 .9'], [15, '0 E5 .4, 1.5 F5 .4, 2 G#5 1.8']]) (s.line(4, bar, text, 96), s.line(4, bar, text, 88, -12))
  await render('tense', s, 16 * BAR * BEAT, true)
}

// 3. Bingo: the whole school of samba comes in.
{
  const s = song()
  s.part(0, 32, { volume: 92, pan: 64, reverb: 10 })
  s.part(1, 25, { volume: 112, pan: 36, reverb: 30 }) // steel strings, played like a cavaquinho
  s.part(2, 56, { volume: 100, pan: 72, reverb: 50 }) // trumpet
  s.part(3, 57, { volume: 96, pan: 52, reverb: 50 }) // trombone
  s.part(4, 61, { volume: 74, pan: 64, reverb: 55 }) // brass section
  s.part(9, 0, { volume: 104, reverb: 28 })
  const bars = 'C6 A9 Dm7 G7 C6 A9 Dm7 G7 Fmaj7 Fm6 C6 A9 D7 G7 C6 G7'.split(' ')
  bars.forEach((name, bar) => {
    const base = bar * BAR
    const [low, notes] = CHORD[name]
    const tones = notes.split(' ').map(n)
    for (const [beat, up, vel] of [[0, 0, 96], [0.75, 0, 72], [1, 7, 90], [2, 0, 96], [2.75, 0, 72], [3, 7, 90]]) s.play(0, base + beat, n(low) + up, 0.6, vel)
    for (const i of [0, 2, 3, 5, 7, 8, 10, 12, 13, 15]) tones.forEach((x) => s.play(1, base + i / 4, x + 12, 0.18, i % 4 ? 62 : 76))
    for (const beat of [1, 3]) s.play(9, base + beat, kit.surdo, 0.8, 118)
    for (const beat of [0, 2]) (s.play(9, base + beat, kit.surdoMute, 0.4, 88), s.play(9, base + beat, kit.kick, 0.3, 74))
    for (let i = 0; i < 16; i++) {
      s.play(9, base + i / 4, kit.snare, 0.1, [0, 3, 6, 10, 12].includes(i) ? 74 : 32)
      s.play(9, base + i / 4, kit.tamb, 0.1, i % 4 === 0 || i % 4 === 3 ? 72 : 46)
      s.play(9, base + i / 4, kit.shaker, 0.1, i % 2 ? 40 : 58)
    }
    for (const [i, bell] of [[0, 'H'], [2, 'H'], [4, 'L'], [7, 'H'], [9, 'H'], [11, 'L'], [12, 'L'], [14, 'H']]) s.play(9, base + i / 4, kit[`agogo${bell}`], 0.2, 66)
    for (const i of [0, 2, 4, 5, 7, 9, 11, 12, 14]) s.play(9, base + i / 4, kit.block, 0.1, 58)
    if (bar % 4 === 1) for (const [at, x] of [[2, kit.cuica], [2.5, kit.cuicaO], [3, kit.cuica], [3.25, kit.cuica], [3.5, kit.cuicaO]]) s.play(9, base + at, x, 0.3, 80)
    if (bar % 4 === 3) for (const at of [2, 2.25, 2.5, 3]) s.play(9, base + at, at === 3 ? kit.whistleL : kit.whistle, at === 3 ? 0.8 : 0.2, 60)
  })
  s.play(9, 0, kit.crash, 3, 104)
  s.play(9, 8 * BAR, kit.crash, 3, 96)
  const tune = ['0 G5 .5, .5 G5 .5, 1 E5 .5, 1.5 G5 1, 2.5 A5 .5, 3 G5 1', '.5 E5 .5, 1 G5 .5, 1.5 E5 .5, 2 C#5 1.5', '0 F5 .5, .5 F5 .5, 1 D5 .5, 1.5 F5 1, 2.5 G5 .5, 3 F5 1', '.5 D5 .5, 1 F5 .5, 1.5 D5 .5, 2 B4 1.5',
    '0 G5 .5, .5 C6 .5, 1 B5 .5, 1.5 C6 1, 2.5 B5 .5, 3 A5 1', '.5 G5 .5, 1 A5 .5, 1.5 G5 .5, 2 E5 1.5', '0 F5 .5, .5 A5 .5, 1 G5 .5, 1.5 F5 1, 2.5 E5 .5, 3 D5 1', '0 G5 1, 1 F5 .5, 1.5 D5 .5, 2 B4 1',
    '0 A5 1.5, 1.5 A5 .5, 2 C6 1, 3 A5 1', '0 Ab5 1.5, 1.5 Ab5 .5, 2 C6 1, 3 Ab5 1', '0 G5 2, 2.5 E5 .5, 3 G5 1', '0 A5 .5, .5 G5 .5, 1 E5 .5, 1.5 C#5 1.5', '0 D5 .5, .5 F#5 .5, 1 A5 1, 2.5 C6 .5, 3 A5 1', '0 B5 .5, .5 A5 .5, 1 G5 1, 2.5 F5 .5, 3 D5 1', '0 C5 .5, .5 E5 .5, 1 G5 .5, 1.5 C6 2', '2 G5 .5, 2.5 A5 .5, 3 B5 1']
  tune.forEach((text, bar) => (s.line(2, bar, text, 92), s.line(3, bar, text, 78, -12)))
  bars.forEach((name, bar) => bar % 2 && CHORD[name][1].split(' ').slice(1).forEach((x) => (s.play(4, bar * BAR + 2.5, n(x), 0.3, 88), s.play(4, bar * BAR + 3.5, n(x), 0.4, 94))))
  await render('party', s, 16 * BAR * BEAT, true)
}

// Stings. Each streak climbs higher than the one before.
const rise = [['C5', 'E5'], ['C5', 'E5', 'G5'], ['C5', 'E5', 'G5', 'C6'], ['C5', 'E5', 'G5', 'C6', 'E6']]
for (const [i, notes] of rise.entries()) {
  const s = song()
  s.part(0, 11, { volume: 110, pan: 64, reverb: 60 })
  s.part(1, 61, { volume: 96, pan: 64, reverb: 55 })
  s.part(2, 9, { volume: 84, pan: 76, reverb: 70 }) // glockenspiel
  s.part(9, 0, { volume: 104, reverb: 40 })
  const gap = 0.24
  notes.forEach((x, k) => (s.play(0, k * gap, n(x), 0.8, 96, 0), s.play(2, k * gap, n(x) + 12, 0.8, 80, 0), s.play(9, k * gap, kit.agogoH, 0.2, 60 + k * 8, 0)))
  const end = (notes.length - 1) * gap
  if (i > 0) for (const x of ['C4', 'E4', 'G4', 'C5', ...(i > 1 ? ['E5', 'G5'] : [])]) s.play(1, end, n(x), i > 1 ? 1.6 : 0.9, 100, 0)
  if (i > 0) s.play(9, end, kit.crash, 2, 70 + i * 14, 0)
  if (i > 1) for (let k = 0; k < 10; k++) s.play(9, end + 0.1 + k * 0.125, kit.tamb, 0.1, 86 - k * 6, 0)
  if (i > 2) for (let k = 0; k < 6; k++) s.play(9, end + 0.25 * k, k % 2 ? kit.surdo : kit.surdoMute, 0.3, 112, 0)
  await render(`streak${i + 2}`, s, [1.6, 2.2, 2.8, 3.4][i], false)
}
{
  // One to go: a hit that hands over to the tense loop.
  const s = song()
  s.part(0, 61, { volume: 108, pan: 64, reverb: 60 })
  s.part(1, 47, { volume: 120, pan: 64, reverb: 55 })
  s.part(2, 44, { volume: 100, pan: 64, reverb: 80 })
  s.part(9, 0, { volume: 104, reverb: 45 })
  for (const x of ['A2', 'A3', 'C4', 'E4', 'A4']) s.play(0, 0, n(x), 1.3, 112, 0)
  for (const x of ['A4', 'C5', 'E5', 'G#5']) s.play(2, 0, n(x), 3.2, 92, 0)
  s.play(1, 0, 45, 1.5, 124, 0)
  s.play(9, 0, kit.crash, 3, 108, 0)
  for (let k = 0; k < 14; k++) s.play(1, 1.2 + k * 0.14, 40, 0.2, 50 + k * 4, 0)
  await render('verge', s, 2.8, false)
}
{
  // Bingo.
  const s = song()
  s.part(0, 61, { volume: 112, pan: 64, reverb: 55 })
  s.part(1, 56, { volume: 108, pan: 70, reverb: 50 })
  s.part(9, 0, { volume: 110, reverb: 40 })
  for (const [at, x, length] of [[0, 'G4', 0.2], [0.25, 'G4', 0.2], [0.5, 'G4', 0.2], [0.75, 'C5', 0.7], [1.5, 'G4', 0.4], [2, 'C5', 1.9]]) {
    const top = n(x)
    s.play(1, at, top + 12, length, 108, 0)
    for (const under of [0, -5, -8]) s.play(0, at, top + under, length, 100, 0)
    s.play(9, at, kit.snare, 0.2, 96, 0)
  }
  for (const x of ['C3', 'G3', 'E4', 'C5', 'E5']) s.play(0, 2, n(x), 2, 110, 0)
  s.play(9, 0.75, kit.crash, 1, 84, 0)
  s.play(9, 2, kit.crash, 3, 118, 0)
  for (let k = 0; k < 8; k++) s.play(9, 2 + k * 0.25, k % 2 ? kit.tamb : kit.surdo, 0.3, 100, 0)
  await render('bingo', s, 2.9, false)
}
