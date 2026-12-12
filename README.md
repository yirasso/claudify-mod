<div align="center">

# Claudify

**Your project and your limits at a glance, in one quiet row above the Claude Code prompt.**

See what is set up, how much of your usage is left and what this session cost, while a knowledge graph follows your work by itself.

[![Version](https://img.shields.io/github/package-json/v/yirasso/claudify-mod?filename=.claude-plugin%2Fplugin.json&label=version&color=D97757)](.claude-plugin/plugin.json)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-D97757)](https://docs.claude.com/en/docs/claude-code)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Platforms](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)](#requirements)

<img src="docs/band.png" alt="The Claudify band: GitHub, graphify and Ponytail dots on the left; the 5-hour and weekly limit meters, the session's share of the week, and the mascot that holds the sound's bell on the right" width="900">

</div>

## Why

You ask Claude to start the app, commit or pull; you do not need buttons for that. What you do need is to see, without asking, whether the project is set up and how much of your limits is left. Claudify shows that and nothing else.

## What's in the band

| | What it shows or does |
| --- | --- |
| **GitHub · graphify · Ponytail** | A green dot when it is on, a hollow one when it is not. GitHub's is yellow while there are files to commit, commits to push or commits to pull (GitHub is asked every 5 minutes). graphify's is yellow when the graph is out of date, or when the project's `CLAUDE.md` does not tell Claude to read it (`graphify claude install` adds that). |
| **5h · Week** | How much of each usage limit is used. From 70% the meter turns amber (red from 90%) and says how long until it resets. |
| **Session +N%** | How much of the week this session used. |
| **The mascot** | Turns on or off a short chime when a turn over a minute ends. It holds a bell over its head while the sound is on and sleeps while it is off, and grows a little under the pointer. |

## The knowledge graph follows your work

In a project with a [graphify](https://github.com/Graphify-Labs/graphify) graph, with no button:

- After each turn that changed code, the code graph is rebuilt, with no model.
- After each commit, graphify's git hook (installed for you) rebuilds it, and Claude Sonnet reads the docs the commit changed.
- After a pull, the code and the docs it brought go in too.

## Install

In Claude Code:

```bash
/plugin marketplace add yirasso/claudify-mod
/plugin install claudify@claudify-mod
```

Then start a new session (or run `/reload-plugins`). In Claude Desktop the band appears after your first message in a session.

To turn Claudify off in one project, type `/claudify off`; `/claudify` brings it back.

## Requirements

| Needed for | Tool |
| --- | --- |
| The GitHub dot | [git](https://git-scm.com) |
| The knowledge graph | [graphify](https://github.com/Graphify-Labs/graphify) (`uv tool install graphifyy`) and its Claude Code skill |

Claude Code versions that cannot draw inside a button show the band in text. Claudify is tested most on **Windows** in Claude Desktop; macOS and Linux are supported but less exercised.

## Models and privacy

Claudify calls a model for one thing only: Claude Sonnet reads the docs a commit or a pull changed, for the graph, through Claude Code itself and on your own account. Nothing is sent anywhere else.

## Develop

```bash
git clone https://github.com/yirasso/claudify-mod.git
cd claudify-mod
claude plugin validate .
claude plugin test .
```

Load your working copy with `claude --plugin-dir <path to the clone>`.

| Path | What it is |
| --- | --- |
| `hooks/register.tsx` | The plugin: hooks, state and the band |
| `types/index.d.ts` | The plugin's state contract |
| `scripts/graph_docs.py` | Merges the docs Claude read into the graphify graph, with no model |
| `hooks/mascot.ts` | The mascot's two drawings |
| `hooks/press.tsx` | The area over the mascot that takes the click |
| `sounds/done.wav` | The chime |
| `tests/` | Tests for the band and the graph |

Issues and pull requests are welcome.

## License

[MIT](LICENSE) © Tomas Girao
