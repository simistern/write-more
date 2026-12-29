<p align="center">
  <img src="build/icon.png" alt="Write More icon" width="96" />
</p>

<h1 align="center">Write More</h1>

<p align="center">
  Obsidian-style macOS desktop Markdown writing app for daily 10-minute writing samples, with live citation discovery (Firecrawl + OpenRouter) and writing structure hints.
</p>

![Write More workspace](docs/screenshots/workspace.png)

## Features

- **Obsidian dark workspace**: 3-pane layout with collapsible left (Documents + Links) and right (`Cmd+\` Citations + Structure & Tips) sidebars, plus an Edit/Preview toggle.
- **Plain `.md` vault with auto-save**: Saves every few seconds to local Markdown files in your chosen vault folder.
- **Live citations (top right, max 3 visible)**: Uses Firecrawl `/v2/search` + OpenRouter to pull up exact papers you mention (**Mentioned**), recent research (**Current**), and foundational classics (**Lindy**). Capped at 7 auto-suggestions per piece unless you ask for more, with one-click Insert, Pin to Links, Regenerate, and Dismiss.
- **Structure & writing tips (bottom right, max 3 visible)**: Auto-triggers once around 260 words (halfway through a 10-minute piece) or on manual refresh.

## Install on macOS

**Option 1 — Download the `.dmg` (easiest):**
1. Download `Write.More-0.1.0-arm64.dmg` (Apple Silicon) or `Write.More-0.1.0.dmg` (Intel) from the [Releases](https://github.com/simistern/write-more/releases) page.
2. Open the `.dmg` and drag **Write More** into **Applications**.
3. First launch (unsigned local build): right-click **Write More** in Applications → **Open** (or run `xattr -cr "/Applications/Write More.app"`).
4. Open **Settings** (`Cmd+,`) to paste your OpenRouter and Firecrawl API keys.

**Option 2 — Build & install straight to `/Applications` locally:**
```bash
git clone https://github.com/simistern/write-more.git && cd write-more
npm install
npm run install:mac
```

## Development
- `npm run dev:electron` — run Electron desktop app in dev mode
- `npm run dev` — run in browser (`http://localhost:5173`)
- `npm run pack:mac` — build `.dmg` and `.zip` in `release/`
- `npm test` — run vault unit tests

## Shortcuts
- `Cmd + N` — new note
- `Cmd + S` — save immediately (also auto-saves every few seconds)
- `Cmd + \` — toggle right sidebar (Citations + Structure & Tips)
- `Cmd + Shift + L` — toggle left sidebar (Documents + Links)
- `Cmd + E` — toggle Reading / Edit view
- `Cmd + ,` — Settings
