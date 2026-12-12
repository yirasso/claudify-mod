import { expect, test } from 'claude-code/testing'

/** A repo on GitHub whose graph is older than a commit (or not), with graphify's rule in CLAUDE.md (or not). */
for (const [label, stale, rule, dot] of [
  ['current', false, true, 'success'],
  ['older than a commit', true, true, 'warning'],
  ['not named in CLAUDE.md', false, false, 'warning'],
] as const) {
  test(`graphify's dot: ${dot} with a graph ${label}`, async ($, on) => {
    on('fs.read', async (_$: unknown, e: { path: string }) => (rule && e.path.endsWith('CLAUDE.md') ? { value: '# Nau\n\n## graphify\n' } : { deny: 'ENOENT' }) as never)
    on('settings.read', async () => ({ value: {} }) as never)
    on('session.cwd', async () => ({ value: 'C:/Dev/Nau' }))
    on('fs.list', async () => ({ value: [{ name: 'graph.json', kind: 'file', size: 2048, mtimeMs: 1_700_000_000_000, isLink: false }] }) as never)
    let since = ''
    on('process.run', async (_$: unknown, e: { argv: readonly string[] }) => {
      const ok = (stdout = '') => ({ value: { exitCode: 0, stdout, stderr: '' } }) as never
      // The files commits after the graph touched (none on disk here: they count as changed since).
      if (e.argv[1] === 'log' && e.argv.includes('--name-only')) return (since ||= e.argv[2] ?? ''), ok(stale ? 'hooks/register.tsx\n' : '')
      if (e.argv.join(' ') === 'git rev-parse --is-inside-work-tree') return ok('true\n')
      return ok('')
    })
    on('session.usage', async () => ({ value: { startedAt: 0, context: {}, rateLimits: [] } }) as never)
    on('session.start', async () => ({ cwd: 'C:/Dev/Nau' }) as never)

    await $.session.start({ cwd: 'C:/Dev/Nau', surface: 'desktop', isInteractive: true } as never)
    const ui = await $.ui.mount({ plugin: 'claudify', surface: 'desktop', component: 'AbovePrompt', props: { hasSurvey: false, isWorking: false } as never })
    // The commits are read from the graph's own date.
    expect(since).toBe('--since=@1700000000')
    const lit = (await ui.findAll({ type: 'Text' })).find(t => t.text === '●') as { props?: { color?: string } } | undefined
    expect(lit?.props?.color).toBe(dot)
    const line = (await ui.findAll({ type: 'Text' })).map(t => t.text).join(' ')
    expect(line).toContain(dot === 'success' ? 'graphify ○' : stale ? 'graphify out of date ○' : 'graphify not in CLAUDE.md ○')
  })
}

