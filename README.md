# sv-git-graph

English | [한국어](README.ko.md)

A commit graph in the style of Git Graph for VS Code that runs without VS Code. The view and the git logic live in a single file, `dist/git-graph.html`. Whatever opens it (the host) only runs git and reads and writes files.

| Host | Location | Transport |
| --- | --- | --- |
| Local window (IntelliJ, terminal) | `server/` | HTTP + SSE |
| Embedded in another web page | The embedding page implements the [host contract](#host-contract) | iframe `postMessage` |

## Usage

You need Node.js 20 or later, git, and Edge or Chrome.

```bash
npm install
npm run open -- /path/to/repo    # open a window
npm link                         # once, registers the command on the next line
git graph [folder]               # open the current folder from any terminal
git graph claude                 # open the Claude Code session window (see "Claude sessions")
npm run status                   # registration, server and saved files
npm run install:intellij         # add or update the IntelliJ external tool "Git Graph" (restart the IDE afterwards)
npm run uninstall:intellij       # remove only the external tool
npm run cleanup                  # preview what would be deleted; add `-- --yes` to delete the tool, server and settings
```

In IntelliJ, `Tools > External Tools > Git Graph` opens the current project. See [docs/intellij.md](docs/intellij.md).

Opening a repository shows that repository. Opening a parent folder shows every repository up to two levels below it. The server listens on a random `localhost` port only and exits 10 minutes after the last window is closed.

### Updating

```bash
git pull
npm install                      # only when package.json changed
npm run build                    # only when you edited src/ or build.mjs; the dist/ you pull is already built
```

Then close the open windows and open them again, which starts a server with the new code. Ctrl+R in a window refreshes only the page and leaves the old server running.

### Platforms

| | Windows | macOS |
| --- | --- | --- |
| Graph, source control, terminal, settings, IntelliJ registration | Yes | Yes |
| Remembering, choosing and pinning the window position and monitor | Yes | No, the browser decides where the window opens |
| Bringing an open window to the front | Yes | No, another window opens |
| Finding external tools | VS Code, Cursor, JetBrains IDEs | Same, in `/Applications` and `~/Applications` |
| State folder | `%LOCALAPPDATA%/sv-git-graph` | `~/.local/state/sv-git-graph` |

macOS support was checked on Linux and in a simulated macOS environment, not yet on a real Mac. On Linux only the graph and the terminal were checked.

## Features

| Area | What you can do |
| --- | --- |
| Remotes | Fetch (with prune), pull (merge, rebase, fast-forward only, squash), push (set upstream, force), delete remote branches, fetch into a local branch. The toolbar shows how far ahead or behind you are |
| Branches and tags | Create, check out, rename, delete (also on the remote), merge (merge commit, fast-forward, squash, no commit), rebase; add, push, delete and inspect tags |
| Commits | Check out, cherry-pick (`-x`, no commit), revert, drop, reset, copy the hash or subject |
| Source control | Stage, unstage, discard, commit, amend, commit and push from the left panel. Local window only |
| Stashes and changes | Stashes in the graph; stash, apply, pop, drop, turn into a branch; reset changes, delete untracked files |
| Viewing | Details of commits, stashes and uncommitted changes, compare two commits (Ctrl+click) or a commit with the working tree, find, filter by several branches, file tree or list, open in an editor |
| Preview | Tab, right or bottom; side by side or inline; syntax colors; collapse unchanged parts; ignore whitespace |
| Conflicts | Accept current, incoming or both per block, edit by hand, skip, abort, continue |
| Terminal | Git Bash, PowerShell or cmd on Windows, your login shell on macOS, opened in the repository. Local window only |

On macOS, Ctrl below means ⌘ and Alt means ⌥. The exceptions are Ctrl+H, Ctrl+Tab, Ctrl+PageUp/PageDown, Ctrl+Shift+G, Ctrl+` and Ctrl+Shift+`, which stay on ⌃ because macOS uses the ⌘ versions itself.

| Shortcut | Action |
| --- | --- |
| Ctrl+F | Find. Enter and Shift+Enter go to the next and previous match |
| Ctrl+R | Refresh |
| Ctrl+H | Go to HEAD |
| Ctrl+S, Ctrl+Shift+S | Next, previous stash |
| Ctrl+B | Toggle source control |
| Ctrl+Shift+G | Go to the commit message |
| Ctrl+, | Settings |
| Ctrl+Enter | Commit, from the message box |
| ↑, ↓ | Previous, next commit while details are open |
| Ctrl+↑, Ctrl+↓ | Child, parent commit while details are open |
| Alt+↑, Alt+↓ | Previous, next file in the preview |
| F7, Shift+F7 | Next, previous change or conflict |
| Ctrl+Tab, Ctrl+Shift+Tab | Next, previous tab. Ctrl+PageDown and Ctrl+PageUp do the same |
| Ctrl+` | Open, focus or hide the terminal |
| Ctrl+Shift+` | New terminal |
| Ctrl+W | Close the file tab |
| Esc | Return to the graph from a file tab; otherwise close the preview, details and find in that order |

Notes:

- A tab in italics is reused for the next file. Double-click it, or Ctrl+click or middle-click a file, to keep it open.
- Discarding removes only unstaged changes and deletes untracked files. It cannot be undone, so it asks first.
- With nothing staged, the commit button becomes "Commit All" and includes untracked files.
- Shells keep running when you hide the terminal or reload the window. They end 10 minutes after the window is closed. A terminal host (`server/pty-host.mjs`) that runs apart from the server holds the shells, so they also survive a server that restarts because the code changed. The host exits 10 minutes after its last shell ends, and a host whose code changed is replaced once it holds no shell.
- The terminal shows its scrollbar whenever there is something to scroll. When tabs overflow, a button appears at the end that hides tabs; the wheel scrolls them too.
- Claude Code redraws its whole screen when the terminal is resized. Lines that repeat what already scrolled off are removed, so the same text does not pile up in the scrollback. In a very low terminal, interim output of a running command can still remain there.
- In the terminal on macOS, ⌘C and ⌘V copy and paste, and ⌃ combinations go to the shell.
- If you skip `npm install`, the terminal button is hidden but the graph still works.

## Claude sessions

A window for the Claude Code sessions under `~/.claude/projects`: browse them, clean them up and resume them. It is a separate page (`dist/claude-sessions.html`) and only the local window has it.

```bash
git graph claude                 # from any terminal
npm run claude                   # in this repository
```

The speech bubble button on the toolbar of the graph window opens it too.

[docs/herdr.md](docs/herdr.md) compares the structure with herdr, a similar tool, and lists features worth borrowing.

| Area | What you can do |
| --- | --- |
| Views | All, pinned, running, interrupted (ended in the middle of a response or a tool run) and per project. Search titles, prompts, folders and notes; sort by recent activity, size or name |
| Details | Title, folder and branch, period, model, compactions, size breakdown, the recap, the prompts a person typed, the last response |
| Resume | `claude --resume` in a terminal of this window, a fork (`--fork-session`), an external terminal, copy the command, or a new session in a folder you pick. The terminal opens as a tab or docks below the session list |
| Keep | Pin, note, rename, change the retention period |
| Clean up | Expiring soon, cleanup candidates (no prompt, a folder left without a transcript, a working folder that is gone) and subagent logs. Move whole sessions, or only subagent logs and tool output, to the trash |
| Trash | Restore, delete permanently, empty |

- Claude Code deletes sessions untouched for `cleanupPeriodDays` (30 by default). When a pinned session comes within 7 days of that, the server refreshes the modification time of its files. It checks at start and once a day, so it cannot help if the server never runs before the day comes. To keep sessions longer, use "Change" at the bottom left, which edits only `cleanupPeriodDays` in `~/.claude/settings.json`.
- Deleting always means moving to `claude-trash/` in the state folder. A session takes its share of `file-history`, `session-env`, `tasks` and `debug` with it, and restoring puts everything back. Items in the trash still take up disk space.
- A session can be resumed without its subagent logs (`subagents/`). You only lose the record of how the subagents worked and the ability to continue them.
- Transcripts are never rewritten. Renaming appends the same `custom-title` line as `/rename` in Claude Code, so the name also shows in `/resume` and works with `claude --resume <name>`.
- A session that runs elsewhere cannot be moved, renamed or resumed. A session that ended cannot be moved to the trash for a minute after its last write, because it may still run somewhere the list of running sessions does not show.
- Pins and notes are kept in `claude-sessions.json` and the parsed summaries in `claude-index.json`, both in the state folder. Nothing is added to the files of Claude Code.
- Click a group title in the list on the left (Views, Projects, Clean up) to fold or unfold it. The leftmost toolbar button, the close button in the panel header or Ctrl+B hides the whole list. While it is hidden, a "View" dropdown in the toolbar picks the view or the project.
- `+` in the toolbar starts a new session. While you view a project it starts in that folder, and the arrow next to it picks another one. Otherwise it lists the 12 most recent folders that have sessions, and "Another folder…", where you type a path. `~` is your home folder.
- The "Session" dropdown at the right of the terminal tabs finds a session and resumes it even while the terminal covers the list. A session already open in this window switches to its tab. Sessions that run elsewhere are not listed.
- You can open several terminals. Resuming opens one tab per session; `+` or Ctrl+Shift+` opens one more default shell without Claude, and the arrow next to `+` lets you pick the shell. The shell starts in the folder of the terminal you are looking at; with no terminal in view, in the folder of the selected session or of the project you are viewing, and otherwise in your home folder. If the folder was deleted, it starts in the nearest parent that still exists.
- In the terminals of this window Claude Code starts with its classic renderer, so the conversation stays in the terminal scrollback. The server passes `CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN=1` to the terminals of this window. Turn off "Open Claude with the classic renderer" in the settings to let Claude Code pick the renderer (which may be fullscreen). A change applies to terminals opened from then on. Terminals of the graph window and external terminals do not get it.
- A new session and a fork start with an id the window picks (`--session-id`). So they show as "Open here" in the list like a resumed session, and their tab follows the name of the session. If you switch the session inside that terminal with `/clear` or `/resume`, the tab keeps pointing at the first one.
- Claude started from this window matches its theme to the terminal. When the theme of Claude (`theme` in `~/.claude/settings.json`, `dark` if unset) does not fit the brightness of the window, the server passes the fitting one (`dark` ↔ `light`, keeping `-daltonized` and `-ansi`) with `--settings`. Otherwise colors made for a dark background show on a light one and the selected item and lines fade. The settings file of Claude is not changed; the value passed is kept in `claude-theme-*.json` in the state folder. The brightness at start counts, so after you change the theme of the window, sessions opened from then on fit. In a running session use `/theme`. A claude you run by hand in a shell tab and external terminals do not get it. `auto` is matched on Windows only: the console of Windows 10 does not hand the background color the terminal reports to the program, so `auto` always comes up dark.
- Closing a terminal tab ends the Claude in it. A tab with only a shell closes without asking. If you only close the window, you can open it again within 10 minutes and continue, also after the server restarted because the code changed. While the terminal has focus, Ctrl+1 goes to the session list and Ctrl+2 onwards to the terminal tabs.
- The settings button at the right end of the toolbar or Ctrl+, opens the settings tab. With "Terminal location" set to "Tab" a terminal fills the window as a tab; with "Bottom" it docks below the session list and both stay visible. Open terminals carry on when you change the location. The tab bar appears only while there is a terminal tab or the settings tab.
- Color theme, language, font size, window position, default shell and terminal font size are the same values as in the graph window. A change in one window reaches the other open windows at once.
- Drag the top edge of the docked terminal to resize it, and use the buttons on its right to maximize or hide it. Claude keeps running while it is hidden; the terminal button in the toolbar or Ctrl+` shows it again. With no terminal open, the button and Ctrl+` start a shell.
- The session files are an internal format of Claude Code, so some fields may be empty after an update. Checked with Claude Code 2.1.358.
- With `CLAUDE_CONFIG_DIR` set, that folder is used instead of `~/.claude`.

| Key | Action |
| --- | --- |
| Ctrl+F | Search |
| Ctrl+R | Refresh |
| Ctrl+B | Toggle the list on the left |
| Ctrl+, | Settings |
| Ctrl+` | Show, focus or hide the terminal |
| Ctrl+Shift+` | New terminal |
| ↑, ↓ | Previous, next session |
| Enter, double click | Resume |
| Space, Ctrl+click, Shift+click | Add to the selection |
| Delete | Move to the trash |

## Settings

Open them with the button at the right end of the toolbar or Ctrl+,. You can search, see which settings differ from the default, and reset them one by one or all at once. The local window stores them in `preferences.json` in the state folder.

They cover the tools for comparing and opening files, preview, columns, date format, details, source control, the terminal, theme, language and window position. The font size (11 to 16px, 13px by default) applies to everything but the terminal, which has its own (10 to 20px); rows and buttons keep their height. Tools, theme, language and window settings appear only in the local window. The settings tab of the Claude sessions window starts with a sessions group: the disk space taken by sessions and the trash, the retention period after which Claude Code deletes sessions by itself (`cleanupPeriodDays`), and whether the list on the left is shown. Below it are the terminal group and the appearance and window group with the same items as the graph window, with "Terminal location" (Tab or Bottom, Tab by default) and "Open Claude with the classic renderer" (on by default) added to the terminal group.

VS Code, Cursor and JetBrains IDEs are found automatically. For another program, enter the path of its executable. On macOS that is not the `.app` itself but `Contents/MacOS/<name>` inside it, or a command such as `/usr/bin/opendiff`. The program is started with the old and the new file as arguments.

### Configuration file

`config.json` in the state folder. `GIT_GRAPH_HOME` changes the folder.

| Key | Default | Meaning |
| --- | --- | --- |
| `theme` | `auto` | `auto`, `dark` or `light`, until one is chosen in the settings |
| `locale` | System language | `ko` or `en`, until one is chosen in the settings |
| `browser` | None | Executable of a browser other than Edge or Chrome. It becomes the default |
| `maxDepthOfRepoSearch` | `2` | How deep to look for repositories below a parent folder |
| `editor` | None | Executable to try first when the source tool is "Automatic" |
| `terminal` | `true` | `false` turns the terminal off |
| `fetchAndPrune` | `false` | Until one is chosen in the settings |

Other view settings use the names in `src/host/settings.ts`.

## Languages

The view's text is in `src/host/l10n.ko.ts` and `src/host/l10n.en.ts`, and the text of the server and commands is in `server/l10n.mjs`. The language is the one chosen in the settings, then `locale` in `config.json`, then the system language. Anything other than Korean falls back to English. Messages from git itself stay in English.

## Host contract

`src/host/contract.ts` is the authoritative definition. A request is `{channel:"git-graph", id, method, params}` and a response is `{channel, id, ok, result | error}`.

| Method | Parameters | Result |
| --- | --- | --- |
| `init` | `null` | Configuration, saved state and preferences, and what the host supports (`scm`, `terminal`, `tools`, `window`, `browsers`, `appearance`, `canOpenFile`) |
| `repos` | `null` | `[{name, path}]` |
| `git` | `{repo, args}` | `{code, stdout, stderr}`. `code` is negative, or the response is an error, if git could not run |
| `readConflict` | `{repo, path}` | The content, or `null` if it is not UTF-8 |
| `writeConflict` | `{repo, path, content}` | `true` |
| `readUntracked` | `{repo, path}` | The content, or `null` if it is binary, not UTF-8 or over 5 MB |
| `openFile` | `{repo, path, tool}` | `true`. Only for hosts that return `canOpenFile` |
| `openDiff` | `{repo, file, tool}` | `true`. Only for hosts that return `tools` |
| `copy` | A string | `boolean` |
| `paste` | `null` | Clipboard text. Only for hosts that return `terminal` |
| `terminals` | `null` | Shells still running, `[{id, repo, shell}]`. Only for hosts that return `terminal` |
| `openClaude` | `null` | `true`. Opens the Claude session window. Only for hosts that return `claude` from `init` |
| `saveState` | `{repo, state}` | `true` |
| `savePreferences` | The changed values | `true`. Merge them into the saved values |

The host sends the events `repo.updated` (`path`), `repo.rescan` and `theme` (`theme`). A host with several windows tells the others what one of them changed through `savePreferences` with `preferences` (`values`); a window that receives it only shows the values and does not save them again.

A host must:

- filter `args` with the allowlist in `policy/git-policy.json`
- limit `readConflict` and `writeConflict` to regular files with conflicts, and `readUntracked` to untracked regular files
- run git commands that have paths after `--` with `GIT_LITERAL_PATHSPECS=1` if it returns `scm`; otherwise discarding `[id].tsx` also discards `i.tsx`
- check the token, origin and host of every `/terminal` WebSocket if it returns `terminal`, because shells bypass the allowlist

On Windows, also set `NoDefaultCurrentDirectoryInExePath=1` in the host process itself, or a `git.exe` inside the opened repository may run instead of git.

See `server/policy.mjs`, `server/git.mjs` and `server/server.mjs` for an implementation.

## Origin and license

MIT, see [LICENSE](LICENSE). The view and git logic come from [neo-git-graph](https://github.com/asispts/neo-git-graph) 0.6.0 (MIT). This project is not affiliated with it or with the original Git Graph extension.

Fetch, pull, rebase, stashes, source control, conflict resolution, compare, find, the terminal, settings and the Korean translation were written for this project. Only the feature list of mhutchie's Git Graph 1.30 was consulted. None of its code is used, because its license forbids distributing modified versions.

Bundled or used: [highlight.js](https://highlightjs.org) (BSD-3-Clause), and [xterm.js](https://xtermjs.org), Preact, Tailwind CSS, node-pty, ws and koffi (MIT).

Not included: creating pull requests, archives, code review marks, issue links, managing remote URLs, author avatars, and emoji or Markdown in commit messages.