import { expect, test } from 'claude-code/testing'
import { START, click, step, type Game } from '../hooks/game'

/** Plays until `until`, clicking each note `late` ms after its time. */
function play(g: Game, until: number, late: number): Game {
  while (g.phase === 'run' && g.t < until) {
    g = step(g, 20, 392)
    if (g.notes[0] && g.t >= g.notes[0].at + late) g = click(g)
  }
  return g
}

test('a note clicked in time scores, more when it is on time and in a row; one left to pass costs a life', async () => {
  const run = click(START)
  expect(run.phase).toBe('run')
  // Every note on time, for four minutes: none is missed, however fast it gets.
  const good = play(run, 240_000, 0)
  expect(good.phase).toBe('run')
  expect(good.lives).toBe(5)
  expect(good.streak).toBe(good.hits)
  expect(good.hits).toBeGreaterThan(300)
  // The first nine are worth 100 each, and from the tenth in a row twice that.
  expect(play(run, 9000, 0).score).toBe(100 * Math.min(9, play(run, 9000, 0).hits) + 200 * Math.max(0, play(run, 9000, 0).hits - 9))
  // Late, but near enough: half.
  const late = play(run, 2400, 100)
  expect([late.hits, late.score, late.said?.text]).toEqual([1, 50, 'Good'])
  // A click with no note near loses the streak and nothing else.
  const stray = click({ ...good, notes: [] })
  expect([stray.streak, stray.lives, stray.score]).toEqual([0, good.lives, good.score])

  // Left alone, five notes pass and it ends; clicks then wait a moment, so that a late one does not start the next game.
  let alone = run
  for (let i = 0; i < 2000 && alone.phase === 'run'; i++) alone = step(alone, 20, 392)
  expect([alone.phase, alone.lives, alone.score]).toEqual(['over', 0, 0])
  expect(click(alone)).toBe(alone)
  expect(click({ ...alone, t: 700 }).phase).toBe('run')
})

test('the game floats over the band, sounds the notes played, can be muted and keeps the best score', async ($, on) => {
  const stored: Record<string, unknown> = { 'best:notes': 12 }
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
  on('env.get', async (_$: unknown, e: { name: string }) => ({ value: e.name === 'OS' ? 'Windows_NT' : undefined }) as never)
  // The player: one process for the game, told each note on a line.
  const told: string[] = []
  let opened = 0
  on('process.open', async () => (opened++, { value: { token: 'player' } }) as never)
  on('process.send', async (_$: unknown, e: { text: string }) => (told.push(e.text), { value: undefined }) as never)
  on('process.end', async () => ({ value: undefined }) as never)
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
  expect(await line()).toContain('HI 000012')
  // The first note is due 2.2 s into the game.
  await ui.advance(1200)
  await ui.pointer({ type: 'down', x: 40, y: 4, button: 'left' })
  await ui.advance(40)
  expect(await line()).toContain('Perfect')
  expect(opened).toBe(1)
  expect(told).toEqual(['2\n'])
  // The speaker, at the right, mutes the game and is no click on a note.
  await ui.pointer({ type: 'down', x: 96, y: 0, button: 'left' })
  expect(stored.muted).toBe(true)
  for (let i = 0; i < 40 && !(await line()).includes('The end'); i++) await ui.advance(500)
  expect(await line()).toContain('The end')
  expect(stored['best:notes']).toBe(100)
})
