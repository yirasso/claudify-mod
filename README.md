<div align="center">

# Claudify

**Your project and your limits at a glance, in one quiet row above the Claude Code prompt.**

See what is set up, how much of your usage is left and what this session cost, while a knowledge graph follows your work by itself.

[![Version](https://img.shields.io/github/package-json/v/yirasso/claudify-mod?filename=.claude-plugin%2Fplugin.json&label=version&color=D97757)](.claude-plugin/plugin.json)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-D97757)](https://docs.claude.com/en/docs/claude-code)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Platforms](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)](#requirements)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/band-dark.png">
  <img src="docs/band-light.png" alt="The Claudify band: GitHub, graphify and Ponytail dots on the left; the 5-hour and weekly limit meters, the share of the week this session used, and a golden bell on the right" width="900">
</picture>

</div>

## Why

You ask Claude to start the app, commit or pull; you do not need buttons for that. What you do need is to see, without asking, whether the project is set up and how much of your limits is left. Claudify shows that, and gives you something to do while you wait.

## What's in the band

**The dots** say what is set up: green is on, hollow is off, yellow needs a look.

| | Yellow when |
| --- | --- |
| **GitHub** | There are files to commit, commits to push or commits to pull (GitHub is asked every 30 seconds). |
| **graphify** | The graph is out of date, or the project's `CLAUDE.md` does not tell Claude to read it (`graphify claude install` adds that). |
| **Ponytail** | Never: it is on or off. |

**The meters** show how much of your 5-hour and weekly limits is used. From 70% a meter turns amber, from 90% red, and it says how long until it resets. **Session** is how much of the week this session used.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/band-look-dark.png">
  <img src="docs/band-look-light.png" alt="The band when something needs a look: GitHub and graphify are yellow, the 5-hour limit is red at 92% and the weekly one amber at 74%, each with the time until it resets, and the bell is asleep" width="900">
</picture>

### The bell

It chimes when a turn over 30 seconds ends, so you can look away. Click it to turn the sound on or off.

<table align="center">
  <tr>
    <td align="center"><img src="docs/bell-on.svg" alt="A golden bell, ringing" width="128"></td>
    <td align="center"><img src="docs/bell-off.svg" alt="A gray bell, asleep" width="128"></td>
  </tr>
  <tr>
    <td align="center"><b>Sound on</b></td>
    <td align="center"><b>Sound off</b></td>
  </tr>
</table>

## A game for the wait

The mascot stands on the band. Click it and a song starts, with fifteen small games that take turns along it. Each is played with one click, on the beat:

- **Play:** notes come along the strings; click as each one crosses the ring.
- **Punch:** pots are thrown at the mascot; click as each one arrives.
- **Return:** the ball comes over the net; click to send it back.
- **Repeat:** the bird sings; click the same beats after it.
- **Jump:** barrels roll in; click to jump over each one.
- **Bonk:** moles come up; click to send each one back down.
- **Snap:** planes fly past; click as each one is in the frame.
- **Clap:** three clap in a row; click to be the fourth, the one under the arrow.
- **Flip:** the pancake comes down; click as it lands to toss it again.
- **Launch:** three lights count down; click on the beat after them.
- **Pop:** a balloon fills up; click when it reaches the marks.
- **Catch:** stars fall; click as each one reaches the mascot's hands.
- **Stamp:** letters come along a belt; click as each one is under the stamp.
- **Reel:** fish swim by; click as each one is at the hook.
- **Gulp:** flies come at the frog; click as each one is in reach.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/game-dark.png">
  <img src="docs/game-light.png" alt="The fifteen games, each with the best score, the score, the mute button and the cross that closes the game" width="900">
</picture>

- **On time is worth more:** 100 for a *Perfect*, 50 for a *Good*, and up to four times that the more you get in a row.
- **The song always plays to the end**, whatever you miss, and then says how you did. It lasts two minutes, and each game comes twice. There are five songs, each with the games in another order, and never the same one twice in a row. They are all as hard as each other, and the song makes them harder as it goes: the beat quickens and there is more to click.
- **It adjusts to you:** sound takes longer to reach you on some computers, above all with Bluetooth headphones. The game learns how late or early your clicks come and judges by that, and it remembers it for the next game.
- **Claude is done:** if Claude finishes while you play, the game says so at the top, and the song goes on.
- **Sound:** the speaker on the right mutes the game, and it stays muted until you click it again. Muted, it can still be played by eye.
- **Closing it:** the cross beside the speaker closes the game at any time, and a best score still counts.

Your best score is kept. The game is in Claude Desktop only, and ends if you leave the window.

<sub>The pictures on this page are drawn from the plugin's own artwork, with example numbers.</sub>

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

The band is drawn in Claude Desktop; in the terminal and elsewhere it is text. Claudify is tested most on **Windows** in Claude Desktop; macOS and Linux are supported but less exercised.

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
| `hooks/bell.ts` | The bell's two drawings |
| `hooks/press.tsx` | The area over the bell that takes the click |
| `hooks/game.tsx` | The mini games |
| `hooks/art.ts` | Their pixel art |
| `hooks/song.ts` | The songs as data: which game is on, and when each click is due |
| `sounds/` | The chime, the game's songs and its notes |
| `scripts/song.mjs` | Writes the songs' sound from `hooks/song.ts` |
| `tests/` | Tests for the band, the game and the graph |

Issues and pull requests are welcome.

## License

[MIT](LICENSE) © Tomas Girao
