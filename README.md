# Write More

Obsidian-style macOS desktop Markdown writing app for daily 10-minute writing samples, with live citation discovery (Firecrawl + OpenRouter) and writing structure hints.

## Install on macOS

**Option 1 — Download the `.dmg` (easiest):**
1. Download `Write More-0.1.0-arm64.dmg` (Apple Silicon) or `Write More-0.1.0.dmg` (Intel) from the [Releases](https://github.com/simistern/write-more/releases) page.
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
