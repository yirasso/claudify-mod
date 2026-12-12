// The sound's button on the desktop: a cousin of the Flows mod's pixel crab, holding a small bell while the sound is
// on and asleep in a nightcap while it is off. Pixel art on a 44 by 36 grid, drawn at one pixel a cell so that its
// shading, eyes and cheeks fit, and moved by CSS inside the SVG.

const CLAY = '#D97757'
const LIGHT = '#EC9C7F'
const SHADE = '#B8593C'
const CHEEK = '#F4A79B'
const INK = '#2A1C18'
const WHITE = '#FFFFFF'
const BRASS = '#F0B93A'
const GLEAM = '#FFE59A'
const BRONZE = '#BF8420'
const CAP = '#5B8DD9'
const CAP_SHADE = '#3F6DB5'
/** Not white: it has to show on the light theme too. */
const WOOL = '#D3DFF3'
const WOOL_SHADE = '#A9BCDD'
const SLEEP = '#8f8d87'

const WIDTH = 44
const HEIGHT = 36
export const SIZE = { width: WIDTH, height: HEIGHT }

const rect = (x: number, y: number, w: number, h: number, color: string): string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`
/** Rows one under the other from `y`, each `[first cell, cells]`. */
const rows = (y: number, color: string, spans: readonly (readonly [number, number])[]): string => spans.map(([x, w], i) => rect(x, y + i, w, 1, color)).join('')
const svg = (css: string, inner: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" shape-rendering="crispEdges"><style>${css}</style>${inner}</svg>`

/** A round body: lit from the top left, in shade along the bottom and the right. */
function body(x: number, y: number, w: number, h: number): string {
  const inset = (i: number): number => [5, 3, 2, 1, 1][i] ?? [4, 2, 1][h - 1 - i] ?? 0
  const all = Array.from({ length: h }, (_, i) => [x + inset(i), w - 2 * inset(i)] as const)
  return (
    rows(y, CLAY, all) +
    rows(y + h - 3, SHADE, all.slice(-3)) +
    rows(y + 3, SHADE, all.slice(3, -3).map(([a, n]) => [a + n - 1, 1] as const)) +
    rows(y + 1, LIGHT, [[x + 5, 8], [x + 3, 5], [x + 2, 3], [x + 2, 2]])
  )
}

/** A foot or a resting paw, its underside in shade. */
const paw = (x: number, y: number, w: number, h: number): string => rect(x, y, w, h, CLAY) + rect(x, y + h - 1, w, 1, SHADE)
const cheeks = (left: number, right: number, y: number): string => rect(left, y, 3, 2, CHEEK) + rect(right, y, 3, 2, CHEEK)

/** An open eye: round, with two glints. */
const eye = (x: number, y: number): string => rect(x + 1, y, 2, 6, INK) + rect(x, y + 1, 4, 4, INK) + rect(x + 1, y + 1, 2, 2, WHITE) + rect(x + 2, y + 4, 1, 1, '#A08378')

const BELL =
  rect(35, 1, 3, 1, BRONZE) + rect(35, 2, 1, 1, BRONZE) + rect(37, 2, 1, 1, BRONZE) +
  rows(3, BRASS, [[35, 3], [34, 5], [33, 7], [33, 7], [33, 7], [32, 9]]) +
  rect(34, 5, 1, 3, GLEAM) + rect(35, 4, 1, 1, GLEAM) +
  rect(38, 5, 2, 3, BRONZE) + rect(39, 8, 2, 1, BRONZE) +
  rect(31, 9, 11, 1, BRONZE) + rect(35, 10, 3, 2, BRONZE)

/** Awake: it blinks now and then, and rings the bell twice before it rests. */
export const AWAKE = svg(
  '.b{transform-box:fill-box;transform-origin:50% 100%;animation:r 6s ease-in-out infinite}@keyframes r{0%,12%,100%{transform:rotate(0)}2%,6%,10%{transform:rotate(12deg)}4%,8%{transform:rotate(-12deg)}}' +
    '.l{opacity:0;animation:l 5s steps(1) infinite}@keyframes l{0%,100%{opacity:0}90%{opacity:1}94%{opacity:0}}',
  [12, 17, 22, 27].map(x => paw(x, 30, 3, 4)).join('') +
    body(9, 13, 24, 18) +
    // The left claw rests on its side; the right one is up with the bell.
    rows(21, CLAY, [[6, 3], [5, 5], [5, 5], [5, 5]]) + rect(6, 25, 3, 1, SHADE) + rect(6, 22, 1, 1, LIGHT) +
    rect(33, 19, 3, 3, CLAY) + rect(33, 22, 2, 1, SHADE) +
    `<g class="b">${BELL}</g>` +
    rows(12, CLAY, [[35, 3], [34, 5], [34, 5], [34, 5], [34, 5], [34, 4], [34, 3]]) + rect(35, 13, 1, 2, LIGHT) + rect(38, 14, 1, 3, SHADE) +
    eye(13, 18) + eye(25, 18) +
    `<g class="l">${rect(13, 18, 4, 6, CLAY) + rect(25, 18, 4, 6, CLAY) + rect(13, 21, 4, 1, INK) + rect(25, 21, 4, 1, INK)}</g>` +
    cheeks(10, 29, 24) +
    rect(19, 23, 1, 1, INK) + rect(20, 24, 2, 1, INK) + rect(22, 23, 1, 1, INK),
)

/** A pixel z, `n` cells wide. */
const z = (x: number, y: number, n: number): string =>
  rect(x, y, n, 1, SLEEP) + Array.from({ length: n - 2 }, (_, i) => rect(x + n - 2 - i, y + 1 + i, 1, 1, SLEEP)).join('') + rect(x, y + n - 1, n, 1, SLEEP)

/** A shut eye, its lashes down. */
const shut = (x: number, y: number): string => rect(x, y, 1, 1, INK) + rect(x + 1, y + 1, 3, 1, INK) + rect(x + 4, y, 1, 1, INK)

const NIGHTCAP =
  rows(9, CAP, [[19, 8], [16, 14], [14, 18], [13, 20], [12, 18], [11, 20], [10, 21]]) +
  rows(11, CAP_SHADE, [[27, 5], [28, 5], [30, 4], [31, 3]]) +
  rect(17, 11, 3, 1, '#8DB2EC') + rect(15, 12, 3, 1, '#8DB2EC') +
  rect(9, 16, 22, 2, WOOL) + rect(10, 18, 20, 1, WOOL_SHADE) +
  rows(15, WOOL, [[32, 3], [31, 5], [31, 5], [32, 3]]) + rect(32, 18, 3, 1, WOOL_SHADE)

/** Asleep: settled on its paws, breathing slowly, two z's rising in turn. */
export const ASLEEP = svg(
  '.z{animation:z 4s ease-in-out infinite}.y{animation-delay:-2s}@keyframes z{0%,100%{opacity:.3}50%{opacity:1}}.h{animation:h 4s steps(1) infinite}@keyframes h{50%{transform:translateY(1px)}}',
  `<g class="h">${body(7, 15, 26, 18)}${shut(12, 23)}${shut(23, 23)}${cheeks(9, 28, 26)}${rect(19, 26, 2, 2, INK)}${NIGHTCAP}</g>` +
    paw(11, 31, 5, 3) + paw(24, 31, 5, 3) + rect(12, 31, 2, 1, LIGHT) + rect(25, 31, 2, 1, LIGHT) +
    `<g class="z">${z(35, 8, 4)}</g><g class="z y">${z(38, 1, 5)}</g>`,
)
