// The Claudify band above the prompt: whether GitHub, graphify and Ponytail are on, the 5-hour and weekly limits,
// how much of the week this session used, and a bell that turns the sound for long turns on and off.
// Behind it, with no button, the knowledge graph follows the work.

import { atom, read, update } from 'claude-code'
import type { Elements, EngineInterface, Register } from 'claude-code'

import type { ProjectChecks, UsageLimit } from '../types'
import { OFF, ON, ROOM, SIZE } from './bell'
import type { GameMessage } from './game'

const project = atom({ plugin: 'claudify', key: 'project' } as const, { graphify: null, graphStale: false, graphRule: false, github: null, changed: 0, ahead: 0, behind: 0, ponytail: null, git: true })
const limits = atom({ plugin: 'claudify', key: 'limits' } as const, [])
const weekStart = atom({ plugin: 'claudify', key: 'weekStart' } as const, null)
const notify = atom({ plugin: 'claudify', key: 'notify' } as const, true)
const best = atom({ plugin: 'claudify', key: 'best' } as const, 0)
const songAt = atom({ plugin: 'claudify', key: 'songAt' } as const, 0)
const late = atom({ plugin: 'claudify', key: 'late' } as const, 0)
const muted = atom({ plugin: 'claudify', key: 'muted' } as const, false)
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
async function docsWaitSince($: EngineInterface, cwd: string): Promise<number | null> {
  return Number((await $.fs.read(`${cwd}/${DOCS_SINCE}`).catch(() => '')).trim()) || null
}
async function setDocsWait($: EngineInterface, cwd: string, since: number | null): Promise<void> {
  await $.fs.write(`${cwd}/${DOCS_SINCE}`, since === null ? '' : String(since)).catch(() => undefined)
}

/**
 * Updates the graph: `graphify update` reads the code with no model (`code: false` when graphify's own commit hook
 * just did). Docs changed since `since` (by default the graph's date, or when docs were last left out) go to Sonnet
 * (`addDocs`), or with `docs: false` wait, the dot staying yellow.
 */
async function updateGraph($: EngineInterface, opts: { docs?: boolean; code?: boolean; since?: number } = {}): Promise<void> {
  const cwd = await $.session.cwd()
  const { graphify } = await read($, project)
  if (graphify === null) return
  const since = Math.min((await docsWaitSince($, cwd)) ?? Infinity, opts.since ?? graphify)
  if (opts.code !== false) {
    const built = await sh($, ['graphify', 'update', '.'], 600_000)
    if (built.exitCode !== 0) return void graphFailed($, `graphify update failed: ${lastLine(built.stderr)}`)
  }
  const listed = await sh($, ['git', 'log', `--since=@${Math.floor(since / 1000)}`, '--name-only', '--format='])
  const listedDocs = [...new Set(listed.stdout.split('\n').map(f => f.trim()))].filter(f => DOC_FILE.test(f) && !f.startsWith('graphify-out/'))
  const docs = await touchedSince($, cwd, since, listedDocs)
  // On record before they are read: a failure, or a restart halfway, leaves them waiting.
  await setDocsWait($, cwd, docs.length ? since : null)
  if (docs.length && opts.docs !== false) {
    if (!(await addDocs($, docs))) return void (await readProject($))
    await setDocsWait($, cwd, null)
  }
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
  // Every one of them was deleted: nothing to read.
  if (!texts.length) return true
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

  const merged = await sh($, [await graphifyPython($, cwd), `${$.plugin.root}/scripts/graph_docs.py`, cwd, specPath, String(batches.length)], 600_000)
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
  if (!/post-commit: installed/.test((await sh($, ['graphify', 'hook', 'status'])).stdout)) {
    const original = await $.fs.read(`${await $.session.cwd()}/.gitattributes`).catch(() => null)
    await sh($, ['graphify', 'hook', 'install'])
    await keepGraphAttributesLocal($, original)
  } else await keepGraphAttributesLocal($, null)
}

/**
 * The hook's merge driver line goes in .gitattributes, which would go to GitHub; it moves to .git/info/attributes
 * (this clone only), and a .gitattributes left with nothing else is removed (from git too, if it was committed).
 * `original` is the file before graphify's install, which rewrites it whole with LF: it goes back byte for byte, or git
 * would call it changed for its line ends alone.
 */
