// The Claudify band above the prompt: whether GitHub, graphify and Ponytail are on, the 5-hour and weekly limits,
// how much of the week this session used, and two buttons: the project's folder and the sound for long turns.
// Behind it, with no button, the knowledge graph follows the work.

import { atom, read, update } from 'claude-code'
import type { Elements, EngineInterface, Register } from 'claude-code'

import type { ProjectChecks, UsageLimit } from '../types'

const project = atom({ plugin: 'claudify', key: 'project' } as const, { graphify: null, graphStale: false, graphRule: false, github: null, changed: 0, ahead: 0, behind: 0, ponytail: null, git: true })
const limits = atom({ plugin: 'claudify', key: 'limits' } as const, [])
const weekStart = atom({ plugin: 'claudify', key: 'weekStart' } as const, null)
const notify = atom({ plugin: 'claudify', key: 'notify' } as const, true)
const off = atom({ plugin: 'claudify', key: 'off' } as const, false)

// ——— The knowledge graph, which follows the work by itself ———

/** The model that reads the docs a commit or a pull changed. */
const DOCS_MODEL = 'claude-sonnet-5-5'

/** Whether the graph is being updated (this load only): one update at a time. */
let graphBusy = false

/** Files graphify reads with a model (docs); code it reads alone. */
// shortcut: PDFs, images and other media graphify also reads are left out; add them when a project needs them.
const DOC_FILE = /\.(md|mdx|txt|rst)$/i
/** How much of the docs goes to Sonnet in one request, and how much of one doc. */
const DOC_BATCH_CHARS = 80_000
const DOC_CHARS = 40_000

/**
 * Of the files commits after `since` touched, those changed after it on disk (or deleted): a commit that only
 * records files the graph already read changes nothing.
 */
async function touchedSince($: EngineInterface, cwd: string, since: number, files: string[]): Promise<string[]> {
  const touched: string[] = []
  for (const file of files.slice(0, 200)) {
    const stat = await $.fs.stat(`${cwd}/${file}`).catch(() => null)
    if (!stat || stat.mtimeMs > since + 1000) touched.push(file)
  }
  return touched
}

/** Where docs left out of the graph start (a time in ms; empty when none wait), so the dot stays yellow for them. */
const DOCS_SINCE = 'graphify-out/.claudify_docs_since'

/**
 * Updates the graph: `graphify update` reads the code with no model (`code: false` when graphify's own commit hook
 * just did). Docs changed since `since` (by default the graph's date, or when docs were last left out) go to Sonnet
 * (`addDocs`), or with `docs: false` wait, the dot staying yellow.
 */
async function updateGraph($: EngineInterface, opts: { docs?: boolean; code?: boolean; since?: number } = {}): Promise<void> {
  const cwd = await $.session.cwd()
  const { graphify } = await read($, project)
  if (graphify === null) return
  const waiting = Number((await $.fs.read(`${cwd}/${DOCS_SINCE}`).catch(() => '')).trim()) || null
  const since = Math.min(waiting ?? Infinity, opts.since ?? graphify)
  if (opts.code !== false) {
    const built = await sh($, ['graphify', 'update', '.'], 600_000)
    if (built.exitCode !== 0) return void graphFailed($, `graphify update failed: ${lastLine(built.stderr)}`)
  }
  const listed = await sh($, ['git', 'log', `--since=@${Math.floor(since / 1000)}`, '--name-only', '--format='])
  const listedDocs = [...new Set(listed.stdout.split('\n').map(f => f.trim()))].filter(f => DOC_FILE.test(f) && !f.startsWith('graphify-out/'))
  const docs = await touchedSince($, cwd, since, listedDocs)
  const wait = opts.docs === false
  if (docs.length && !wait && !(await addDocs($, docs))) return
  await $.fs.write(`${cwd}/${DOCS_SINCE}`, docs.length && wait ? String(since) : '').catch(() => undefined)
  await readProject($)
}

/**
 * The docs part, the only one that needs a model: Sonnet 5.5 (medium effort) reads the docs in batches with
 * the graphify skill's own extraction spec, and graph_docs.py merges what it wrote into the graph in code.
 */
