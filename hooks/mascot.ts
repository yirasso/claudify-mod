// The sound's button on the desktop: a cousin of the Flows mod's pixel crab, holding a bell over its head while the
// sound is on and asleep in a nightcap while it is off. Pixel art on a 40 by 36 grid, drawn at one pixel a cell so that
// its shading, eyes and cheeks fit, and moved by CSS inside the SVG. Each comes at rest and, for under the pointer, a
// little bigger on the same canvas.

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
const CAP_LIGHT = '#8DB2EC'
const CAP_SHADE = '#3F6DB5'
/** Not white: it has to show on the light theme too. */
const WOOL = '#D3DFF3'
const WOOL_SHADE = '#A9BCDD'
const SLEEP = '#8f8d87'

const WIDTH = 40
const HEIGHT = 36
/** How much it grows under the pointer; more would cut the bell at the canvas's edge. */
const GROWTH = 1.12
export const SIZE = { width: WIDTH, height: HEIGHT }
export type Drawing = { rest: string; hover: string }

const rect = (x: number, y: number, w: number, h: number, color: string): string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`
/** Rows one under the other from `y`, each `[first cell, cells]`. */
type Spans = readonly (readonly [number, number])[]
const rows = (y: number, color: string, spans: Spans): string => spans.map(([x, w], i) => rect(x, y + i, w, 1, color)).join('')
const mirrored = (spans: Spans): Spans => spans.map(([x, w]) => [WIDTH - x - w, w] as const)

function drawing(css: string, inner: string): Drawing {
  const svg = (scale: number): string => {
    const [w, h] = [WIDTH / scale, HEIGHT / scale]
    const box = [(WIDTH - w) / 2, (HEIGHT - h) / 2, w, h].map(n => Number(n.toFixed(2))).join(' ')
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="${box}" shape-rendering="crispEdges"><style>${css}</style>${inner}</svg>`
  }
  return { rest: svg(1), hover: svg(GROWTH) }
}
/** Nothing drawn: it holds the mascot's room in the band. */
export const ROOM = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}"></svg>`

/** A round body: lit from the top left, in shade along the bottom and the right. */
function body(x: number, y: number, w: number, h: number): string {
  const inset = (i: number): number => [5, 3, 2, 1, 1][i] ?? [4, 2, 1][h - 1 - i] ?? 0
  const all = Array.from({ length: h }, (_, i) => [x + inset(i), w - 2 * inset(i)] as const)
  return (
    rows(y, CLAY, all) +
    rows(y + h - 3, SHADE, all.slice(-3)) +
    rows(y + 3, SHADE, all.slice(3, -3).map(([a, n]) => [a + n - 1, 1] as const)) +
    rows(y + 1, LIGHT, [[x + 5, 7], [x + 3, 4], [x + 2, 2], [x + 2, 1]])
  )
}

/** A foot or a resting paw, its underside in shade. */
const paw = (x: number, y: number, w: number, h: number): string => rect(x, y, w, h, CLAY) + rect(x, y + h - 1, w, 1, SHADE)
const cheeks = (left: number, right: number, y: number): string => rect(left, y, 3, 2, CHEEK) + rect(right, y, 3, 2, CHEEK)

/** An open eye: round, with two glints. */
const eye = (x: number, y: number): string => rect(x + 1, y, 2, 6, INK) + rect(x, y + 1, 4, 4, INK) + rect(x + 1, y + 1, 2, 2, WHITE) + rect(x + 2, y + 4, 1, 1, '#A08378')

const BELL =
  rect(18, 2, 4, 1, BRONZE) + rect(18, 3, 1, 1, BRONZE) + rect(21, 3, 1, 1, BRONZE) +
  rows(4, BRASS, [[17, 6], [16, 8], [15, 10], [15, 10], [15, 10], [15, 10], [14, 12]]) +
  rect(17, 5, 2, 1, GLEAM) + rect(16, 6, 2, 3, GLEAM) +
  rect(22, 6, 3, 4, BRONZE) + rect(23, 10, 3, 1, BRONZE) +
  rect(13, 11, 14, 1, BRONZE) + rect(18, 12, 4, 2, BRONZE)