const MERGE_LINE = 'graphify-out/graph.json merge=graphify'
async function keepGraphAttributesLocal($: EngineInterface, original: string | null): Promise<void> {
  const cwd = await $.session.cwd()
  const shared = await $.fs.read(`${cwd}/.gitattributes`).catch(() => null)
  if (shared === null || !shared.split(/\r?\n/).some(l => l.trim() === MERGE_LINE)) return
  const local = (await sh($, ['git', 'rev-parse', '--git-path', 'info/attributes'])).stdout.trim()
  if (!local) return
  const localPath = /^([A-Za-z]:)?[\\/]/.test(local) ? local : `${cwd}/${local}`
  const had = await $.fs.read(localPath).catch(() => '')
  if (!had.split(/\r?\n/).some(l => l.trim() === MERGE_LINE)) await $.fs.write(localPath, `${had}${had && !had.endsWith('\n') ? '\n' : ''}${MERGE_LINE}\n`)
  // Each line keeps its own end.
  const rest = (original ?? shared).split(/(?<=\n)/).filter(l => l.trim() !== MERGE_LINE).join('')
  if (rest.trim()) return void (await $.fs.write(`${cwd}/.gitattributes`, rest))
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
 * Docs left waiting go in with any commit, and at the first look after a start. Sonnet is asked once for each of
 * those, never every 10 seconds: after a failure the docs wait for the next one.
 */
async function followCommits($: EngineInterface): Promise<void> {
  const p = await read($, project)
  if (p.graphify === null || !p.git || graphBusy) return
  const head = (await sh($, ['git', 'rev-parse', 'HEAD'])).stdout.trim()
  const before = lastHead
  lastHead = head || lastHead
  if (!head || before === head) return
  const cwd = await $.session.cwd()
  const waiting = await docsWaitSince($, cwd)
  if (before === null) {
    if (waiting !== null) await whileFree(() => updateGraph($, { code: false }), before)
    return
  }
  const sinceBefore = Number((await sh($, ['git', 'log', '-1', '--format=%ct', before])).stdout.trim()) * 1000 + 1000
  const committed = Number((await sh($, ['git', 'log', '-1', '--format=%ct', head])).stdout.trim()) * 1000
  const files = (await sh($, ['git', 'diff', '--name-only', before, head])).stdout.split('\n').map(f => f.trim()).filter(f => f && !f.startsWith('graphify-out/'))
  const docs = files.filter(f => DOC_FILE.test(f))
  // graphify's hook runs after a commit made here, not after a pull, a rebase or a checkout: the reflog says which.
  const madeHere = /^commit/.test((await sh($, ['git', 'reflog', '-1', '--format=%gs'])).stdout.trim())
  const hooked = madeHere && /post-commit: installed/.test((await sh($, ['graphify', 'hook', 'status'])).stdout)
  // The hook has the code; with no docs there is nothing else to add.
  if (hooked && !docs.length && waiting === null) return
  const since = Number.isFinite(sinceBefore) && sinceBefore > 1000 ? sinceBefore : undefined
  await whileFree(async () => {
    // With docs alone the hook rebuilds nothing, so there is nothing to wait for.
    if (hooked && files.length > docs.length) {
      // On record first: a restart during the wait forgets this commit.
      if (docs.length) await setDocsWait($, cwd, Math.min(waiting ?? Infinity, since ?? p.graphify ?? Infinity))
      // At most a minute by the wall clock; then the band goes on (its own update covers a hook that did not run).
      const deadline = Date.now() + 60_000
      while (Date.now() < deadline) {
        const graph = await $.fs.stat(`${cwd}/graphify-out/graph.json`).catch(() => null)
        if (graph && graph.mtimeMs >= committed) break
        const slept = await $.clock.sleep(3000).then(() => true, () => false)
        if (!slept) break
      }
    }
    await updateGraph($, { code: !hooked, since })
  }, before)
}

/** Runs a commit's update alone; if another began meanwhile, the next look takes the commit up again, from `before`. */
async function whileFree(run: () => Promise<void>, before: string | null): Promise<void> {
  if (graphBusy) return void (lastHead = before)
  graphBusy = true
  try {
    await run()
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

// ——— The checks, the limits and the sound ———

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
  const docsWaiting = graphify !== null && (await docsWaitSince($, cwd)) !== null
  const graphStale = codeStale || docsWaiting
  await update($, project, (): ProjectChecks => ({ graphify, graphStale, graphRule, github, changed, ahead, behind, ponytail, git: isRepo }))
}

/** Asks GitHub what it has (quietly), so its dot knows; then reads the project again. */
async function fetchRemote($: EngineInterface): Promise<void> {
  if ((await read($, off)) || !(await read($, project)).github) return
  // Given up before the next one is due, so that two never run at once.
  await sh($, ['git', 'fetch', '--quiet'], 25_000)
  await readProject($)
}

/** Keeps the rate-limit windows the band draws, also for the next session to show until its own first reading. */
async function setLimits($: EngineInterface, rateLimits: readonly UsageLimit[]): Promise<void> {
  const windows = rateLimits.map(l => ({ kind: l.kind, percentUsed: l.percentUsed, ...(l.resetsAt ? { resetsAt: l.resetsAt } : {}) }))
  await update($, limits, () => windows)
  await $.store.set('limits', windows).catch(() => undefined)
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

/**
 * The game's sound. On Windows, where the engine has no player, through two PowerShells open while a game runs: one for the
 * song and one for the clicks, since each plays one sound at a time, with them loaded: starting one for each click would
 * sound it half a second late. Each plays the file a line names, and says so. Elsewhere the engine plays, until `stop`.
 */
type Players = { song: ReturnType<typeof openPlayer>; clicks: ReturnType<typeof openPlayer>; stop: AbortController }
let players: Players | null = null
async function openPlayer($: EngineInterface, folder: string) {
  if ((await $.env.get('OS')) !== 'Windows_NT') return null
  const path = `${$.plugin.root}/${folder}`.replace(/\//g, '\\').replace(/'/g, "''")
  const script = `$n=@{}; Get-ChildItem -LiteralPath '${path}' -Filter *.wav | ForEach-Object { $p = New-Object Media.SoundPlayer $_.FullName; $p.Load(); $n[$_.BaseName] = $p }; while ($null -ne ($l = [Console]::In.ReadLine())) { if ($n[$l]) { $n[$l].Play(); [Console]::Out.WriteLine($l) } }`
  return (await $.process.open({ argv: ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', script] })).token
}
function openPlayers($: EngineInterface): Players {
  return (players ??= { song: openPlayer($, 'sounds/songs').catch(() => null), clicks: openPlayer($, 'sounds/notes').catch(() => null), stop: new AbortController() })
}
async function closePlayers($: EngineInterface): Promise<void> {
  const closing = players
  players = null
  closing?.stop.abort()
  for (const token of [await closing?.song, await closing?.clicks]) if (token) await $.process.close({ token }).catch(() => undefined)
}
/** Starts the song, unless the game is muted, and tells the game when: it keeps its time by the song's. */
async function startSong($: EngineInterface, song: number): Promise<void> {
  await closePlayers($)
  if (!(await read($, muted))) {
    const opened = openPlayers($)
    const token = await opened.song
    if (token) {
      await $.process.send({ token, text: `${song}\n` }).catch(() => undefined)
      await $.process.read({ token }).catch(() => undefined)
    } else void $.audio.play({ asset: `sounds/songs/${song}.wav` }, { signal: opened.stop.signal }).catch(() => undefined)
  }
  const now = await $.clock.now()
  await update($, songAt, () => now)
}
async function playSound($: EngineInterface, name: string): Promise<void> {
  const token = await openPlayers($).clicks
  if (token) await $.process.send({ token, text: `${name}\n` })
  else await $.audio.play({ asset: `sounds/notes/${name}.wav` })
}

/** Turns the done sound on or off, for every session (kept in the plugin's store). */
async function toggleNotify($: EngineInterface): Promise<void> {
  const on = !(await read($, notify))
  await update($, notify, () => on)
  await $.store.set('notify', on).catch(() => undefined)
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

type Ui = ReturnType<EngineInterface['ui']['resolve']>
type Desktop = Elements['desktop']

/**
 * The band, one row: a dot for each check, a meter for each limit and the session's share of the week; at the end,
 * the sound: the bell rings while it is on and sleeps, gray, while it is off. `desktop` is the desktop's table; without it the
 * meters and the button are text.
 */
function bar($: EngineInterface, ui: Ui, desktop: Desktop | null, proj: ProjectChecks, usage: UsageLimit[], base: UsageLimit | null, notifyOn: boolean) {
  const { Box, Button, Text } = ui
  // Green when on, hollow and dim when not. Yellow: GitHub with work to commit, push or pull; graphify with a graph
  // out of date, or one CLAUDE.md does not tell Claude to read.
  const checks = [
    { label: 'GitHub', on: !!proj.github, stale: proj.changed > 0 || proj.ahead > 0 || proj.behind > 0 },
    { label: 'graphify', on: proj.graphify !== null, stale: proj.graphify !== null && (proj.graphStale || !proj.graphRule) },
    { label: 'Ponytail', on: !!proj.ponytail, stale: false },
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
  const bell = notifyOn ? ON : OFF
  return (
    <Box flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={3} flexWrap="wrap">
      <Box flexDirection="row" alignItems="center" columnGap={2} flexWrap="wrap">
        {checks.map(c => (
          <Box key={`check:${c.label}`} flexDirection="row" alignItems="center" gap={1}>
            <Text color={c.stale ? 'warning' : c.on ? 'success' : undefined} dimColor={!c.on}>
              {c.on ? '●' : '○'}
            </Text>
            <Text dimColor={!c.on}>{c.label}</Text>
          </Box>
        ))}
      </Box>
      <Box flexDirection="row" alignItems="center" columnGap={3} flexWrap="wrap">
        {meters.map(m => (
          <Box key={`limit:${m.label}`} flexDirection="row" alignItems="center" gap={1}>
            <Text dimColor>{m.label}</Text>
            {desktop ? (
              <desktop.Svg source={meterSvg(m.used, m.tone)} alt={`${m.label} limit: ${m.percent} used`} width={64} height={5} />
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
        {desktop ? (
          // Under the pointer the bell at rest moves out of the Box, which clips it, and the bigger one moves in. Not by a
          // hover `display`: the app shows what that reveals as a floating card.
          <desktop.Box key="notify" overflow="hidden">
            <desktop.Svg source={ROOM} alt={sound} {...SIZE} />
            <desktop.Box position="absolute" top={0} left={0} hover={{ top: -99 }}>
              <desktop.Svg source={bell.rest} alt={sound} {...SIZE} />
            </desktop.Box>
            <desktop.Box position="absolute" top={-99} left={0} hover={{ top: 0 }}>
              <desktop.Svg source={bell.hover} alt={sound} {...SIZE} />
            </desktop.Box>
            <desktop.Box position="absolute" top={0} left={0} right={0}>
              <desktop.Client key="notify:toggle" module="./press.tsx" props={null} width="100%" height={3} />
            </desktop.Box>
          </desktop.Box>
        ) : (
          <Button key="notify:toggle" plain label={sound} onPress={() => toggleNotify($)} />
        )}
      </Box>
    </Box>
  )
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    const notifyOn = await $.store.get('notify').catch(() => undefined)
    if (typeof notifyOn === 'boolean') await update($, notify, () => notifyOn)
    const record = await $.store.get('best:song').catch(() => undefined)
    if (typeof record === 'number') await update($, best, () => record)
    const wasLate = await $.store.get('late').catch(() => undefined)
    if (typeof wasLate === 'number') await update($, late, () => wasLate)
    const isMuted = await $.store.get('muted').catch(() => undefined)
    if (typeof isMuted === 'boolean') await update($, muted, () => isMuted)
    await readProject($)
    const usage = await $.session.usage().catch(() => null)
    if (usage?.rateLimits.length) await setLimits($, usage.rateLimits)
    else {
      // A session just opened or resumed has no reading before its first response: the account's last one, from any session.
      const last = (await $.store.get('limits').catch(() => undefined)) as UsageLimit[] | undefined
      if (last) await update($, limits, now => (now.length ? now : last))
    }
    const isOff = (await $.store.get(await offKey($)).catch(() => undefined)) === true
    await update($, off, () => isOff)
    await $.command.register({ name: 'claudify', description: 'Turn Claudify on for this project, or off with /claudify off' }).catch(() => undefined)
    // The checks stay current: a new graph, a plugin enabled or a new remote shows within 10 s.
    $.clock.every(10_000, () => void read($, off).then(o => (o ? undefined : readProject($).then(() => followCommits($)))).catch(() => undefined))
    if (!isOff && (await read($, project)).graphify !== null) void installGraphHook($).catch(() => undefined)
    // What GitHub has: now and every 30 seconds.
    void fetchRemote($).catch(() => undefined)
    $.clock.every(30_000, () => void fetchRemote($).catch(() => undefined))
    return started
  })

  // Claudify's row goes on top of the other mods' rows, which otherwise stack in the order the plugins loaded.
  on('ui.render', { component: 'AbovePromptList' }, ($, e, next) => {
    const isOurs = (row: (typeof e.props.rows)[number]) => /^claudify(@|$)/.test(row.plugin)
    return next({ ...e, props: { ...e.props, rows: [...e.props.rows.filter(isOurs), ...e.props.rows.filter(row => !isOurs(row))] } })
  })

  // What is beneath this plugin's own row is kept, under the bar.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || (await read($, off))) return next(e)
    const below = await next(e).catch(() => null)
    const ui = $.ui.resolve(e)
    const { Box } = ui
    const desktop = e.surface === 'desktop' ? $.ui.resolve(e) : null
    return <Box flexDirection="column">{bar($, ui, desktop, await read($, project), await read($, limits), await read($, weekStart), await read($, notify))}{below}</Box>
  }).catch(async ($, e, next) => {
    // A Claude Code that refuses the drawn band gets the band in text.
    const below = await next(e).catch(() => null)
    const ui = $.ui.resolve(e)
    const { Box } = ui
    return <Box flexDirection="column">{bar($, ui, null, await read($, project), await read($, limits), await read($, weekStart), await read($, notify))}{below}</Box>
  })

  // A click on the drawn bell (press.tsx).
  on('ui.message', { element: 'notify:toggle' }, async ($, e, next) => {
    if (e.data === 'press') await toggleNotify($)
    return next(e)
  })

  // The game (game.tsx), over the band and out of its card: a cell beside the prompt that takes no room, and floats.
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (e.surface !== 'desktop' || e.props.floatRows < 6 || (await read($, off))) return next(e)
    const { Box, Client } = $.ui.resolve(e)
    // As wide as the prompt, which no prop says: the chat less the room on its two sides. Never wider than the prompt gets.
    const columns = Math.min(106, e.props.floatColumns - 2 * e.props.maxColumns - 4)
    if (columns < 40) return next(e)
    return (
      <Box width={0}>
        <Box position="absolute" anchor="above" right={1.5}>
          <Client key="game" module="./game.tsx" props={{ best: await read($, best), muted: await read($, muted), startedAt: await read($, songAt), late: await read($, late), isWorking: e.props.isWorking }} width={columns} height={6} />
        </Box>
      </Box>
    )
  })
  on('ui.message', { element: 'game' }, async ($, e, next) => {
    const said = e.data as GameMessage
    if ('mute' in said) {
      const now = !(await read($, muted))
      await update($, muted, () => now)
      await $.store.set('muted', now).catch(() => undefined)
      // The song cannot be taken up halfway: back on, it plays from the next game.
      if (now) void closePlayers($)
    } else if ('start' in said) void startSong($, said.start)
    else if ('sound' in said) {
      if (!(await read($, muted))) void playSound($, said.sound).catch(() => undefined)
    } else {
      // The game ended, or was closed.
      void closePlayers($)
      await update($, late, () => said.late)
      await $.store.set('late', said.late).catch(() => undefined)
      if (said.score > (await read($, best))) {
        await update($, best, () => said.score)
        await $.store.set('best:song', said.score).catch(() => undefined)
      }
    }
    return next(e)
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
    // `changed` compares with the last measure any plugin saw, so after a reload it can leave out a reading this one lacks.
    if (e.rateLimits.length || e.changed.includes('rateLimits')) await setLimits($, e.rateLimits)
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
    // A turn over 30 seconds ends with the done sound, so the person can do something else meanwhile.
    if (e.durationMs > 30_000 && (await read($, notify))) void playDone($).catch(() => undefined)
    return done
  })
}
