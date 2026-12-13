// Writes sounds/song.wav, the game's backing track, and the sounds of its punches and its ball, from hooks/song.ts.
// Run with `node scripts/song.mjs` (Node 23.6 or later, and ffmpeg, which makes the song a quarter of its size).
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BEAT, END, HITS, PARTS } from '../hooks/song.ts'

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
/** C major pentatonic, as sounds/notes, an octave up. */
const SCALE = [72, 74, 76, 79, 81, 84, 86, 88]
const bird = (o, at, pitch) => add(o, at, 0.22, 0.2, 9, t => midi(SCALE[pitch]) * (1 + 0.02 * Math.sin(TAU * 18 * t)), p => Math.sin(p) + Math.sin(2 * p) / 4)

/** C, G, A minor, F: a bar of four beats each. */
const BARS = [[36, [60, 64, 67]], [43, [59, 62, 67]], [45, [60, 64, 69]], [41, [60, 65, 69]]]

const song = new Float32Array(Math.round((END / 1000) * RATE))
for (let beat = 0; beat < 4; beat++) stick(song, beat * BEAT)
for (const { scene, at, until } of PARTS) {
  crash(song, at)
  for (let beat = 0; at + beat * BEAT < until; beat++) {
    const t = at + beat * BEAT
    const half = t + BEAT / 2
    const [root, notes] = BARS[Math.floor(beat / 4) % 4]
    const bar = beat % 4
    if (scene === 'guitar') {
      if (bar % 2) snare(song, t); else kick(song, t)
      hat(song, t); hat(song, half)
      bass(song, t, root, 420)
      chord(song, half, notes, 200)
    } else if (scene === 'punch') {
      // Four on the floor, with a bass that walks.
      kick(song, t); hat(song, half, 0.1)
      if (bar % 2) snare(song, t)
      bass(song, t, root, 200); bass(song, half, root + (bar === 3 ? 7 : 12), 200)
      if (bar === 0) chord(song, t, notes, 380, 0.07)
    } else if (scene === 'tennis') {
      // A bounce: the bass on the beat, the chord off it.
      if (bar % 2 === 0) kick(song, t, 0.4)
      bass(song, t, bar % 2 ? root + 7 : root, 220)
      chord(song, half, notes.map(n => n + 12), 130)
      hat(song, half)
    } else {
      // Little, so that the bird is heard; the snare leads into each answer.
      if (bar === 0) kick(song, t, 0.4)
      hat(song, t)
      if (bar === 0) { bass(song, t, root, 900); chord(song, t, notes, 900, 0.035) }
      if (beat % 8 === 3) { snare(song, t, 0.16); snare(song, half, 0.16) }
    }
  }
}
for (const { scene, cue, pitch } of HITS) {
  if (scene === 'punch') whoosh(song, cue)
  else if (scene === 'tennis') pock(song, cue, 0.3, 480)
  else if (scene === 'echo') bird(song, cue, pitch)
}
const last = PARTS.at(-1).until
kick(song, last); crash(song, last, 0.2); bass(song, last, 36, 1800); chord(song, last, [60, 64, 67, 72], 1800, 0.07)

const punch = new Float32Array(Math.round(0.2 * RATE))
add(punch, 0, 0.2, 0.7, 16, t => 70 + 170 * Math.exp(-t * 40), sine)
add(punch, 0, 0.07, 0.5, 45, none, hiss())
const ball = new Float32Array(Math.round(0.13 * RATE))
pock(ball, 0, 0.6, 760)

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
writeFileSync(join(SOUNDS, 'notes', 'punch.wav'), wav(punch))
writeFileSync(join(SOUNDS, 'notes', 'ball.wav'), wav(ball))
const plain = join(mkdtempSync(join(tmpdir(), 'song-')), 'song.wav')
writeFileSync(plain, wav(song))
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', plain, '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-c:a', 'adpcm_ms', join(SOUNDS, 'song.wav')])
console.log(`${HITS.length} clicks, ${END / 1000} s`)
