import type {
  AudioClipTrackItem,
  Project,
  Sequence,
  VideoClipTrackItem,
} from "@adobe/premierepro";

import type { ApplySettings } from "./applySettings";
import { DEFAULT_APPLY_SETTINGS } from "./applySettings";
import { buildVideoDisplayNameMap } from "./displayNames";
import { audioEffectId, parseEffectId, videoEffectId } from "./effectIds";
import { ppro } from "./host";

export type EffectCatalog = {
  videoMatchNames: string[];
  /** Localized UI names from `VideoFilterFactory.getDisplayNames()`, keyed by match name. */
  videoDisplayByMatchName: Record<string, string>;
  audioDisplayNames: string[];
};

const CATALOG_TIMEOUT_MS = 12_000;

async function loadWithTimeout<T>(label: string, loader: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await Promise.race([
      loader(),
      new Promise<T>((resolve) => {
        setTimeout(() => {
          console.warn(`[Premiere Toolkit] ${label} timed out after ${CATALOG_TIMEOUT_MS}ms`);
          resolve(fallback);
        }, CATALOG_TIMEOUT_MS);
      }),
    ]);
  } catch (err) {
    console.warn(`[Premiere Toolkit] ${label} failed:`, err);
    return fallback;
  }
}

export async function loadEffectCatalog(): Promise<EffectCatalog> {
  const [videoMatchNamesRaw, videoDisplayNamesRaw, audioDisplayNamesRaw] = await Promise.all([
    loadWithTimeout("Video effect list", () => ppro.VideoFilterFactory.getMatchNames(), []),
    loadWithTimeout("Video display names", () => ppro.VideoFilterFactory.getDisplayNames(), []),
    loadWithTimeout("Audio effect list", () => ppro.AudioFilterFactory.getDisplayNames(), []),
  ]);

  const firstDisplayByMatch = new Map<string, string>();
  for (let i = 0; i < videoMatchNamesRaw.length; i += 1) {
    const match = videoMatchNamesRaw[i];
    if (firstDisplayByMatch.has(match)) continue;
    const display =
      i < videoDisplayNamesRaw.length ? videoDisplayNamesRaw[i] : "";
    firstDisplayByMatch.set(match, display);
  }
  const videoMatchNames = [...firstDisplayByMatch.keys()].sort((a, b) => a.localeCompare(b));
  const videoDisplayByMatchName = buildVideoDisplayNameMap(
    videoMatchNames,
    videoMatchNames.map((m) => firstDisplayByMatch.get(m) ?? m)
  );

  const uniqueAudio = [...new Set(audioDisplayNamesRaw)].sort((a, b) => a.localeCompare(b));
  if (uniqueAudio.length !== audioDisplayNamesRaw.length) {
    console.warn(
      "[Premiere Toolkit] Removed duplicate audio display names:",
      audioDisplayNamesRaw.length - uniqueAudio.length
    );
  }
  return { videoMatchNames, videoDisplayByMatchName, audioDisplayNames: uniqueAudio };
}

export function buildValidEffectIdSet(catalog: EffectCatalog): Set<string> {
  const ids = new Set<string>();
  for (const name of catalog.videoMatchNames) ids.add(videoEffectId(name));
  for (const name of catalog.audioDisplayNames) ids.add(audioEffectId(name));
  return ids;
}

function isVideoClipTrackItem(
  item: AudioClipTrackItem | VideoClipTrackItem
): item is VideoClipTrackItem {
  // @ts-expect-error UXP runtime provides instanceof on DOM types
  return item instanceof ppro.VideoClipTrackItem;
}

function isAudioClipTrackItem(
  item: AudioClipTrackItem | VideoClipTrackItem
): item is AudioClipTrackItem {
  // @ts-expect-error UXP runtime provides instanceof on DOM types
  return item instanceof ppro.AudioClipTrackItem;
}

export async function getSelectedVideoClipTrackItems(
  sequence: Sequence
): Promise<VideoClipTrackItem[]> {
  const selection = await sequence.getSelection();
  const trackItems = await selection.getTrackItems();
  return trackItems.filter(isVideoClipTrackItem);
}

export async function getSelectedAudioClipTrackItems(
  sequence: Sequence
): Promise<AudioClipTrackItem[]> {
  const selection = await sequence.getSelection();
  const trackItems = await selection.getTrackItems();
  return trackItems.filter(isAudioClipTrackItem);
}

async function applyVideoEffectMatchName(
  project: Project,
  sequence: Sequence,
  matchName: string,
  insertAt: number
): Promise<{ ok: boolean; message: string }> {
  const clips = await getSelectedVideoClipTrackItems(sequence);
  if (clips.length === 0) {
    return { ok: false, message: "Select at least one video clip on the timeline." };
  }

  const prepared = await Promise.all(
    clips.map(async (clip) => ({
      component: await ppro.VideoFilterFactory.createComponent(matchName),
      chain: await clip.getComponentChain(),
    }))
  );

  let success = false;

  project.lockedAccess(() => {
    success = project.executeTransaction((compoundAction) => {
      for (const { chain, component } of prepared) {
        compoundAction.addAction(chain.createInsertComponentAction(component, insertAt));
      }
    }, `Apply effect ${matchName}`);
  });

  if (!success) {
    return { ok: false, message: `Failed to apply ${matchName}.` };
  }

  return {
    ok: true,
    message: `Applied video effect to ${clips.length} clip(s).`,
  };
}

