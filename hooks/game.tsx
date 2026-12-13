import type { ClientModule } from 'claude-code'
import {
  ARROW, BALL, BARRELS, BLINK, BONKED, CAMERA, CLAPPERS, CLAW, COLORS, CROSS, DOWN, FISH, FLAME, FLIES, FROG, GUITAR, GUITAR_AT, HEAD, IDLE, LETTER,
  LOUD, MALLET, MOLE, MUTED, NOTES, PAN, PANCAKES, PLANE, PLAYING, POT, QUIET, RACKET, RIVAL, ROCKET, SINGING, STAMPED, STAMPER, STAR,
  type Sprite,
} from './art'
import { SONGS, type Hit, type Scene } from './song'

// The mini game over the band: one song (song.ts), and fifteen small games that take turns along it, each played with a click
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

/** How far from its time a click still counts, in ms. */
const PERFECT = 65
const GOOD = 140

/** A click this near one that was due teaches how late the person's clicks come; how much each one does, and the most it can come to. */
const NEAR = 215
const LEARN = 0.1
const MOST_LATE = 250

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
  /** Which of SONGS it plays; the next game takes another. */
  song: number
  /**
   * How late this person's clicks come, in ms, learned from them: the time a click takes to get here and the sound to be heard is
   * each computer's own. What is judged is moved by it, never what is drawn, or the two would chase each other.
   */
  late: number
  /** Whether Claude has been at work during the game: if so, the game says when it is done. */
  worked: boolean
  /** What became of each of the song's clicks so far, in their order, and when the last one was settled. */
  marks: readonly Mark[]
  marked: number
  /** The last click, on time or not. */
  clicked: number
  score: number
  /** Clicks on time in a row: every 10 raise what each is worth, up to 4 times. */
  streak: number
}

export const START: Game = { phase: 'idle', since: 0, t: 0, before: 0, blink: false, song: 0, late: 0, worked: false, marks: [], marked: -1e4, clicked: -1e4, score: 0, streak: 0 }
export const times = (streak: number): number => Math.min(4, 1 + Math.floor(streak / 10))

/** A run `t` ms into the song: the clicks left to pass are missed, and it ends with the song. */
export function step(g: Game, t: number): Game {
  const marks = [...g.marks]
  const { hits, end } = SONGS[g.song]!
  while (marks.length < hits.length && hits[marks.length]!.at < t - g.late - GOOD) marks.push('Miss')
  const after: Game = marks.length > g.marks.length ? { ...g, t, marks, marked: t, streak: 0 } : { ...g, t }
  return t < end ? after : { ...after, phase: 'over', since: g.since + t, t: 0 }
}

/** A click `t` ms into the song: it takes the one that is due. With none near, the streak alone is lost. */
export function click(before: Game, t: number): Game {
  const { hits } = SONGS[before.song]!
  // It learns from a click too far off to count as well, or a long delay would never be found.
  const errors = hits.map(hit => t - before.late - hit.at)
  const error = errors.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a))
  const late = Math.abs(error) < NEAR ? Math.max(-MOST_LATE, Math.min(MOST_LATE, before.late + error * LEARN)) : before.late
  const g = { ...step(before, t), clicked: t, late }
  const due = hits[g.marks.length]
  const off = due ? Math.abs(due.at - (t - before.late)) : Infinity
  if (g.phase !== 'run' || off > GOOD) return { ...g, streak: 0 }
  const streak = g.streak + 1
  return { ...g, streak, score: g.score + (off <= PERFECT ? 100 : 50) * times(streak), marks: [...g.marks, off <= PERFECT ? 'Perfect' : 'Good'], marked: t }
}

/** The word at the end, by how much of the song was on time. */
export function verdict(g: Game): string {
  const onTime = g.marks.filter(m => m !== 'Miss').length / SONGS[g.song]!.hits.length
  return onTime > 0.9 ? 'Superb!' : onTime > 0.6 ? 'Not bad!' : 'Try again'
}

