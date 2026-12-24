import type { FxConfig } from "../config/fxConfig";
import { aliasesForMatch, labelForMatch, normalizeAlias } from "../config/fxConfig";
import type { EffectCatalog } from "../premiere/effects";
import { videoDisplayName } from "../premiere/displayNames";
import { audioEffectId, videoEffectId, type EffectKind } from "../premiere/effectIds";
import type { FxStackPreset } from "../config/fxConfig";

export type EffectRow = {
  rowType: "effect";
  effectId: string;
  kind: EffectKind;
  title: string;
  subtitle?: string;
  aliases: string[];
  isFavorite: boolean;
};

export type PresetRow = {
  rowType: "preset";
  presetId: string;
  title: string;
  subtitle?: string;
  effectIds: string[];
};

export type ConsoleRow = EffectRow | PresetRow;

export function isPresetRow(row: ConsoleRow): row is PresetRow {
  return row.rowType === "preset";
}

export function buildPresetRows(presets: FxStackPreset[], query: string): PresetRow[] {
  const q = query.trim().toLowerCase();
  return presets
    .filter((p) => {
      if (!q) return true;
      return (
        p.label.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        (p.description?.toLowerCase().includes(q) ?? false)
      );
    })
    .map((p) => ({
      rowType: "preset" as const,
      presetId: p.id,
      title: p.label,
      subtitle: p.description ?? `${p.effectIds.length} effect(s)`,
      effectIds: p.effectIds,
    }));
}

export function dedupeRowsByEffectId(rows: EffectRow[]): EffectRow[] {
  const seen = new Set<string>();
  const unique: EffectRow[] = [];
  for (const row of rows) {
    if (seen.has(row.effectId)) continue;
    seen.add(row.effectId);
    unique.push(row);
  }
  return unique;
}

export function buildEffectRows(catalog: EffectCatalog, config: FxConfig): EffectRow[] {
  const favoriteSet = new Set(config.favorites);
  const rows: EffectRow[] = [];

  for (const matchName of catalog.videoMatchNames) {
    const effectId = videoEffectId(matchName);
    const uiName = videoDisplayName(catalog.videoDisplayByMatchName, matchName);
    rows.push(buildRow(effectId, "video", uiName, matchName, config, favoriteSet));
  }
  for (const displayName of catalog.audioDisplayNames) {
    const effectId = audioEffectId(displayName);
    rows.push(buildRow(effectId, "audio", displayName, displayName, config, favoriteSet));
  }

  return dedupeRowsByEffectId(rows).sort((a, b) => a.title.localeCompare(b.title));
}

function buildRow(
  effectId: string,
  kind: EffectKind,
  uiLabel: string,
  idHint: string,
  config: FxConfig,
  favoriteSet: Set<string>
): EffectRow {
  const aliases = aliasesForMatch(config, effectId);
  const customLabel = labelForMatch(config, effectId);
  const title = customLabel || uiLabel;

  let subtitle: string | undefined;
  if (customLabel) {
    subtitle = kind === "video" ? idHint : `audio · ${idHint}`;
  } else if (aliases.length > 0) {
    subtitle = `alias: ${aliases.join(", ")}`;
  } else if (kind === "video" && idHint !== uiLabel) {
    subtitle = idHint;
  }

  return {
    rowType: "effect",
    effectId,
    kind,
    title,
    subtitle,
    aliases,
    isFavorite: favoriteSet.has(effectId),
  };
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

function scoreText(text: string, query: string, exact: number, prefix: number, includes: number): number {
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  if (!q) return 0;
  if (lower === q) return exact;
  if (lower.startsWith(q)) return prefix;
  if (lower.includes(q)) return includes;
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.every((t) => lower.includes(t))) return includes - 5;
  return 0;
}

export type FxConsoleSections = {
  favorites: EffectRow[];
  presets: PresetRow[];
  /** Grouped by kind, in display order. While searching, the best match's group comes first. */
  others: EffectRow[];
};

function scoreRow(row: EffectRow, query: string): number {
  const q = query.trim();
  if (!q) return 1;
  let score = Math.max(
    scoreText(row.effectId, q, 100, 80, 50),
    scoreText(row.title, q, 95, 75, 45)
  );
  if (row.subtitle) {
    score = Math.max(score, scoreText(row.subtitle, q, 70, 55, 35));
  }
  if (q === "audio" && row.kind === "audio") score = Math.max(score, 60);
  if (q === "video" && row.kind === "video") score = Math.max(score, 60);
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
  const byId = new Map(rows.map((r) => [r.effectId, r]));
  const ordered: EffectRow[] = [];
  for (const id of favoriteOrder) {
    const row = byId.get(id);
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
  maxOthersPerKind: number,
  favoriteOrder: string[],
  presetRows: PresetRow[]
): FxConsoleSections {
  const favoriteRows = rows.filter((r) => r.isFavorite);
  const otherRows = rows.filter((r) => !r.isFavorite);
  const q = query.trim();

  const favOrdered = reorderFavoritesInRows(favoriteRows, favoriteOrder);
  const favorites = dedupeRowsByEffectId(
    q ? rankMatchingRows(favOrdered, q, favOrdered.length) : favOrdered
  );
  const bestMatch = q ? rankMatchingRows(otherRows, q, 1)[0] : undefined;
  const kindOrder: EffectKind[] =
    bestMatch?.kind === "audio" ? ["audio", "video"] : ["video", "audio"];
  const others = dedupeRowsByEffectId(
    kindOrder.flatMap((kind) =>
      rankMatchingRows(
        otherRows.filter((row) => row.kind === kind),
        q,
        maxOthersPerKind
      )
    )
  );

  return { favorites, presets: presetRows, others };
}

export function flattenSections(sections: FxConsoleSections): ConsoleRow[] {
  return [...sections.favorites, ...sections.presets, ...sections.others];
}