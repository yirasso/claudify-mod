import type { ClientModule } from 'claude-code'

// The mini game over the band: the mascot plays the guitar. Notes come along the strings towards it, and a click as one
// crosses the ring plays it. It draws in a layer over the chat that takes Boxes and Text alone, and no keys, so the pixel
// art is Boxes. Sizes below are in art pixels, about two on the screen: a character cell is 4 of them by 8.

const CELL = { x: 4, y: 8 }
/** The strip's height in rows. */
export const ROWS = 6
const GROUND = ROWS * CELL.y
const TICK = 20
/** How long the end stays before the mascot is back to waiting, in ms. */
const OVER_MS = 8000

const COLORS: Record<string, string> = {
  c: '#D97757', l: '#EC9C7F', s: '#B8593C', p: '#F4A79B', k: '#2A1C18', w: '#FFFFFF',
  r: '#E0544A', g: '#8f8d87', b: '#4a90e2', t: '#3F6DB5', n: '#8A5A33', y: '#F0B93A',
}
type Rect = { x: number; y: number; w: number; h: number; color: string }
type Sprite = { w: number; h: number; rects: Rect[] }

/** A drawing in letters (COLORS), as the fewest rectangles a simple sweep finds: each one is a Box in every frame. */
function sprite(lines: readonly string[]): Sprite {
  const w = Math.max(...lines.map(l => l.length))
  const left = lines.map(l => [...l.padEnd(w, '.')])
  const rects: Rect[] = []
  left.forEach((line, y) =>
    line.forEach((_, x) => {
      const letter = left[y]![x]!
      if (letter === '.') return
      let rw = 1
      while (left[y]![x + rw] === letter) rw++
      let rh = 1
      while (left[y + rh]?.slice(x, x + rw).every(c => c === letter)) rh++
      for (let i = 0; i < rh; i++) left[y + i]!.fill('.', x, x + rw)
      rects.push({ x, y, w: rw, h: rh, color: COLORS[letter]! })
    }),
  )
  return { w, h: lines.length, rects }
}

const TOP = ['....cccccccccccccc....', '..cclllllllccccccccc..', '.cclllccccccccccccccs.']
const EYES = ['ccllccccckkccccckkcccs', 'cclccccckwwkccckwwkccs', 'cccccccckwwkccckwwkccs', 'cccccccckkkkccckkkkccs', 'ccccccccckkccccckkcccs']
const SHUT = ['ccllcccccccccccccccccs', 'cclccccccccccccccccccs', 'cccccccckcckccckcckccs', 'ccccccccckkccccckkcccs', 'cccccccccccccccccccccs']
const HAPPY = ['ccllcccccccccccccccccs', 'cclcccccckkccccckkcccs', 'cccccccckcckccckcckccs', 'cccccccccccccccccccccs', 'cccccccccccccccccccccs']
const HURT = ['ccllccckcckccckcckcccs', 'cclccccckkccccckkccccs', 'ccccccckcckccckcckcccs', 'cccccccccccccccccccccs', 'cccccccccccccccccccccs']
const FACE = [
  'cccccpppcccckcckcpppcs', 'cccccpppccccckkccpppcs', 'cccccccccccccccccccccs',
  '.ccccccccccccccccccss.', '.ssssssssssssssssssss.', '...ssssssssssssssss...',
]
const LEGS = ['...ccc..ccc.ccc..ccc..', '...ccc..ccc.ccc..ccc..', '...ccc..ccc.ccc..ccc..', '...sss..sss.sss..sss..']
const mascot = (eyes: readonly string[]): Sprite => sprite([...TOP, ...eyes, ...FACE, ...LEGS])
const IDLE = mascot(EYES)
const BLINK = mascot(SHUT)
const PLAYING = mascot(HAPPY)
const DOWN = mascot(HURT)
/** Held across the mascot, from this far into it. */
const GUITAR = sprite([
  '.......................yy.', '......................yyyy', '....................nnyy..', '..................nnn.....', '..bbbb..bbb.....nnn.......', '.bbbbbbbbbbb..nnn.........',
  '.bbwbbkkbbbbnnn...........', '.bbwbbkkbbbnn.............', '.bbwbbbbbbbt..............', '.bbbbbbbbbbt..............', '..ttt..tttt...............',
])
const GUITAR_AT = { x: 2, y: 7 }
const CLAW = sprite(['lll', 'lls', 'ss.'])

/** A note, its head's middle at 3 by 7, in each string's color. */
const HEAD = { x: 3, y: 7 }
const NOTES = ['#E0544A', '#E8804A', '#F0B93A', '#8DBB4E', '#4fae5b', '#3FA9A5', '#4a90e2', '#9B72D0'].map(color => {
  COLORS.x = color
  return sprite(['.....xx.', '.....xxx', '.....x.x', '.....x..', '.....x..', '.xxxxx..', 'xwwxxx..', 'xxxxxx..', '.xxxx...'])
})
const HEART = sprite(['rr.rr', 'rrrrr', '.rrr.', '..r..'])
const SPEAKER = ['...g', '..gg', 'gggg', 'gggg', 'gggg', '..gg', '...g']
const join = (right: readonly string[]): Sprite => sprite(SPEAKER.map((line, y) => line + right[y]))
const LOUD = join(['...g.', '.g..g', '..g.g', '..g.g', '..g.g', '.g..g', '...g.'])
const MUTED = join(['.....', '.r..r', '..rr.', '..rr.', '..rr.', '.r..r', '.....'])