/** What the game tells the plugin: start a song, sound a click, the score it ended or was closed with and how late the clicks came, or a click on the speaker. */
export type GameMessage = { start: number } | { sound: string } | { score: number; late: number } | { mute: true }

/** Each instance's timer and its pace; the state itself is plain data. */
const timers = new WeakMap<object, { stop: () => void; ms: number }>()
/** Each instance's latest props, for its timer, which outlives the call that started it. */
type Props = { best: number; muted: boolean; startedAt: number; late: number; isWorking: boolean }
const latest = new WeakMap<object, Props>()

const MASCOT_X = 5
/** The ring's middle, and how far the notes come in a beat. */
const RING = 44
const PER_BEAT = 65
const digits = (n: number): string => String(n).padStart(6, '0')
const WORDS: Record<Scene, string> = {
  guitar: 'Play!', punch: 'Punch!', tennis: 'Return!', echo: 'Listen, then repeat!',
  jump: 'Jump!', bonk: 'Bonk!', photo: 'Snap!', clap: 'Clap fourth!', flip: 'Flip!', rocket: 'Three, two, one, launch!',
  pop: 'Pop it when full!', catch: 'Catch!', stamp: 'Stamp!', fish: 'Reel it in!', gulp: 'Gulp!',
}
/** What a click on time sounds like: its note, or a file of sounds/notes. */
const SOUND: Partial<Record<Scene, string>> = {
  punch: 'punch', tennis: 'ball', jump: 'jump', bonk: 'bonk', photo: 'snap', clap: 'clap', flip: 'flip', rocket: 'launch',
  pop: 'pop', catch: 'catch', stamp: 'stamp', fish: 'splash', gulp: 'gulp',
}

const soundOf = (hit: Hit): string => SOUND[hit.scene] ?? `${hit.pitch}`

