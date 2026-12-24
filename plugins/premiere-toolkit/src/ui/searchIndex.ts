import type { FxConfig } from "../config/fxConfig";
import { aliasesForMatch, labelForMatch, normalizeAlias } from "../config/fxConfig";

export type EffectRow = {
  matchName: string;
  title: string;
  subtitle?: string;
  aliases: string[];
  isFavorite: boolean;
};

export function displayMatchName(matchName: string): string {
  return matchName.replace(/^(PR|AE)\.ADBE\s+/i, "").trim() || matchName;
}

export function buildEffectRows(allMatchNames: string[], config: FxConfig): EffectRow[] {
  const favoriteSet = new Set(config.favorites);
  return allMatchNames.map((matchName) => {
    const aliases = aliasesForMatch(config, matchName);
    const customLabel = labelForMatch(config, matchName);
    const title = customLabel || displayMatchName(matchName);
    let subtitle: string | undefined;
    if (customLabel) subtitle = matchName;
    else if (aliases.length > 0) subtitle = `alias: ${aliases.join(", ")}`;
    return {
      matchName,
      title,
      subtitle,
      aliases,
      isFavorite: favoriteSet.has(matchName),
    };
  });
}

function scoreAlias(alias: string, query: string): number {
  const a = normalizeAlias(alias);
  const q = normalizeAlias(query);
  if (!q) return 0;
  if (a === q) return 200;
  if (a.startsWith(q)) return 150;
  if (a.includes(q)) return 90;
  return 0;
}

function scoreMatchName(matchName: string, query: string): number {
  const lower = matchName.toLowerCase();
  const q = query.toLowerCase();
  if (!q) return 0;
  if (lower === q) return 100;
  if (lower.startsWith(q)) return 80;
  if (lower.includes(q)) return 50;
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.every((t) => lower.includes(t))) return 40;
  return 0;
}

function scoreTitle(title: string, query: string): number {
  const lower = title.toLowerCase();
  const q = query.toLowerCase();
  if (!q) return 0;
  if (lower === q) return 95;
  if (lower.startsWith(q)) return 75;
  if (lower.includes(q)) return 45;
  return 0;
}

export type FxConsoleSections = {
  favorites: EffectRow[];
  others: EffectRow[];
};

function scoreRow(row: EffectRow, query: string): number {
  const q = query.trim();
  if (!q) return 1;
  let score = Math.max(scoreMatchName(row.matchName, q), scoreTitle(row.title, q));
  for (const alias of row.aliases) {
    score = Math.max(score, scoreAlias(alias, q));
  }
  return score;
}

function rankMatchingRows(rows: EffectRow[], query: string, maxResults: number): EffectRow[] {
  const q = query.trim();
  if (!q) {
    return rows.slice(0, maxResults);
  }
  return rows
    .map((row) => ({ row, score: scoreRow(row, q) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.row.title.localeCompare(b.row.title))
    .map((x) => x.row)
    .slice(0, maxResults);
}

export function reorderFavoritesInRows(rows: EffectRow[], favoriteOrder: string[]): EffectRow[] {
  const byName = new Map(rows.map((r) => [r.matchName, r]));
  const ordered: EffectRow[] = [];
  for (const name of favoriteOrder) {
    const row = byName.get(name);
    if (row?.isFavorite) ordered.push(row);
  }
  for (const row of rows) {
    if (row.isFavorite && !ordered.includes(row)) ordered.push(row);
  }
  return ordered;
}

export function partitionFxResults(
  rows: EffectRow[],
  query: string,
  maxOthers: number,
  favoriteOrder: string[]
): FxConsoleSections {
  const favoriteRows = rows.filter((r) => r.isFavorite);
  const otherRows = rows.filter((r) => !r.isFavorite);
  const q = query.trim();

  const favOrdered = reorderFavoritesInRows(favoriteRows, favoriteOrder);
  const favorites = q ? rankMatchingRows(favOrdered, q, favOrdered.length) : favOrdered;
  const others = rankMatchingRows(otherRows, q, maxOthers);

  return { favorites, others };
}

/** Flat list for keyboard focus (favorites first, then others — no duplicates). */
export function flattenSections(sections: FxConsoleSections): EffectRow[] {
  return [...sections.favorites, ...sections.others];
}