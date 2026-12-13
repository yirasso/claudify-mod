// The game's song, as data: which mini game is on at each point, and when its clicks are due. The game (game.tsx) reads
// it, and scripts/song.mjs writes sounds/song.wav from it: change it here, then run that script, so that both agree.

/** A beat in ms. */
export const BEAT = 500
export type Scene = 'guitar' | 'punch' | 'tennis' | 'echo'
/** A click due `at`, and its note in sounds/notes. `cue` is when the player is told of it: the pot thrown, the ball hit back, the bird's note. */
export type Hit = { scene: Scene; at: number; cue: number; pitch: number }
/** A stretch of the song with one mini game. */
export type Part = { scene: Scene; at: number; until: number }

type Beats = readonly (readonly [beat: number, pitch: number])[]
/** Each part: its game, how many beats it lasts, and its clicks, in beats from its start. */
const SCORE: readonly (readonly [Scene, number, Beats])[] = [
  ['guitar', 16, [[2, 2], [3, 3], [4, 4], [5, 3], [6, 2], [7, 1], [8, 0], [10, 1], [10.5, 2], [11, 3], [12, 4], [13, 5], [14, 4], [15, 3]]],
  ['punch', 16, [[2, 0], [4, 0], [6, 0], [7, 0], [8, 0], [10, 0], [11, 0], [12, 0], [13, 0], [14, 0], [15, 0]]],
  ['tennis', 16, [[2, 0], [4, 0], [6, 0], [8, 0], [9, 0], [10, 0], [12, 0], [13, 0], [14, 0], [15, 0]]],
  ['echo', 16, [[4, 2], [5, 3], [6, 4], [12, 4], [13, 3], [13.5, 3], [14, 5]]],
  // Once more, with the games changing twice as fast.
  ['punch', 8, [[2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [6.5, 0], [7, 0]]],
  ['guitar', 8, [[2, 3], [3, 4], [4, 5], [4.5, 4], [5, 3], [6, 4], [7, 2]]],
  ['tennis', 8, [[2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0]]],
  ['echo', 8, [[4, 5], [5, 4], [5.5, 4], [6, 2], [7, 3]]],
  ['punch', 8, [[2, 0], [3, 0], [4, 0], [4.5, 0], [5, 0], [6, 0], [7, 0]]],
  ['guitar', 8, [[2, 4], [2.5, 5], [3, 6], [4, 7], [5, 6], [6, 5], [8, 5]]],
]
/** Four beats are counted in. */
const COUNT_IN = 4

export const PARTS: readonly Part[] = SCORE.map(([scene, beats], i) => {
  const from = COUNT_IN + SCORE.slice(0, i).reduce((sum, part) => sum + part[1], 0)
  return { scene, at: from * BEAT, until: (from + beats) * BEAT }
})
export const HITS: readonly Hit[] = SCORE.flatMap(([scene, , beats], i) =>
  beats.map(([beat, pitch], n) => {
    const gap = n ? beat - beats[n - 1]![0] : 2
    // The bird sings four beats ahead; the pot and the ball set off one beat before, or halfway between two close ones.
    const ahead = scene === 'echo' ? 4 : Math.min(1, scene === 'tennis' ? gap / 2 : 1)
    return { scene, at: PARTS[i]!.at + beat * BEAT, cue: PARTS[i]!.at + (beat - ahead) * BEAT, pitch }
  }),
)
/** The last chord is on the last click; the song ends four beats after. */
export const END = PARTS[PARTS.length - 1]!.until + 4 * BEAT