/** The tune, over and over: which of the eight notes (C major pentatonic, sounds/notes), and how many beats it lasts. */
const TUNE: readonly (readonly [number, number])[] = [
  [2, 1], [3, 1], [4, 1], [3, 1], [2, 1], [1, 1], [0, 2],
  [1, 1], [2, 1], [3, 0.5], [2, 0.5], [1, 1], [2, 2],
  [4, 1], [5, 1], [6, 0.5], [5, 0.5], [4, 1], [5, 1], [4, 0.5], [3, 0.5], [2, 2],
  [7, 1], [6, 0.5], [5, 0.5], [4, 1], [3, 1], [2, 0.5], [3, 0.5], [1, 1], [0, 2],
]
/** A beat in ms: it speeds up over the first minutes. */
const beat = (played: number): number => Math.max(460, 680 - played * 1.5)

/** How far from its time a click still plays a note, in ms. */
const PERFECT = 65
const GOOD = 140
const LIVES = 5

type Note = { pitch: number; at: number }
export type Game = {
  phase: 'idle' | 'run' | 'over'
  /** ms since the phase began. */
  t: number
  blink: boolean
  notes: Note[]
  /** How many notes have come out, and when the next one is due at the ring. */
  out: number
  next: number
  score: number
  /** Notes played in a row: every 10 raise what each is worth, up to 4 times. */
  streak: number
  lives: number
  /** How many notes were played, and the last one. */
  hits: number
  pitch: number
  /** What the last click or missed note was worth, and when. */
  said: { text: 'Perfect' | 'Good' | 'Miss'; at: number } | null
}

export const START: Game = { phase: 'idle', t: 0, blink: false, notes: [], out: 0, next: 2200, score: 0, streak: 0, lives: LIVES, hits: 0, pitch: 0, said: null }
export const times = (streak: number): number => Math.min(4, 1 + Math.floor(streak / 10))

const MASCOT_X = 5
/** The ring's middle, and how fast the notes come, in art pixels per ms. */
const RING = 44
const SPEED = 0.13

/** The game `ms` later, on a strip `width` wide. */
export function step(g: Game, ms: number, width: number): Game {
  const t = g.t + ms
  const notes = [...g.notes]
  let { out, next } = g
  while (RING + (next - t) * SPEED < width + 8) {
    const [pitch, beats] = TUNE[out % TUNE.length]!
    notes.push({ pitch, at: next })
    next += beats * beat(out)
    out++
  }
  const left = notes.filter(n => n.at >= t - GOOD)
  const missed = notes.length - left.length
  if (!missed) return { ...g, t, notes, out, next }
  const lives = Math.max(0, g.lives - missed)
  return { ...g, phase: lives ? 'run' : 'over', t: lives ? t : 0, notes: left, out, next, lives, streak: 0, said: { text: 'Miss', at: t } }
}

/** What a click does: plays the first note near the ring, or starts. One with no note near loses the streak alone. */
export function click(g: Game): Game {
  if (g.phase === 'over' && g.t < 600) return g
  if (g.phase !== 'run') return { ...START, phase: 'run' }
  const note = g.notes.find(n => Math.abs(n.at - g.t) <= GOOD)
  if (!note) return { ...g, streak: 0 }
  const perfect = Math.abs(note.at - g.t) <= PERFECT
  const streak = g.streak + 1
  return {
    ...g, streak, score: g.score + (perfect ? 100 : 50) * times(streak), hits: g.hits + 1, pitch: note.pitch, notes: g.notes.filter(n => n !== note),
    // A life comes back every 20 in a row.
    lives: streak % 20 === 0 ? Math.min(LIVES, g.lives + 1) : g.lives,
    said: { text: perfect ? 'Perfect' : 'Good', at: g.t },
  }
}

/** What the game tells the plugin: a run began, a note to sound, a final score, or a click on the speaker. */
export type GameMessage = { start: true } | { note: number } | { score: number } | { mute: true }

/** Each instance's timer and its pace; the state itself is plain data. */
const timers = new WeakMap<object, { stop: () => void; ms: number }>()
const digits = (n: number): string => String(n).padStart(6, '0')

