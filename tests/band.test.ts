import { expect, test } from 'claude-code/testing'
import { OFF, ON } from '../hooks/bell'

/** Lets background work move on (the kit's clock is not running). */
async function settle(): Promise<void> {
  const later = (globalThis as unknown as { setTimeout: (f: () => void, ms: number) => void }).setTimeout
  for (let i = 0; i < 10; i++) await new Promise<void>(r => later(r, 5))
}

for (const surface of ['desktop', 'terminal', 'vscode', 'mobile'] as const) {
  test(`the band: the checks, the limits, the session and the sound, and nothing else (${surface})`, async ($, on) => {
    const soon = new Date(Date.now() + 40 * 60_000 - 1000).toISOString()
    on('fs.read', async () => ({ value: JSON.stringify({ scripts: { dev: 'vite', build: 'vite build' } }) }))
    on('fs.list', async () => ({ value: [] }) as never)
    on('settings.read', async () => ({ value: { enabledPlugins: { 'ponytail@ponytail': true } } }) as never)
    on('session.cwd', async () => ({ value: 'C:/Dev/Nau' }))
    on('process.run', async (_$: unknown, e: { argv: readonly string[] }) => {
      const cmd = e.argv.join(' ')
      const ok = (stdout = '') => ({ value: { exitCode: 0, stdout, stderr: '' } }) as never
      if (cmd === 'git rev-parse --is-inside-work-tree') return ok('true\n')
      if (cmd === 'git remote get-url origin') return ok('https://github.com/yirasso/nau.git\n')
      return ok('')
    })
    on('session.usage', async () => ({ value: { startedAt: 0, context: {}, rateLimits: [{ kind: 'five_hour', percentUsed: 92, resetsAt: soon }, { kind: 'seven_day', percentUsed: 40 }] } }) as never)
    on('session.start', async () => ({ cwd: 'C:/Dev/Nau' }) as never)

    await $.session.start({ cwd: 'C:/Dev/Nau', surface, isInteractive: true } as never)
    const ui = await $.ui.mount({ plugin: 'claudify', surface, component: 'AbovePrompt', props: { hasSurvey: false, isWorking: false } as never })
    expect((await ui.findAll({ type: 'Button' })).map(b => b.key)).toEqual(surface === 'desktop' ? [] : ['notify:toggle'])
    const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text)
    const line = texts.join(' ')
    expect(line).toContain('● GitHub ○ graphify ● Ponytail')
    // From 70% a limit says how long until it resets.
    expect(line).toContain(surface === 'desktop' ? '5h 92% resets in 40m Week 40% Session +0%' : '5h ███████░ 92% resets in 40m Week ███░░░░░ 40% Session +0%')
    // On the desktop the two limits are drawn, and the bell: its room, at rest and bigger, under a clear area to click.
    if (surface === 'desktop') {
      expect((await ui.findAll({ type: 'Svg' })).length).toBe(5)
      expect((await ui.findAll({ type: 'Client' })).map(c => c.key)).toEqual(['notify:toggle'])
    }
  })
}

