# Developer setup

## 1. Premiere Pro

Install **25.6 or newer** (stable channel with UXP GA).

Enable developer mode:

**Premiere Pro → Settings → Plugins → Enable developer mode** → restart Premiere.

## 2. UXP Developer Tool (UDT)

Install from Creative Cloud Desktop (**UXP Developer Tools** 2.2.1+).

## 3. This repository

```bash
cd "/Users/vibhu/Developer/Editing-tools/Premiere Pro"
npm install
npm run dev    # watch build — keep running while you edit TS
```

Load plugin path (important: **`dist`**, not `public`):

```text
plugins/premiere-toolkit/dist/manifest.json
```

In UDT: **Add Plugin** → select that file → **Load & Watch**.

## 4. Debugging

- UDT: **Debug** attaches Chromium DevTools to the panel.
- `console.log` from the plugin appears in the UDT debug console.
- Typecheck: `npm run typecheck` from the repo root.

## FX Console config

Favorites and aliases are stored in **`fx-config.json`** inside the plugin’s UXP data folder (created on first pin or alias). The panel writes this file automatically; see [`fx-config.example.json`](../plugins/premiere-toolkit/fx-config.example.json) for the schema.

## 5. Type definitions

Runtime module: `require("premierepro")` inside Premiere only.  
Types: `@adobe/premierepro` (devDependency; align version with your Premiere build — see [Adobe samples compatibility table](https://github.com/AdobeDocs/uxp-premiere-pro-samples#version-compatibility)).