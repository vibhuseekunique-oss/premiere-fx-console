# FX Console shortcuts

Premiere cannot run UXP panel JavaScript when the panel is unfocused. Shortcuts work through **UXP commands** — they run without opening the FX Console UI.

## Commands (no panel focus)

Available under **Window → UXP Plugins → Premiere Toolkit**:

| Command | What it does |
| :--- | :--- |
| **Focus FX Console** | Opens/shows the toolkit panel and focuses the search box |
| **Apply Favorite 1–9** | Applies the 1st–9th pinned favorite to the current timeline selection |

Favorite order is the order you pinned effects in the panel (first pin = Favorite 1).

Feedback appears in Premiere’s **Events** panel when a slot is empty or nothing is selected.

## Assign keyboard shortcuts in Premiere

1. **Premiere Pro → Premiere Pro → Keyboard Shortcuts** (macOS) or **Edit → Keyboard Shortcuts** (Windows).
2. Search for **Premiere Toolkit** or **Focus FX Console** / **Apply Favorite**.
3. Bind keys (e.g. **Apply Favorite 1** → `Ctrl+1` / `Cmd+1`).

> **Note:** Manifest shortcuts (e.g. **⌘⇧K** on Focus FX Console) may be ignored in some Premiere builds. If **⌘⇧K** does nothing, assign **Focus FX Console** manually in Keyboard Shortcuts.

## Manifest shortcut (when supported)

`Focus FX Console` declares:

- macOS: **⌘⇧K**
- Windows: **Ctrl+Shift+K**

Reload the plugin after manifest changes.

## Limitations

- **Global** shortcuts (while another app is focused) are not supported inside UXP. Use a macOS tool (Karabiner-Elements, Hammerspoon) only if you need system-wide hotkeys.
- **Apply Favorite** commands need valid **video or audio** clips selected, same as the panel.
- Only the **first nine** favorites get command slots; reorder by unpinning and re-pinning in your preferred order.