/** The left arm, up from the body's side to the bell's rim. */
const ARM: Spans = [[10, 3], [9, 5], [9, 5], [8, 5], [7, 4], [7, 3], [7, 3], [7, 3], [7, 3], [7, 4], [8, 3]]

/** Awake: it blinks now and then, and rings the bell twice before it rests. */
export const AWAKE = drawing(
  '.b{transform-box:fill-box;transform-origin:50% 100%;animation:r 6s ease-in-out infinite}@keyframes r{0%,12%,100%{transform:rotate(0)}2%,6%,10%{transform:rotate(10deg)}4%,8%{transform:rotate(-10deg)}}' +
    '.l{opacity:0;animation:l 5s steps(1) infinite}@keyframes l{0%,100%{opacity:0}90%{opacity:1}94%{opacity:0}}',
  [12, 16, 21, 25].map(x => paw(x, 30, 3, 4)).join('') +
    body(9, 16, 22, 15) +
    `<g class="b">${BELL}</g>` +
    rows(9, CLAY, ARM) + rows(9, CLAY, mirrored(ARM)) +
    rect(10, 10, 2, 1, LIGHT) + rect(8, 13, 1, 4, LIGHT) + rect(32, 13, 1, 5, SHADE) +
    eye(13, 19) + eye(23, 19) +
    `<g class="l">${rect(13, 19, 4, 6, CLAY) + rect(23, 19, 4, 6, CLAY) + rect(13, 22, 4, 1, INK) + rect(23, 22, 4, 1, INK)}</g>` +
    cheeks(10, 27, 25) +
    rect(18, 24, 1, 1, INK) + rect(19, 25, 2, 1, INK) + rect(21, 24, 1, 1, INK),
)

/** A pixel z, `n` cells wide. */
const z = (x: number, y: number, n: number): string =>
  rect(x, y, n, 1, SLEEP) + Array.from({ length: n - 2 }, (_, i) => rect(x + n - 2 - i, y + 1 + i, 1, 1, SLEEP)).join('') + rect(x, y + n - 1, n, 1, SLEEP)

/** A shut eye, its lashes down. */
const shut = (x: number, y: number): string => rect(x, y, 1, 1, INK) + rect(x + 1, y + 1, 3, 1, INK) + rect(x + 4, y, 1, 1, INK)

const NIGHTCAP =
  rows(10, CAP, [[16, 7], [13, 13], [12, 16], [11, 18], [10, 19], [9, 19]]) +
  rows(12, CAP_SHADE, [[24, 4], [25, 4], [27, 3], [28, 2]]) +
  rect(15, 12, 3, 1, CAP_LIGHT) + rect(13, 13, 2, 1, CAP_LIGHT) +
  rect(8, 16, 20, 2, WOOL) + rect(9, 18, 18, 1, WOOL_SHADE) +
  rows(15, WOOL, [[29, 3], [28, 5], [28, 5], [29, 3]]) + rect(29, 18, 3, 1, WOOL_SHADE)

/** Asleep: settled on its paws, breathing slowly, two z's rising in turn. */
export const ASLEEP = drawing(
  '.z{animation:z 4s ease-in-out infinite}.y{animation-delay:-2s}@keyframes z{0%,100%{opacity:.3}50%{opacity:1}}.h{animation:h 4s steps(1) infinite}@keyframes h{50%{transform:translateY(1px)}}',
  `<g class="h">${body(7, 16, 22, 16)}${shut(10, 22)}${shut(21, 22)}${cheeks(8, 25, 25)}${rect(17, 25, 2, 2, INK)}${NIGHTCAP}</g>` +
    paw(10, 31, 5, 3) + paw(21, 31, 5, 3) + rect(11, 31, 2, 1, LIGHT) + rect(22, 31, 2, 1, LIGHT) +
    `<g class="z">${z(30, 9, 4)}</g><g class="z y">${z(32, 3, 5)}</g>`,
)
