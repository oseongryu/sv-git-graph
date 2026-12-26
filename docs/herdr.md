# Comparison with herdr

English | [한국어](herdr.ko.md)

[herdr](https://github.com/herdrdev/herdr) is a terminal program for running and managing several AI coding agents. It overlaps with the terminal and the Claude session window of this repository, so this page compares the two structures and lists what is worth borrowing. Speed that comes from Rust is left out.

It is based on reading the source and documentation of herdr 0.9.5 (commit `fc0f99a`, 2026-12-05). herdr was not run.

## Purpose

- **herdr**: the place where agents live. It runs inside a terminal like tmux, and agents keep working when you close the window or lose the SSH connection.
- **sv-git-graph**: a window for the commit graph and Claude Code sessions, with a terminal attached.

## Structure

| | herdr | sv-git-graph |
| --- | --- | --- |
| Interface | TUI inside your terminal | Edge or Chrome app window |
| Owner of the shells | The server | A terminal host separate from the server (`server/pty-host.mjs`) |
| Terminal output | The server interprets it with libghostty-vt and sends screen changes | Passed through as is and interpreted by xterm.js in the browser |
| Agent state | Recognizes 24 agents from processes, on-screen text rules and integration hooks, and tells working, blocked and done apart | Reads the session files Claude Code writes, and tells running and responding apart |
| Attached screens | Several | One per shell |
| Other machines | Several machines in one window over SSH | This machine only |
| Automation | CLI, socket API, plugins | None |

The herdr server knows what is on the screen, so it can infer the state of any agent from the text. In return, its rules have to follow changes in the agents' screens. Reading only session files is simpler, but it works for Claude Code alone and cannot tell when a session is waiting for input.

## When shells survive

| Case | herdr | sv-git-graph |
| --- | --- | --- |
| Window closed | Keep running | End after 10 minutes |
| Server replaced (Linux, macOS) | Handed to the new server with `--handoff`, which is experimental | Survive |
| Server replaced (Windows) | End, handoff is not supported | Survive |
| Machine restarted | End. The layout is restored, and agents with an installed integration resume their conversation | End. You pick a session from the list to resume it |

herdr can keep a compatible older server running and update only the client, so an update does not always replace the server. Here the shells live outside the server, so they survive when it changes. When the code of the terminal host itself changes, a new host starts once the old one holds no shells.

## Only in one of them

- **herdr**: split panes, SSH remotes, several screens on one session, CLI and socket API, plugins, state notifications
- **sv-git-graph**: commit graph and source control, and search, cleanup and trash for past Claude sessions. The git features of herdr center on managing worktrees

## Worth borrowing

These are the six main differences and whether each is worth building here.

| Difference | herdr | sv-git-graph | Decision |
| --- | --- | --- | --- |
| Window closed | Keeps running | Ends after 10 minutes | Build, item 1 |
| Machine restarted | Restores the layout, and agents with an installed integration resume their conversation | You pick a session from the list to resume it | Build, item 2 |
| Agent state | Working, blocked, done | Running, responding | Build, item 3 |
| Interface | Inside your terminal | Separate window | Skip. A separate window is how this tool works |
| Other machines | Several over SSH | This machine only | Skip. Use herdr alongside if you need it |
| Server replaced on Windows | Shells end | Shells survive | Skip. Already works |

The three worth building are below, in the recommended order. None is built yet.

1. **Keep terminals after the window closes**: turn the 10 minute limit into a setting with a "keep running" choice. `IDLE_MS` in `server/pty-host.mjs` is the time after which a shell ends. The change is small and prevents work from being cut off by closing the window.
2. **Reopen after a restart**: remember the open sessions and reopen them with `claude --resume`. Resuming itself already exists.
3. **Show sessions waiting for input**: mark sessions that stopped for an approval or an answer. The only `status` values seen in the session files are `busy`, `idle` and `shell`, so a way to detect waiting has to be found first.

If the goal is to watch agents on several machines in one place, using herdr alongside is better than building it here.