for (const [label, files, ahead, behind, color] of [
  ['in step', 0, 0, 0, 'success'],
  ['with work to send', 2, 1, 0, 'warning'],
  ['with commits to pull', 0, 0, 3, 'warning'],
] as const) {
  test(`GitHub's dot ${label}: ${color}`, async ($, on) => {
    on('fs.read', async () => ({ deny: 'ENOENT' }) as never)
    on('fs.list', async () => ({ value: [] }) as never)
    on('settings.read', async () => ({ value: {} }) as never)
    on('session.cwd', async () => ({ value: 'C:/Dev/Nau' }))
    const ran: string[] = []
    on('process.run', async (_$: unknown, e: { argv: readonly string[] }) => {
      const cmd = e.argv.join(' ')
      ran.push(cmd)
      const ok = (stdout = '') => ({ value: { exitCode: 0, stdout, stderr: '' } }) as never
      if (cmd === 'git rev-parse --is-inside-work-tree') return ok('true\n')
      if (cmd === 'git remote get-url origin') return ok('https://github.com/yirasso/nau.git\n')
      if (cmd === 'git status --porcelain') return ok(Array.from({ length: files }, (_, i) => ` M src/f${i}.ts`).join('\n'))
      if (cmd === 'git rev-list --count HEAD --not --remotes') return ok(`${ahead}\n`)
      if (cmd === 'git rev-list --count HEAD..@{u}') return ok(`${behind}\n`)
      return ok('')
    })
    on('session.usage', async () => ({ value: { startedAt: 0, context: {}, rateLimits: [] } }) as never)
    on('session.start', async () => ({ cwd: 'C:/Dev/Nau' }) as never)

    await $.session.start({ cwd: 'C:/Dev/Nau', surface: 'desktop', isInteractive: true } as never)
    const ui = await $.ui.mount({ plugin: 'claudify', surface: 'desktop', component: 'AbovePrompt', props: { hasSurvey: false, isWorking: false } as never })
    const [dot] = await ui.findAll({ type: 'Text' })
    expect((dot as { props?: { color?: string } }).props?.color).toBe(color)
    await settle()
    expect(ran).toContain('git fetch --quiet')
  })
}

test('the band: the week this session used, started over by a weekly reset and by /clear', async ($, on) => {
  on('fs.read', async () => ({ value: '{}' }))
  on('fs.exists', async () => ({ value: false }))
  on('fs.list', async () => ({ value: [] }) as never)
  on('settings.read', async () => ({ value: {} }) as never)
  on('session.cwd', async () => ({ value: 'C:/Dev/Nau' }))
  on('process.run', async () => ({ value: { exitCode: 1, stdout: '', stderr: '' } }) as never)
  on('session.usage', async () => ({ value: { startedAt: 0, context: {}, rateLimits: [{ kind: 'seven_day', percentUsed: 40, resetsAt: '2099-01-08T00:00:00Z' }] } }) as never)
  on('session.measure', async (_$: unknown, e: { changed: string[] }) => ({ changed: e.changed }) as never)
  on('session.end', async () => ({ sessionId: 's' }) as never)
  on('session.start', async () => ({ cwd: 'C:/Dev/Nau' }) as never)
  const week = (percentUsed: number, resetsAt: string) => $.session.measure({ context: {}, rateLimits: [{ kind: 'seven_day', percentUsed, resetsAt }], changed: ['rateLimits'] } as never)

  await $.session.start({ cwd: 'C:/Dev/Nau', surface: 'desktop', isInteractive: true } as never)
  const band = await $.ui.mount({ plugin: 'claudify', surface: 'desktop', component: 'AbovePrompt', props: { hasSurvey: false, isWorking: false } as never })
  const shown = async () => (await band.findAll({ type: 'Text' })).map(t => t.text).join(' ')
  expect(await shown()).toContain('Session +0%')
  await week(43.5, '2099-01-08T00:00:00Z')
  expect(await shown()).toContain('Session +3.5%')
  // The week resets: the count starts over from the new week's reading.
  await week(1, '2099-01-15T00:00:00Z')
  await week(2, '2099-01-15T00:00:00Z')
  expect(await shown()).toContain('Session +1%')
  // A /clear starts it over too.
  await $.session.end({ reason: 'clear', sessionId: 's', resume: {} } as never)
  await week(5, '2099-01-15T00:00:00Z')
  expect(await shown()).toContain('Session +0%')
})

