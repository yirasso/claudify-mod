# Claudify plugin

A Claude Code plugin (a "mod": function hooks, no MCP server) with one part: the **band above the prompt**, one row. On the left a dot for GitHub, graphify and Ponytail (green ● on, dim ○ off, yellow ● for work to commit, push or pull, or a graph out of date or without its rule); on the right the 5-hour and weekly limit meters (from 70% with the time until they reset), how much of the week this session used, and one button, the long-turn sound: the Flows mod's pixel crab, ringing a bell while it is on and asleep while it is off.

**Nothing else goes in the band.** On 2026-12-12 (0.10.0) Tomás had every action button taken out (Start, Build, Install deps, Pull, Save Changes, Setup Project, Update Graph, VS Code), with the branch, the Types dot and the health line: people ask the AI for those now. The reason for a yellow dot, shown under the pointer in 0.11.0, went the same day at his request: no text on hover. So did the folder button (0.12.0).

The pane with the session's skills, MCP servers, connectors and plugins moved on 2026-10-09 to its own plugin, `setup-info`, in `C:\Dev\Claude Setup Info`.

The owner is Tomás. He talks in European Portuguese (never Brazilian); the plugin's UI and code are in English. Repo: https://github.com/yirasso/claudify-mod (branch `main`), **public since 2026-10-09** under the MIT license: others install it with `/plugin marketplace add yirasso/claudify-mod` and `/plugin install claudify@claudify-mod`. Keep secrets and personal data out of commits; the README (with the pictures in `docs/`) is the public face.

## Install and reload

- **Installed for Tomás from GitHub** as `claudify@claudify-mod`: the marketplace `claudify-mod` (it was `tomas-plugins`, then `yirasso`, until 2026-10-10) is `yirasso/claudify-mod` (`.claude-plugin/marketplace.json`, with the plugin at `source: "./"`). Claude Code runs a copy in `~/.claude/plugins/cache/claudify-mod/claudify/<version>/`, not this folder.
  - **To ship a change:** bump `version` in `.claude-plugin/plugin.json`, commit, push to `main`, then `claude plugin update claudify@claudify-mod` and `/reload-plugins`.
  - **To try edits before pushing:** `claude --plugin-dir C:\Dev\claudify-mod`.
- **The `claude` CLI is not on PATH.** The binary is `claude-code\<version>\<hash>\claude.exe`, under `%APPDATA%\Claude` or, with the Store app, `%LOCALAPPDATA%\Claude-Data\<app id>`; a running `claude.exe` process gives its path. Test with the version the app runs: an older one may refuse the drawn band.
- **Every change ships.** After each change (the three checks below passing): bump `version`, commit, push to `main`, `claude plugin update claudify@claudify-mod` and `/reload-plugins`, so Tomás sees it in Claude straight away. No separate HTML mock-up: the UI is designed directly in `hooks/register.tsx`.
- **Before finishing a change**, all three must pass:
  - `claude plugin validate .`
  - `claude plugin test .` (16 tests, 2 files)
  - the typecheck: `npx -y -p typescript tsc -p tsconfig.json` (TypeScript is not installed in the repo, so plain `npx tsc` fails), against the API types in `.claude-plugin/types/`. That folder is generated and git-ignored; the plugin-authoring skill regenerates it.
- **For the API, load the `plugin-authoring` skill** before touching the hooks: it has the full contract.

## Layout

- `hooks/hooks.json`: `{ "modules": ["./register.tsx"] }`.
- `hooks/register.tsx`: every hook.
  - **Events handled:** `session.start`, `turn.complete`, `ui.render` (`AbovePrompt`), `session.measure` (the limit meters), `session.end`, `command.run` (`/claudify off`, `/claudify`).
  - **The band:** `bar`. On the desktop the meters and the mascot are `Svg` (`meterSvg`, `mascot.ts`); elsewhere, and through the hook's `.catch` on a Claude Code that refuses the drawn band, they are text.
  - **The checks:** `readProject` (every 10 s, via `$.clock.every`, and after each turn); `fetchRemote` (every 5 min) so GitHub's dot knows what there is to pull.
  - **The graph, with no button:** `followTurn` (after a main-thread turn that changed code: the code graph, no model) and `followCommits` (a new HEAD: for a commit made here, by the reflog, graphify's post-commit hook, installed by `installGraphHook`, rebuilds the code, and the band waits at most a minute for graph.json before sending that commit's docs to Sonnet; for a pull, rebase or checkout, which run no hook, the band updates the code itself). Both run `updateGraph`, one at a time (`graphBusy`); a failure is a toast (`graphFailed`).
  - **Docs** (`.md`, `.mdx`, `.txt`, `.rst`) go to Sonnet 5.5 (medium effort) through `$.model.complete` (`addDocs`): their text in batches, with the graphify skill's own extraction spec (`~/.claude/skills/graphify/references/extraction-spec.md`). `scripts/graph_docs.py`, run with graphify's Python, merges the chunks into the graph in code. Docs left for later keep their date in `graphify-out/.claudify_docs_since`.
