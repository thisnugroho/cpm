<p align="center">
  <img src="assets/cpm-readme-icon.png" alt="CPM app icon" width="112" height="112">
</p>

<h1 align="center">CPM: clipboard manager for macOS</h1>

<p align="center">
  CPM keeps a searchable history of the text, links, and images you copy on your Mac.<br>
  Press <kbd>⇧</kbd><kbd>⌘</kbd><kbd>V</kbd>, pick a card, and it pastes into the app you were using.
</p>

<p align="center">
  <a href="https://github.com/thisnugroho/cpm/releases/latest"><b>Download for macOS</b></a> ·
  <a href="#install-cpm">Install</a> ·
  <a href="#keyboard-shortcuts">Shortcuts</a> ·
  <a href="#privacy-and-security">Security</a> ·
  <a href="#contributing">Contribute</a>
</p>

<p align="center">
  <a href="https://github.com/thisnugroho/cpm/actions/workflows/ci.yml"><img src="https://github.com/thisnugroho/cpm/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/cpm-clipboard-history-dark.png">
  <img src="assets/screenshots/cpm-clipboard-history-light.png" alt="CPM clipboard history on macOS: a panel at the bottom of the screen with cards for copied text, links, and images">
</picture>

## What CPM does

- Keeps your last 500 copied items, including after a restart. Copying the same thing again moves it to the front.
- Pastes the card you choose straight into the previous app, or only copies it if you prefer.
- Finds old items as you type.
- Saves items you reuse in collections, which the 500-item limit never touches.
- Shows image thumbnails, with a full-screen preview on <kbd>Space</kbd>.
- Lives in the menu bar, can start at login, and follows your light or dark mode.

CPM stores your history on your Mac. It has no account, sync, or analytics.

### Search your clipboard history

Open the panel and start typing. CPM searches the open tab, matching the copied text and any title you gave an item.

<img src="assets/screenshots/cpm-search-clipboard.png" alt="Searching the macOS clipboard history in CPM for the word tauri, with three matching cards">

### Keep snippets and links in collections

Press <kbd>⌘</kbd><kbd>S</kbd> on a card, or drag it onto a collection tab. Each collection has its own name and color.

<img src="assets/screenshots/cpm-save-to-collection.png" alt="Saving a copied link to a collection in CPM from the card menu">

## Install CPM

You need macOS 12 Monterey or later. The download runs on both Apple silicon and Intel Macs.

