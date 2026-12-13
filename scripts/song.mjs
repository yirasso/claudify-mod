// Writes sounds/songs, the game's backing tracks, and the sounds of its clicks, from hooks/song.ts.
// Run with `node scripts/song.mjs` (Node 23.6 or later, and ffmpeg, which makes the songs a quarter of their size).
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SONGS } from '../hooks/song.ts'

const RATE = 22050
const SOUNDS = join(import.meta.dirname, '..', 'sounds')
const TAU = Math.PI * 2
const midi = n => 440 * 2 ** ((n - 69) / 12)
// The same noise at every run, so that the files only change with the song.
let seed = 1
const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1)

/** Adds a sound to `out` at `ms`: `wave(t, phase)` is its shape, `pitch(t)` its frequency, `fade` how fast it dies. */
function add(out, ms, seconds, gain, fade, pitch, wave) {
  const from = Math.round((ms / 1000) * RATE)
  let phase = 0
  for (let i = 0; i < seconds * RATE && from + i < out.length; i++) {
    const t = i / RATE
    phase += (TAU * pitch(t)) / RATE
    out[from + i] += gain * Math.min(1, t / 0.003, (seconds - t) / 0.01) * Math.exp(-t * fade) * wave(phase, t)
  }
}
const sine = p => Math.sin(p)
/** A soft square, for the bass and the chords. */
const reed = p => Math.sin(p) + Math.sin(3 * p) / 4 + Math.sin(5 * p) / 10
/** Noise with its low part taken out. */
const hiss = () => { let last = 0; return () => { const n = noise(), high = n - last; last = n; return high / 2 } }
const none = () => 0

const kick = (o, at, g = 0.5) => add(o, at, 0.2, g, 14, t => 48 + 110 * Math.exp(-t * 35), sine)
const snare = (o, at, g = 0.22) => { add(o, at, 0.16, g, 24, none, hiss()); add(o, at, 0.1, g * 0.7, 30, () => 190, sine) }
const hat = (o, at, g = 0.07) => add(o, at, 0.05, g, 70, none, hiss())
const crash = (o, at, g = 0.14) => add(o, at, 1.2, g, 4, none, hiss())
const stick = (o, at) => add(o, at, 0.06, 0.3, 60, () => 1500, sine)
const bass = (o, at, note, ms) => add(o, at, ms / 1000, 0.22, 4, () => midi(note), reed)
const chord = (o, at, notes, ms, g = 0.05) => notes.forEach(n => add(o, at, ms / 1000, g, 5, () => midi(n), reed))
const pock = (o, at, g, f = 620) => add(o, at, 0.12, g, 32, t => f + 300 * Math.exp(-t * 90), sine)
const whoosh = (o, at) => add(o, at, 0.22, 0.13, 8, t => 420 + 1900 * t, sine)
const clap = (o, at, g = 0.3) => [0, 11, 22].forEach(ms => add(o, at + ms, 0.12, g, ms < 22 ? 90 : 30, none, hiss()))
const pop = (o, at, g) => add(o, at, 0.09, g, 20, t => 300 + 6000 * t, sine)
const beep = (o, at, f) => add(o, at, 0.16, 0.16, 9, () => f, sine)
/** A slide whistle, up and down while the pancake is in the air. */
const slide = (o, at, ms) => add(o, at, ms / 1000, 0.07, 0, t => 500 + 2400 * (t / (ms / 1000)) * (1 - t / (ms / 1000)), sine)
/** C major pentatonic, as sounds/notes, an octave up. */
const SCALE = [72, 74, 76, 79, 81, 84, 86, 88]
const bird = (o, at, pitch) => add(o, at, 0.22, 0.2, 9, t => midi(SCALE[pitch]) * (1 + 0.02 * Math.sin(TAU * 18 * t)), p => Math.sin(p) + Math.sin(2 * p) / 4)

