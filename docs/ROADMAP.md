# Roadmap

## Phase 1 — Foundation (current)

- [x] Monorepo + UXP TypeScript scaffold (`plugins/premiere-toolkit`)
- [x] FX console: fuzzy search over `VideoFilterFactory.getMatchNames()`, apply to selected clip(s)
- [x] Favorites + aliases (`fx-config.json` in UXP plugin data folder; see `fx-config.example.json`)
- [x] Audio + video effects in one console (audio ids use `audio:Display Name` prefix)
- [x] **Polish:** localized video display names, stack insert index, multi-effect presets — [POLISH.md](./POLISH.md)

## Phase 2 — Macro binder

- [x] UXP **command** entrypoints — Focus FX Console + Apply Favorite 1–9 ([SHORTCUTS.md](./SHORTCUTS.md))
- [x] Document Premiere keyboard shortcut assignment for commands
- [ ] Optional: `services/macro-bridge` (localhost WebSocket) for global hotkeys outside panel focus

## Phase 3 — Transcript agent

**In-plugin (UXP)**

- Export transcript JSON for active / selected clips (`Transcript.exportToJSON`)
- Ripples / inserts via sequence editor APIs (grow as we prototype; see Adobe `sequenceEditor.ts` sample)

**Sidecar (`services/transcript-agent`)**

- Accept: transcript + user intent (“remove filler”, “tighten this section”, “build selects from mentions of X”)
- Return: edit decision list (time ranges, operation type)
- Plugin executes decisions inside `project.executeTransaction`

### Local AI vs cloud (for your planning)

| Approach | Storage | RAM (typical) | Notes |
| :--- | :--- | :--- | :--- |
| **Cloud API** (OpenAI, Anthropic, etc.) | None locally | Minimal | Needs network; best for agentic planning |
| **whisper.cpp** (transcription only) | ~75 MB (tiny) – **3 GB** (large-v3) | +2–8 GB while running | Premiere already transcribes; useful for custom languages/offline |
| **Ollama** (local LLM, e.g. 7B–8B) | **4–5 GB** model file | **8–16 GB** | Good for private edit planning; slower than cloud |
| **Ollama** (70B class) | **40+ GB** | **48+ GB** | Usually impractical on a single editing workstation |

**Recommendation:** use Premiere/Adobe transcription inside UXP; use a **cloud or Ollama sidecar** for language reasoning until we know your machine specs and privacy constraints.

## Phase 4 — Polish

- Packaged `.ccx` install
- Adobe Marketplace (optional)
- Integration tests against pinned Premiere + `@adobe/premierepro` versions

## Feedback to Adobe

Track missing APIs on [UXP for Premiere Pro forum](https://forums.creativeclouddeveloper.com/c/uxp-for-premiere-pro/105) — especially global shortcuts and any gap vs your current ExtendScript habits.