test('graphify follows the work: code a turn changed goes in with no model; a commit with docs, and a pull, come in by themselves', async ($, on) => {
  const files: Record<string, string> = { 'C:/Dev/Nau/README.md': '# Nau' }
  const key = (path: string) => path.replace(/\\/g, '/')
  on('fs.read', async (_$: unknown, e: { path: string }) => (key(e.path) in files ? { value: files[key(e.path)] } : { deny: 'ENOENT' }) as never)
  on('fs.write', async (_$: unknown, e: { path: string; text: string }) => ((files[key(e.path)] = e.text), { value: undefined }) as never)
  on('fs.exists', async () => ({ value: false }))
  on('env.get', async (_$: unknown, e: { name: string }) => ({ value: e.name === 'USERPROFILE' ? 'C:/Users/T' : undefined }) as never)
  files['C:/Users/T/.claude/skills/graphify/references/extraction-spec.md'] = '```\nFiles (chunk CHUNK_NUM of TOTAL_CHUNKS):\nFILE_LIST\n```'
  on('settings.read', async () => ({ value: {} }) as never)
  on('session.cwd', async () => ({ value: 'C:/Dev/Nau' }))
  on('fs.list', async () => ({ value: [{ name: 'graph.json', kind: 'file', size: 2048, mtimeMs: Date.now(), isLink: false }] }) as never)
  let head = 'aaa'
  let tree = ''
  const ran: string[] = []
  on('process.run', async (_$: unknown, e: { argv: readonly string[] }) => {
    const cmd = e.argv.join(' ')
    ran.push(cmd)
    const ok = (stdout = '') => ({ value: { exitCode: 0, stdout, stderr: '' } }) as never
    if (cmd === 'git rev-parse --is-inside-work-tree') return ok('true\n')
    if (cmd === 'git rev-parse HEAD') return ok(`${head}\n`)
    if (cmd === 'git status --porcelain') return ok(tree)
    if (cmd.startsWith('git log -1 --format=%ct')) return ok('1700000000\n')
    if (cmd === 'git diff --name-only bbb ccc') return ok('src/app.ts\n')
    if (cmd === 'git diff --name-only aaa bbb') return ok('src/app.ts\nREADME.md\n')
    if (cmd.startsWith('git log --since') && cmd.includes('--name-only')) return ok(head === 'bbb' ? 'src/app.ts\nREADME.md\n' : '')
    if (cmd === 'graphify hook status') return ok('post-commit: not installed\n')
    return ok('')
  })
  on('session.usage', async () => ({ value: { startedAt: 0, context: {}, rateLimits: [] } }) as never)
  const asked: string[] = []
  on('model.complete', async (_$: unknown, e: { prompt: string }) => (asked.push(e.prompt), { value: { isAnswered: true, text: '{"nodes":[{"id":"readme_nau"}],"edges":[]}', usage: {} } }) as never)
  on('turn.complete', async () => ({ text: 'done' }) as never)
  on('session.start', async () => ({ cwd: 'C:/Dev/Nau' }) as never)
  const settle = async () => {
    const later = (globalThis as unknown as { setTimeout: (f: () => void, ms: number) => void }).setTimeout
    for (let i = 0; i < 20; i++) await new Promise<void>(r => later(r, 5))
  }
  const turn = async () => {
    await $.turn.complete({ reason: 'answer', answer: 'done', durationMs: 1, isAborted: false, turnId: 't' } as never)
    await settle()
  }

  await $.session.start({ cwd: 'C:/Dev/Nau', surface: 'desktop', isInteractive: true } as never)
  // A turn with nothing changed: no rebuild.
  await turn()
  expect(ran.filter(c => c === 'graphify update .').length).toBe(0)
  // A turn that changed code: the code graph is rebuilt, no model.
  tree = ' M src/app.ts\n'
  await turn()
  expect(ran.filter(c => c === 'graphify update .').length).toBe(1)
  expect(asked.length).toBe(0)
  // A commit that changed README.md: its docs go to Sonnet without a button.
  head = 'bbb'
  tree = ''
  await turn()
  expect(asked.some(p => p.includes('C:/Dev/Nau/README.md'))).toBe(true)
  expect(ran.some(c => c.includes('graph_docs.py'))).toBe(true)
  // A pull that brought only code: graphify's hook did not run, so the band rebuilds it, with no model.
  const before = ran.filter(c => c === 'graphify update .').length
  const asks = asked.length
  head = 'ccc'
  await turn()
  expect(ran.filter(c => c === 'graphify update .').length).toBe(before + 1)
  expect(asked.length).toBe(asks)
})

