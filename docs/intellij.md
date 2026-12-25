# IntelliJ external tool

English | [한국어](intellij.ko.md)

This adds `Tools > External Tools > Git Graph` to JetBrains IDEs. It is not a plugin, only an entry in the External Tools feature that the IDE already has.

## Commands

Run them in this repository's folder.

| To | Run |
| --- | --- |
| See what is registered | `npm run status` |
| Register, or fix the path after moving this folder | `npm run install:intellij` |
| Remove only the menu entry | `npm run uninstall:intellij` |
| Preview a full cleanup | `npm run cleanup` |
| Delete the menu entry, server and saved settings | `npm run cleanup -- --yes` |

Every installed JetBrains IDE is updated. Restart the IDE afterwards.

## What is registered

The file is `tools/External Tools.xml` in the settings folder of each IDE version: `%APPDATA%\JetBrains\<version>` on Windows, `~/Library/Application Support/JetBrains/<version>` on macOS.

| Field | Value |
| --- | --- |
| Name | `Git Graph` |
| Program | `<this repository>\bin\git-graph.cmd`, or `bin/git-graph` on macOS |
| Arguments | `"$ProjectFileDir$"` |
| Working directory | `$ProjectFileDir$` |

## Changing it

- Edit the entry in `Settings > Tools > External Tools`. You can rename it; the scripts recognize it by its program.
- Set a shortcut in `Settings > Keymap` by searching for `Git Graph`.
- After upgrading to a new IDE version, run `npm run install:intellij` again if the menu entry is missing.

## Removing it

`npm run uninstall:intellij` removes the entry and leaves other external tools alone. `npm run cleanup -- --yes` also stops the server and deletes the files the viewer created in the state folder (`%LOCALAPPDATA%\sv-git-graph` on Windows, `~/.local/state/sv-git-graph` on macOS). It never touches git repositories, keymap shortcuts or files that the viewer did not create.

If you have already deleted this repository, remove `Git Graph` in `Settings > Tools > External Tools` and delete the state folder yourself.

## Troubleshooting

| Problem | Check |
| --- | --- |
| No menu entry | `npm run status`. If it says "not registered", run `npm run install:intellij`; otherwise restart the IDE |
| Nothing opens | If `npm run status` says "file not found", run `npm run install:intellij`. Otherwise run `npm run open -- <project folder>` in a terminal to see the error |
| Nothing opens on macOS | The IDE does not read your shell settings, so it cannot find Node installed with nvm. `node` must be in `/opt/homebrew/bin` or `/usr/local/bin` |
| The server does not start | `server.log` in the state folder |
| "name already in use" | Another entry named `Git Graph` runs a different program. Rename or delete it and try again |
| "unknown file format" | `External Tools.xml` is damaged. The scripts do not repair it |