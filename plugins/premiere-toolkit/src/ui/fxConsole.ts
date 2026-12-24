import {
  addAlias,
  createDefaultConfig,
  isFavorite,
  loadFxConfig,
  saveFxConfig,
  toggleFavorite,
  type FxConfig,
} from "../config/fxConfig";
import {
  applyEffectById,
  applyEffectStackByIds,
  buildValidEffectIdSet,
  loadEffectCatalog,
  type EffectCatalog,
} from "../premiere/effects";
import { getActiveProject, getActiveSequence } from "../premiere/host";
import {
  buildEffectRows,
  buildPresetRows,
  flattenSections,
  isPresetRow,
  partitionFxResults,
  type ConsoleRow,
  type EffectRow,
  type FxConsoleSections,
} from "./searchIndex";
import { setFxConsolePanelApi } from "./panelApi";

const MAX_OTHERS = 40;

const INIT_ATTR = "data-fx-console-initialized";

export function resetFxConsoleMount(): void {
  const input = document.getElementById("fx-search") as HTMLInputElement | null;
  input?.removeAttribute(INIT_ATTR);
}

export function mountFxConsole(root: Document): void {
  const searchInput = root.getElementById("fx-search") as HTMLInputElement | null;
  const resultsEl = root.getElementById("fx-results") as HTMLUListElement | null;
  const statusEl = root.getElementById("status-text") as HTMLSpanElement | null;

  if (!searchInput || !resultsEl || !statusEl) {
    throw new Error("FX Console markup missing (#fx-search, #fx-results, #status-text).");
  }

  if (searchInput.getAttribute(INIT_ATTR) === "1") {
    return;
  }
  searchInput.setAttribute(INIT_ATTR, "1");

  const clearResultsList = () => {
    resultsEl.innerHTML = "";
  };

  let config: FxConfig = createDefaultConfig();
  let catalog: EffectCatalog = {
    videoMatchNames: [],
    videoDisplayByMatchName: {},
    audioDisplayNames: [],
  };
  let rows: EffectRow[] = [];
  let sections: FxConsoleSections = { favorites: [], presets: [], others: [] };
  let selectable: ConsoleRow[] = [];
  let activeIndex = 0;

  const setStatus = (text: string) => {
    statusEl.textContent = text;
  };

  setFxConsolePanelApi({
    focusSearch: () => {
      searchInput.focus();
      searchInput.select();
    },
  });

  const persistConfig = async () => {
    await saveFxConfig(config);
  };

  const appendRow = (row: ConsoleRow, indexInSelectable: number) => {
    const li = root.createElement("li");
    li.className = "fx-row";
    if (indexInSelectable === activeIndex) li.classList.add("active");
    if (isPresetRow(row)) {
      li.dataset.presetId = row.presetId;
    } else {
      li.dataset.effectId = row.effectId;
    }

    const kind = root.createElement("span");
    if (isPresetRow(row)) {
      kind.className = "kind-badge kind-preset";
      kind.title = "Effect stack preset";
      kind.textContent = "♯";
    } else {
      kind.className = `kind-badge kind-${row.kind}`;
      kind.title = row.kind === "audio" ? "Audio effect" : "Video effect";
      kind.textContent = row.kind === "audio" ? "A" : "V";
    }

    const pin = root.createElement("button");
    pin.type = "button";
    if (isPresetRow(row)) {
      pin.className = "pin pin-disabled";
      pin.disabled = true;
      pin.title = "Presets are edited in fx-config.json";
      pin.textContent = "·";
    } else {
      pin.className = row.isFavorite ? "pin pinned" : "pin";
      pin.title = row.isFavorite ? "Unpin favorite" : "Pin favorite";
      pin.textContent = row.isFavorite ? "★" : "☆";
      pin.addEventListener("click", (e) => {
        e.stopPropagation();
        void toggleFavoriteRow(row.effectId);
      });
    }

    const body = root.createElement("div");
    body.className = "fx-row-body";

    const title = root.createElement("p");
    title.className = "fx-row-title";
    title.textContent = row.title;

    body.appendChild(title);
    if (row.subtitle) {
      const sub = root.createElement("p");
      sub.className = "fx-row-sub";
      sub.textContent = row.subtitle;
      body.appendChild(sub);
    }

    const aliasBtn = root.createElement("button");
    aliasBtn.type = "button";
    aliasBtn.className = "alias-btn";
    if (isPresetRow(row)) {
      aliasBtn.disabled = true;
      aliasBtn.title = "";
      aliasBtn.textContent = "";
      aliasBtn.style.visibility = "hidden";
    } else {
      aliasBtn.title = "Add nickname (alias)";
      aliasBtn.textContent = "+";
      aliasBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        void promptAlias(row.effectId);
      });
    }

    li.appendChild(kind);
    li.appendChild(pin);
    li.appendChild(body);
    if (!isPresetRow(row)) li.appendChild(aliasBtn);

    li.addEventListener("mousedown", (e) => {
      if ((e.target as HTMLElement).closest("button")) return;
      e.preventDefault();
      if (isPresetRow(row)) void applyPreset(row.effectIds);
      else void applyEffect(row.effectId);
    });

    resultsEl.appendChild(li);
  };

  const appendSectionHeader = (label: string, extraClass?: string) => {
    const li = root.createElement("li");
    li.className = `fx-section-label${extraClass ? ` ${extraClass}` : ""}`;
    li.textContent = label;
    li.setAttribute("aria-hidden", "true");
    resultsEl.appendChild(li);
  };

  const render = () => {
    clearResultsList();
    let selectableIdx = 0;

    if (sections.favorites.length > 0) {
      appendSectionHeader("Favorites");
      for (const row of sections.favorites) {
        appendRow(row, selectableIdx);
        selectableIdx += 1;
      }
    }

    if (sections.presets.length > 0) {
      appendSectionHeader(
        "Presets",
        sections.favorites.length > 0 ? "fx-section-divider" : undefined
      );
      for (const row of sections.presets) {
        appendRow(row, selectableIdx);
        selectableIdx += 1;
      }
    }

    if (sections.others.length > 0) {
      const othersLabel =
        sections.favorites.length > 0 || sections.presets.length > 0
          ? searchInput.value.trim()
            ? "More results"
            : "All effects"
          : searchInput.value.trim()
            ? "Search results"
            : "All effects";
      appendSectionHeader(
        othersLabel,
        sections.favorites.length > 0 || sections.presets.length > 0 ? "fx-section-divider" : undefined
      );
      for (const row of sections.others) {
        appendRow(row, selectableIdx);
        selectableIdx += 1;
      }
    }

    const q = searchInput.value.trim();
    if (
      sections.favorites.length === 0 &&
      sections.presets.length === 0 &&
      sections.others.length === 0
    ) {
      setStatus(q ? "No matches." : "No effects loaded.");
    } else if (!q && sections.favorites.length > 0) {
      setStatus(
        `${sections.favorites.length} favorite(s) · ${sections.others.length} other effect(s) shown`
      );
    } else {
      setStatus(
        `${sections.favorites.length + sections.presets.length + sections.others.length} match(es)`
      );
    }
  };

  let filterFrame = 0;
  const applyFilter = () => {
    if (filterFrame) return;
    filterFrame = requestAnimationFrame(() => {
      filterFrame = 0;
      const presetRows = buildPresetRows(config.presets, searchInput.value);
      sections = partitionFxResults(
        rows,
        searchInput.value,
        MAX_OTHERS,
        config.favorites,
        presetRows
      );
      selectable = flattenSections(sections);
      activeIndex = Math.min(activeIndex, Math.max(0, selectable.length - 1));
      render();
    });
  };

  const refreshRows = () => {
    rows = buildEffectRows(catalog, config);
  };

  const applyEffect = async (effectId: string) => {
    const project = await getActiveProject();
    if (!project) {
      setStatus("No active project.");
      return;
    }
    const sequence = await getActiveSequence(project);
    if (!sequence) {
      setStatus("No active sequence.");
      return;
    }
    setStatus(`Applying…`);
    const result = await applyEffectById(project, sequence, effectId, config.apply);
    setStatus(result.message);
  };

  const applyPreset = async (effectIds: string[]) => {
    const project = await getActiveProject();
    if (!project) {
      setStatus("No active project.");
      return;
    }
    const sequence = await getActiveSequence(project);
    if (!sequence) {
      setStatus("No active sequence.");
      return;
    }
    setStatus("Applying preset…");
    const result = await applyEffectStackByIds(project, sequence, effectIds, config.apply);
    setStatus(result.message);
  };

  const toggleFavoriteRow = async (effectId: string) => {
    config = toggleFavorite(config, effectId);
    await persistConfig();
    refreshRows();
    applyFilter();
    setStatus(isFavorite(config, effectId) ? "Pinned." : "Unpinned.");
  };

  const promptAlias = async (effectId: string) => {
    const alias = prompt("Short nickname (alias) for this effect:", "");
    if (alias == null || !alias.trim()) return;
    const label = prompt("Optional friendly label (leave blank to use effect name):", "") ?? undefined;
    config = addAlias(config, effectId, alias, label || undefined);
    await persistConfig();
    refreshRows();
    searchInput.value = alias.trim();
    applyFilter();
    setStatus(`Alias "${alias.trim().toLowerCase()}" → ${effectId}`);
  };

  const applyActive = () => {
    const row = selectable[activeIndex];
    if (!row) return;
    if (isPresetRow(row)) void applyPreset(row.effectIds);
    else void applyEffect(row.effectId);
  };

  searchInput.addEventListener("input", () => {
    activeIndex = 0;
    applyFilter();
  });

  searchInput.addEventListener("keydown", (e) => {
    const meta = e.metaKey || e.ctrlKey;
    if (meta && e.shiftKey && e.key.toLowerCase() === "f") {
      e.preventDefault();
      const row = selectable[activeIndex];
      if (row && !isPresetRow(row)) void toggleFavoriteRow(row.effectId);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      activeIndex = Math.min(activeIndex + 1, Math.max(0, selectable.length - 1));
      render();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      activeIndex = Math.max(activeIndex - 1, 0);
      render();
    } else if (e.key === "Enter") {
      e.preventDefault();
      applyActive();
    }
  });

  void (async () => {
    try {
      catalog = await loadEffectCatalog();
      const valid = buildValidEffectIdSet(catalog);
      const loaded = await loadFxConfig(valid);
      config = loaded.config;
      if (loaded.warnings.length) {
        setStatus(loaded.warnings[0]);
        await saveFxConfig(config);
      }
      refreshRows();
      applyFilter();
      const total = catalog.videoMatchNames.length + catalog.audioDisplayNames.length;
      if (total === 0) {
        setStatus("No effects returned. Open a project with a sequence and reload the panel.");
      } else if (!loaded.warnings.length) {
        setStatus(
          config.favorites.length
            ? `${total} effects (${catalog.audioDisplayNames.length} audio) · ${config.favorites.length} favorites`
            : `Loaded ${total} effects (${catalog.videoMatchNames.length} video, ${catalog.audioDisplayNames.length} audio).`
        );
      }
      searchInput.focus();
    } catch (err) {
      console.error("[Premiere Toolkit] load effects:", err);
      setStatus(`Could not load effects: ${String(err)}`);
    }
  })();
}