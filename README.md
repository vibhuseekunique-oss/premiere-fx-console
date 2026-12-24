# Premiere Pro editing toolkit

Personal UXP plugins and services that speed up motion-graphics and dialogue-heavy cuts in Adobe Premiere Pro (25.6+).

## What we're building

| Initiative | Goal |
| :--- | :--- |
| **FX console** | Raycast-style search → apply video/audio effects to the current timeline selection (single undo group). |
| **Macro binder** | Map key chords to plugin commands and editing actions (within UXP / Premiere limits). |
| **Transcript agent** | Read Premiere transcripts, plan edits in natural language, apply ripple cuts and inserts via the DOM API. |

Platform decision and API notes: [docs/CEP-vs-UXP.md](./docs/CEP-vs-UXP.md).  
Roadmap and technical risks: [docs/ROADMAP.md](./docs/ROADMAP.md).

## Prerequisites

| Tool | Version |
| :--- | :--- |
| Premiere Pro | **25.6+** (UXP graduated from beta) |
| [UXP Developer Tool](https://creativecloud.adobe.com/apps/download/uxp-developer-tools) | 2.2+ |
| Node.js | 18+ LTS |

In Premiere: **Settings → Plugins → Enable developer mode**, then restart.

## Quick start

```bash
cd "/Users/vibhu/Developer/Editing-tools/Premiere Pro"
npm install
npm run build
```

1. Open **UXP Developer Tool** → **Add Plugin** → select  
   `plugins/premiere-toolkit/dist/manifest.json`
2. **Load** or **Load & Watch** (use `npm run dev` while editing TypeScript).
3. In Premiere: **Window → UXP Plugins → Premiere Toolkit**.

## FX Console — favorites and aliases

| Action | How |
| :--- | :--- |
| Search | Type effect name, friendly label, or alias |
| Apply | Enter or click a row (with clip(s) selected on the timeline) |
| Pin favorite | Click ☆ or **⌘⇧F** on the highlighted row |
| Add alias | Right-click an effect, type a short nickname (e.g. `grade`, `lg`) and press Enter |
| Empty search | Shows pinned favorites first, then other effects |
| Audio / video | Unified search in separate **Video effects** / **Audio effects** sections — apply to selected audio or video clips |

Settings are saved automatically to the plugin **data folder** as `fx-config.json` (UXP `getDataFolder()` — persists across sessions).

Example structure: [`plugins/premiere-toolkit/fx-config.example.json`](plugins/premiere-toolkit/fx-config.example.json). Match names vary by Premiere install; pin and alias in the panel, or edit JSON after validating names from search.

**Keyboard shortcuts:** [docs/SHORTCUTS.md](docs/SHORTCUTS.md) — commands for **Focus FX Console** and **Apply Favorite 1–9** (no panel focus).  
**Polish:** [docs/POLISH.md](docs/POLISH.md) — display names, stack presets, insert position.

Official references: [Premiere UXP docs](https://developer.adobe.com/premiere-pro/uxp/) · [Adobe sample repo](https://github.com/AdobeDocs/uxp-premiere-pro-samples).

## Context7

The Context7 plugin is enabled in this workspace. If doc lookups fail in agent chat, sign in to the **context7** MCP server from the Cursor desktop IDE (OAuth), then retry `/context7-mcp`.

## Repo layout

```text
plugins/premiere-toolkit/   # Main UXP panel (TypeScript + Vite → dist/)
services/                   # Future Node sidecar for AI transcript editing
docs/                       # Architecture & roadmap
```