async function applyAudioEffectDisplayName(
  project: Project,
  sequence: Sequence,
  displayName: string,
  insertAt: number
): Promise<{ ok: boolean; message: string }> {
  const clips = await getSelectedAudioClipTrackItems(sequence);
  if (clips.length === 0) {
    return { ok: false, message: "Select at least one audio clip on the timeline." };
  }

  const prepared = await Promise.all(
    clips.map(async (clip) => ({
      component: await ppro.AudioFilterFactory.createComponentByDisplayName(displayName, clip),
      chain: await clip.getComponentChain(),
    }))
  );

  let success = false;

  project.lockedAccess(() => {
    success = project.executeTransaction((compoundAction) => {
      for (const { chain, component } of prepared) {
        compoundAction.addAction(chain.createInsertComponentAction(component, insertAt));
      }
    }, `Apply audio effect ${displayName}`);
  });

  if (!success) {
    return { ok: false, message: `Failed to apply ${displayName}.` };
  }

  return {
    ok: true,
    message: `Applied audio effect to ${clips.length} clip(s).`,
  };
}

export async function applyEffectById(
  project: Project,
  sequence: Sequence,
  effectId: string,
  apply: ApplySettings = DEFAULT_APPLY_SETTINGS
): Promise<{ ok: boolean; message: string }> {
  const { kind, key } = parseEffectId(effectId);
  if (kind === "audio") {
    return applyAudioEffectDisplayName(project, sequence, key, apply.audioInsertIndex);
  }
  return applyVideoEffectMatchName(project, sequence, key, apply.videoInsertIndex);
}

/** Apply several effects in one undo step (same insert index as a single apply, Adobe sample order). */
export async function applyEffectStackByIds(
  project: Project,
  sequence: Sequence,
  effectIds: string[],
  apply: ApplySettings = DEFAULT_APPLY_SETTINGS
): Promise<{ ok: boolean; message: string }> {
  if (effectIds.length === 0) {
    return { ok: false, message: "Preset has no effects." };
  }
  if (effectIds.length === 1) {
    return applyEffectById(project, sequence, effectIds[0], apply);
  }

  const videoClips = await getSelectedVideoClipTrackItems(sequence);
  const audioClips = await getSelectedAudioClipTrackItems(sequence);
  const videoPrepared: Array<{ chain: Awaited<ReturnType<VideoClipTrackItem["getComponentChain"]>>; component: Awaited<ReturnType<typeof ppro.VideoFilterFactory.createComponent>> }> = [];
  const audioPrepared: Array<{ chain: Awaited<ReturnType<AudioClipTrackItem["getComponentChain"]>>; component: Awaited<ReturnType<typeof ppro.AudioFilterFactory.createComponentByDisplayName>> }> = [];

  for (const effectId of effectIds) {
    const { kind, key } = parseEffectId(effectId);
    if (kind === "audio") {
      if (audioClips.length === 0) {
        return { ok: false, message: "Preset includes audio effects — select audio clip(s)." };
      }
      for (const clip of audioClips) {
        audioPrepared.push({
          component: await ppro.AudioFilterFactory.createComponentByDisplayName(key, clip),
          chain: await clip.getComponentChain(),
        });
      }
    } else {
      if (videoClips.length === 0) {
        return { ok: false, message: "Preset includes video effects — select video clip(s)." };
      }
      for (const clip of videoClips) {
        videoPrepared.push({
          component: await ppro.VideoFilterFactory.createComponent(key),
          chain: await clip.getComponentChain(),
        });
      }
    }
  }

  let success = false;
  project.lockedAccess(() => {
    success = project.executeTransaction((compoundAction) => {
      for (const { chain, component } of videoPrepared) {
        compoundAction.addAction(chain.createInsertComponentAction(component, apply.videoInsertIndex));
      }
      for (const { chain, component } of audioPrepared) {
        compoundAction.addAction(chain.createInsertComponentAction(component, apply.audioInsertIndex));
      }
    }, `Apply ${effectIds.length} effect preset step(s)`);
  });

  if (!success) {
    return { ok: false, message: "Failed to apply preset." };
  }
  const clipNote =
    videoPrepared.length && audioPrepared.length
      ? "video + audio selection"
      : videoPrepared.length
        ? `${videoClips.length} video clip(s)`
        : `${audioClips.length} audio clip(s)`;
  return { ok: true, message: `Applied ${effectIds.length} effect(s) to ${clipNote}.` };
}