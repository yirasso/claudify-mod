# Claudify plugin

A Claude Code plugin (a "mod": function hooks, no MCP server) with two parts: the **band above the prompt**, one row, and the **mini game** that floats over it. On the left a dot for GitHub, graphify and Ponytail (green ● on, dim ○ off, yellow ● for work to commit, push or pull, or a graph out of date or without its rule); on the right the 5-hour and weekly limit meters (from 70% with the time until they reset), how much of the week this session used, and one button, the long-turn sound: a pixel bell, ringing while it is on and gray and asleep while it is off.

The game is a song (one of five, since 0.19.0) with fifteen rhythm games that take turns along it, one click each, and a cross that closes it: Tomás asked for something like Rhythm Heaven, smaller (four games in 0.16.0, ten in 0.17.0, fifteen in 0.18.0). He wants every game **as hard as the others**, and harder only as the song goes on. Before it were a guitar game alone (0.15.0) and a dinosaur game (0.14.0). Tomás wants it **over the band, never inside its box**.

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
  - `claude plugin test .` (31 tests, 3 files)
  - the typecheck: `npx -y -p typescript tsc -p tsconfig.json` (TypeScript is not installed in the repo, so plain `npx tsc` fails), against the API types in `.claude-plugin/types/`. That folder is generated and git-ignored; the plugin-authoring skill regenerates it.
- **For the API, load the `plugin-authoring` skill** before touching the hooks: it has the full contract.

## Layout

- `hooks/hooks.json`: `{ "modules": ["./register.tsx"] }`.
- `hooks/register.tsx`: every hook.
  - **Events handled:** `session.start`, `turn.complete`, `ui.render` (`AbovePrompt`, `AbovePromptList` and, for the game, `BesidePrompt`), `ui.message` (the bell's click, the game's score), `session.measure` (the limit meters), `session.end`, `command.run` (`/claudify off`, `/claudify`).
  - **The band:** `bar`. On the desktop the meters and the bell are `Svg` (`meterSvg`, `bell.ts`); elsewhere, and through the hook's `.catch` on a Claude Code that refuses the drawn band, they are text.
  - **Its place:** always above the other mods' rows (Ponytail's), as Tomás wants: each plugin draws its own row, and the app stacks them in the order the plugins loaded, so `AbovePromptList` puts Claudify's first (0.15.1).
  - **The limits** have no reading before a session's first response, a resumed one's too: until then the band shows the account's last one, kept in `$.store` as `limits` (0.15.2).
  - **The checks:** `readProject` (every 10 s, via `$.clock.every`, and after each turn); `fetchRemote` (every 30 s) so GitHub's dot knows what there is to pull.
  - **The graph, with no button:** `followTurn` (after a main-thread turn that changed code: the code graph, no model) and `followCommits` (a new HEAD: for a commit made here, by the reflog, graphify's post-commit hook, installed by `installGraphHook`, rebuilds the code, and the band waits at most a minute for graph.json before sending that commit's docs to Sonnet; for a pull, rebase or checkout, which run no hook, the band updates the code itself). Both run `updateGraph`, one at a time (`graphBusy`); a failure is a toast (`graphFailed`).
  - **Docs** (`.md`, `.mdx`, `.txt`, `.rst`) go to Sonnet 5.5 (medium effort) through `$.model.complete` (`addDocs`): their text in batches, with the graphify skill's own extraction spec (`~/.claude/skills/graphify/references/extraction-spec.md`). `scripts/graph_docs.py`, run with graphify's Python, merges the chunks into the graph in code. Docs left for later keep their date in `graphify-out/.claudify_docs_since`, written before the wait for the hook and before Sonnet is asked, so a restart or a failure loses none. `followCommits` takes them up at its first look after a start and with any commit, never on the 10-second clock alone: a failing Sonnet is asked once per commit.
