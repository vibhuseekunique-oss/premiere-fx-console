import {
  addAlias,
  isFavorite,
  loadFxConfig,
  saveFxConfig,
  toggleFavorite,
  type FxConfig,
} from "../config/fxConfig";
import {
  applyEffectById,
  buildValidEffectIdSet,
  loadEffectCatalog,
  type EffectCatalog,
} from "../premiere/effects";
import { getActiveProject, getActiveSequence } from "../premiere/host";
import {
  buildEffectRows,
  flattenSections,
  partitionFxResults,
  type EffectRow,
  type FxConsoleSections,
} from "./searchIndex";

const MAX_OTHERS = 40;

export function mountFxConsole(root: Document): void {
  const searchInput = root.getElementById("fx-search") as HTMLInputElement;
  const resultsEl = root.getElementById("fx-results") as HTMLUListElement;
  const statusEl = root.getElementById("status-text") as HTMLSpanElement;

  let config: FxConfig = { version: 1, favorites: [], aliases: [] };
  let catalog: EffectCatalog = { videoMatchNames: [], audioDisplayNames: [] };
  let rows: EffectRow[] = [];
  let sections: FxConsoleSections = { favorites: [], others: [] };
  let selectable: EffectRow[] = [];
  let activeIndex = 0;

  const setStatus = (text: string) => {
    statusEl.textContent = text;
  };

  const persistConfig = async () => {
    await saveFxConfig(config);
  };

  const appendRow = (row: EffectRow, indexInSelectable: number) => {
    const li = root.createElement("li");
    li.className = "fx-row";
    if (indexInSelectable === activeIndex) li.classList.add("active");
    li.dataset.effectId = row.effectId;

    const kind = root.createElement("span");
    kind.className = `kind-badge kind-${row.kind}`;
    kind.title = row.kind === "audio" ? "Audio effect" : "Video effect";
    kind.textContent = row.kind === "audio" ? "A" : "V";

    const pin = root.createElement("button");
    pin.type = "button";
    pin.className = row.isFavorite ? "pin pinned" : "pin";
    pin.title = row.isFavorite ? "Unpin favorite" : "Pin favorite";
    pin.textContent = row.isFavorite ? "★" : "☆";
    pin.addEventListener("click", (e) => {
      e.stopPropagation();
      void toggleFavoriteRow(row.effectId);
    });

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
    aliasBtn.title = "Add nickname (alias)";
    aliasBtn.textContent = "+";
    aliasBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      void promptAlias(row.effectId);
    });

    li.appendChild(kind);
    li.appendChild(pin);
    li.appendChild(body);
    li.appendChild(aliasBtn);

    li.addEventListener("mousedown", (e) => {
      if ((e.target as HTMLElement).closest("button")) return;
      e.preventDefault();
      void applyEffect(row.effectId);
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
    resultsEl.replaceChildren();
    let selectableIdx = 0;

    if (sections.favorites.length > 0) {
      appendSectionHeader("Favorites");
      for (const row of sections.favorites) {
        appendRow(row, selectableIdx);
        selectableIdx += 1;
      }
    }

    if (sections.others.length > 0) {
      const othersLabel =
        sections.favorites.length > 0
          ? searchInput.value.trim()
            ? "Other matches"
            : "All effects"
          : searchInput.value.trim()
            ? "Matches"
            : "All effects";
      appendSectionHeader(othersLabel, sections.favorites.length > 0 ? "fx-section-divider" : undefined);
      for (const row of sections.others) {
        appendRow(row, selectableIdx);
        selectableIdx += 1;
      }
    }

    const q = searchInput.value.trim();
    if (sections.favorites.length === 0 && sections.others.length === 0) {
      setStatus(q ? "No matches." : "No effects loaded.");
    } else if (!q && sections.favorites.length > 0) {
      setStatus(
        `${sections.favorites.length} favorite(s) · ${sections.others.length} other effect(s) shown`
      );
    } else {
      setStatus(
        `${sections.favorites.length + sections.others.length} match(es)`
      );
    }
  };

  const applyFilter = () => {
    sections = partitionFxResults(rows, searchInput.value, MAX_OTHERS, config.favorites);
    selectable = flattenSections(sections);
    activeIndex = Math.min(activeIndex, Math.max(0, selectable.length - 1));
    render();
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
    const result = await applyEffectById(project, sequence, effectId);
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
    if (row) void applyEffect(row.effectId);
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
      if (row) void toggleFavoriteRow(row.effectId);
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
      if (!loaded.warnings.length) {
        const total = catalog.videoMatchNames.length + catalog.audioDisplayNames.length;
        setStatus(
          config.favorites.length
            ? `${total} effects (${catalog.audioDisplayNames.length} audio) · ${config.favorites.length} favorites`
            : `Loaded ${total} effects (${catalog.videoMatchNames.length} video, ${catalog.audioDisplayNames.length} audio).`
        );
      }
      searchInput.focus();
    } catch (err) {
      setStatus(`Could not load effects: ${String(err)}`);
    }
  })();
}