async function addDocs($: EngineInterface, docs: string[]): Promise<boolean> {
  const cwd = await $.session.cwd()
  const specPath = `${(await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME')) ?? ''}/.claude/skills/graphify/references/extraction-spec.md`
  const specText = await $.fs.read(specPath).catch(() => '')
  // The subagent prompt is the spec's fenced block; the band sends the files' text instead of paths to read.
  const spec = /```\n([\s\S]*?)\n```/.exec(specText)?.[1]
  if (!spec) return graphFailed($, `The graphify skill's extraction spec was not found (${specPath}).`)

  const texts: { path: string; text: string }[] = []
  for (const doc of docs) {
    const text = await $.fs.read(`${cwd}/${doc}`).catch(() => null)
    if (text !== null) texts.push({ path: `${cwd}/${doc}`, text: text.slice(0, DOC_CHARS) })
  }
  const batches: (typeof texts)[] = []
  for (const t of texts) {
    const last = batches[batches.length - 1]
    if (last && last.reduce((n, x) => n + x.text.length, 0) + t.text.length <= DOC_BATCH_CHARS) last.push(t)
    else batches.push([t])
  }
  for (const [i, batch] of batches.entries()) {
    const prompt = spec
      .replace('CHUNK_NUM', String(i + 1))
      .replace('TOTAL_CHUNKS', String(batches.length))
      .replace('FILE_LIST', batch.map(b => b.path).join('\n'))
      .replace(/DEEP_MODE \(if --mode deep was given\)/, 'DEEP_MODE (off for this run)')
    const reply = await $.model.complete({
      model: DOCS_MODEL,
      effort: 'medium',
      maxTokens: 16_000,
      system: 'You extract knowledge graph fragments for graphify. The files are given to you below, so do not try to read or write any file: reply with the JSON object only.',
      prompt: `${prompt}\n\nThe files' contents:\n\n${batch.map(b => `===== ${b.path} =====\n${b.text}`).join('\n\n')}`,
    })
    const json = reply.isAnswered ? /\{[\s\S]*\}/.exec(reply.text)?.[0] : undefined
    let parsed: { nodes?: unknown[] } | null = null
    try {
      parsed = json ? (JSON.parse(json) as { nodes?: unknown[] }) : null
    } catch {
      parsed = null
    }
    if (!parsed || !Array.isArray(parsed.nodes)) return graphFailed($, `Sonnet did not return the docs' graph (${reply.isAnswered ? 'no valid JSON' : reply.reason}).`)
    await $.fs.write(`${cwd}/graphify-out/.graphify_chunk_${String(i + 1).padStart(2, '0')}.json`, JSON.stringify(parsed))
  }

  const merged = await sh($, [await graphifyPython($, cwd), `${$.plugin.root}/scripts/graph_docs.py`, cwd, specPath], 600_000)
  if (merged.exitCode !== 0) return graphFailed($, `Merging the docs failed: ${lastLine(merged.stderr || merged.stdout)}`)
  return true
}

/** The Python graphify runs on: the one the skill saved, else uv's tool environment, else python. */
async function graphifyPython($: EngineInterface, cwd: string): Promise<string> {
  const saved = (await $.fs.read(`${cwd}/graphify-out/.graphify_python`).catch(() => '')).replace(/^﻿/, '').trim()
  if (saved && (await $.fs.exists(saved))) return saved
  const uvDir = (await sh($, ['uv', 'tool', 'dir'])).stdout.trim()
  const uvPython = `${uvDir}/graphifyy/Scripts/python.exe`
  return uvDir && (await $.fs.exists(uvPython)) ? uvPython : 'python'
}

/** Says what went wrong with the graph, whose dot stays yellow; false, as what failed. */
function graphFailed($: EngineInterface, text: string): false {
  $.ui.toast(text.slice(0, 200))
  return false
}

const lastLine = (text: string): string => (text.trim().split('\n').pop() ?? '').slice(0, 160)

/** graphify's own git hooks: after each commit or checkout they rebuild the code graph (no model) in the background. */
async function installGraphHook($: EngineInterface): Promise<void> {
  if (!(await read($, project)).git) return
  if (!/post-commit: installed/.test((await sh($, ['graphify', 'hook', 'status'])).stdout)) await sh($, ['graphify', 'hook', 'install'])
  await keepGraphAttributesLocal($)
}

/**
 * The hook's merge driver line goes in .gitattributes, which would go to GitHub; it moves to .git/info/attributes
 * (this clone only), and a .gitattributes left with nothing else is removed (from git too, if it was committed).
 */