test('a graph update that fails says so in a toast', async ($, on) => {
  on('fs.read', async () => ({ deny: 'ENOENT' }) as never)
  on('settings.read', async () => ({ value: {} }) as never)
  on('session.cwd', async () => ({ value: 'C:/Dev/Nau' }))
  on('fs.list', async () => ({ value: [{ name: 'graph.json', kind: 'file', size: 2048, mtimeMs: Date.now(), isLink: false }] }) as never)
  on('process.run', async (_$: unknown, e: { argv: readonly string[] }) => {
    const cmd = e.argv.join(' ')
    const ok = (stdout = '') => ({ value: { exitCode: 0, stdout, stderr: '' } }) as never
    if (cmd === 'graphify update .') return { value: { exitCode: 1, stdout: '', stderr: 'boom\n' } } as never
    if (cmd === 'git rev-parse --is-inside-work-tree') return ok('true\n')
    if (cmd === 'git status --porcelain') return ok(' M src/app.ts\n')
    return ok('')
  })
  on('session.usage', async () => ({ value: { startedAt: 0, context: {}, rateLimits: [] } }) as never)
  const toasts: string[] = []
  on('ui.toast', async (_$: unknown, e: unknown) => (toasts.push(JSON.stringify(e)), { value: undefined }) as never)
  on('turn.complete', async () => ({ text: 'done' }) as never)
  on('session.start', async () => ({ cwd: 'C:/Dev/Nau' }) as never)

  await $.session.start({ cwd: 'C:/Dev/Nau', surface: 'desktop', isInteractive: true } as never)
  await $.turn.complete({ reason: 'answer', answer: 'done', durationMs: 1, isAborted: false, turnId: 't' } as never)
  for (let i = 0; i < 20 && !toasts.length; i++) await clockless()
  expect(toasts.join()).toContain('graphify update failed: boom')
})

test("graphify's merge driver line moves from a committed .gitattributes to .git/info/attributes", async ($, on) => {
  const files: Record<string, string> = { 'C:/Dev/Nau/.gitattributes': 'graphify-out/graph.json merge=graphify\n' }
  const key = (path: string) => path.replace(/\\/g, '/')
  on('fs.read', async (_$: unknown, e: { path: string }) => (key(e.path) in files ? { value: files[key(e.path)] } : { deny: 'ENOENT' }) as never)
  on('fs.write', async (_$: unknown, e: { path: string; text: string }) => ((files[key(e.path)] = e.text), { value: undefined }) as never)
  on('fs.exists', async () => ({ value: false }))
  on('settings.read', async () => ({ value: {} }) as never)
  on('session.cwd', async () => ({ value: 'C:/Dev/Nau' }))
  on('fs.list', async () => ({ value: [{ name: 'graph.json', kind: 'file', size: 2048, mtimeMs: Date.now(), isLink: false }] }) as never)
  const ran: string[] = []
  on('process.run', async (_$: unknown, e: { argv: readonly string[] }) => {
    const cmd = e.argv.join(' ')
    ran.push(cmd)
    const ok = (stdout = '') => ({ value: { exitCode: 0, stdout, stderr: '' } }) as never
    if (cmd === 'git rev-parse --is-inside-work-tree') return ok('true\n')
    if (cmd === 'graphify hook status') return ok('post-commit: installed\n')
    if (cmd === 'git rev-parse --git-path info/attributes') return ok('.git/info/attributes\n')
    return ok('')
  })
  on('session.usage', async () => ({ value: { startedAt: 0, context: {}, rateLimits: [] } }) as never)
  on('session.start', async () => ({ cwd: 'C:/Dev/Nau' }) as never)

  await $.session.start({ cwd: 'C:/Dev/Nau', surface: 'desktop', isInteractive: true } as never)
  for (let i = 0; i < 20 && !ran.includes('git rm -q .gitattributes'); i++) await clockless()
  expect(files['C:/Dev/Nau/.git/info/attributes']).toBe('graphify-out/graph.json merge=graphify\n')
  expect(ran).toContain('git rm -q .gitattributes')
})

/** Lets background work move on without the clock. */
async function clockless(): Promise<void> {
  const later = (globalThis as unknown as { setTimeout: (f: () => void, ms: number) => void }).setTimeout
  await new Promise<void>(r => later(r, 5))
}
