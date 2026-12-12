import { expect, test, type TestBody } from 'claude-code/testing'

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

const SINCE = 'C:/Dev/Nau/graphify-out/.claudify_docs_since'

/** A repo with graphify's hook installed, whose graph.json is never rebuilt, so a wait for it would last a minute. */
function repo(on: Parameters<TestBody>[1], waiting: string) {
  const r = {
    files: { [SINCE]: waiting, 'C:/Dev/Nau/README.md': '# Nau', 'C:/Users/T/.claude/skills/graphify/references/extraction-spec.md': '```\nFILE_LIST\n```' } as Record<string, string>,
    head: 'aaa',
    /** The files the last commit changed, and those of every commit since the docs began to wait. */
    changed: '',
    logged: 'README.md\n',
    graphAt: 1_700_000_000_000,
    sonnet: true,
    /** `graphify hook install`, in a project without the hook. */
    install: null as (() => void) | null,
    /** What was on record as waiting each time the band slept, waiting for the hook. */
    slept: [] as (string | undefined)[],
    asked: [] as string[],
    ran: [] as string[],
  }
  const key = (path: string) => path.replace(/\\/g, '/')
  on('fs.read', async (_$: unknown, e: { path: string }) => (key(e.path) in r.files ? { value: r.files[key(e.path)] } : { deny: 'ENOENT' }) as never)
  on('fs.write', async (_$: unknown, e: { path: string; text: string }) => ((r.files[key(e.path)] = e.text), { value: undefined }) as never)
  on('fs.exists', async () => ({ value: false }))
  on('fs.stat', async (_$: unknown, e: { path: string }) => (key(e.path).endsWith('graph.json') ? { value: { kind: 'file', size: 2048, mtimeMs: r.graphAt, isLink: false } } : { deny: 'ENOENT' }) as never)
  on('env.get', async (_$: unknown, e: { name: string }) => ({ value: e.name === 'USERPROFILE' ? 'C:/Users/T' : undefined }) as never)
  on('settings.read', async () => ({ value: {} }) as never)
  on('session.cwd', async () => ({ value: 'C:/Dev/Nau' }))
  on('fs.list', async () => ({ value: [{ name: 'graph.json', kind: 'file', size: 2048, mtimeMs: r.graphAt, isLink: false }] }) as never)
  on('process.run', async (_$: unknown, e: { argv: readonly string[] }) => {
    const cmd = e.argv.join(' ')
    r.ran.push(cmd)
    const ok = (stdout = '') => ({ value: { exitCode: 0, stdout, stderr: '' } }) as never
    if (cmd === 'git rev-parse --is-inside-work-tree') return ok('true\n')
    if (cmd === 'git rev-parse HEAD') return ok(`${r.head}\n`)
    if (cmd.startsWith('git log -1 --format=%ct')) return ok('1800000000\n')
    if (cmd.startsWith('git reflog')) return ok('commit: work\n')
    if (cmd.startsWith('git diff --name-only')) return ok(r.changed)
    if (cmd.startsWith('git log --since') && !cmd.includes('exclude')) return ok(r.logged)
    if (cmd === 'graphify hook status') return ok(r.install ? 'post-commit: not installed\n' : 'post-commit: installed\n')
    if (cmd === 'graphify hook install') r.install?.()
    if (cmd === 'git rev-parse --git-path info/attributes') return ok('.git/info/attributes\n')
    return ok('')
  })
  on('clock.sleep', async () => (r.slept.push(r.files[SINCE]), { deny: 'no clock here' }) as never)
  on('session.usage', async () => ({ value: { startedAt: 0, context: {}, rateLimits: [] } }) as never)
  on('model.complete', async (_$: unknown, e: { prompt: string }) => (r.asked.push(e.prompt), { value: r.sonnet ? { isAnswered: true, text: '{"nodes":[{"id":"readme"}]}', usage: {} } : { isAnswered: false, reason: 'rate limited' } }) as never)
  on('ui.toast', async () => ({ value: undefined }) as never)
  on('turn.complete', async () => ({ text: 'done' }) as never)
  on('session.start', async () => ({ cwd: 'C:/Dev/Nau' }) as never)
  return r
}
const START = { cwd: 'C:/Dev/Nau', surface: 'desktop', isInteractive: true } as never
const TURN = { reason: 'answer', answer: 'done', durationMs: 1, isAborted: false, turnId: 't' } as never
const settle = async () => {
  for (let i = 0; i < 20; i++) await clockless()
}