1. Download the `.dmg` from the [latest release](https://github.com/thisnugroho/cpm/releases/latest).
2. Open it and drag CPM to Applications.
3. Open CPM. macOS blocks it the first time, because the app isn't signed with an Apple Developer ID yet. Close the warning.
4. Go to System Settings > Privacy & Security, scroll down, and click **Open Anyway** next to CPM.
5. Copy something, then press <kbd>⇧</kbd><kbd>⌘</kbd><kbd>V</kbd>.

The first time you paste from CPM, macOS asks for the Accessibility permission. CPM needs it to press <kbd>⌘</kbd><kbd>V</kbd> for you. If you say no, CPM still copies the item and you paste it yourself.

### Update

Choose **Check for Updates…** from the menu bar icon or in Settings. CPM downloads the new version, restarts, and shows what changed. Until the app has a Developer ID, macOS may ask for the Accessibility permission again after an update.

<img src="assets/screenshots/cpm-settings.png" alt="CPM settings in dark mode: start at login, the shortcut that opens the panel, and Check for Updates">

### Uninstall

Turn off **Start at login** in Settings, quit CPM from the menu bar, and move it to the Trash. To delete your history too, remove this folder:

```text
~/Library/Application Support/app.cpm.clipboard
```

## Keyboard shortcuts

| Keys | Action |
|---|---|
| <kbd>⇧</kbd><kbd>⌘</kbd><kbd>V</kbd> | Open or close the panel (you can change this in Settings) |
| <kbd>←</kbd> <kbd>→</kbd> | Move between cards |
| <kbd>⏎</kbd> | Paste the selected card |
| <kbd>⌥</kbd><kbd>⏎</kbd> | Copy it without pasting |
| <kbd>⌘</kbd><kbd>1</kbd> to <kbd>⌘</kbd><kbd>9</kbd> | Paste one of the first nine cards |
| Any letter | Search |
| <kbd>Space</kbd> | Preview the selected image |
| <kbd>⌘</kbd><kbd>S</kbd> | Save to a collection |
| <kbd>⌘</kbd><kbd>K</kbd> | Show all actions for the card |
| <kbd>⌘</kbd><kbd>⌫</kbd> | Delete the card |
| <kbd>Tab</kbd> / <kbd>⇧</kbd><kbd>Tab</kbd> | Next or previous collection |
| <kbd>⌘</kbd><kbd>,</kbd> | Open Settings |
| <kbd>Esc</kbd> | Clear the search, then close the panel |

## Privacy and security

A clipboard manager sees everything you copy, so here is what CPM does with it.

**Your history is not encrypted by CPM.** It is a SQLite database and a folder of images in `~/Library/Application Support/app.cpm.clipboard`. Other software running under your macOS account may be able to read it. FileVault protects it while your Mac is off.

**Passwords can end up in the history.** CPM skips items that an app marks as concealed, transient, or auto-generated using the [nspasteboard.org](https://nspasteboard.org) types, which password managers can set. A password copied from an app that doesn't mark it is saved like any other text. Delete it with <kbd>⌘</kbd><kbd>⌫</kbd>, or choose **Pause Recording** from the menu bar before you copy something sensitive.

**CPM goes online only when you ask.** Check for Updates contacts GitHub, and installing an update downloads it from there. CPM never checks in the background and never sends your clipboard. It refuses any update that isn't signed with the project's key.

**Accessibility is used for one thing.** CPM sends a single <kbd>⌘</kbd><kbd>V</kbd> after you pick an item. The code is in [`paste.rs`](src-tauri/src/paste.rs).

### Report a vulnerability

Please don't open a public issue. [Report it privately on GitHub](https://github.com/thisnugroho/cpm/security/advisories/new) with the CPM version, your macOS version, and the steps to reproduce it. Leave real clipboard contents out of the report.

## Contributing

Bug reports, ideas, and pull requests are welcome. For a bug, [open an issue](https://github.com/thisnugroho/cpm/issues) with your macOS version, your CPM version (shown in Settings), and what you did before it went wrong. For a new feature, open an issue before you write code so we can agree on the approach.

### Build from source

You need a Mac with the Xcode Command Line Tools, Node.js 22, [pnpm](https://pnpm.io/installation), and [Rust](https://rustup.rs) 1.85 or later.

```bash
git clone https://github.com/thisnugroho/cpm.git
cd cpm
pnpm install
pnpm tauri dev
```

`pnpm tauri build` makes an app and a `.dmg` for your Mac's processor.

### Where things are

CPM is built with [Tauri 2](https://v2.tauri.app), Rust, React, and TypeScript.

| Path | What's there |
|---|---|
| `src-tauri/src/` | Clipboard watching, storage, shortcuts, pasting, and updates |
| `src/` | The panel. It only displays data and calls Rust through `src/lib/ipc.ts` |
| `src/lib/strings.ts` | Text shown in the panel |
| `DESIGN.md` | Colors, spacing, and component rules (in Indonesian) |

### Send a pull request

1. Create a branch and keep the change to one topic.
2. Add or update tests for behavior you change.
3. Run the same checks as CI:

   ```bash
   pnpm lint && pnpm typecheck && pnpm test && pnpm build
   cd src-tauri
   cargo fmt --all --check
   cargo clippy --all-targets -- -D warnings
   cargo test
   ```

4. Write commit messages as [Conventional Commits](https://www.conventionalcommits.org), such as `fix: keep the selected card after a search`.
5. For a visual change, add light and dark screenshots to the pull request.

Two rules protect people's data: never write clipboard contents to a log, and don't add network requests without discussing them in an issue first.

By contributing, you agree that your work is released under the project's [GPL 3.0 license](LICENSE).

## Release notes

See [CHANGELOG.md](CHANGELOG.md) for what changed in each version.

## License

Copyright © 2026 Dede Nugroho

CPM is free software under the [GNU General Public License, version 3](LICENSE). You can use, study, change, and share it. If you distribute CPM or a modified version, you must make its source code available under the same license. CPM comes with no warranty.
