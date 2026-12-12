// The sound's button on the desktop: a bell that rings while the sound is on, and sleeps, gray, while it is off. Pixel art
// on a 32 by 32 grid, drawn at one pixel a cell. Each comes at rest, quite still, and, for under the
// pointer, a little bigger on the same canvas and moved by CSS inside the SVG.

const SIDE = 32
/** How much it grows under the pointer. */
const GROWTH = 1.18
export const SIZE = { width: SIDE, height: SIDE }
export type Drawing = { rest: string; hover: string }
type Metal = { fill: string; gleam: string; shade: string; dark: string }

const GOLD: Metal = { fill: '#F0B93A', gleam: '#FFE59A', shade: '#D6962A', dark: '#A8741A' }
const GRAY: Metal = { fill: '#9b9992', gleam: '#bab8b1', shade: '#84827b', dark: '#6b6963' }
const SLEEP = '#8f8d87'

const rect = (x: number, y: number, w: number, h: number, color: string): string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`

function drawing(css: string, inner: string): Drawing {
  const svg = (scale: number, style: string): string => {
    const side = SIDE / scale
    const box = [(SIDE - side) / 2, (SIDE - side) / 2, side, side].map(n => Number(n.toFixed(2))).join(' ')
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE}" height="${SIDE}" viewBox="${box}" shape-rendering="crispEdges">${style}${inner}</svg>`
  }
  return { rest: svg(1, ''), hover: svg(GROWTH, `<style>${css}</style>`) }
}
/** Nothing drawn: it holds the bell's room in the band. */
export const ROOM = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE}" height="${SIDE}" viewBox="0 0 ${SIDE} ${SIDE}"></svg>`

/** Half the dome's width, row by row from its top. */
const DOME = [3, 5, 6, 7, 7, 8, 8, 8, 8, 8, 8, 9, 10]
const dome = (m: Metal): string =>
  rect(14, 5, 4, 1, m.dark) + rect(13, 6, 2, 2, m.dark) + rect(17, 6, 2, 2, m.dark) +
  DOME.map((half, i) => {
    const y = 8 + i
    const shade = Math.max(2, Math.round(half / 2.4))
    return rect(16 - half, y, half * 2, 1, m.fill) + rect(16 + half - shade, y, shade, 1, m.shade)
  }).join('') +
  rect(11, 10, 3, 2, m.gleam) + rect(10, 12, 2, 5, m.gleam) +
  rect(5, 21, 22, 2, m.dark) + rect(6, 21, 8, 1, m.fill)
const clapper = (m: Metal): string => rect(13, 23, 6, 2, m.shade) + rect(14, 25, 4, 1, m.dark)

/** On: under the pointer it swings from its ring, the clapper behind it, without a pause: the clock runs while it is hidden. */
export const ON = drawing(
  '.b,.c{transform-origin:16px 6px;animation:b .6s ease-in-out infinite}.c{animation-name:c}' +
    '@keyframes b{0%,50%,100%{transform:rotate(0)}25%{transform:rotate(13deg)}75%{transform:rotate(-13deg)}}' +
    '@keyframes c{0%,50%,100%{transform:rotate(0)}30%{transform:rotate(19deg)}80%{transform:rotate(-19deg)}}',
  `<g class="c">${clapper(GOLD)}</g><g class="b">${dome(GOLD)}</g>`,
)

/** A pixel z, `n` cells wide. */
const z = (x: number, y: number, n: number): string =>
  rect(x, y, n, 1, SLEEP) + Array.from({ length: n - 2 }, (_, i) => rect(x + n - 2 - i, y + 1 + i, 1, 1, SLEEP)).join('') + rect(x, y + n - 1, n, 1, SLEEP)

/** Off: gray, with two z's; under the pointer it breathes and the z's come and go in turn. */
export const OFF = drawing(
  '.z{animation:z 4s ease-in-out infinite}.y{animation-delay:-2s}@keyframes z{0%,100%{opacity:.3}50%{opacity:1}}.h{animation:h 4s steps(1) infinite}@keyframes h{50%{transform:translateY(1px)}}',
  `<g class="h">${clapper(GRAY)}${dome(GRAY)}</g><g class="z">${z(21, 8, 4)}</g><g class="z y">${z(24, 3, 5)}</g>`,
)