test('committed docs left waiting when the plugin restarts are read at its first check', async ($, on) => {
  const r = repo(on, '1600000000000')
  await $.session.start(START)
  await $.turn.complete(TURN)
  await settle()
  expect(r.asked.length).toBe(1)
  expect(r.asked[0]).toContain('C:/Dev/Nau/README.md')
  expect(r.files[SINCE]).toBe('')
  // The code was not read again for it.
  expect(r.ran).not.toContain('graphify update .')
})

test('docs changed but not committed wait for their commit', async ($, on) => {
  const r = repo(on, '')
  r.logged = ''
  await $.session.start(START)
  await $.turn.complete(TURN)
  await settle()
  expect(r.asked.length).toBe(0)
})

test('a commit of code alone takes in the docs that were waiting', async ($, on) => {
  const r = repo(on, '')
  await $.session.start(START)
  await $.turn.complete(TURN)
  await settle()
  expect(r.asked.length).toBe(0)
  r.files[SINCE] = '1600000000000'
  r.head = 'bbb'
  r.changed = 'src/app.ts\n'
  r.graphAt = 1_900_000_000_000
  await $.turn.complete(TURN)
  await settle()
  expect(r.asked.length).toBe(1)
  expect(r.files[SINCE]).toBe('')
})

test('a commit of docs alone does not wait for a rebuild that never comes', async ($, on) => {
  const r = repo(on, '')
  await $.session.start(START)
  await $.turn.complete(TURN)
  await settle()
  r.head = 'bbb'
  r.changed = 'README.md\n'
  await $.turn.complete(TURN)
  await settle()
  expect(r.slept.length).toBe(0)
  expect(r.asked.length).toBe(1)
  expect(r.files[SINCE]).toBe('')
})

test('docs wait on record while the hook rebuilds the code, so a restart then does not lose them', async ($, on) => {
  const r = repo(on, '')
  await $.session.start(START)
  await $.turn.complete(TURN)
  await settle()
  r.head = 'bbb'
  r.changed = 'src/app.ts\nREADME.md\n'
  await $.turn.complete(TURN)
  await settle()
  expect(r.slept.length).toBe(1)
  expect(Number(r.slept[0])).toBeGreaterThan(0)
})

test('when Sonnet fails the docs keep waiting, and it is asked again only after the next commit', async ($, on) => {
  const r = repo(on, '')
  await $.session.start(START)
  await $.turn.complete(TURN)
  await settle()
  r.sonnet = false
  r.head = 'bbb'
  r.changed = 'README.md\n'
  for (let i = 0; i < 4; i++) {
    await $.turn.complete(TURN)
    await settle()
  }
  expect(r.asked.length).toBe(1)
  expect(Number(r.files[SINCE])).toBeGreaterThan(0)
  r.sonnet = true
  r.head = 'ccc'
  r.changed = 'src/app.ts\n'
  r.graphAt = 1_900_000_000_000
  await $.turn.complete(TURN)
  await settle()
  expect(r.asked.length).toBe(2)
  expect(r.files[SINCE]).toBe('')
})

test('a commit that only deletes docs leaves none waiting', async ($, on) => {
  const r = repo(on, '1600000000000')
  delete r.files['C:/Dev/Nau/README.md']
  await $.session.start(START)
  await $.turn.complete(TURN)
  await settle()
  expect(r.asked.length).toBe(0)
  expect(r.files[SINCE]).toBe('')
})

test("the project's .gitattributes comes back as it was, line ends too, after graphify's install rewrites it", async ($, on) => {
  const original = '*.sh text eol=lf\r\n*.png binary\r\n'
  const r = repo(on, '')
  r.files['C:/Dev/Nau/.gitattributes'] = original
  // As graphify does it: the whole file rewritten with LF.
  r.install = () => (r.files['C:/Dev/Nau/.gitattributes'] = `${original.replace(/\r\n/g, '\n')}graphify-out/graph.json merge=graphify\n`)
  await $.session.start(START)
  await settle()
  expect(r.files['C:/Dev/Nau/.git/info/attributes']).toContain('merge=graphify')
  expect(r.files['C:/Dev/Nau/.gitattributes']).toBe(original)
})
