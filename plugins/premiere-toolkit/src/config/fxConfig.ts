import type { ApplySettings } from "../premiere/applySettings";
import { DEFAULT_APPLY_SETTINGS, normalizeApplySettings } from "../premiere/applySettings";

export const FX_CONFIG_FILENAME = "fx-config.json";

/** `matchName` holds the effect id: video match name or `audio:Display Name`. */
export type FxAlias = {
  alias: string;
  matchName: string;
  label?: string;
};

/** Multi-effect stack applied in one undo step (not .prfpset files — UXP only exports those today). */
export type FxStackPreset = {
  id: string;
  label: string;
  effectIds: string[];
  description?: string;
};

export type FxConfig = {
  version: 2;
  favorites: string[];
  aliases: FxAlias[];
  apply: ApplySettings;
  presets: FxStackPreset[];
};

export type FxConfigValidation = {
  config: FxConfig;
  warnings: string[];
};

export function createDefaultConfig(): FxConfig {
  return {
    version: 2,
    favorites: [],
    aliases: [],
    apply: { ...DEFAULT_APPLY_SETTINGS },
    presets: [],
  };
}

function validatePresets(
  raw: FxStackPreset[] | undefined,
  valid: Set<string>,
  warnings: string[]
): FxStackPreset[] {
  if (!raw?.length) return [];
  const seen = new Set<string>();
  const presets: FxStackPreset[] = [];
  for (const entry of raw) {
    const id = entry?.id?.trim();
    const label = entry?.label?.trim();
    if (!id || !label) continue;
    if (seen.has(id)) continue;
    seen.add(id);
    const effectIds = (entry.effectIds ?? []).filter((eid) => {
      if (valid.has(eid)) return true;
      warnings.push(`Preset "${label}": removed unknown effect ${eid}`);
      return false;
    });
    if (effectIds.length === 0) {
      warnings.push(`Preset "${label}" has no valid effects; skipped.`);
      continue;
    }
    presets.push({
      id,
      label,
      effectIds,
      description: entry.description?.trim() || undefined,
    });
  }
  return presets;
}

export function normalizeAlias(alias: string): string {
  return alias.trim().toLowerCase();
}

export function validateFxConfig(
  raw: FxConfig,
  validMatchNames: Set<string>
): FxConfigValidation {
  const warnings: string[] = [];
  const favorites: string[] = [];
  const seenFavorites = new Set<string>();
  for (const name of raw.favorites) {
    if (!validMatchNames.has(name)) {
      warnings.push(`Removed favorite (unknown effect): ${name}`);
      continue;
    }
    if (seenFavorites.has(name)) continue;
    seenFavorites.add(name);
    favorites.push(name);
  }

  const seenAliases = new Set<string>();
  const aliases: FxAlias[] = [];
  for (const entry of raw.aliases) {
    const key = normalizeAlias(entry.alias);
    if (!key) continue;
    if (!validMatchNames.has(entry.matchName)) {
      warnings.push(`Removed alias "${entry.alias}" (unknown effect): ${entry.matchName}`);
      continue;
    }
    if (seenAliases.has(key)) {
      warnings.push(`Removed duplicate alias: ${entry.alias}`);
      continue;
    }
    seenAliases.add(key);
    aliases.push({
      alias: key,
      matchName: entry.matchName,
      label: entry.label?.trim() || undefined,
    });
  }

  const apply = normalizeApplySettings((raw as FxConfig).apply);
  const presets = validatePresets((raw as FxConfig).presets, validMatchNames, warnings);

  return {
    config: { version: 2, favorites, aliases, apply, presets },
    warnings,
  };
}

type FxConfigV1 = {
  version: 1;
  favorites: string[];
  aliases: FxAlias[];
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const uxp = require("uxp") as typeof import("uxp");

async function getConfigFile() {
  // @ts-expect-error UXP localFileSystem typings are incomplete
  const fs = uxp.storage.localFileSystem;
  const dataFolder = await fs.getDataFolder();
  try {
    return await dataFolder.getEntry(FX_CONFIG_FILENAME);
  } catch {
    return dataFolder.createFile(FX_CONFIG_FILENAME, { overwrite: false });
  }
}

export async function loadFxConfig(validMatchNames: Set<string>): Promise<FxConfigValidation> {
  try {
    const file = await getConfigFile();
    const text = (await file.read()) as string;
    if (!text.trim()) {
      const empty = createDefaultConfig();
      return { config: empty, warnings: [] };
    }
    const parsed = JSON.parse(text) as FxConfig | FxConfigV1;
    if (
      (parsed.version !== 1 && parsed.version !== 2) ||
      !Array.isArray(parsed.favorites) ||
      !Array.isArray(parsed.aliases)
    ) {
      return { config: createDefaultConfig(), warnings: ["Config invalid; using defaults."] };
    }
    return validateFxConfig(parsed as FxConfig, validMatchNames);
  } catch {
    return { config: createDefaultConfig(), warnings: [] };
  }
}

export async function saveFxConfig(config: FxConfig): Promise<void> {
  const file = await getConfigFile();
  const body = `${JSON.stringify(config, null, 2)}\n`;
  await file.write(body, { format: uxp.storage.formats.utf8 });
}

export function toggleFavorite(config: FxConfig, matchName: string): FxConfig {
  const idx = config.favorites.indexOf(matchName);
  const favorites =
    idx >= 0
      ? [...config.favorites.slice(0, idx), ...config.favorites.slice(idx + 1)]
      : [...config.favorites, matchName];
  return { ...config, favorites };
}

export function isFavorite(config: FxConfig, matchName: string): boolean {
  return config.favorites.includes(matchName);
}

export function addAlias(config: FxConfig, matchName: string, alias: string, label?: string): FxConfig {
  const key = normalizeAlias(alias);
  if (!key) return config;
  const aliases = config.aliases.filter((a) => normalizeAlias(a.alias) !== key);
  aliases.push({ alias: key, matchName, label: label?.trim() || undefined });
  return { ...config, aliases };
}

export function aliasesForMatch(config: FxConfig, matchName: string): string[] {
  return config.aliases.filter((a) => a.matchName === matchName).map((a) => a.alias);
}

export function labelForMatch(config: FxConfig, matchName: string): string | undefined {
  const fav = config.aliases.find((a) => a.matchName === matchName && a.label);
  return fav?.label;
}