test('the bell turns the done sound for long turns on and off, and sleeps while it is off', async ($, on) => {
  const ran: string[] = []
  on('fs.read', async () => ({ deny: 'ENOENT' }) as never)
  on('env.get', async (_$: unknown, e: { name: string }) => ({ value: e.name === 'OS' ? 'Windows_NT' : undefined }) as never)
  on('settings.read', async () => ({ value: {} }) as never)
  on('session.cwd', async () => ({ value: 'C:/Dev/Nau' }))
  on('fs.list', async () => ({ value: [] }) as never)
  on('process.run', async (_$: unknown, e: { argv: readonly string[] }) => (ran.push(e.argv.join(' ')), { value: { exitCode: 0, stdout: '', stderr: '' } }) as never)
  on('session.usage', async () => ({ value: { startedAt: 0, context: {}, rateLimits: [] } }) as never)
  on('session.start', async () => ({ cwd: 'C:/Dev/Nau' }) as never)
  const stored: Record<string, unknown> = {}
  on('store.get', async (_$: unknown, e: { key: string }) => ({ value: stored[e.key] }) as never)
  on('store.set', async (_$: unknown, e: { key: string; value: unknown }) => ((stored[e.key] = e.value), { value: undefined }) as never)
  on('turn.complete', async () => ({ text: 'done' }) as never)
  const turn = async (ms: number) => {
    await $.turn.complete({ reason: 'answer', answer: 'done', durationMs: ms, isAborted: false, turnId: 't' } as never)
    await settle()
  }
  const chimes = () => ran.filter(c => c.startsWith('powershell.exe') && c.includes('SoundPlayer') && c.includes('done.wav')).length

  await $.session.start({ cwd: 'C:/Dev/Nau', surface: 'desktop', isInteractive: true } as never)
  const ui = await $.ui.mount({ plugin: 'claudify', surface: 'desktop', component: 'AbovePrompt', props: { hasSurvey: false, isWorking: false } as never })
  await turn(20_000)
  expect(chimes()).toBe(0)
  await turn(40_000)
  expect(chimes()).toBe(1)
  const drawn = async () => ((await ui.findAll({ type: 'Svg' })).at(-1) as { props?: { source?: string } } | undefined)?.props?.source
  const awake = await drawn()
  await ui.pointer({ type: 'down', x: 1, y: 1, button: 'left' })
  expect(await drawn()).not.toBe(awake)
  expect(stored.notify).toBe(false)
  expect((await ui.findAll({ type: 'Svg' })).at(-1)).toMatchObject({ props: { alt: 'Sound off' } })
  await turn(90_000)
  expect(chimes()).toBe(1)

})

test('/claudify off hides the band and stops the automatic work; /claudify brings it back', async ($, on) => {
  const stored: Record<string, unknown> = {}
  const ran: string[] = []
  on('fs.read', async () => ({ deny: 'ENOENT' }) as never)
  on('fs.exists', async () => ({ value: true }) as never)
  on('env.get', async () => ({ value: undefined }))
  on('settings.read', async () => ({ value: {} }) as never)
  on('session.cwd', async () => ({ value: 'C:/Dev/Nau' }))
  on('fs.list', async () => ({ value: [] }) as never)
  on('process.run', async (_$: unknown, e: { argv: readonly string[] }) => (ran.push(e.argv.join(' ')), { value: { exitCode: 0, stdout: e.argv.join(' ') === 'git status --porcelain' ? ' M a.ts\n' : '', stderr: '' } }) as never)
  on('session.usage', async () => ({ value: { startedAt: 0, context: {}, rateLimits: [] } }) as never)
  on('store.get', async (_$: unknown, e: { key: string }) => ({ value: stored[e.key] }) as never)
  on('store.set', async (_$: unknown, e: { key: string; value: unknown }) => ((stored[e.key] = e.value), { value: undefined }) as never)
  on('store.delete', async (_$: unknown, e: { key: string }) => (delete stored[e.key], { value: undefined }) as never)
  on('command.register', async () => ({ value: undefined }) as never)
  on('turn.complete', async () => ({ text: 'done' }) as never)
  // The engine's own band, beneath the plugin: an empty box.
  const h = (globalThis as unknown as { h: (type: string, props: object) => unknown }).h
  on('ui.render', async () => h('Box', {}) as never)
  on('session.start', async () => ({ cwd: 'C:/Dev/Nau' }) as never)

  await $.session.start({ cwd: 'C:/Dev/Nau', surface: 'desktop', isInteractive: true } as never)
  const ui = await $.ui.mount({ plugin: 'claudify', surface: 'desktop', component: 'AbovePrompt', props: { hasSurvey: false, isWorking: false } as never })
  expect((await ui.findAll({ type: 'Text' })).length > 0).toBe(true)

  const said = await $.command.run({ command: 'claudify', args: 'off' } as never)
  expect((said as { text?: string }).text).toContain('Claudify is off')
  expect(stored['off:c:/dev/nau']).toBe(true)
  expect((await ui.findAll({ type: 'Text' })).length).toBe(0)
  const before = ran.length
  await $.turn.complete({ reason: 'answer', answer: 'done', durationMs: 1000, isAborted: false, turnId: 't' } as never)
  await settle()
  expect(ran.slice(before).some(c => c.includes('tsc') || c.startsWith('graphify'))).toBe(false)

  await $.command.run({ command: 'claudify', args: '' } as never)
  expect(stored['off:c:/dev/nau']).toBeUndefined()
  expect((await ui.findAll({ type: 'Text' })).length > 0).toBe(true)
})

