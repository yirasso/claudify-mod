// The game's song, as data: which mini game is on at each point, and when its clicks are due. The game (game.tsx) reads
// it, and scripts/song.mjs writes sounds/song.wav from it: change it here, then run that script, so that both agree.

/** A beat in ms. */
export const BEAT = 500
export type Scene = 'guitar' | 'punch' | 'tennis' | 'echo' | 'jump' | 'bonk' | 'photo' | 'clap' | 'flip' | 'rocket'
/** A click due `at`, and its note in sounds/notes (the guitar's and the bird's). `cue` is when the player is told of it: the pot thrown, the ball hit back, the bird's note. */
export type Hit = { scene: Scene; at: number; cue: number; pitch: number }
/** A stretch of the song with one mini game. */
export type Part = { scene: Scene; at: number; until: number }

/** A click, in beats from its part's start; with a note, the pair. */
type Beat = number | readonly [beat: number, pitch: number]
/** Each part: its game, how many beats it lasts, and its clicks. */
const SCORE: readonly (readonly [Scene, number, readonly Beat[]])[] = [
  ['guitar', 12, [[2, 2], [3, 3], [4, 4], [5, 3], [6, 2], [6.5, 3], [7, 1], [8, 0], [9, 2], [10, 4], [10.5, 3], [11, 2]]],
  ['punch', 12, [2, 4, 6, 7, 8, 9, 10, 10.5, 11]],
  ['tennis', 12, [2, 4, 6, 7, 8, 10, 11]],
  ['echo', 16, [[4, 2], [5, 3], [6, 4], [12, 4], [13, 3], [13.5, 3], [14, 5]]],
  ['jump', 12, [2, 4, 6, 7, 8, 10, 11]],
  ['bonk', 12, [2, 4, 5, 6, 8, 9, 10, 10.5, 11]],
  ['photo', 12, [2, 4, 6, 7, 8, 10, 11]],
  ['clap', 12, [2, 4, 6, 8, 10]],
  ['flip', 12, [2, 4, 5, 6, 8, 9, 10, 11]],
  ['rocket', 12, [3, 7, 11]],
  // Once more, with the games changing faster.
  ['punch', 8, [2, 3, 4, 4.5, 5, 6, 7]],
  ['jump', 8, [2, 3, 4, 5, 6, 7]],
  ['echo', 8, [[4, 5], [5, 4], [5.5, 4], [6, 2], [7, 3]]],
  ['tennis', 8, [2, 3, 4, 5, 6, 7]],
  ['photo', 8, [2, 3, 4, 5, 6, 6.5, 7]],
  ['clap', 8, [2, 4, 6]],
  ['bonk', 8, [2, 3, 4, 4.5, 5, 6, 7]],
  ['flip', 8, [2, 4, 5, 6, 7]],
  ['rocket', 8, [3, 7]],
  ['guitar', 8, [[2, 4], [2.5, 5], [3, 6], [4, 7], [5, 6], [6, 5], [8, 5]]],
]
/** How many beats before a click its cue comes. The ball and the pancake are in the air since the click before it, `gap` beats ago. */
const AHEAD: Record<Scene, (gap: number) => number> = {
  guitar: () => 1, punch: () => 1, tennis: gap => Math.min(1, gap / 2), echo: () => 4, jump: () => 2,
  bonk: () => 1, photo: () => 2, clap: () => 1.5, flip: gap => Math.min(2, gap), rocket: () => 3,
}
/** Four beats are counted in. */
const COUNT_IN = 4

export const PARTS: readonly Part[] = SCORE.map(([scene, beats], i) => {
  const from = COUNT_IN + SCORE.slice(0, i).reduce((sum, part) => sum + part[1], 0)
  return { scene, at: from * BEAT, until: (from + beats) * BEAT }
})
export const HITS: readonly Hit[] = SCORE.flatMap(([scene, , beats], i) => {
  const from = PARTS[i]!.at
  const at = beats.map(b => (typeof b === 'number' ? b : b[0]))
  return at.map((beat, n) => ({
    scene, at: from + beat * BEAT, cue: from + (beat - AHEAD[scene](n ? beat - at[n - 1]! : 2)) * BEAT,
    pitch: typeof beats[n] === 'number' ? 0 : (beats[n] as readonly [number, number])[1],
  }))
})
/** The last chord is on the last click; the song ends four beats after. */
export const END = PARTS[PARTS.length - 1]!.until + 4 * BEAT