/** `startedAt` is when the last song asked for began, by the clock; `late`, how late the clicks came in the games before. */
const Play: ClientModule<Props, Game> = (props, surface) => {
  const { best, muted, isWorking } = props
  const { Box, Text } = surface.elements
  const g = surface.state ?? START

  latest.set(surface, props)
  const close = (was: Game) => {
    surface.post({ score: was.score, late: was.late })
    surface.setState({ ...START, song: was.song })
  }
  let waited = 0
  const tick = () => {
    const was = surface.state ?? START
    const now = Date.now()
    const t = now - was.since
    if (was.phase === 'wait') {
      const { startedAt: began, late } = latest.get(surface)!
      if (began !== was.before || t > WAIT_MS) surface.setState({ ...START, phase: 'run', song: was.song, worked: was.worked, late, since: (began !== was.before ? began : now) + LAG_MS })
    } else if (was.phase === 'run') {
      // The song does not wait, so a window left behind ends the game.
      if (!surface.isWindowFocused) return close(was)
      const after = { ...step(was, t), worked: was.worked || latest.get(surface)!.isWorking }
      if (after.phase === 'over') surface.post({ score: after.score, late: after.late })
      surface.setState(after)
    } else if (was.phase === 'over') {
      if (t > OVER_MS) surface.setState({ ...START, song: was.song })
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
    if (was.phase !== 'idle' && e.y < 2 && e.x >= surface.columns - 4) return close(was)
    if (was.phase !== 'idle' && e.y < 2 && e.x >= surface.columns - 8) return surface.post({ mute: true })
    if (was.phase === 'run') {
      const after = click(was, now - was.since)
      if (after.streak) surface.post({ sound: soundOf(SONGS[after.song]!.hits[after.marks.length - 1]!) })
      surface.setState(after)
    } else if (was.phase === 'idle' || (was.phase === 'over' && now - was.since > 600)) {
      // At the end a click waits a moment, so that a late one does not start the next game.
      // Any of the songs but the last one.
      const song = (was.song + 1 + Math.floor(Math.random() * (SONGS.length - 1))) % SONGS.length
      surface.post({ start: song })
      surface.setState({ ...START, phase: 'wait', song, late: latest.get(surface)!.late, worked: latest.get(surface)!.isWorking, since: now, before: latest.get(surface)!.startedAt })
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
  const { parts, hits } = SONGS[g.song]!
  const part = parts.findLast(p => p.at <= t) ?? parts[0]!
  const last = g.marks[g.marks.length - 1]
  const said = running && t - g.marked < 450 ? last : undefined
  const acted = running && t - g.clicked < 160
  const { beat } = part
  const sways = running && !surface.isMotionReduced && Math.abs(t - part.at) % beat < beat / 2 ? 1 : 0
  const top = GROUND - IDLE.h - sways
  const body = said === 'Miss' ? DOWN : said ? PLAYING : g.phase === 'over' ? (verdict(g) === 'Try again' ? DOWN : PLAYING) : g.blink ? BLINK : IDLE
  /** The clicks of this part that the player has been told of, each with what became of it. */
  const told = hits.map((hit, i) => ({ ...hit, i, mark: g.marks[i] })).filter(hit => hit.at >= part.at && hit.at <= part.until && hit.scene === part.scene && hit.cue <= t)

  const guitarist = (
    <Box key="mascot">
      {draw(body, MASCOT_X, top, 'body')}
      {draw(GUITAR, MASCOT_X + GUITAR_AT.x, top + GUITAR_AT.y, 'guitar')}
      {draw(CLAW, MASCOT_X + GUITAR_AT.x + 5, top + GUITAR_AT.y + (acted ? 8 : 4), 'claw')}
    </Box>
  )
  // With no game open it is the mascot alone: the guitar comes with the game.
  if (g.phase === 'idle') return <Box width="100%" height={ROWS}>{draw(body, MASCOT_X, top, 'body')}</Box>

  // Each game, drawn from the song's time alone.
  const scenes: Record<Scene, () => ReturnType<typeof draw>> = {
    // Notes come along the strings, and a click as one crosses the ring plays it.
    guitar: () => {
      const color = acted && said && said !== 'Miss' ? (said === 'Perfect' ? COLORS.y! : COLORS.b!) : COLORS.g!
      return (
        <Box>
          {[0, 1, 2, 3, 4].map(i => block(RING + 6, 18 + i * 6, wide - RING - 6, 1, '#8f8d8766'))}
          {block(RING - 6, 13, 1, 34, color)}
          {block(RING + 5, 13, 1, 34, color)}
          {block(RING - 5, 12, 10, 1, color)}
          {block(RING - 5, 47, 10, 1, color)}
          {hits.map((hit, i) => {
            const x = RING + ((hit.at - t) / beat) * PER_BEAT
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
      const next = ball && hits[ball.i + 1]
      let at: { x: number; y: number } | null = null
      if (ball) {
        const back = ball.mark && ball.mark !== 'Miss'
        const until = next && next.at <= part.until ? next.cue : ball.at + beat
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
      // Its four beats, then yours.
      const beats = ((t - part.at) / beat) % 8
      const turn = part.at + 4 * beat
      const heard = told.filter(hit => hit.at >= turn)
      const sings = heard.some(hit => t - hit.cue < 200)
      return (
        <Box>
          {block(from - 6, GROUND - 9, per * 4 + 4, 1, COLORS.g!)}
          {[0, 1, 2, 3].map(i => block(from + i * per, GROUND - 11, 1, 5, COLORS.g!))}
          {heard.map(hit => {
            const sung = hit.mark && hit.mark !== 'Miss'
            return draw(NOTES[hit.pitch]!, from + ((hit.at - turn) / beat) * per - HEAD.x, (sung ? 24 : 34) - hit.pitch * 2 - HEAD.y, `sung:${hit.i}`)
          })}
          {beats > 3 && block(from + (beats - 4) * per, GROUND - 34, 2, 32, acted ? COLORS.y! : COLORS.b!)}
          {draw(body, from - 44, top, 'body')}
          {draw(CLAW, from - 22, top + (acted ? 5 : 11), 'claw')}
          {draw(sings ? SINGING : QUIET, from + per * 4 + 8, GROUND - QUIET.h - 8 - (sings ? 2 : 0), 'bird')}
          {block(from + per * 4 + 10, GROUND - 8, 14, 8, COLORS.n!)}
        </Box>
      )
    },
    // Barrels roll at it, and a click as one arrives jumps over it.
    jump: () => {
      const x = middle - 60
      const up = t - g.clicked < 360 ? 17 * Math.sin((Math.PI * (t - g.clicked)) / 360) : 0
      return (
        <Box>
          {block(x - 60, GROUND - 1, wide - x + 60, 1, COLORS.g!)}
          {told.filter(hit => t - hit.at < 700).map(({ i, at }) => draw(BARRELS[Math.floor(t / 110) % 2]!, x + 34 + ((at - t) / beat) * 125, GROUND - 10, `barrel:${i}`))}
          {draw(body, x, GROUND - 1 - IDLE.h - Math.max(up, sways), 'body')}
        </Box>
      )
    },
    // A mole comes up a beat before its click, on one side of the mascot and then on the other.
    bonk: () => {
      const hole = (i: number) => middle + (i % 2 ? 24 : -36)
      // The mallet is over the mole it just hit, then over the next one due.
      const at = acted ? g.marks.length - 1 : (told.find(hit => !hit.mark) ?? told[told.length - 1])?.i ?? 0
      const left = hole(at) < middle
      return (
        <Box>
          {block(middle - 80, GROUND - 1, 160, 1, COLORS.g!)}
          {told.map(({ i, at, cue, mark }) => {
            const gone = t - at
            if (gone > 400) return null
            if (mark && mark !== 'Miss') return draw(BONKED, hole(i), GROUND - 1 - BONKED.h, `mole:${i}`)
            return draw(MOLE, hole(i), GROUND - 1 - MOLE.h * Math.min(1, (t - cue) / 140, gone > GOOD ? 1 - (gone - GOOD) / 200 : 1), `mole:${i}`)
          })}
          {[0, 1].map(i => block(hole(i) - 4, GROUND - 2, 20, 2, COLORS.n!))}
          {draw(body, middle - 11, top - 1, 'body')}
          {acted ? draw(MALLET, hole(at) + 2, GROUND - 16, 'mallet') : draw(MALLET, left ? middle - 18 : middle + 10, top - 5, 'mallet')}
        </Box>
      )
    },
    // Planes cross the strip, and a click as one is in the frame takes its picture.
    photo: () => (
      <Box>
        {told.map(({ i, at, mark }) => {
          const gone = t - at
          if (!mark || mark === 'Miss') return gone < 1200 && draw(PLANE, middle - 8 - (gone / beat) * 100, 24, `plane:${i}`)
          return gone < 320 && (
            <Box key={`picture:${i}`}>
              {block(middle - 14, 17, 28, 23, COLORS.a!)}
              {block(middle - 12, 19, 24, 16, COLORS.u!)}
              {draw(PLANE, middle - 8, 24, 'plane')}
            </Box>
          )
        })}
        {[[-19, 13], [14, 13], [-19, 43], [14, 43]].map(([x, y]) => block(middle + x!, y!, 5, 1, acted ? COLORS.y! : COLORS.g!))}
        {[[-19, 14], [18, 14], [-19, 39], [18, 39]].map(([x, y]) => block(middle + x!, y!, 1, 4, acted ? COLORS.y! : COLORS.g!))}
        {draw(body, middle - 62, top, 'body')}
        {draw(CAMERA, middle - 45, top + (acted ? 7 : 8), 'camera')}
      </Box>
    ),
    // Three clap, one after another, and the fourth, under the arrow, is the click.
    clap: () => {
      const now = told[told.length - 1]
      return (
        <Box>
          {block(middle - 80, GROUND - 1, 156, 1, COLORS.g!)}
          {[...CLAPPERS, body].map((who, i) => {
            const x = middle - 72 + i * 40
            const since = now ? t - now.cue - (i * (now.at - now.cue)) / 3 : -1
            const claps = i < 3 ? since >= 0 && since < Math.min(170, beat / 4) : acted
            return (
              <Box key={`clap:${i}`}>
                {draw(who, x, top - 1 - (claps ? 2 : 0), 'who')}
                {draw(CLAW, x + (claps ? 8 : -2), top + (claps ? -6 : 9), 'left')}
                {draw(CLAW, x + (claps ? 11 : 21), top + (claps ? -6 : 9), 'right')}
              </Box>
            )
          })}
          {draw(ARROW, middle + 56, top - 14 + sways * 2, 'you')}
        </Box>
      )
    },
    // The pancake goes up, and a click as it lands in the pan tosses it again.
    flip: () => {
      const pan = middle - 8
      const now = told[told.length - 1]
      const past = now && told.find(hit => hit.i === now.i - 1)
      const u = now ? Math.min(1, (t - now.cue) / (now.at - now.cue)) : 1
      const high = now && now.at - now.cue > beat * 1.5 ? 25 : 17
      const fell = [past, now].find(hit => hit?.mark === 'Miss' && t - hit.at < 600)
      const level = GROUND - 12 - (acted ? 3 : 0)
      return (
        <Box>
          {block(middle - 60, GROUND - 1, 120, 1, COLORS.g!)}
          {draw(body, pan + 18, top, 'body')}
          {draw(PAN, pan, level, 'pan')}
          {draw(CLAW, pan + 18, level, 'claw')}
          {fell && draw(PANCAKES[0]!, pan - 16, GROUND - 4, 'fell')}
          {now && !(fell === now) && draw(PANCAKES[u < 1 ? Math.floor(u * 6) % 2 : 0]!, pan + 1, (u < 1 ? GROUND - 12 : level) - 3 - high * 4 * u * (1 - u), 'pancake')}
        </Box>
      )
    },
    // Three lights, one after another, and the click after them launches the rocket.
    rocket: () => {
      const now = told[told.length - 1]
      const lit = now && t < now.at + 200 ? Math.floor((t - now.cue) / ((now.at - now.cue) / 3)) + 1 : 0
      const flies = now?.mark && now.mark !== 'Miss'
      const gone = now ? Math.max(0, t - now.at) : 0
      const x = middle + 34
      const y = GROUND - 3 - ROCKET.h - (flies ? gone * gone * 0.0004 : 0)
      return (
        <Box>
          {block(middle - 90, GROUND - 1, 180, 1, COLORS.g!)}
          {block(x - 4, GROUND - 3, 17, 2, COLORS.g!)}
          {[0, 1, 2].map(i => block(middle - 22 + i * 12, 24, 8, 8, i < lit ? (lit > 3 ? COLORS.e! : COLORS.r!) : '#8f8d8755'))}
          {now && y > -30 && draw(ROCKET, x, y, 'rocket')}
          {flies && y > -30 && draw(FLAME, x + 1, y + ROCKET.h - 1, 'flame')}
          {now?.mark === 'Miss' && [0, 1, 2].map(i => block(x - 6 + i * 8, GROUND - 8 - ((gone / 60 + i * 2) % 6), 5, 4, COLORS.g!))}
          {draw(body, middle - 74, top - 1, 'body')}
          {block(middle - 48, GROUND - 8, 9, 7, COLORS.n!)}
          {block(middle - 46, GROUND - (acted ? 9 : 11), 5, acted ? 1 : 3, COLORS.r!)}
          {draw(CLAW, middle - 50, GROUND - (acted ? 12 : 17), 'claw')}
        </Box>
      )
    },
    // A balloon fills up to the marks, and a click when it gets there pops it.
    pop: () => {
      const now = told[told.length - 1]
      const past = told.find(hit => hit.i === (now?.i ?? 0) - 1)
      const x = middle + 8
      const balloon = (r: number, y: number) => [block(x - r, y - r * 0.6, 2 * r, 1.2 * r, COLORS.r!), block(x - r * 0.65, y - r, 1.3 * r, 2 * r, COLORS.r!), block(x - r * 0.5, y - r * 0.6, 2, 2, COLORS.w!)]
      const burst = [past, now].find(hit => hit?.mark && hit.mark !== 'Miss' && t - hit.at < 180)
      const away = [past, now].find(hit => hit?.mark === 'Miss' && t - hit.at < 900)
      return (
        <Box>
          {block(middle - 70, GROUND - 1, 140, 1, COLORS.g!)}
          {now && !now.mark && balloon(2 + 10 * Math.min(1.1, (t - now.cue) / (now.at - now.cue)), 29)}
          {away && balloon(12, 29 - (t - away.at - GOOD) * 0.08)}
          {burst && [[-16, -8], [12, -10], [-14, 8], [13, 7], [-2, -15], [-1, 12]].map(([dx, dy]) => block(x + dx!, 29 + dy!, 4, 3, COLORS.r!))}
          {[[-15, 15], [10, 15], [-15, 43], [10, 43]].map(([dx, y]) => block(x + dx!, y!, 5, 1, acted ? COLORS.y! : COLORS.g!))}
          {[[-15, 16], [14, 16], [-15, 39], [14, 39]].map(([dx, y]) => block(x + dx!, y!, 1, 4, acted ? COLORS.y! : COLORS.g!))}
          {draw(body, middle - 44, top - 1, 'body')}
          {draw(CLAW, middle - (acted ? 10 : 22), top + 9, 'claw')}
        </Box>
      )
    },
    // Stars fall, and a click as one reaches it catches it.
    catch: () => (
      <Box>
        {block(middle - 60, GROUND - 1, 120, 1, COLORS.g!)}
        {told.map(({ i, at, mark }) => {
          const gone = t - at
          const caught = mark && mark !== 'Miss'
          if (gone > (caught ? 200 : 400)) return null
          return draw(STAR, middle - 4, caught ? 20 : 20 + (gone / beat) * 28, `star:${i}`)
        })}
        {draw(body, middle - 11, GROUND - 1 - IDLE.h - sways, 'body')}
        {draw(CLAW, middle - (acted ? 8 : 15), top - (acted ? 6 : 2), 'left')}
        {draw(CLAW, middle + (acted ? 4 : 11), top - (acted ? 6 : 2), 'right')}
      </Box>
    ),
    // Letters come along the belt, and a click as one is under the stamp stamps it.
    stamp: () => (
      <Box>
        {draw(body, middle + 6, top - 9, 'body')}
        {block(middle - 130, GROUND - 7, 260, 2, COLORS.g!)}
        {Array.from({ length: 13 }, (_, i) => block(middle - 128 + i * 20, GROUND - 5, 4, 4, COLORS.g!))}
        {told.map(({ i, at, mark }) => {
          const x = middle - 6 + ((at - t) / beat) * 60
          return x > middle - 130 && draw(mark && mark !== 'Miss' ? STAMPED : LETTER, x, GROUND - 14, `letter:${i}`)
        })}
        {draw(STAMPER, middle - 3, GROUND - (acted ? 19 : 29), 'stamper')}
        {draw(CLAW, middle + 3, GROUND - (acted ? 19 : 29), 'claw')}
      </Box>
    ),
    // Fish swim by, and a click as one is at the hook pulls it out.
    fish: () => {
      const caught = told.find(hit => hit.mark && hit.mark !== 'Miss' && t - hit.at < 300)
      const pulled = caught ? Math.max(0, t - caught.at) * 0.07 : 0
      return (
        <Box>
          {block(middle - 130, 28, 260, 20, '#4a90e255')}
          {block(middle - 130, 28, 260, 1, COLORS.b!)}
          {block(middle - 74, 27, 34, 3, COLORS.n!)}
          {block(middle - 66, 30, 3, 18, COLORS.n!)}
          {draw(body, middle - 70, 27 - IDLE.h - sways, 'body')}
          {block(middle - 48, 15 - (acted ? 3 : 0), 49, 1, COLORS.n!)}
          {block(middle, 16 - (acted ? 3 : 0), 1, 22 - pulled, COLORS.g!)}
          {told.map(({ i, at, mark }) => {
            const gone = t - at
            if (mark && mark !== 'Miss') return gone < 300 && draw(FISH, middle - 1, 36 - Math.max(0, gone) * 0.07, `fish:${i}`)
            const x = middle - 1 - (gone / beat) * 62
            return x > middle - 130 && draw(FISH, x, 36, `fish:${i}`)
          })}
        </Box>
      )
    },
    // Flies come at the frog, and a click as one is in reach eats it.
    gulp: () => {
      const mouth = middle - 22
      return (
        <Box>
          {block(middle - 80, GROUND - 1, 160, 1, COLORS.g!)}
          {draw(body, middle - 68, top - 1, 'body')}
          {acted && block(mouth, GROUND - 8, 24, 2, COLORS.r!)}
          {draw(FROG, middle - 38, GROUND - 1 - FROG.h, 'frog')}
          {told.map(({ i, at, mark }) => {
            const gone = t - at
            if (gone > (mark && mark !== 'Miss' ? 60 : 700)) return null
            // Missed, it goes on over the frog.
            return draw(FLIES[Math.floor(t / 50) % 2]!, middle - (gone / beat) * 60, GROUND - 11 + 3 * Math.sin((gone / beat) * 2 * Math.PI) - Math.max(0, gone) * 0.06, `fly:${i}`)
          })}
        </Box>
      )
    },
  }

  // A new game says what to do in a word, over its first two beats.
  const word = g.phase === 'wait' || (running && t < parts[0]!.at) ? 'Get ready' : running && t - part.at < 2 * beat ? WORDS[part.scene] : null
  return (
    <Box width="100%" height={ROWS} overflow="hidden" backgroundColor="userMessageBackground">
      {running ? scenes[part.scene]() : guitarist}
      {said && (
        <Box position="absolute" top={0} left={1}>
          <Text bold={said === 'Perfect'} dimColor={said === 'Miss'}>{said}</Text>
        </Box>
      )}
      {g.worked && !isWorking && (
        <Box position="absolute" top={0} left={10}>
          <Text color={COLORS.e}>● </Text>
          <Text bold>Claude is done</Text>
        </Box>
      )}
      <Box position="absolute" top={0} right={8.5}>
        {running && !word && g.streak > 1 && <Text>{`${g.streak} in a row${times(g.streak) > 1 ? `  x${times(g.streak)}` : ''}    `}</Text>}
        <Text dimColor>{`HI ${digits(Math.max(best, g.score))}  `}</Text>
        <Text>{digits(g.score)}</Text>
      </Box>
      {draw(muted ? MUTED : LOUD, wide - 27, 1, 'speaker')}
      {draw(CROSS, wide - 11, 1, 'close')}
      {(word || g.phase === 'over') && (
        <Box position="absolute" top={word ? 0 : 3} left={0} right={0} justifyContent="center">
          <Box backgroundColor="userMessageBackground" paddingX={1}>
            <Text bold>{word ?? verdict(g)}</Text>
            {!word && <Text dimColor>{'  click to play again'}</Text>}
          </Box>
        </Box>
      )}
    </Box>
  )
}

export default Play