- `types/index.d.ts`: the state contract (`PluginState`). The atoms are `project`, `limits`, `weekStart` (the weekly reading the session started from: «Session +N%» is the week minus it; a weekly reset or `/clear` starts it over), `notify`, `best` (the game's record, kept in `$.store` as `best:song`), `songAt` (when its song last began), `late` (how late the person's clicks come, in ms, kept in `$.store`), `muted` (the game's sound) and `off`.
- `hooks/bell.ts`: the bell's two drawings (`ON`, `OFF`), 32 by 32 cells at one pixel each, at rest and (`hover`) 18% bigger. Only `hover` is animated: Tomás does not want it moving by itself (0.14.2). Until 0.14.0 the mascot held it.
- `hooks/song.ts`: the five songs as data (`SONGS`): the parts of each (`parts`), each with its game, and the clicks (`hits`), each with its time and its cue. The orders are shuffled from fixed seeds, for the sound files are made from them; the parts begin at the same times in all five. What a part asks for (its clicks, `LEVELS`, and its beat, `SLOW` to `FAST`) comes from its place in the song, never from its game; the bird's alone are its own (`ANSWERS`). After changing it run `node scripts/song.mjs`, which writes `sounds/songs/<n>.wav` from it (with ffmpeg), so that the drawing and the sound agree.
- `hooks/game.tsx`: the games, a `Client`. `step` and `click` are the rules, pure and tested; `scenes` draws each game from the song's time alone; the sprites (`hooks/art.ts`) are letters turned into `Box` rectangles. A new game is a `Scene`, its place in `SCENES`, its `AHEAD`, its sounds in `song.mjs`, and its drawing and word in `game.tsx`; the types name what is missing. With no game open the mascot stands alone, without the guitar, as Tomás wants (0.18.1). Only the idle mascot can be clicked while nothing runs, so the chat under the strip stays usable.
- **On the strip**, a line thinner than one art pixel, or one placed by `left` and `right` with no width, did not show in the app (0.17.0): use `block`. Its background is `userMessageBackground`, the gray of the app's cards; `clawd_background` is nearly black there.
- **The game's time is the song's:** a click posts `start`, `startSong` plays the song and puts the time it began in `songAt`, and the `Client` counts from there by `Date.now()`, never by adding up ticks, which drift. The song cannot pause: leaving the window ends the game, as the cross does (both post the score so far), and muting stops the song until the next one.
- **It learns the clicks' delay** (`late`, 0.19.0): each click near a due one moves it a tenth of the way, up to 250 ms. It moves only what is judged, never what is drawn: moving the drawing too would make the two chase each other.
- **«Claude is done»** shows in the game when `isWorking` (a prop of `BesidePrompt`) was true during it and no longer is.
- **The game's sound:** on Windows two PowerShells stay open (`$.process.open`) while a game runs, one for the song and one for the clicks, because SoundPlayer plays one sound at a time in each process. A click sounds within some 15 ms, where a process for each would take half a second. WPF's `MediaPlayer` was tried and does not open a file in a PowerShell with no window. Elsewhere `$.audio.play`.
- `hooks/press.tsx`: the `Client` over the bell that takes the click (`ui.message`), on the desktop. A `Button` there always gets the app's highlight under the pointer, and Tomás wants the bell to grow instead.
- `docs/`: the README's pictures, drawn from the band's own SVGs, not screenshots: the band (`band-*`) and the band with warnings (`band-look-*`), each for GitHub's dark and light themes, and the game (`game-*`), and the bell (`bell-on.svg`, `bell-off.svg`, animated). Redraw them when the band, the bell or the game changes.
- `tests/`: `band`, `game`, `graph`.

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

- **To draw outside the band's box**, only `BesidePrompt` works: a cell of width 0 holding an absolute Box with `anchor="above"`. There the app allows `Box`, `Text` and `Client` alone (no `Svg`, no `hover`) and **never gives it the keys**, so the game is played by click, not by the space bar. No prop gives the prompt's width: it is `floatColumns` less `maxColumns` on each side.

- **graphify's post-commit hook skips a commit of docs alone**: never wait for graph.json after one.
- **graphify's `to_html` raises over 5000 nodes** unless it gets a `node_limit`, which draws the communities instead.
- **`graphify hook install` rewrites `.gitattributes` with LF.** With `core.autocrlf` git then lists the file as changed though its content is the same, so `installGraphHook` reads it first and puts it back byte for byte.

**Test kit**
- A `Client` starts with no width: call `ui.resize` first, and pass `in: '<key>'` to `find`/`findAll` to look inside it.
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
