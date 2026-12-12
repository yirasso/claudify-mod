import type { ClientModule } from 'claude-code'

// The mini game over the band, in the manner of Chrome's dinosaur: the mascot stands on the band; a click starts the run
// and every other click is a jump. It draws in a layer over the chat that takes Boxes and Text alone, and no keys, so the
// pixel art is Boxes. Sizes below are in art pixels, about two on the screen: a character cell is 4 of them by 8.

const CELL = { x: 4, y: 8 }
/** The strip's height in rows. The room over the mascot's highest jump is the score's. */
export const ROWS = 6
const GROUND = ROWS * CELL.y
const TICK = 20
/** How long "game over" stays before the mascot is back to waiting, in ms. */
const OVER_MS = 6000

const COLORS: Record<string, string> = {
  c: '#D97757', l: '#EC9C7F', s: '#B8593C', p: '#F4A79B', k: '#2A1C18', w: '#FFFFFF',
  r: '#E0544A', d: '#A8352D', g: '#8f8d87', b: '#A9C4F0',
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
const HURT = ['ccllccckcckccckcckcccs', 'cclccccckkccccckkccccs', 'ccccccckcckccckcckcccs', 'cccccccccccccccccccccs', 'cccccccccccccccccccccs']
const FACE = [
  'cccccpppcccckcckcpppcs', 'cccccpppccccckkccpppcs', 'cccccccccccccccccccccs',
  '.ccccccccccccccccccss.', '.ssssssssssssssssssss.', '...ssssssssssssssss...',
]
/** Four legs, each down (4 pixels) or up (2). */
const legs = (down: readonly boolean[]): string[] =>
  [0, 1, 2, 3].map(y => [...'......................'].map((dot, x) => {
    const leg = [3, 8, 12, 17].findIndex(l => x >= l && x < l + 3)
    const length = down[leg] ? 4 : 2
    return leg < 0 || y >= length ? dot : y === length - 1 ? 's' : 'c'
  }).join(''))
/** A raised claw on each side, by the row it is on. */
const CLAWS: Record<number, readonly [string, string]> = { 5: ['c.c', 'c.s'], 6: ['c.c', 'c.s'], 7: ['ccc', 'ccs'], 8: ['ccc', 'ccs'], 9: ['.ss', 'ss.'] }
const mascot = (eyes: readonly string[], down: readonly boolean[]): Sprite =>
  sprite([...TOP, ...eyes, ...FACE, ...legs(down)].map((line, y) => (CLAWS[y]?.[0] ?? '...') + line + (CLAWS[y]?.[1] ?? '...')))
const STANDING = [true, true, true, true]
const IDLE = mascot(EYES, STANDING)
const BLINK = mascot(SHUT, STANDING)
const RUN = [mascot(EYES, [true, false, true, false]), mascot(EYES, [false, true, false, true])] as const
const JUMP = mascot(EYES, [false, false, false, false])
const DOWN = mascot(HURT, STANDING)

const BUG = sprite([
  '...g......g...', '....g....g....', '....gggggg....', '..rrrrddrrrr..', '.rrdrrddrrdrr.',
  '.rrrrrddrrrrr.', 'grrdrrddrrdrrg', '.rrrrrddrrrrr.', 'g.rrrrddrrrr.g', '..g.g....g.g..',
])
/** A usage limit, full. */
const LIMIT = sprite(['ggggggg', ...Array.from({ length: 14 }, (_, i) => (i === 0 ? 'gdddddg' : 'grrrrrg')), 'ggggggg'])
const wings = (up: boolean): Sprite =>
  sprite([...(up ? ['.bb......bb...', '.bbb....bbb...', '..bbb..bbb....'] : ['..............', '..............', '..............']),
    '..rrrrrrrrrrg.', '.rrdrrdrrdrrkg', '.rrrrrrrrrrrr.', '..rrdrrdrrrr..', ...(up ? [] : ['..bbb..bbb....', '.bbb....bbb...'])].map(line => [...line].reverse().join('')))
const FLY = [wings(true), wings(false)] as const

type Kind = 'bug' | 'limit' | 'fly'
type Obstacle = { kind: Kind; x: number }
/** Where a flying bug is: over the mascot's head when it runs, in its way when it jumps. */
const FLY_Y = GROUND - 30
const picture = (o: Obstacle, frame: number): Sprite => (o.kind === 'fly' ? FLY[frame % 2]! : o.kind === 'limit' ? LIMIT : BUG)
const topOf = (o: Obstacle, s: Sprite): number => (o.kind === 'fly' ? FLY_Y : GROUND - s.h)

export type Game = {
  phase: 'idle' | 'run' | 'over'
  /** ms since the phase began. */
  t: number
  blink: boolean
  /** How far it ran, in art pixels. */
  distance: number
  /** The mascot's height over the ground and its speed up, per ms. */
  y: number
  v: number
  /** A click in the air counts until then (ms of `t`): it jumps again as it lands. */
  wants: number
  obstacles: Obstacle[]
  /** How far the next obstacle is. */
  next: number
}

const START: Game = { phase: 'idle', t: 0, blink: false, distance: 0, y: 0, v: 0, wants: -1, obstacles: [], next: 160 }
const MASCOT_X = 9
const JUMP_HEIGHT = 25
const JUMP_MS = 620
const JUMP_SPEED = (4 * JUMP_HEIGHT) / JUMP_MS
const GRAVITY = (2 * JUMP_SPEED) / JUMP_MS
/** Art pixels per ms: it speeds up over the first minute or so. */
const speed = (distance: number): number => Math.min(0.24, 0.12 + distance / 90_000)
export const score = (g: Game): number => Math.floor(g.distance / 12)

/** Whether the mascot touches an obstacle, with a little leave at the edges and none of its claws. */
function hits(g: Game, o: Obstacle): boolean {
  const s = picture(o, 0)
  const top = topOf(o, s)
  const feet = GROUND - g.y
  return o.x + 2 < MASCOT_X + IDLE.w - 6 && o.x + s.w - 2 > MASCOT_X + 6 && top + 2 < feet - 1 && top + s.h - 1 > feet - IDLE.h + 2
}

/** The run `ms` later, on a strip `width` wide. `random` answers 0 to 1. */
export function step(g: Game, ms: number, width: number, random: () => number): Game {
  const t = g.t + ms
  const moved = speed(g.distance) * ms
  let { y, v } = g
  if (y > 0 || v > 0) {
    y += v * ms - (GRAVITY * ms * ms) / 2
    v -= GRAVITY * ms
    if (y <= 0) [y, v] = [0, g.wants >= t ? JUMP_SPEED : 0]
  }
  const obstacles = g.obstacles.map(o => ({ ...o, x: o.x - moved * (o.kind === 'fly' ? 1.15 : 1) })).filter(o => o.x > -20)
  let next = g.next - moved
  if (next <= 0) {
    const pick = random()
    const kind: Kind = score(g) > 120 && pick > 0.75 ? 'fly' : pick > 0.4 ? 'bug' : 'limit'
    obstacles.push({ kind, x: width })
    // Never closer than a jump and time to land and see the next one.
    next = speed(g.distance) * JUMP_MS * (1.7 + random() * 1.6) + 20
  }
  const after: Game = { ...g, t, y, v, obstacles, next, distance: g.distance + moved }
  return obstacles.some(o => hits(after, o)) ? { ...after, phase: 'over', t: 0 } : after
}

/** What a click does: starts, jumps, or once the fall has been seen starts again. */
export function click(g: Game): Game {
  if (g.phase === 'run') return g.y > 0 ? { ...g, wants: g.t + 130 } : { ...g, v: JUMP_SPEED }
  return g.phase === 'over' && g.t < 400 ? g : { ...START, phase: 'run' }
}

/** Each instance's timer and its pace; the state itself is plain data. */
const timers = new WeakMap<object, { stop: () => void; ms: number }>()
const digits = (n: number): string => String(n).padStart(5, '0')

const Play: ClientModule<{ best: number }, Game> = ({ best }, surface) => {
  const { Box, Text } = surface.elements
  const g = surface.state ?? START
  const width = surface.columns * CELL.x

  let waited = 0
  const tick = (ms: number) => () => {
    const now = surface.state ?? START
    if (!surface.isWindowFocused) return
    if (now.phase === 'run') {
      const after = step(now, ms, surface.columns * CELL.x, Math.random)
      if (after.phase === 'over') surface.post({ score: score(after) })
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
    if (e.type === 'down' && e.button === 'left') surface.setState(click(surface.state ?? START))
  })

  const draw = (s: Sprite, x: number, y: number, key: string) => (
    <Box key={key} position="absolute" left={x / CELL.x} top={y / CELL.y} width={s.w / CELL.x} height={s.h / CELL.y}>
      {s.rects.map(r => (
        <Box position="absolute" left={r.x / CELL.x} top={r.y / CELL.y} width={r.w / CELL.x} height={r.h / CELL.y} backgroundColor={r.color} />
      ))}
    </Box>
  )
  const frame = Math.floor(g.t / 110)
  const body = g.phase === 'idle' ? (g.blink ? BLINK : IDLE) : g.phase === 'over' ? DOWN : g.y > 0 ? JUMP : RUN[frame % 2]!
  if (g.phase === 'idle') return <Box width="100%" height={ROWS}>{draw(body, MASCOT_X, GROUND - IDLE.h, 'mascot')}</Box>

  // Pebbles on the ground, which move with it.
  const pebbles = Array.from({ length: Math.ceil(width / 46) + 1 }, (_, i) => i * 46 - (g.distance % 46))
  const points = score(g)
  return (
    <Box width="100%" height={ROWS} overflow="hidden" backgroundColor="clawd_background">
      <Box position="absolute" left={0} right={0} top={(GROUND - 1) / CELL.y} height={1 / CELL.y} backgroundColor={COLORS.g} />
      {pebbles.map((x, i) => (
        <Box position="absolute" left={x / CELL.x} top={(GROUND - 3 - (i % 2)) / CELL.y} width={(i % 2 ? 2 : 4) / CELL.x} height={1 / CELL.y} backgroundColor={COLORS.g} />
      ))}
      {g.obstacles.map((o, i) => {
        const s = picture(o, Math.floor(g.t / 140))
        return draw(s, o.x, topOf(o, s), `obstacle:${i}`)
      })}
      {draw(body, MASCOT_X, GROUND - g.y - body.h, 'mascot')}
      <Box position="absolute" top={0} right={1}>
        <Text dimColor>{`HI ${digits(Math.max(best, points))}  `}</Text>
        <Text>{digits(points)}</Text>
      </Box>
      {g.phase === 'over' && (
        <Box position="absolute" top={2} left={0} right={0} justifyContent="center">
          <Text bold>Game over</Text>
          <Text dimColor>{'  click to run again'}</Text>
        </Box>
      )}
    </Box>
  )
}

export default Play