test('the bell is still until the pointer is over it', async () => {
  for (const bell of [ON, OFF]) {
    expect(bell.rest).not.toContain('animation')
    expect(bell.hover).toContain('animation')
  }
})

test("Claudify's row is above the other mods', whatever order they loaded in", async ($, on) => {
  const row = (plugin: string) => ({ plugin, tree: { type: 'Text', props: {}, children: [plugin] } })
  const seen: string[][] = []
  on('ui.render', { component: 'AbovePromptList' }, async (_$: unknown, e: { props: { rows: readonly { plugin: string }[] } }) => {
    seen.push(e.props.rows.map(r => r.plugin))
    return { type: 'Box', props: {}, children: [] } as never
  })
  for (const [i, plugins] of [['ponytail', 'other', 'claudify'], ['claudify', 'ponytail', 'other'], ['ponytail', 'other']].entries())
    await $.ui.mount({ plugin: 'claudify', surface: 'desktop', component: 'AbovePromptList', requestId: `list:${i}`, props: { rows: plugins.map(row), hasSurvey: false, isWorking: false } as never })
  expect(seen).toEqual([['claudify', 'ponytail', 'other'], ['claudify', 'ponytail', 'other'], ['ponytail', 'other']])
})

test("a session with no reading yet shows the account's last limits, then its own", async ($, on) => {
  const stored: Record<string, unknown> = { limits: [{ kind: 'five_hour', percentUsed: 51 }, { kind: 'seven_day', percentUsed: 7 }] }
  on('store.get', async (_$: unknown, e: { key: string }) => ({ value: stored[e.key] }) as never)
  on('store.set', async (_$: unknown, e: { key: string; value: unknown }) => ((stored[e.key] = e.value), { value: undefined }) as never)
  on('fs.read', async () => ({ deny: 'ENOENT' }) as never)
  on('fs.list', async () => ({ value: [] }) as never)
  on('settings.read', async () => ({ value: {} }) as never)
  on('session.cwd', async () => ({ value: 'C:/Dev/Nau' }))
  on('process.run', async () => ({ value: { exitCode: 1, stdout: '', stderr: '' } }) as never)
  on('session.usage', async () => ({ value: { startedAt: 0, context: {}, rateLimits: [] } }) as never)
  on('session.start', async () => ({ cwd: 'C:/Dev/Nau' }) as never)
  on('session.measure', async () => ({ changed: ['cost'] }) as never)
  await $.session.start({ cwd: 'C:/Dev/Nau', surface: 'desktop', isInteractive: true } as never)
  const ui = await $.ui.mount({ plugin: 'claudify', surface: 'desktop', component: 'AbovePrompt', props: { hasSurvey: false, isWorking: false } as never })
  const texts = async () => (await ui.findAll({ type: 'Text' })).map(t => t.text)
  expect(await texts()).toContain('51%')
  // Not this session's reading, so it says nothing of what the session used.
  expect(await texts()).not.toContain('Session')

  await $.session.measure({ context: {}, rateLimits: [{ kind: 'five_hour', percentUsed: 60 }, { kind: 'seven_day', percentUsed: 8 }], changed: ['cost'] } as never)
  expect(await texts()).toContain('60%')
  expect(await texts()).toContain('Session')
  expect(stored.limits).toEqual([{ kind: 'five_hour', percentUsed: 60 }, { kind: 'seven_day', percentUsed: 8 }])
})
