import { expect, test } from 'claude-code/testing'
import { START, click, step, verdict, type Game } from '../hooks/game'
import { END, HITS, PARTS } from '../hooks/song'

const RUN: Game = { ...START, phase: 'run' }
/** Plays until `until`, clicking each of the song's clicks `late` ms after its time. */
function play(until: number, late: number): Game {
  let g = RUN
  for (const hit of HITS) if (hit.at + late < until) g = click(step(g, hit.at + late - 20), hit.at + late)
  return step(g, until)
}

test('the song: every click is inside its part, told of before it is due, and apart enough to be clicked', async () => {
  expect([...new Set(PARTS.map(p => p.scene))].sort()).toEqual(['bonk', 'catch', 'clap', 'echo', 'fish', 'flip', 'guitar', 'gulp', 'jump', 'photo', 'pop', 'punch', 'rocket', 'stamp', 'tennis'])
  HITS.forEach((hit, i) => {
    const part = PARTS.find(p => p.scene === hit.scene && p.at <= hit.cue && hit.at <= p.until)
    expect(part).toBeTruthy()
    expect(hit.cue).toBeLessThan(hit.at)
    // No click can be taken for the one beside it.
    if (i) expect(hit.at - HITS[i - 1]!.at).toBeGreaterThan(280)
  })
  // It gets harder as it goes, and for every game alike: the beat quickens, and the clicks of a part never get fewer. The bird's are its own.
  const parts = PARTS.map(p => ({ ...p, clicks: HITS.filter(h => h.at >= p.at && h.at < p.until).length })).filter(p => p.scene !== 'echo')
  parts.slice(1).forEach((p, i) => {
    expect(p.beat).toBeLessThan(parts[i]!.beat)
    expect(p.clicks).toBeGreaterThanOrEqual(parts[i]!.clicks)
  })
  expect([parts[0]!.clicks, parts[parts.length - 1]!.clicks]).toEqual([3, 6])
})

test('a click in time scores, more when it is on time and in a row; the song ends the game', async () => {
  // All of it on time: the first nine are worth 100 each, and every ten in a row raise that, up to four times.
  const all = play(END, 0)
  expect([all.phase, all.streak, all.marks.length, verdict(all.marks)]).toEqual(['over', HITS.length, HITS.length, 'Superb!'])
  expect(all.score).toBe(100 * (9 + 10 * 2 + 10 * 3 + (HITS.length - 29) * 4))
  // Late, but near enough: half.
  const late = play(HITS[0]!.at + 110, 100)
  expect([late.marks, late.score]).toEqual([['Good'], 50])
  // A click with none near loses the streak and nothing else.
  const at = HITS[3]!.at
  const four = play(at + 1, 0)
  expect(four.streak).toBe(4)
  const stray = click(four, at + 200)
  expect([stray.streak, stray.marks.length, stray.score]).toEqual([0, 4, four.score])

  // Left alone, every click is missed and it still plays to the end.
  const alone = step(RUN, END)
  expect([alone.phase, alone.score, verdict(alone.marks)]).toEqual(['over', 0, 'Try again'])
  expect(alone.marks.every(m => m === 'Miss')).toBe(true)
})

test('the game floats over the band, plays the song and the clicks, can be muted and keeps the best score', async ($, on) => {
  const stored: Record<string, unknown> = { 'best:song': 12 }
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
  // The players: a process for the song and one for the clicks, each told what to play on a line.
  const told: string[] = []
  let opened = 0
  let closed = 0
  on('process.open', async () => (opened++, { value: { token: `player${opened}` } }) as never)
  on('process.read', async () => ({ value: { stream: 'stdout', text: 'song' } }) as never)
  on('process.send', async (_$: unknown, e: { text: string }) => (told.push(e.text), { value: undefined }) as never)
  on('process.close', async () => (closed++, { value: undefined }) as never)
  on('session.usage', async () => ({ value: { startedAt: 0, context: {}, rateLimits: [] } }) as never)
  on('session.start', async () => ({ cwd: 'C:/Dev/Nau' }) as never)
  // Where in the song a game begins: the plugin's clock is the test's, and the game's is the real one.
  let into = 0
  on('clock.now', async () => ({ value: Date.now() - into - 40 }) as never)
  await $.session.start({ cwd: 'C:/Dev/Nau', surface: 'desktop', isInteractive: true } as never)

  const props = { maxColumns: 20, floatRows: 14, floatColumns: 140, isWorking: false, view: {} } as never
  const begin = async (ms: number) => {
    into = ms
    const ui = await $.ui.mount({ plugin: 'claudify', surface: 'desktop', component: 'BesidePrompt', requestId: `game:${ms}`, props })
    await ui.resize({ columns: 98, rows: 6 })
    const line = async () => (await ui.findAll({ type: 'Text', in: 'game' })).map(t => t.text).join(' ')
    expect(await line()).toBe('')
    await ui.pointer({ type: 'down', x: 4, y: 4, button: 'left' })
    await ui.advance(60)
    return { ui, line }
  }

  const first = await begin(0)
  expect(await first.line()).toContain('Get ready')
  expect(await first.line()).toContain('HI 000012')
  expect([opened, told]).toEqual([2, ['song\n']])
  // Each of the games is drawn in its turn.
  for (const [scene, word] of [
    ['guitar', 'Play!'], ['tennis', 'Return!'], ['echo', 'Listen'], ['jump', 'Jump!'], ['bonk', 'Bonk!'],
    ['photo', 'Snap!'], ['clap', 'Clap'], ['flip', 'Flip!'], ['rocket', 'launch'], ['pop', 'Pop'],
    ['catch', 'Catch!'], ['stamp', 'Stamp!'], ['fish', 'Reel'], ['gulp', 'Gulp!'],
  ] as const)
    expect(await (await begin(PARTS.find(p => p.scene === scene)!.at + 500)).line()).toContain(word)

  // The song's last click, on time, and then its end two seconds later.
  const last = await begin(HITS[HITS.length - 1]!.at - 60)
  await last.ui.pointer({ type: 'down', x: 40, y: 4, button: 'left' })
  await last.ui.advance(40)
  // The game's clock is the real one, and a busy computer can make the click late.
  expect(await last.line()).toMatch(/Perfect|Good/)
  expect(told.slice(-2)).toEqual(['song\n', `${HITS[HITS.length - 1]!.pitch}\n`])
  await new Promise<void>(r => (globalThis as unknown as { setTimeout: (f: () => void, ms: number) => void }).setTimeout(r, END - HITS[HITS.length - 1]!.at + 60))
  await last.ui.advance(40)
  expect(await last.line()).toContain('Try again')
  expect(stored['best:song']).toBeGreaterThanOrEqual(50)

  // The cross, at the right, closes the game: back to the mascot alone, with nothing left playing.
  const jump = await begin(PARTS.find(p => p.scene === 'jump')!.at + 700)
  const open = closed
  await jump.ui.pointer({ type: 'down', x: 96, y: 0, button: 'left' })
  await jump.ui.advance(40)
  expect([await jump.line(), closed - open]).toEqual(['', 2])

  // The speaker, beside it, mutes the game, its song too, and is no click on the beat.
  const punch = await begin(PARTS.find(p => p.scene === 'punch')!.at + 500)
  expect(await punch.line()).toContain('Punch!')
  const before = closed
  await punch.ui.pointer({ type: 'down', x: 92, y: 0, button: 'left' })
  await punch.ui.advance(40)
  expect([stored.muted, closed - before]).toEqual([true, 2])
})
