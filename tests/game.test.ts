import { expect, test } from 'claude-code/testing'
import { click, score, step, type Game } from '../hooks/game'

const START: Game = { phase: 'idle', t: 0, blink: false, distance: 0, y: 0, v: 0, wants: -1, obstacles: [], next: 160 }

test('the run: a click jumps and lands, an obstacle ends it, and a jump in time clears it', async () => {
  let g = click(START)
  expect(g.phase).toBe('run')
  g = click(g)
  let top = 0
  let ms = 0
  do {
    g = step(g, 20, 400, () => 0.5)
    top = Math.max(top, g.y)
    ms += 20
  } while (g.y > 0)
  expect(top > 22 && top < 27).toBe(true)
  expect(ms > 560 && ms < 700).toBe(true)

  // Left alone it runs into the first bug; then clicks wait a moment, so that a late jump does not start the next run.
  let idle = click(START)
  for (let i = 0; i < 2000 && idle.phase === 'run'; i++) idle = step(idle, 20, 400, () => 0.5)
  expect(idle.phase).toBe('over')
  expect(click(idle)).toBe(idle)
  expect(click({ ...idle, t: 500 }).phase).toBe('run')

  // Someone who jumps at the right time keeps going, through every kind of obstacle, at every speed.
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  let good = click(START)
  const met = new Set<string>()
  for (let i = 0; i < 9000 && good.phase === 'run'; i++) {
    const pace = Math.min(0.24, 0.12 + good.distance / 90_000)
    good.obstacles.forEach(o => met.add(o.kind))
    if (good.y === 0 && good.obstacles.some(o => o.kind !== 'fly' && o.x > 20 && o.x < 34 + pace * 170)) good = click(good)
    good = step(good, 20, 400, random)
  }
  expect([...met].sort()).toEqual(['bug', 'fly', 'limit'])
  expect(good.phase).toBe('run')
  expect(score(good)).toBeGreaterThan(1000)
})

test('the game floats over the band, starts on a click and keeps the best score', async ($, on) => {
  const stored: Record<string, unknown> = { best: 12 }
  on('store.get', async (_$: unknown, e: { key: string }) => ({ value: stored[e.key] }) as never)
  on('store.set', async (_$: unknown, e: { key: string; value: unknown }) => {
    stored[e.key] = e.value
    return { value: undefined } as never
  })
  on('fs.read', async () => ({ deny: 'ENOENT' }) as never)
  on('fs.list', async () => ({ value: [] }) as never)
  on('settings.read', async () => ({ value: {} }) as never)
  on('session.cwd', async () => ({ value: 'C:/Dev/Nau' }))
  on('process.run', async () => ({ value: { exitCode: 1, stdout: '', stderr: '' } }) as never)
  on('session.usage', async () => ({ value: { startedAt: 0, context: {}, rateLimits: [] } }) as never)
  on('session.start', async () => ({ cwd: 'C:/Dev/Nau' }) as never)
  await $.session.start({ cwd: 'C:/Dev/Nau', surface: 'desktop', isInteractive: true } as never)

  const props = { maxColumns: 20, floatRows: 14, floatColumns: 140, isWorking: false, view: {} } as never
  const ui = await $.ui.mount({ plugin: 'claudify', surface: 'desktop', component: 'BesidePrompt', props })
  expect((await ui.findAll({ type: 'Client' })).map(c => c.key)).toEqual(['game'])
  const line = async () => (await ui.findAll({ type: 'Text', in: 'game' })).map(t => t.text).join(' ')
  await ui.resize({ columns: 98, rows: 6 })
  expect(await line()).toBe('')
  await ui.pointer({ type: 'down', x: 4, y: 4, button: 'left' })
  await ui.advance(1000)
  expect(await line()).toContain('HI 00012')
  expect(await line()).not.toContain('Game over')
  for (let i = 0; i < 40 && !(await line()).includes('Game over'); i++) await ui.advance(500)
  expect(await line()).toContain('Game over')
  expect(stored.best as number).toBeGreaterThan(12)
})
