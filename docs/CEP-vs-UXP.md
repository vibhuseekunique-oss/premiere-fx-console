# CEP vs UXP for this project

**Decision: build on UXP first.** Use CEP + ExtendScript only if we hit a documented API gap that blocks a specific workflow—and treat that as a separate legacy shim, not the main codebase.

## Why UXP (Premiere 25.6+, late 2025)

Adobe states that [UXP has graduated from beta in Premiere 25.6](https://blog.developer.adobe.com/en/publish/2025/12/uxp-arrives-in-premiere-a-new-era-for-plugin-development). The [PProPanel CEP readme](https://github.com/Adobe-CEP/Samples/blob/master/PProPanel/ReadMe.md) (Nov 2025) says **new development should start in UXP**; CEP remains supported for roughly a year, then will be removed.

| Concern | CEP | UXP |
| :--- | :--- | :--- |
| Runtime | Chromium per panel + ExtendScript | Shared modern JS (V8), direct host APIs |
| Effects on clips | ExtendScript / `evalScript` bridge | `VideoFilterFactory` / `AudioFilterFactory` + **transactions** (multi-effect undo as one step) |
| Transcripts | Limited / indirect | `premierepro.Transcript` — import/export JSON, transcribe clips (see Adobe `premiere-api` sample) |
| UI | Full browser | Spectrum UXP / HTML subset (not a full browser) |
| Future | Deprecated path | Marketplace, hybrid C++ plugins |

There is **no CEP/UXP hybrid** in one plugin ([Adobe forums](https://forums.creativeclouddeveloper.com/t/uxp-vs-cep/9643)).

## Gaps that affect our ideas

1. **Manifest keyboard shortcuts** — UXP supports `shortcut` on entrypoints, but [Adobe’s manifest docs](https://developer.adobe.com/premiere-pro/uxp/plugins/concepts/manifest/) note shortcuts are **not available in Premiere yet**. Macro binding will likely combine:
   - UXP **command** entrypoints (menu-invokable),
   - Premiere’s **Keyboard Shortcuts** UI once commands register,
   - Panel-focused key handling (`keydown` when the FX console has focus),
   - Optional **macOS helper** (e.g. Hammerspoon/Karabiner → HTTP to a small local bridge) for global chords.

2. **API parity** — Some PProPanel ExtendScript recipes may not exist in UXP yet. Adobe asks for forum feedback to prioritize APIs. We keep a backlog of “CEP-only?” items before investing in ExtendScript.

3. **Transcript *AI* editing** — UXP covers transcript **data** (read/write, Adobe transcribe). Natural-language *planning* and heavy reasoning belong in a **sidecar** (cloud API or local LLM), not inside the panel sandbox.

## When we’d reconsider CEP

- A must-have workflow is still **only** in ExtendScript and not on the UXP DOM.
- We need a **temporary** CEP panel solely as a bridge during migration (high maintenance; avoid unless blocked).

Reference migration mindset: Adobe’s [CEP → UXP guide](https://developer.adobe.com/uxp/migration-center/uxp-for-cep-devs/technical-migration-guide/) describes **reconstruction**, not a line-for-line port.