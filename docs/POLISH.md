# FX Console polish

Improvements that make the launcher feel like Premiere’s Effects panel, not a raw API dump.

## Display names (video)

The console loads **`VideoFilterFactory.getDisplayNames()`** alongside match names and shows the **localized effect name** in each row. The internal match name (e.g. `PR.ADBE Lumetri`) appears as the subtitle when it differs from the UI label.

Audio effects already use display names from Premiere.

## Effect stack position

New effects insert at **index 2** in the clip’s component chain by default (same as [Adobe’s UXP effects sample](https://github.com/AdobeDocs/uxp-premiere-pro-samples)). That places filters after the intrinsic Motion/Opacity stack.

Configure in `fx-config.json`:

```json
"apply": {
  "videoInsertIndex": 2,
  "audioInsertIndex": 2
}
```

Change these only if you know your chain layout differs (rare).

## Stack presets

**Presets** apply **several effects in one undo step**. They are defined in config (not `.prfpset` files — UXP can export those via `EffectPresets.createFile` but not apply them from disk yet).

```json
"presets": [
  {
    "id": "basic-grade",
    "label": "Basic grade stack",
    "description": "Optional subtitle in the list",
    "effectIds": ["PR.ADBE Lumetri", "PR.ADBE Sharpen"]
  }
]
```

- Shown under **Presets** when the search box is empty (or when the query matches the label).
- Badge **♯** — click or Enter to apply the full stack.
- Edit presets in `fx-config.json` in the plugin data folder (Settings UI later).

## Config version

- **v2** adds `apply` and `presets`.
- **v1** configs still load; saving from the panel upgrades to v2 with defaults.