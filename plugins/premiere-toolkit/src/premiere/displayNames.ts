/** Strip Premiere/AE plugin prefix for fallback labels when display names are unavailable. */
export function fallbackVideoLabel(matchName: string): string {
  return matchName.replace(/^(PR|AE)\.ADBE\s+/i, "").trim() || matchName;
}

export function buildVideoDisplayNameMap(
  matchNames: string[],
  displayNames: string[]
): Record<string, string> {
  const map: Record<string, string> = {};
  if (matchNames.length === displayNames.length) {
    for (let i = 0; i < matchNames.length; i += 1) {
      map[matchNames[i]] = displayNames[i];
    }
    return map;
  }
  console.warn(
    "[Premiere Toolkit] Video match/display list length mismatch:",
    matchNames.length,
    "vs",
    displayNames.length,
    "— using fallback labels."
  );
  for (const matchName of matchNames) {
    map[matchName] = fallbackVideoLabel(matchName);
  }
  return map;
}

export function videoDisplayName(map: Record<string, string>, matchName: string): string {
  return map[matchName] ?? fallbackVideoLabel(matchName);
}