// The sound's button on the desktop: the pixel crab of the Flows mod, ringing a small bell while the sound is on
// and asleep while it is off. Rects on a grid, moved by CSS inside the SVG.

const CLAY = '#D97757'
const INK = '#1F1E1D'
const BRASS = '#E3A82B'
const SLEEP = '#8f8d87'

const rect = (x: number, y: number, w: number, h: number, color: string): string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`
const svg = (css: string, inner: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="32" viewBox="1 2 30 24" shape-rendering="crispEdges"><style>${css}</style>${inner}</svg>`

/** The body and the eyes' row, `y` cells down from the top of the standing crab. */
const body = (y: number): string => rect(8, 10 + y, 14, 1, CLAY) + rect(7, 11 + y, 16, 10, CLAY) + rect(8, 21 + y, 14, 1, CLAY)
const legs = (y: number, h: number): string => [9, 13, 16, 20].map(x => rect(x, y, 2, h, CLAY)).join('')

/** Awake, a bell in its raised claw; it rings twice, then rests. */
export const AWAKE = svg(
  '.b{transform-box:fill-box;transform-origin:50% 100%;animation:r 6s ease-in-out infinite}@keyframes r{0%,12%,100%{transform:rotate(0)}2%,6%,10%{transform:rotate(14deg)}4%,8%{transform:rotate(-14deg)}}',
  body(0) +
    legs(22, 3) +
    rect(11, 14, 2, 3, INK) +
    rect(17, 14, 2, 3, INK) +
    rect(4, 15, 3, 2, CLAY) +
    rect(2, 12, 3, 3, CLAY) +
    rect(23, 15, 3, 2, CLAY) +
    rect(25, 12, 3, 3, CLAY) +
    `<g class="b">${rect(26, 3, 1, 1, BRASS) + rect(25, 4, 3, 1, BRASS) + rect(24, 5, 5, 4, BRASS) + rect(23, 9, 7, 1, BRASS) + rect(26, 10, 1, 2, '#A8741A')}</g>`,
)

/** A pixel z, `n` cells wide. */
const z = (x: number, y: number, n: number): string =>
  rect(x, y, n, 1, SLEEP) + Array.from({ length: n - 2 }, (_, i) => rect(x + n - 2 - i, y + 1 + i, 1, 1, SLEEP)).join('') + rect(x, y + n - 1, n, 1, SLEEP)

/** Asleep: sunk on its legs, claws down, eyes shut, two z's rising in turn. */
export const ASLEEP = svg(
  '.z{animation:z 4s ease-in-out infinite}.y{animation-delay:-2s}@keyframes z{0%,100%{opacity:.35}50%{opacity:1}}',
  body(2) + legs(24, 1) + rect(10, 17, 4, 1, INK) + rect(16, 17, 4, 1, INK) + rect(4, 19, 3, 2, CLAY) + rect(3, 21, 3, 3, CLAY) + rect(23, 19, 3, 2, CLAY) + rect(24, 21, 3, 3, CLAY) + `<g class="z">${z(21, 7, 4)}</g><g class="z y">${z(25, 2, 5)}</g>`,
)
