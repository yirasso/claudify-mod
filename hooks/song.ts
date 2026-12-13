// The game's song, as data: which mini game is on at each point, and when its clicks are due. The game (game.tsx) reads
// it, and scripts/song.mjs writes sounds/song.wav from it: change it here, then run that script, so that both agree.

export type Scene =
  | 'guitar' | 'punch' | 'tennis' | 'echo' | 'jump' | 'bonk' | 'photo' | 'clap' | 'flip' | 'rocket' | 'pop' | 'catch' | 'stamp' | 'fish' | 'gulp'
/** A click due `at`, and its note in sounds/notes (the guitar's and the bird's). `cue` is when the player is told of it: the pot thrown, the ball hit back, the bird's note. */
export type Hit = { scene: Scene; at: number; cue: number; pitch: number }
/** A stretch of the song with one mini game, and how long its beat is, in ms. */
export type Part = { scene: Scene; at: number; until: number; beat: number }

/** Every game comes twice, and what it asks for depends on its place in the song alone, so that no game is harder than another. */
const ORDER: readonly Scene[] = [
  'guitar', 'punch', 'jump', 'pop', 'tennis', 'clap', 'photo', 'bonk', 'echo', 'catch', 'flip', 'stamp', 'rocket', 'fish', 'gulp',
  'punch', 'catch', 'tennis', 'stamp', 'jump', 'echo', 'bonk', 'pop', 'clap', 'gulp', 'photo', 'flip', 'fish', 'rocket', 'guitar',
]
/** The clicks of a part, in beats from its start: more of them in each quarter of the song, in two shapes that take turns. */
const LEVELS = [
  [[2, 4, 6], [2, 4, 6]],
  [[2, 4, 6, 7], [2, 4, 5, 6]],
  [[2, 4, 5, 6, 7], [2, 3, 4, 6, 7]],
  [[2, 3, 4, 5, 6, 7], [2, 3, 4, 5, 6, 7]],
]
/** The bird's: it sings for four beats, so only the last four are for clicks. */
const ANSWERS = [[4, 5, 6], [4, 5, 6], [4, 5, 6, 7], [4, 5, 6, 7]]
const MELODY = [2, 3, 4, 3, 5, 4, 2, 1, 3, 4, 6, 5, 4]
/** Four beats are counted in, and each part lasts eight. */
const COUNT_IN = 4
const LENGTH = 8
/** The first part's beat and the last one's, in ms: the song speeds up from one to the other. */
const SLOW = 560
const FAST = 430

/**
 * How many beats before a click its cue comes, `gap` beats after the click before it. What can only be shown once at a
 * time (a mole, a balloon, three claps) waits for that click.
 */
const AHEAD: Record<Scene, (gap: number) => number> = {
  guitar: () => 1, punch: () => 1, tennis: gap => gap / 2, echo: () => 4, jump: () => 2, photo: () => 2, catch: () => 2, stamp: () => 2, fish: () => 2, gulp: () => 2,
  bonk: () => 1, pop: gap => gap, flip: gap => gap, clap: gap => gap * 0.75, rocket: gap => gap * 0.75,
}

export const PARTS: readonly Part[] = []
export const HITS: readonly Hit[] = []
{
  const parts = PARTS as Part[]
  const hits = HITS as Hit[]
  let at = COUNT_IN * SLOW
  ORDER.forEach((scene, i) => {
    const beat = Math.round(SLOW - ((SLOW - FAST) * i) / (ORDER.length - 1))
    const level = Math.floor((i * LEVELS.length) / ORDER.length)
    const clicks = scene === 'echo' ? ANSWERS[level]! : LEVELS[level]![i % 2]!
    // The song's last chord is a click too.
    const all = i === ORDER.length - 1 ? [...clicks, LENGTH] : clicks
    all.forEach((click, n) => {
      const gap = n ? click - all[n - 1]! : 2
      hits.push({ scene, at: at + click * beat, cue: at + (click - AHEAD[scene](gap)) * beat, pitch: MELODY[hits.length % MELODY.length]! })
    })
    parts.push({ scene, at, until: at + LENGTH * beat, beat })
    at += LENGTH * beat
  })
}
/** The song ends four beats after its last chord. */
export const END = PARTS[PARTS.length - 1]!.until + 4 * FAST
