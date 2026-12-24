export type EffectKind = "video" | "audio";

export const AUDIO_EFFECT_PREFIX = "audio:";

/** Storage id for a video effect (legacy favorites use bare match names). */
export function videoEffectId(matchName: string): string {
  return matchName;
}

export function audioEffectId(displayName: string): string {
  return `${AUDIO_EFFECT_PREFIX}${displayName}`;
}

export function parseEffectId(effectId: string): { kind: EffectKind; key: string } {
  if (effectId.startsWith(AUDIO_EFFECT_PREFIX)) {
    return { kind: "audio", key: effectId.slice(AUDIO_EFFECT_PREFIX.length) };
  }
  return { kind: "video", key: effectId };
}