const Play: ClientModule<{ best: number; muted: boolean }, Game> = ({ best, muted }, surface) => {
  const { Box, Text } = surface.elements
  const g = surface.state ?? START

  let waited = 0
  const tick = (ms: number) => () => {
    const now = surface.state ?? START
    if (!surface.isWindowFocused) return
    if (now.phase === 'run') {
      const after = step(now, ms, surface.columns * CELL.x)
      if (after.phase === 'over') surface.post({ score: after.score })
      surface.setState(after)
    } else if (now.phase === 'over') surface.setState(now.t + ms > OVER_MS ? START : { ...now, t: now.t + ms })
    else {
      // Waiting: it blinks every 4 seconds or so, and nothing is drawn again in between.
      const blink = !surface.isMotionReduced && ++waited % 20 === 0
      if (blink !== now.blink) surface.setState({ ...now, blink })
    }
  }
  // A quick clock for the run, a slow one for the rest.
  const ms = g.phase === 'run' ? TICK : 200
  const timer = timers.get(surface)
  if (timer?.ms !== ms) {
    timer?.stop()
    timers.set(surface, { ms, stop: surface.every(ms, tick(ms)) })
  }
  surface.onPointer(e => {
    if (e.type !== 'down' || e.button !== 'left') return
    const now = surface.state ?? START
    if (now.phase !== 'idle' && e.y < 2 && e.x >= surface.columns - 4) return surface.post({ mute: true })
    const after = click(now)
    if (after.phase === 'run' && now.phase !== 'run') surface.post({ start: true })
    else if (after.hits > now.hits) surface.post({ note: after.pitch })
    surface.setState(after)
  })

  const draw = (s: Sprite, x: number, y: number, key: string) => (
    <Box key={key} position="absolute" left={x / CELL.x} top={y / CELL.y} width={s.w / CELL.x} height={s.h / CELL.y}>
      {s.rects.map(r => (
        <Box position="absolute" left={r.x / CELL.x} top={r.y / CELL.y} width={r.w / CELL.x} height={r.h / CELL.y} backgroundColor={r.color} />
      ))}
    </Box>
  )
  const block = (x: number, y: number, wide: number, high: number, color: string) => (
    <Box position="absolute" left={x / CELL.x} top={y / CELL.y} width={wide / CELL.x} height={high / CELL.y} backgroundColor={color} />
  )
  const running = g.phase === 'run'
  const said = g.said && (!running || g.t - g.said.at < 450) ? g.said.text : null
  const strummed = running && said !== null && said !== 'Miss' && g.t - g.said!.at < 160
  // It sways with the beat, and its claw goes down the strings and back with each note.
  const sway = running && !surface.isMotionReduced && g.t % 600 < 300 ? 1 : 0
  const top = GROUND - IDLE.h - sway
  const musician = (
    <Box key="mascot">
      {draw(g.phase === 'over' ? DOWN : strummed ? PLAYING : g.blink ? BLINK : IDLE, MASCOT_X, top, 'body')}
      {draw(GUITAR, MASCOT_X + GUITAR_AT.x, top + GUITAR_AT.y, 'guitar')}
      {draw(CLAW, MASCOT_X + GUITAR_AT.x + 5, top + GUITAR_AT.y + (strummed ? 8 : 4), 'claw')}
    </Box>
  )
  if (g.phase === 'idle') return <Box width="100%" height={ROWS}>{musician}</Box>

  const color = strummed ? (said === 'Perfect' ? COLORS.y! : COLORS.b!) : COLORS.g!
  return (
    <Box width="100%" height={ROWS} overflow="hidden" backgroundColor="clawd_background">
      {[0, 1, 2, 3, 4].map(i => (
        <Box position="absolute" left={(RING + 6) / CELL.x} right={0} top={(18 + i * 6) / CELL.y} height={0.5 / CELL.y} backgroundColor={COLORS.g} />
      ))}
      {block(RING - 6, 13, 1, 34, color)}
      {block(RING + 5, 13, 1, 34, color)}
      {block(RING - 5, 12, 10, 1, color)}
      {block(RING - 5, 47, 10, 1, color)}
      {running && g.notes.map(n => draw(NOTES[n.pitch]!, RING + (n.at - g.t) * SPEED - HEAD.x, 42 - n.pitch * 3 - HEAD.y, `note:${n.at}`))}
      {musician}
      {Array.from({ length: g.lives }, (_, i) => draw(HEART, 4 + i * 7, 2, `life:${i}`))}
      {running && said && (
        <Box position="absolute" top={1.6} left={1}>
          <Text bold={said === 'Perfect'} dimColor={said === 'Miss'}>{said}</Text>
        </Box>
      )}
      <Box position="absolute" top={0} right={5}>
        {running && g.streak > 1 && <Text>{`${g.streak} in a row${times(g.streak) > 1 ? `  x${times(g.streak)}` : ''}    `}</Text>}
        <Text dimColor>{`HI ${digits(Math.max(best, g.score))}  `}</Text>
        <Text>{digits(g.score)}</Text>
      </Box>
      {draw(muted ? MUTED : LOUD, surface.columns * CELL.x - 12, 1, 'speaker')}
      {g.phase === 'over' && (
        <Box position="absolute" top={3} left={12} right={0} justifyContent="center">
          <Box backgroundColor="clawd_background" paddingX={2}>
            <Text bold>The end</Text>
            <Text dimColor>{'  click to play again'}</Text>
          </Box>
        </Box>
      )}
    </Box>
  )
}

export default Play