const MERGE_LINE = 'graphify-out/graph.json merge=graphify'
async function keepGraphAttributesLocal($: EngineInterface): Promise<void> {
  const cwd = await $.session.cwd()
  const shared = await $.fs.read(`${cwd}/.gitattributes`).catch(() => null)
  if (shared === null || !shared.split(/\r?\n/).some(l => l.trim() === MERGE_LINE)) return
  const local = (await sh($, ['git', 'rev-parse', '--git-path', 'info/attributes'])).stdout.trim()
  if (!local) return
  const localPath = /^([A-Za-z]:)?[\\/]/.test(local) ? local : `${cwd}/${local}`
  const had = await $.fs.read(localPath).catch(() => '')
  if (!had.split(/\r?\n/).some(l => l.trim() === MERGE_LINE)) await $.fs.write(localPath, `${had}${had && !had.endsWith('\n') ? '\n' : ''}${MERGE_LINE}\n`)
  const rest = shared.split(/\r?\n/).filter(l => l.trim() !== MERGE_LINE)
  if (rest.some(l => l.trim())) return void (await $.fs.write(`${cwd}/.gitattributes`, rest.join('\n')))
  const tracked = (await sh($, ['git', 'ls-files', '--error-unmatch', '.gitattributes'])).exitCode === 0
  if (tracked) await sh($, ['git', 'rm', '-q', '.gitattributes'])
  else if ((await $.env.get('OS')) === 'Windows_NT') await sh($, ['cmd', '/c', 'del', '/q', `${cwd}/.gitattributes`.replace(/\//g, '\\')])
  else await sh($, ['rm', '-f', `${cwd}/.gitattributes`])
}

/** The commit the band last saw, and the working tree's code changes it last put in the graph (this load only). */
let lastHead: string | null = null
let lastTree: string | null = null

/**
 * A new commit: graphify's hook rebuilds its code in the background; once graph.json is newer than the commit
 * (or after a minute), the docs it changed go to Sonnet. A commit the hook did not see (a pull) brings its code too.
 */
async function followCommits($: EngineInterface): Promise<void> {
  const p = await read($, project)
  if (p.graphify === null || !p.git || graphBusy) return
  const head = (await sh($, ['git', 'rev-parse', 'HEAD'])).stdout.trim()
  const before = lastHead
  lastHead = head || lastHead
  if (!head || before === null || before === head) return
  const sinceBefore = Number((await sh($, ['git', 'log', '-1', '--format=%ct', before])).stdout.trim()) * 1000 + 1000
  const committed = Number((await sh($, ['git', 'log', '-1', '--format=%ct', head])).stdout.trim()) * 1000
  const docs = (await sh($, ['git', 'diff', '--name-only', before, head])).stdout.split('\n').map(f => f.trim()).filter(f => DOC_FILE.test(f) && !f.startsWith('graphify-out/'))
  // graphify's hook runs after a commit made here, not after a pull, a rebase or a checkout: the reflog says which.
  const madeHere = /^commit/.test((await sh($, ['git', 'reflog', '-1', '--format=%gs'])).stdout.trim())
  const hooked = madeHere && /post-commit: installed/.test((await sh($, ['graphify', 'hook', 'status'])).stdout)
  // The hook has the code; with no docs there is nothing else to add.
  if (hooked && !docs.length) return
  graphBusy = true
  try {
    if (hooked) {
      const cwd = await $.session.cwd()
      // At most a minute by the wall clock; then the band goes on (its own update covers a hook that did not run).
      const deadline = Date.now() + 60_000
      while (Date.now() < deadline) {
        const graph = await $.fs.stat(`${cwd}/graphify-out/graph.json`).catch(() => null)
        if (graph && graph.mtimeMs >= committed) break
        const slept = await $.clock.sleep(3000).then(() => true, () => false)
        if (!slept) break
      }
    }
    await updateGraph($, { code: !hooked, since: Number.isFinite(sinceBefore) && sinceBefore > 1000 ? sinceBefore : undefined })
  } finally {
    graphBusy = false
  }
}

/** After a turn that changed code (committed or not), the code graph follows with no model; docs wait for the commit. */
async function followTurn($: EngineInterface): Promise<void> {
  const p = await read($, project)
  if (p.graphify === null || !p.git || graphBusy) return
  const tree = (await sh($, ['git', 'status', '--porcelain'])).stdout
    .split('\n')
    .filter(l => l.trim() && !/graphify-out\//.test(l) && !DOC_FILE.test(l.trim()))
    .join('\n')
  const before = lastTree
  lastTree = tree
  if (!tree || tree === before) return
  graphBusy = true
  try {
    await updateGraph($, { docs: false })
  } finally {
    graphBusy = false
  }
}

// ——— The checks, the limits and the two buttons ———

/** The session folder's checks: the graphify graph, the GitHub repository of the `origin` remote, and Ponytail. */
async function readProject($: EngineInterface): Promise<void> {
  const cwd = await $.session.cwd().catch(() => '.')
  // graphify: graphify-out/graph.json in the session folder (its date says when the graph was built).
  const graph = (await $.fs.list(`${cwd}/graphify-out`).catch(() => [])).find(x => x.name === 'graph.json' && x.kind === 'file')
  const git = async (...args: string[]): Promise<string> => {
    const r = await $.process.run(['git', ...args]).catch(() => null)
    return r && r.exitCode === 0 ? r.stdout.trim() : ''
  }
  const isRepo = (await git('rev-parse', '--is-inside-work-tree')) === 'true'
  // GitHub: the origin remote points at a github.com repository.
  const github = /github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/.exec(await git('remote', 'get-url', 'origin'))?.[1] ?? null
  // What GitHub does not have yet (changed files, commits on no remote), and what it has that the branch does not
  // (as of the last fetch).
  const changed = github ? (await git('status', '--porcelain')).split('\n').filter(Boolean).length : 0
  const ahead = github ? Number(await git('rev-list', '--count', 'HEAD', '--not', '--remotes')) || 0 : 0
  const behind = github ? Number(await git('rev-list', '--count', 'HEAD..@{u}')) || 0 : 0
  // Ponytail: the plugin enabled in the merged settings (user, project or local).
  const settings = (await $.settings.read().catch(() => ({}))) as { enabledPlugins?: Record<string, unknown> }
  // The rule that makes Claude read the graph: graphify's own section in the project's CLAUDE.md.
  const graphRule = /^## graphify\s*$/m.test(await $.fs.read(`${cwd}/CLAUDE.md`).catch(() => ''))
  const ponytail = Object.entries(settings.enabledPlugins ?? {}).find(([id, on]) => id.startsWith('ponytail@') && on === true)?.[0] ?? null
  // An empty graph.json is a build that failed: it does not count.
  const graphify = graph && graph.size > 0 ? graph.mtimeMs : null
  // The graph is out of date once a commit after it touched more than the graph and .gitignore.
  // shortcut: a commit made right after building the graph counts too, until a file-level check is worth it.
  // Docs the code-only refresh left out keep it out of date too.
  const committed = graphify !== null && isRepo ? (await git('log', `--since=@${Math.floor(graphify / 1000)}`, '--name-only', '--format=', '--', '.', ':(exclude)graphify-out', ':(exclude).gitignore')).split('\n').map(f => f.trim()).filter(Boolean) : []
  const codeStale = graphify !== null && committed.length > 0 && (await touchedSince($, cwd, graphify, [...new Set(committed)])).length > 0
  const docsWaiting = graphify !== null && Number((await $.fs.read(`${cwd}/${DOCS_SINCE}`).catch(() => '')).trim()) > 0
  const graphStale = codeStale || docsWaiting
  await update($, project, (): ProjectChecks => ({ graphify, graphStale, graphRule, github, changed, ahead, behind, ponytail, git: isRepo }))
}

/** Asks GitHub what it has (quietly), so its dot knows; then reads the project again. */
async function fetchRemote($: EngineInterface): Promise<void> {
  if ((await read($, off)) || !(await read($, project)).github) return
  await sh($, ['git', 'fetch', '--quiet'], 60_000)
  await readProject($)
}

/** Keeps the rate-limit windows the band draws. */
async function setLimits($: EngineInterface, rateLimits: readonly UsageLimit[]): Promise<void> {
  await update($, limits, () => rateLimits.map(l => ({ kind: l.kind, percentUsed: l.percentUsed, ...(l.resetsAt ? { resetsAt: l.resetsAt } : {}) })))
  // The weekly reading this session started from: taken on the first reading, and again when the week resets.
  const week = rateLimits.find(l => l.kind === 'seven_day')
  if (week) await update($, weekStart, base => (!base || week.percentUsed < base.percentUsed || Date.parse(week.resetsAt ?? '') - Date.parse(base.resetsAt ?? '') > 3_600_000 ? { kind: week.kind, percentUsed: week.percentUsed, ...(week.resetsAt ? { resetsAt: week.resetsAt } : {}) } : base))
}

/**
 * The done sound (sounds/done.wav, a short rising chime made for the band). On Windows through PowerShell's
 * SoundPlayer, since the engine has no player there; elsewhere through the engine.
 */
async function playDone($: EngineInterface): Promise<void> {
  if ((await $.env.get('OS')) === 'Windows_NT') {
    const file = `${$.plugin.root}/sounds/done.wav`.replace(/\//g, '\\').replace(/'/g, "''")
    await sh($, ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', `(New-Object Media.SoundPlayer '${file}').PlaySync()`])
  } else await $.audio.play({ asset: 'sounds/done.wav' })
}

/** Turns the done sound on or off, for every session (kept in the plugin's store). */
async function toggleNotify($: EngineInterface): Promise<void> {
  const on = !(await read($, notify))
  await update($, notify, () => on)
  await $.store.set('notify', on).catch(() => undefined)
}

/** Opens the session folder in the file manager. */
async function openFolder($: EngineInterface): Promise<void> {
  const cwd = await $.session.cwd()
  // A window opened from the engine stays behind the others (Windows' foreground lock): scripts/open_folder.ps1
  // reuses the folder's window or opens one, and lifts it to the front.
  if ((await $.env.get('OS')) === 'Windows_NT') {
    await sh($, ['powershell.exe', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', `${$.plugin.root}/scripts/open_folder.ps1`.replace(/\//g, '\\'), '-Path', cwd.replace(/\//g, '\\')])
  }
  else if ((await sh($, ['open', cwd])).exitCode !== 0) await sh($, ['xdg-open', cwd])
}

/** Whether Claudify is off for this project (`/claudify off`; `/claudify` turns it on), kept in the store by folder. */
async function offKey($: EngineInterface): Promise<string> {
  return `off:${(await $.session.cwd().catch(() => '')).replace(/\\/g, '/').toLowerCase()}`
}

/** Runs a command in the session folder; resolves the result, or a failed one when it cannot start. */
async function sh($: EngineInterface, argv: string[], timeoutMs = 120_000) {
  return $.process.run(argv, { timeoutMs }).catch((err: unknown) => ({ exitCode: -1, stdout: '', stderr: String(err) }))
}

// ——— The band ———

/** A time left, short: 40m, 2h10m, 3d4h. */
function untilReset(ms: number): string {
  const m = Math.ceil(ms / 60_000)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h${m % 60 ? `${m % 60}m` : ''}`
  return `${Math.floor(h / 24)}d${h % 24 ? `${h % 24}h` : ''}`
}

/** The rate-limit windows that get a meter, in order, and the meter's width in cells where it is drawn in text. */
const LIMITS = [
  ['five_hour', '5h'],
  ['seven_day', 'Week'],
] as const
const BAR = 8

// An Svg is drawn as an image, which cannot read the app's theme: these tones hold on both light and dark.
const INK = '#8f8d87'
const FILL = { ok: '#4a90e2', warning: '#d99a2b', error: '#e0544a' } as const

/** A limit as a thin rounded meter. */
function meterSvg(used: number, tone: keyof typeof FILL): string {
  // Anything used shows at least a round dot.
  const width = used > 0 ? Math.max(5, (used / 100) * 64) : 0
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="5" viewBox="0 0 64 5"><rect width="64" height="5" rx="2.5" fill="${INK}" fill-opacity=".28"/><rect width="${width.toFixed(1)}" height="5" rx="2.5" fill="${FILL[tone]}"/></svg>`
}

/** A line icon, 16 by 16. */
const icon = (body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
const FOLDER = icon('<path d="M2 11.6V4.4C2 3.6 2.6 3 3.4 3h2.5c.4 0 .8.2 1 .5l.9 1.2h4.8c.8 0 1.4.6 1.4 1.4v5.5c0 .8-.6 1.4-1.4 1.4H3.4c-.8 0-1.4-.6-1.4-1.4z"/>')
const BELL_SHAPE = '<path d="M8 2.2c-2.2 0-3.8 1.7-3.8 3.9 0 2.9-1.2 3.9-1.2 4.9h10c0-1-1.2-2-1.2-4.9 0-2.2-1.6-3.9-3.8-3.9z"/><path d="M6.7 13.2c.3.5.8.8 1.3.8s1-.3 1.3-.8"/>'
const BELL = icon(BELL_SHAPE)
const BELL_OFF = icon(`<g opacity=".55">${BELL_SHAPE}</g><path d="M2.6 2.2l10.8 11.6"/>`)

type Ui = ReturnType<EngineInterface['ui']['resolve']>
type Desktop = Elements['desktop']

/**
 * The band, one row: a dot for each check, a meter for each limit and the session's share of the week; at the end,
 * the folder and the sound. `Svg` is the desktop's; without it the meters and the buttons are text.
 */
function bar($: EngineInterface, ui: Ui, Svg: Desktop['Svg'] | null, proj: ProjectChecks, usage: UsageLimit[], base: UsageLimit | null, notifyOn: boolean) {
  const { Box, Button, Text } = ui
  const count = (n: number, one: string, many: string) => (n > 0 ? [`${n} ${n === 1 ? one : many}`] : [])
  const unsynced = [...count(proj.changed, 'file to commit', 'files to commit'), ...count(proj.ahead, 'commit to push', 'commits to push'), ...count(proj.behind, 'to pull', 'to pull')]
  // Green when on, hollow and dim when not, yellow when something needs a look; `why` shows under the pointer.
  const checks = [
    { label: 'GitHub', on: !!proj.github, stale: unsynced.length > 0, why: proj.github ? unsynced.join(', ') : 'no repo' },
    {
      label: 'graphify',
      on: proj.graphify !== null,
      stale: proj.graphify !== null && (proj.graphStale || !proj.graphRule),
      why: proj.graphify === null ? 'no graph' : !proj.graphRule ? 'not in CLAUDE.md' : proj.graphStale ? 'out of date' : '',
    },
    { label: 'Ponytail', on: !!proj.ponytail, stale: false, why: '' },
  ]
  const now = Date.now()
  // A window past its reset reads empty until the next response.
  const meters = LIMITS.flatMap(([kind, label]) => {
    const l = usage.find(x => x.kind === kind)
    if (!l) return []
    const used = l.resetsAt && Date.parse(l.resetsAt) <= now ? 0 : Math.max(0, Math.min(100, l.percentUsed))
    const tone: keyof typeof FILL = used >= 90 ? 'error' : used >= 70 ? 'warning' : 'ok'
    // From 70% on, how long until the window resets.
    const left = used >= 70 && l.resetsAt ? Date.parse(l.resetsAt) - now : 0
    return [{ label, used, tone, percent: `${Math.round(used)}%`, resets: left > 0 ? untilReset(left) : '' }]
  })
  // How much of the week this session has used: the weekly reading less the one it started from.
  const week = usage.find(x => x.kind === 'seven_day')
  const session = week && base && !(week.resetsAt && Date.parse(week.resetsAt) <= now) ? Math.max(0, week.percentUsed - base.percentUsed) : null
  const sound = notifyOn ? 'Sound on' : 'Sound off'
  return (
    <Box flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={3} flexWrap="wrap">
      <Box flexDirection="row" alignItems="center" columnGap={2} flexWrap="wrap">
        {checks.map(c => (
          <Box key={`check:${c.label}`} flexDirection="row" alignItems="center" gap={1}>
            <Text color={c.stale ? 'warning' : c.on ? 'success' : undefined} dimColor={!c.on}>
              {c.on ? '●' : '○'}
            </Text>
            <Text dimColor={!c.on}>{c.label}</Text>
            {c.why && (
              <Box display="none" hover={{ display: 'flex' }}>
                <Text dimColor>{c.why}</Text>
              </Box>
            )}
          </Box>
        ))}
      </Box>
      <Box flexDirection="row" alignItems="center" columnGap={3} flexWrap="wrap">
        {meters.map(m => (
          <Box key={`limit:${m.label}`} flexDirection="row" alignItems="center" gap={1}>
            <Text dimColor>{m.label}</Text>
            {Svg ? (
              <Svg source={meterSvg(m.used, m.tone)} alt={`${m.label} limit: ${m.percent} used`} width={64} height={5} />
            ) : (
              <Text color={m.tone === 'ok' ? undefined : m.tone}>{'█'.repeat(Math.round((m.used / 100) * BAR)) + '░'.repeat(BAR - Math.round((m.used / 100) * BAR))}</Text>
            )}
            <Text tabular color={m.tone === 'ok' ? undefined : m.tone}>
              {m.percent}
            </Text>
            {m.resets && <Text dimColor>{`resets in ${m.resets}`}</Text>}
          </Box>
        ))}
        {session !== null && (
          <Box key="session" flexDirection="row" alignItems="center" gap={1}>
            <Text dimColor>Session</Text>
            <Text tabular>{`+${Number(session.toFixed(1))}%`}</Text>
          </Box>
        )}
        <Box flexDirection="row" alignItems="center" gap={1}>
          <Button key="project:folder" label="Open folder" onPress={() => openFolder($)}>
            {Svg ? <Svg source={FOLDER} alt="Open folder" width={16} height={16} /> : null}
          </Button>
          <Button key="notify:toggle" label={sound} onPress={() => toggleNotify($)}>
            {Svg ? <Svg source={notifyOn ? BELL : BELL_OFF} alt={sound} width={16} height={16} /> : null}
          </Button>
        </Box>
      </Box>
    </Box>
  )
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    const notifyOn = await $.store.get('notify').catch(() => undefined)
    if (typeof notifyOn === 'boolean') await update($, notify, () => notifyOn)
    await readProject($)
    const usage = await $.session.usage().catch(() => null)
    if (usage) await setLimits($, usage.rateLimits)
    const isOff = (await $.store.get(await offKey($)).catch(() => undefined)) === true
    await update($, off, () => isOff)
    await $.command.register({ name: 'claudify', description: 'Turn Claudify on for this project, or off with /claudify off' }).catch(() => undefined)
    // The checks stay current: a new graph, a plugin enabled or a new remote shows within 10 s.
    $.clock.every(10_000, () => void read($, off).then(o => (o ? undefined : readProject($).then(() => followCommits($)))).catch(() => undefined))
    if (!isOff && (await read($, project)).graphify !== null) void installGraphHook($).catch(() => undefined)
    // What GitHub has: now and every 5 minutes.
    void fetchRemote($).catch(() => undefined)
    $.clock.every(300_000, () => void fetchRemote($).catch(() => undefined))
    return started
  })

  // What the plugins beneath draw above the prompt (another mod's band) is kept, above the bar, so the bar stays
  // against the prompt.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || (await read($, off))) return next(e)
    const below = await next(e).catch(() => null)
    const ui = $.ui.resolve(e)
    const { Box } = ui
    const Svg = e.surface === 'desktop' ? $.ui.resolve(e).Svg : null
    return <Box flexDirection="column">{below}{bar($, ui, Svg, await read($, project), await read($, limits), await read($, weekStart), await read($, notify))}</Box>
  }).catch(async ($, e, next) => {
    // A Claude Code that takes no drawing inside a Button (2.1.310 does not) gets the band in text.
    const below = await next(e).catch(() => null)
    const ui = $.ui.resolve(e)
    const { Box } = ui
    return <Box flexDirection="column">{below}{bar($, ui, null, await read($, project), await read($, limits), await read($, weekStart), await read($, notify))}</Box>
  })

  // /claudify off hides the band and stops its automatic work in this project; /claudify brings them back.
  on('command.run', { command: 'claudify' }, async ($, e) => {
    const turnOff = e.args.trim().toLowerCase() === 'off'
    await update($, off, () => turnOff)
    if (turnOff) await $.store.set(await offKey($), true)
    else await $.store.delete(await offKey($)).catch(() => undefined)
    if (!turnOff) await readProject($)
    return { text: turnOff ? 'Claudify is off for this project: no band, and nothing runs by itself. /claudify brings it back.' : 'Claudify is on for this project.' }
  })

  // The meters follow the windows as the engine measures them.
  on('session.measure', async ($, e, next) => {
    if (e.changed.includes('rateLimits')) await setLimits($, e.rateLimits)
    return next(e)
  })

  // A /clear starts the session's weekly count over: the next reading is its new start.
  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear') await update($, weekStart, () => null)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    await readProject($)
    if (e.agentId !== undefined) return done
    // The main thread's turn only: the code it changed goes into the graph (a commit brings its docs).
    if (!(await read($, off))) void followCommits($).then(() => followTurn($)).catch(() => undefined)
    // A turn over a minute long ends with the done sound, so the person can do something else meanwhile.
    if (e.durationMs > 60_000 && (await read($, notify))) void playDone($).catch(() => undefined)
    return done
  })
}
