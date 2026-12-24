import {
  applyVideoEffectMatchName,
  listVideoEffectMatchNames,
} from "../premiere/effects";
import { getActiveProject, getActiveSequence } from "../premiere/host";

const MAX_VISIBLE = 40;

function normalizeQuery(q: string): string {
  return q.trim().toLowerCase();
}

function scoreEffect(name: string, query: string): number {
  const lower = name.toLowerCase();
  if (!query) return 0;
  if (lower === query) return 100;
  if (lower.startsWith(query)) return 80;
  if (lower.includes(query)) return 50;
  const tokens = query.split(/\s+/).filter(Boolean);
  if (tokens.every((t) => lower.includes(t))) return 40;
  return 0;
}

export function mountFxConsole(root: Document): void {
  const searchInput = root.getElementById("fx-search") as HTMLInputElement;
  const resultsEl = root.getElementById("fx-results") as HTMLUListElement;
  const statusEl = root.getElementById("status-text") as HTMLSpanElement;

  let allEffects: string[] = [];
  let filtered: string[] = [];
  let activeIndex = 0;

  const setStatus = (text: string) => {
    statusEl.textContent = text;
  };

  const render = () => {
    resultsEl.replaceChildren();
    const slice = filtered.slice(0, MAX_VISIBLE);
    slice.forEach((name, i) => {
      const li = root.createElement("li");
      li.textContent = name;
      li.dataset.matchName = name;
      if (i === activeIndex) li.classList.add("active");
      li.addEventListener("mousedown", (e) => {
        e.preventDefault();
        void applyEffect(name);
      });
      resultsEl.appendChild(li);
    });
    if (filtered.length > MAX_VISIBLE) {
      setStatus(`${filtered.length} matches — showing first ${MAX_VISIBLE}`);
    } else {
      setStatus(`${filtered.length} effect(s)`);
    }
  };

  const applyFilter = (query: string) => {
    const q = normalizeQuery(query);
    if (!q) {
      filtered = allEffects.slice(0, MAX_VISIBLE);
      activeIndex = 0;
      render();
      return;
    }
    filtered = allEffects
      .map((name) => ({ name, score: scoreEffect(name, q) }))
      .filter((row) => row.score > 0)
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
      .map((row) => row.name);
    activeIndex = 0;
    render();
  };

  const applyEffect = async (matchName: string) => {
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
    setStatus(`Applying ${matchName}…`);
    const result = await applyVideoEffectMatchName(project, sequence, matchName);
    setStatus(result.message);
  };

  const applyActive = () => {
    const name = filtered[activeIndex];
    if (name) void applyEffect(name);
  };

  searchInput.addEventListener("input", () => applyFilter(searchInput.value));
  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      activeIndex = Math.min(activeIndex + 1, Math.min(filtered.length, MAX_VISIBLE) - 1);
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
      allEffects = await listVideoEffectMatchNames();
      allEffects.sort((a, b) => a.localeCompare(b));
      filtered = allEffects.slice(0, MAX_VISIBLE);
      render();
      setStatus(`Loaded ${allEffects.length} video effects.`);
      searchInput.focus();
    } catch (err) {
      setStatus(`Could not load effects: ${String(err)}`);
    }
  })();
}