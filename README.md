# Write More

Obsidian-style desktop Markdown writing app for daily 10-minute writing samples, with live citation discovery (Firecrawl + OpenRouter) and writing structure hints.

## Run locally (macOS / Linux / Windows)

```bash
npm install
cp .env.example .env   # add OPENROUTER_API_KEY and FIRECRAWL_API_KEY (or set them in Settings)
npm run dev:electron   # Electron desktop app in dev mode
```

Other commands:
- `npm run dev` — run in browser (`http://localhost:5173`)
- `npm run start` — build and launch Electron desktop app
- `npm run pack:mac` — package a macOS `.dmg` / `.zip`
- `npm test` — run vault unit tests

## Shortcuts
- `Cmd/Ctrl + S` — save immediately (also auto-saves every few seconds)
- `Cmd/Ctrl + \` — toggle right sidebar
- `Cmd/Ctrl + N` — new note