/** The band behind each game, and the games with a run of high notes over it. */
const STYLE = { guitar: 'pop', punch: 'march', tennis: 'bounce', echo: 'still', jump: 'bounce', bonk: 'march', photo: 'pop', clap: 'still', flip: 'bounce', rocket: 'still', pop: 'pop', catch: 'pop', stamp: 'march', fish: 'bounce', gulp: 'bounce' }
const RUNS = new Set(['photo', 'flip', 'rocket', 'catch', 'pop'])
/** C, G, A minor, F: a bar of four beats each. */
const BARS = [[36, [60, 64, 67]], [43, [59, 62, 67]], [45, [60, 64, 69]], [41, [60, 65, 69]]]

function track({ parts, hits, end }) {
  const song = new Float32Array(Math.round((end / 1000) * RATE))
  for (let beat = 0; beat < 4; beat++) stick(song, (beat * parts[0].at) / 4)
  for (const [n, { scene, at, until, beat: BEAT }] of parts.entries()) {
    crash(song, at)
    for (let beat = 0; at + beat * BEAT < until - 1; beat++) {
      const t = at + beat * BEAT
      const half = t + BEAT / 2
      const [root, notes] = BARS[(n * 2 + Math.floor(beat / 4)) % 4]
      const bar = beat % 4
      const style = STYLE[scene]
      if (RUNS.has(scene)) [t, half].forEach((when, i) => add(song, when, 0.2, 0.06, 12, () => midi(notes[(beat * 2 + i) % 3] + 24), sine))
      if (style === 'pop') {
        if (bar % 2) snare(song, t); else kick(song, t)
        hat(song, t); hat(song, half)
        bass(song, t, root, 420)
        chord(song, half, notes, 200)
      } else if (style === 'march') {
        // Four on the floor, with a bass that walks.
        kick(song, t); hat(song, half, 0.1)
        if (bar % 2) snare(song, t)
        bass(song, t, root, 200); bass(song, half, root + (bar === 3 ? 7 : 12), 200)
        if (bar === 0) chord(song, t, notes, 380, 0.07)
      } else if (style === 'bounce') {
        // A bounce: the bass on the beat, the chord off it.
        if (bar % 2 === 0) kick(song, t, 0.4)
        bass(song, t, bar % 2 ? root + 7 : root, 220)
        chord(song, half, notes.map(n => n + 12), 130)
        hat(song, half)
      } else {
        // Little, so that the cues are heard.
        if (bar === 0) kick(song, t, 0.4)
        hat(song, t)
        if (bar === 0) { bass(song, t, root, 900); chord(song, t, notes, 900, 0.035) }
        // The snare leads into each answer to the bird.
        if (scene === 'echo' && beat % 8 === 3) { snare(song, t, 0.16); snare(song, half, 0.16) }
      }
    }
  }
  for (const { scene, at, cue, pitch } of hits) {
    if (scene === 'punch') whoosh(song, cue)
    else if (scene === 'tennis') pock(song, cue, 0.3, 480)
    else if (scene === 'echo') bird(song, cue, pitch)
    else if (scene === 'jump') pock(song, cue, 0.25, 240)
    else if (scene === 'bonk') pop(song, cue, 0.22)
    else if (scene === 'photo') whoosh(song, (at + cue) / 2)
    else if (scene === 'clap') [0, 1, 2].forEach(i => clap(song, cue + (i * (at - cue)) / 3, 0.22))
    else if (scene === 'flip') slide(song, cue, at - cue)
    else if (scene === 'rocket') [0, 1, 2].forEach(i => beep(song, cue + (i * (at - cue)) / 3, 660))
    // The balloon's note goes up as it fills, the star's comes down as it falls.
    else if (scene === 'pop') add(song, cue, (at - cue) / 1000, 0.08, 0, t => 260 + (500 * t * 1000) / (at - cue), sine)
    else if (scene === 'catch') add(song, (at + cue) / 2, (at - cue) / 2000, 0.07, 0, t => 1900 - (1600 * t * 1000) / (at - cue), sine)
    else if (scene === 'stamp') pock(song, cue, 0.2, 360)
    else if (scene === 'fish') [0, 70].forEach((ms, i) => add(song, cue + ms, 0.07, 0.16, 20, t => 380 + i * 160 + 2500 * t, sine))
    else if (scene === 'gulp') add(song, (at + cue) / 2, (at - cue) / 2200, 0.06, 0, t => 210 + 14 * Math.sin(TAU * 11 * t), reed)
  }
  const last = parts.at(-1).until
  kick(song, last); crash(song, last, 0.2); bass(song, last, 36, 1800); chord(song, last, [60, 64, 67, 72], 1800, 0.07)
  return song
}

