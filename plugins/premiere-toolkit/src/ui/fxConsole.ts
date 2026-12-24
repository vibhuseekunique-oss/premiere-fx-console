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

const MAX_OTHERS_PER_KIND = 40;

const KIND_LABELS = {
  video: "Video effect",
  audio: "Audio effect",
  preset: "Effect stack preset",
} as const;

const INIT_ATTR = "data-fx-console-initialized";

export function resetFxConsoleMount(): void {
  const input = document.getElementById("fx-search") as HTMLInputElement | null;
  input?.removeAttribute(INIT_ATTR);
}

export function mountFxConsole(root: Document): void {
  const searchInput = root.getElementById("fx-search") as HTMLInputElement | null;
  const resultsEl = root.getElementById("fx-results") as HTMLUListElement | null;
  const statusEl = root.getElementById("status-text") as HTMLSpanElement | null;
  const aliasBar = root.getElementById("alias-bar");
  const aliasLabel = root.getElementById("alias-label");
  const aliasInput = root.getElementById("alias-input") as HTMLInputElement | null;
  const aliasSave = root.getElementById("alias-save");
  const aliasCancel = root.getElementById("alias-cancel");

  if (!searchInput || !resultsEl || !statusEl) {
    throw new Error("FX Console markup missing (#fx-search, #fx-results, #status-text).");
  }
  if (!aliasBar || !aliasLabel || !aliasInput || !aliasSave || !aliasCancel) {
    throw new Error("FX Console markup missing (#alias-bar and its fields).");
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

    const kindName = isPresetRow(row) ? "preset" : row.kind;
    const badge = root.createElement("div");
    badge.className = `kind-badge kind-${kindName}`;
    badge.title = KIND_LABELS[kindName];
    const icon = root.createElement("img");
    icon.className = "kind-icon";
    icon.src = `./icons/kind-${kindName}.svg`;
    icon.width = 14;
    icon.height = 14;
    icon.alt = KIND_LABELS[kindName];
    badge.appendChild(icon);

    const title = root.createElement("div");
    title.className = "fx-row-title";
    title.textContent = row.title;

    li.appendChild(badge);
    li.appendChild(title);

    if (isPresetRow(row)) {
      if (row.subtitle) {
        const detail = root.createElement("div");
        detail.className = "fx-row-detail";
        detail.textContent = row.subtitle;
        li.appendChild(detail);
      }
    } else {
      title.title = "Right-click to add a nickname";
      li.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        openAliasBar(row);
      });

      // Not a <button>: UXP draws its own grey pill behind native buttons.
      const pin = root.createElement("div");
      pin.className = row.isFavorite ? "pin pinned" : "pin";
      pin.title = row.isFavorite ? "Unpin favorite" : "Pin favorite";
      pin.setAttribute("role", "button");
      pin.setAttribute("aria-label", pin.title);
      pin.textContent = row.isFavorite ? "★" : "☆";
      pin.addEventListener("click", (e) => {
        e.stopPropagation();
        void toggleFavoriteRow(row.effectId);
      });
      li.appendChild(pin);
    }

    li.addEventListener("mousedown", (e) => {
      if ((e.target as HTMLElement).closest(".pin")) return;
      e.preventDefault();
      // Right-click (or Control-click on macOS) must never apply the effect.
      if (e.button === 2 || e.ctrlKey) {
        if (!isPresetRow(row)) openAliasBar(row);
        return;
      }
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

    let previousKind: EffectRow["kind"] | null = null;
    for (const row of sections.others) {
      if (row.kind !== previousKind) {
        appendSectionHeader(
          row.kind === "audio" ? "Audio effects" : "Video effects",
          selectableIdx > 0 ? "fx-section-divider" : undefined
        );
        previousKind = row.kind;
      }
      appendRow(row, selectableIdx);
      selectableIdx += 1;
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

  /** Re-render after a keyboard move, scrolling only as far as the active row needs. */
  const renderKeepingActiveVisible = () => {
    const previousScrollTop = resultsEl.scrollTop;
    render();
    resultsEl.scrollTop = activeIndex === 0 ? 0 : previousScrollTop;
    if (activeIndex === 0) return;

    const activeEl = resultsEl.querySelector(".fx-row.active");
    if (!activeEl) return;
    const list = resultsEl.getBoundingClientRect();
    const active = activeEl.getBoundingClientRect();
    if (active.top < list.top) {
      resultsEl.scrollTop -= list.top - active.top;
    } else if (active.bottom > list.bottom) {
      resultsEl.scrollTop += active.bottom - list.bottom;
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
        MAX_OTHERS_PER_KIND,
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

  /** In-panel form, because UXP's prompt() needs a manifest flag and is unreliable in Premiere. */
  let aliasTargetId: string | null = null;

  const openAliasBar = (row: EffectRow) => {
    // Right-click can arrive as both mousedown and contextmenu; keep what was typed.
    if (aliasTargetId !== row.effectId) {
      aliasTargetId = row.effectId;
      aliasInput.value = "";
      aliasLabel.textContent = row.aliases.length
        ? `Nickname for ${row.title} (now: ${row.aliases.join(", ")})`
        : `Nickname for ${row.title}`;
      aliasBar.classList.add("open");
    }
    aliasInput.focus();
  };

  const closeAliasBar = () => {
    aliasTargetId = null;
    aliasBar.classList.remove("open");
    searchInput.focus();
  };

  const saveAlias = async () => {
    const effectId = aliasTargetId;
    const alias = aliasInput.value.trim();
    closeAliasBar();
    if (!effectId || !alias) return;
    config = addAlias(config, effectId, alias);
    await persistConfig();
    refreshRows();
    searchInput.value = alias;
    activeIndex = 0;
    applyFilter();
  };

  aliasInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void saveAlias();
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeAliasBar();
    }
  });
  aliasSave.addEventListener("click", () => void saveAlias());
  aliasCancel.addEventListener("click", closeAliasBar);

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
      renderKeepingActiveVisible();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      activeIndex = Math.max(activeIndex - 1, 0);
      renderKeepingActiveVisible();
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