import type { ClientModule } from 'claude-code'
import { BEAT, END, HITS, PARTS, type Hit, type Scene } from './song'

// The mini game over the band: one song (song.ts), and four small games that take turns along it, each played with a click
// on the beat. It draws in a layer over the chat that takes Boxes and Text alone, and no keys, so the pixel art is Boxes.
// Sizes below are in art pixels, about two on the screen: a character cell is 4 of them by 8.

const CELL = { x: 4, y: 8 }
/** The strip's height in rows. */
export const ROWS = 6
const GROUND = ROWS * CELL.y
const TICK = 20
/** How long the end stays before the mascot is back to waiting, in ms. */
const OVER_MS = 12_000
/** How long the game waits for the song before it starts without it. */
const WAIT_MS = 4000
/** From asking for a sound to hearing it, so that the drawing and the clicks go by what is heard. */
const LAG_MS = 40

const COLORS: Record<string, string> = {
  c: '#D97757', l: '#EC9C7F', s: '#B8593C', p: '#F4A79B', k: '#2A1C18', w: '#FFFFFF',
  r: '#E0544A', g: '#8f8d87', b: '#4a90e2', t: '#3F6DB5', n: '#8A5A33', y: '#F0B93A', u: '#8AB8F0', o: '#E8804A',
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
/** The other side of the net: the same mascot in blue. */
const RIVAL = sprite([...TOP, ...EYES, ...FACE, ...LEGS].map(l => l.replace(/c/g, 'b').replace(/l/g, 'u').replace(/s/g, 't')))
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
const POT = sprite(['.nnnnn.', '..ooo..', '.ooooo.', 'ooooooo', 'ooooooo', 'ooooooo', '.ooooo.', '..nnn..'])
const BALL = sprite(['.yy.', 'ywyy', 'yyyy', '.yy.'])
const RACKET = sprite(['.rrr.', 'rwwwr', 'rwwwr', 'rwwwr', '.rrr.', '..n..', '..n..', '..n..'])
const bird = (beak: readonly [string, string, string]): Sprite => sprite([
  '.....yyyy...', '....yyyyyy..', beak[0] + 'ykyyyy..', beak[1] + 'yyyyyy..', beak[2] + 'yyyyyyy.', '....yyooyyyy', '....yyyooyy.', '.....yyyyy..', '......n.n...', '......n.n...',
])
const QUIET = bird(['....', '..oo', '....'])
const SINGING = bird(['.oo.', '....', '.oo.'])
const SPEAKER = ['...g', '..gg', 'gggg', 'gggg', 'gggg', '..gg', '...g']
const join = (right: readonly string[]): Sprite => sprite(SPEAKER.map((line, y) => line + right[y]))
const LOUD = join(['...g.', '.g..g', '..g.g', '..g.g', '..g.g', '.g..g', '...g.'])
const MUTED = join(['.....', '.r..r', '..rr.', '..rr.', '..rr.', '.r..r', '.....'])

/** How far from its time a click still counts, in ms. */
const PERFECT = 65
const GOOD = 140

export type Mark = 'Perfect' | 'Good' | 'Miss'
export type Game = {
  /** `wait` is after the click that starts a game, until its song does. */
  phase: 'idle' | 'wait' | 'run' | 'over'
  /** When the phase began, by the clock; `t` is how long ago that was, in ms. */
  since: number
  t: number
  /** In `wait`, the song before this one: the new one has begun once `startedAt` is another. */
  before: number
  blink: boolean
  /** What became of each of the song's clicks (HITS) so far, in their order, and when the last one was settled. */
  marks: readonly Mark[]
  marked: number
  /** The last click, on time or not. */
  clicked: number
  score: number
  /** Clicks on time in a row: every 10 raise what each is worth, up to 4 times. */
  streak: number
}

export const START: Game = { phase: 'idle', since: 0, t: 0, before: 0, blink: false, marks: [], marked: -1e4, clicked: -1e4, score: 0, streak: 0 }
export const times = (streak: number): number => Math.min(4, 1 + Math.floor(streak / 10))

/** A run `t` ms into the song: the clicks left to pass are missed, and it ends with the song. */
export function step(g: Game, t: number): Game {
  const marks = [...g.marks]
  while (marks.length < HITS.length && HITS[marks.length]!.at < t - GOOD) marks.push('Miss')
  const after: Game = marks.length > g.marks.length ? { ...g, t, marks, marked: t, streak: 0 } : { ...g, t }
  return t < END ? after : { ...after, phase: 'over', since: g.since + t, t: 0 }
}

/** A click `t` ms into the song: it takes the one that is due. With none near, the streak alone is lost. */
export function click(before: Game, t: number): Game {
  const g = { ...step(before, t), clicked: t }
  const due = HITS[g.marks.length]
  const off = due ? Math.abs(due.at - t) : Infinity
  if (g.phase !== 'run' || off > GOOD) return { ...g, streak: 0 }
  const streak = g.streak + 1
  return { ...g, streak, score: g.score + (off <= PERFECT ? 100 : 50) * times(streak), marks: [...g.marks, off <= PERFECT ? 'Perfect' : 'Good'], marked: t }
}

/** The word at the end, by how much of the song was on time. */
export function verdict(marks: readonly Mark[]): string {
  const onTime = marks.filter(m => m !== 'Miss').length / HITS.length
  return onTime > 0.9 ? 'Superb!' : onTime > 0.6 ? 'Not bad!' : 'Try again'
}

/** What the game tells the plugin: start the song, stop it, sound a click, keep a final score, or a click on the speaker. */
export type GameMessage = { start: true } | { stop: true } | { sound: string } | { score: number } | { mute: true }

/** Each instance's timer and its pace; the state itself is plain data. */
const timers = new WeakMap<object, { stop: () => void; ms: number }>()
const starts = new WeakMap<object, number>()

const MASCOT_X = 5
/** The ring's middle, and how fast the notes come, in art pixels per ms. */
const RING = 44
const SPEED = 0.13
const digits = (n: number): string => String(n).padStart(6, '0')
const WORDS: Record<Scene, string> = { guitar: 'Play!', punch: 'Punch!', tennis: 'Return!', echo: 'Listen, then repeat!' }
const SOUND: Record<Scene, (hit: Hit) => string> = { guitar: hit => `${hit.pitch}`, punch: () => 'punch', tennis: () => 'ball', echo: hit => `${hit.pitch}` }

/** `startedAt` is when the last song asked for began, by the clock. */
const Play: ClientModule<{ best: number; muted: boolean; startedAt: number }, Game> = ({ best, muted, startedAt }, surface) => {
  const { Box, Text } = surface.elements
  const g = surface.state ?? START

  // The timer outlives this call, so it reads the song's start from the latest one.
  starts.set(surface, startedAt)
  let waited = 0
  const tick = () => {
    const was = surface.state ?? START
    const now = Date.now()
    const t = now - was.since
    if (was.phase === 'wait') {
      const began = starts.get(surface) ?? 0
      if (began !== was.before || t > WAIT_MS) surface.setState({ ...START, phase: 'run', since: (began !== was.before ? began : now) + LAG_MS })
    } else if (was.phase === 'run') {
      // The song does not wait, so a window left behind ends the game.
      if (!surface.isWindowFocused) return surface.post({ stop: true }), surface.setState(START)
      const after = step(was, t)
      if (after.phase === 'over') surface.post({ score: after.score })
      surface.setState(after)
    } else if (was.phase === 'over') {
      if (t > OVER_MS) surface.setState(START)
    } else if (surface.isWindowFocused) {
      // Waiting: it blinks every 4 seconds or so, and nothing is drawn again in between.
      const blink = !surface.isMotionReduced && ++waited % 20 === 0
      if (blink !== was.blink) surface.setState({ ...was, blink })
    }
  }
  // A quick clock for the run, a slow one for the rest.
  const ms = g.phase === 'run' || g.phase === 'wait' ? TICK : 200
  const timer = timers.get(surface)
  if (timer?.ms !== ms) {
    timer?.stop()
    timers.set(surface, { ms, stop: surface.every(ms, tick) })
  }
  surface.onPointer(e => {
    if (e.type !== 'down' || e.button !== 'left') return
    const was = surface.state ?? START
    const now = Date.now()
    if (was.phase !== 'idle' && e.y < 2 && e.x >= surface.columns - 4) return surface.post({ mute: true })
    if (was.phase === 'run') {
      const after = click(was, now - was.since)
      if (after.streak) surface.post({ sound: SOUND[HITS[after.marks.length - 1]!.scene](HITS[after.marks.length - 1]!) })
      surface.setState(after)
    } else if (was.phase === 'idle' || (was.phase === 'over' && now - was.since > 600)) {
      // At the end a click waits a moment, so that a late one does not start the next game.
      surface.post({ start: true })
      surface.setState({ ...START, phase: 'wait', since: now, before: starts.get(surface) ?? 0 })
    }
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
  const { t } = g
  const running = g.phase === 'run'
  const wide = surface.columns * CELL.x
  const middle = Math.round(wide / 2)
  const part = PARTS.findLast(p => p.at <= t) ?? PARTS[0]!
  const last = g.marks[g.marks.length - 1]
  const said = running && t - g.marked < 450 ? last : undefined
  const acted = running && t - g.clicked < 160
  const sways = running && !surface.isMotionReduced && t % BEAT < BEAT / 2 ? 1 : 0
  const top = GROUND - IDLE.h - sways
  const body = said === 'Miss' ? DOWN : said ? PLAYING : g.phase === 'over' ? (verdict(g.marks) === 'Try again' ? DOWN : PLAYING) : g.blink ? BLINK : IDLE
  /** The clicks of this part that the player has been told of, each with what became of it. */
  const told = HITS.map((hit, i) => ({ ...hit, i, mark: g.marks[i] })).filter(hit => hit.at >= part.at && hit.at <= part.until && hit.scene === part.scene && hit.cue <= t)

  const guitarist = (
    <Box key="mascot">
      {draw(body, MASCOT_X, top, 'body')}
      {draw(GUITAR, MASCOT_X + GUITAR_AT.x, top + GUITAR_AT.y, 'guitar')}
      {draw(CLAW, MASCOT_X + GUITAR_AT.x + 5, top + GUITAR_AT.y + (acted ? 8 : 4), 'claw')}
    </Box>
  )
  if (g.phase === 'idle') return <Box width="100%" height={ROWS}>{guitarist}</Box>

  // Each game, drawn from the song's time alone.
  const scenes: Record<Scene, () => ReturnType<typeof draw>> = {
    // Notes come along the strings, and a click as one crosses the ring plays it.
    guitar: () => {
      const color = acted && said && said !== 'Miss' ? (said === 'Perfect' ? COLORS.y! : COLORS.b!) : COLORS.g!
      return (
        <Box>
          {[0, 1, 2, 3, 4].map(i => (
            <Box position="absolute" left={(RING + 6) / CELL.x} right={0} top={(18 + i * 6) / CELL.y} height={0.5 / CELL.y} backgroundColor={COLORS.g} />
          ))}
          {block(RING - 6, 13, 1, 34, color)}
          {block(RING + 5, 13, 1, 34, color)}
          {block(RING - 5, 12, 10, 1, color)}
          {block(RING - 5, 47, 10, 1, color)}
          {HITS.map((hit, i) => {
            const x = RING + (hit.at - t) * SPEED
            return hit.at >= part.at && hit.at <= part.until && i >= g.marks.length && x < wide && draw(NOTES[hit.pitch]!, x - HEAD.x, 42 - hit.pitch * 3 - HEAD.y, `note:${i}`)
          })}
          {guitarist}
        </Box>
      )
    },
    // Pots are thrown at it, and a click as one arrives punches it away.
    punch: () => {
      const fist = middle + 12
      return (
        <Box>
          {block(middle - 90, GROUND - 1, 180, 1, COLORS.g!)}
          {told.map(({ i, at, cue, mark }) => {
            const u = (t - cue) / (at - cue)
            const gone = t - at
            // Punched, it flies back up; missed, it falls on past.
            if (gone > 300) return null
            return mark && mark !== 'Miss'
              ? draw(POT, fist + Math.max(0, gone) * 0.4, 22 - Math.max(0, gone) * 0.08, `pot:${i}`)
              : draw(POT, fist + (1 - u) * 120, 40 - 18 * u - 60 * u * (1 - u), `pot:${i}`)
          })}
          {draw(body, middle - 14, top, 'body')}
          {acted && block(middle + 5, top + 10, 8, 3, COLORS.c!)}
          {draw(CLAW, acted ? fist : middle + 5, top + (acted ? 10 : 11), 'fist')}
        </Box>
      )
    },
    // The ball comes over the net, and a click as it arrives sends it back.
    tennis: () => {
      const [mine, theirs] = [middle - 78, middle + 78]
      const ball = told[told.length - 1]
      const next = ball && HITS[ball.i + 1]
      let at: { x: number; y: number } | null = null
      if (ball) {
        const back = ball.mark && ball.mark !== 'Miss'
        const until = next && next.at <= part.until ? next.cue : ball.at + BEAT
        const u = back ? Math.max(0, (t - ball.at) / (until - ball.at)) : (t - ball.cue) / (ball.at - ball.cue)
        if (u < 2) at = { x: back ? mine + (theirs - mine) * u : theirs - (theirs - mine) * u, y: 30 - 72 * u * (1 - u) }
      }
      const swung = ball && t - ball.cue < 160
      return (
        <Box>
          {block(mine - 40, GROUND - 1, theirs - mine + 80, 1, COLORS.g!)}
          {block(middle, GROUND - 14, 2, 13, COLORS.g!)}
          {draw(body, mine - 30, top, 'body')}
          {draw(RACKET, mine - (acted ? 3 : 8), top + (acted ? 4 : 8), 'racket')}
          {draw(RIVAL, theirs + 10, top, 'rival')}
          {draw(RACKET, theirs + (swung ? 0 : 5), top + (swung ? 4 : 8), 'racket2')}
          {at && draw(BALL, at.x, at.y, 'ball')}
        </Box>
      )
    },
    // The bird sings, and a click on each of the same beats sings it back.
    echo: () => {
      const from = middle - 56
      const per = 28
      // Its four beats, then yours, over and over.
      const beats = ((t - part.at) / BEAT) % 8
      const turn = part.at + Math.floor((t - part.at) / BEAT / 8) * 8 * BEAT + 4 * BEAT
      const heard = told.filter(hit => hit.at >= turn)
      const sings = heard.some(hit => t - hit.cue < 200)
      return (
        <Box>
          {block(from - 6, GROUND - 9, per * 4 + 4, 1, COLORS.g!)}
          {[0, 1, 2, 3].map(i => block(from + i * per, GROUND - 11, 1, 5, COLORS.g!))}
          {heard.map(hit => {
            const sung = hit.mark && hit.mark !== 'Miss'
            return draw(NOTES[hit.pitch]!, from + ((hit.at - turn) / BEAT) * per - HEAD.x, (sung ? 24 : 34) - hit.pitch * 2 - HEAD.y, `sung:${hit.i}`)
          })}
          {beats > 3 && block(from + (beats - 4) * per, GROUND - 34, 2, 32, acted ? COLORS.y! : COLORS.b!)}
          {draw(body, from - 44, top, 'body')}
          {draw(CLAW, from - 22, top + (acted ? 5 : 11), 'claw')}
          {draw(sings ? SINGING : QUIET, from + per * 4 + 8, GROUND - QUIET.h - 8 - (sings ? 2 : 0), 'bird')}
          {block(from + per * 4 + 10, GROUND - 8, 14, 8, COLORS.n!)}
        </Box>
      )
    },
  }

  // A new game says what to do in a word, over its first two beats.
  const word = g.phase === 'wait' || (running && t < PARTS[0]!.at) ? 'Get ready' : running && t - part.at < 2 * BEAT ? WORDS[part.scene] : null
  return (
    <Box width="100%" height={ROWS} overflow="hidden" backgroundColor="clawd_background">
      {running ? scenes[part.scene]() : guitarist}
      {said && (
        <Box position="absolute" top={0} left={1}>
          <Text bold={said === 'Perfect'} dimColor={said === 'Miss'}>{said}</Text>
        </Box>
      )}
      <Box position="absolute" top={0} right={5}>
        {running && g.streak > 1 && <Text>{`${g.streak} in a row${times(g.streak) > 1 ? `  x${times(g.streak)}` : ''}    `}</Text>}
        <Text dimColor>{`HI ${digits(Math.max(best, g.score))}  `}</Text>
        <Text>{digits(g.score)}</Text>
      </Box>
      {draw(muted ? MUTED : LOUD, wide - 12, 1, 'speaker')}
      {(word || g.phase === 'over') && (
        <Box position="absolute" top={word ? 0 : 3} left={0} right={0} justifyContent="center">
          <Box backgroundColor="clawd_background" paddingX={1}>
            <Text bold>{word ?? verdict(g.marks)}</Text>
            {!word && <Text dimColor>{'  click to play again'}</Text>}
          </Box>
        </Box>
      )}
    </Box>
  )
}

export default Play