/** The clicks: what each game's sounds like, and how long it lasts. The guitar and the bird use the notes. */
const CLICKS = {
  punch: [0.2, o => { add(o, 0, 0.2, 0.7, 16, t => 70 + 170 * Math.exp(-t * 40), sine); add(o, 0, 0.07, 0.5, 45, none, hiss()) }],
  ball: [0.13, o => pock(o, 0, 0.6, 760)],
  jump: [0.22, o => add(o, 0, 0.22, 0.45, 9, t => 260 + 2200 * t, sine)],
  bonk: [0.2, o => { add(o, 0, 0.2, 0.6, 18, t => 190 + 240 * Math.exp(-t * 50), reed); add(o, 0, 0.03, 0.5, 80, none, hiss()) }],
  snap: [0.16, o => { add(o, 0, 0.05, 0.8, 70, none, hiss()); add(o, 80, 0.07, 0.6, 60, none, hiss()) }],
  clap: [0.18, o => clap(o, 0, 0.9)],
  flip: [0.14, o => { add(o, 0, 0.14, 0.4, 22, () => 980, sine); add(o, 0, 0.1, 0.4, 35, none, hiss()) }],
  pop: [0.12, o => { add(o, 0, 0.04, 0.9, 60, none, hiss()); add(o, 0, 0.12, 0.5, 30, t => 900 - 5000 * t, sine) }],
  catch: [0.4, o => [1047, 1568].forEach((f, i) => add(o, i * 50, 0.3, 0.35, 9, () => f, sine))],
  stamp: [0.16, o => { add(o, 0, 0.16, 0.8, 22, t => 90 + 120 * Math.exp(-t * 60), sine); add(o, 0, 0.04, 0.5, 70, none, hiss()) }],
  splash: [0.35, o => { add(o, 0, 0.35, 0.5, 10, none, hiss()); add(o, 0, 0.2, 0.4, 10, t => 300 + 2600 * t, sine) }],
  gulp: [0.2, o => add(o, 0, 0.2, 0.7, 9, t => 420 - 1500 * t + 5000 * t * t, sine)],
  launch: [0.9, o => { add(o, 0, 0.9, 0.7, 3, none, hiss()); add(o, 0, 0.9, 0.3, 3, t => 180 + 700 * t, sine) }],
}

function wav(samples) {
  const data = Buffer.alloc(44 + samples.length * 2)
  data.write('RIFF', 0); data.writeUInt32LE(data.length - 8, 4); data.write('WAVEfmt ', 8)
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22)
  data.writeUInt32LE(RATE, 24); data.writeUInt32LE(RATE * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34)
  data.write('data', 36); data.writeUInt32LE(samples.length * 2, 40)
  // tanh keeps the loudest moments from clipping.
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.tanh(s) * 32000), 44 + i * 2))
  return data
}
for (const [name, [seconds, make]] of Object.entries(CLICKS)) {
  const out = new Float32Array(Math.round(seconds * RATE))
  make(out)
  writeFileSync(join(SOUNDS, 'notes', `${name}.wav`), wav(out))
}
const folder = mkdtempSync(join(tmpdir(), 'songs-'))
mkdirSync(join(SOUNDS, 'songs'), { recursive: true })
SONGS.forEach((song, i) => {
  const plain = join(folder, `${i}.wav`)
  writeFileSync(plain, wav(track(song)))
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', plain, '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-c:a', 'adpcm_ms', join(SOUNDS, 'songs', `${i}.wav`)])
  console.log(`${i}: ${song.hits.length} clicks, ${song.end / 1000} s, ${song.parts.map(part => part.scene).join(' ')}`)
})
