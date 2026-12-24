/** Where new effects are inserted in the clip component chain (Adobe samples use index 2). */
export type ApplySettings = {
  videoInsertIndex: number;
  audioInsertIndex: number;
};

export const DEFAULT_APPLY_SETTINGS: ApplySettings = {
  videoInsertIndex: 2,
  audioInsertIndex: 2,
};

export function normalizeApplySettings(raw?: Partial<ApplySettings> | null): ApplySettings {
  const video =
    typeof raw?.videoInsertIndex === "number" && raw.videoInsertIndex >= 0
      ? Math.floor(raw.videoInsertIndex)
      : DEFAULT_APPLY_SETTINGS.videoInsertIndex;
  const audio =
    typeof raw?.audioInsertIndex === "number" && raw.audioInsertIndex >= 0
      ? Math.floor(raw.audioInsertIndex)
      : DEFAULT_APPLY_SETTINGS.audioInsertIndex;
  return { videoInsertIndex: video, audioInsertIndex: audio };
}