- `types/index.d.ts`: the state contract (`PluginState`). The atoms are `project`, `limits`, `weekStart` (the weekly reading the session started from: «Session +N%» is the week minus it; a weekly reset or `/clear` starts it over), `notify` and `off`.
- `hooks/mascot.ts`: the mascot's two drawings (`AWAKE`, `ASLEEP`), a finer cousin of the crab in Flows' `hooks/draw.ts`: 40 by 36 cells at one pixel each, at rest and (`hover`) 12% bigger. Tomás found the first one, on Flows' 30 by 28 grid, too plain (0.12.1): he wants it cute, with detail; and the bell big and centred, over its head (0.13.0).
- `hooks/press.tsx`: the `Client` over the mascot that takes the click (`ui.message`), on the desktop. A `Button` there always gets the app's highlight under the pointer, and Tomás wants the mascot to grow instead.
- `docs/`: the README's pictures, drawn from the band's own SVGs, not screenshots: the band (`band-*`) and the band with warnings (`band-look-*`), each for GitHub's dark and light themes, and the mascot (`mascot-on.svg`, `mascot-off.svg`, animated). Redraw them when the band or the mascot changes.
- `tests/`: `band`, `graph`.

## Behaviour

- **A turn over 30 seconds** ends with the done sound (`sounds/done.wav`, a chime generated for the band; PowerShell's SoundPlayer on Windows, `$.audio.play` elsewhere), unless the bell is off (`notify` atom, kept in `$.store`).
- **`/claudify off`** hides the band and stops the automatic work in that project; kept in `$.store` as `off:<folder>`; `/claudify` (no argument) turns it on. There is no `/claudify on`.
- **The graph needs its rule** (`graphRule`): a graph Claude is not told to read goes unused. The graphify dot is green only with graph.json **and** a `## graphify` section in the project's CLAUDE.md; `graphify claude install` adds it.
- **Commits and the band are always in English.**

## Rules learned the hard way

**Validator and API**
- **The plugin name** can't start with `claude-`.
- **Atom refs** need literal plugin and key strings.
- **`$`** may only be passed to top-level functions declared in the same file: never to an imported one. That is why everything is in one `register.tsx`; splitting it by area was tried (0.7.4) and the engine refused to load it.
- **`$.ui.resolve(e)`** gives the elements per surface: Box/Text/Button everywhere, Svg on desktop only.
- **The graphify check** uses `$.session.cwd()` plus `graphify-out/graph.json`. `fs.list('.')` failed.
- **A plugin can't spawn an Agent under auto mode**: the classifier refuses it ("the request that produced this action did not ask for one"). Call the model with `$.model.complete` instead.
- **The graph is out of date only for files changed after it** (`touchedSince`, by mtime): a commit after the graph that records files it already read changes nothing.
- **`$.fs.write`/`read` with a relative path** resolve against the process, not the session folder: build paths from `$.session.cwd()`.
- **`graphify update .`** (code only) re-reads `README.md` as code and drops its semantic nodes; the next docs pass brings them back.
- **`graphify hook install`** adds post-commit/post-checkout hooks (code only, background rebuild) and a merge driver line in `.gitattributes`; `keepGraphAttributesLocal` moves that line to `.git/info/attributes`.

- **A hover `display` on a `position: "absolute"` Box** is shown by the desktop app as a floating card, not in its place: move the Box with a hover `top` instead, in a keyed Box that clips (`overflow="hidden"`).
- **A `Client` in an absolute Box** needs a `height` in cells: a percentage leaves its click area one line tall.

**Test kit**
- `on(...)` answers return `{ value: ... }`.
- `process.run` gets `{ argv, init: { stdin } }`.
- Register every `on()` before the first `$` call.
- A second `ui.mount` needs another `requestId`.
- `$.clock` exists at runtime, but the kit's types leave it out.
- A `model.complete` answer is `{ value: ... }`; `fs.read`/`fs.write` hooks get absolute paths with backslashes.

**Design (Tomás's feedback)**
- No glass icons and no fancy decoration: he called a first card UI «bugado e feio».
- An `Svg` is an image and cannot read the app's theme: its tones must hold on both light and dark.
- He dropped the SVG dashboard (usage rings, project score, tiles) on 2026-10-09: the actions are real buttons. Use real `Button`s, not drawings with labels laid over them.

## Open

- Not confirmed in Claude Desktop: how the band's buttons look in Claude Desktop.
- In Claude Desktop the band is missing in a new session and after `/clear` until the first message is sent; a redraw on `session.end` (`reason: 'clear'`) did not help (0.5.5, reverted in 0.5.6). Most likely the app starts the session's process only with the first message, so no mod can draw before it.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
