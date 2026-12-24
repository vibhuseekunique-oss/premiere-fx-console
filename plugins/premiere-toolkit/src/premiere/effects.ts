import type {
  AudioClipTrackItem,
  Project,
  Sequence,
  VideoClipTrackItem,
} from "@adobe/premierepro";

import { audioEffectId, parseEffectId, videoEffectId } from "./effectIds";
import { ppro } from "./host";

export type EffectCatalog = {
  videoMatchNames: string[];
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
  const videoMatchNames = await loadWithTimeout(
    "Video effect list",
    () => ppro.VideoFilterFactory.getMatchNames(),
    []
  );
  const audioDisplayNames = await loadWithTimeout(
    "Audio effect list",
    () => ppro.AudioFilterFactory.getDisplayNames(),
    []
  );
  const uniqueVideo = [...new Set(videoMatchNames)].sort((a, b) => a.localeCompare(b));
  const uniqueAudio = [...new Set(audioDisplayNames)].sort((a, b) => a.localeCompare(b));
  if (uniqueVideo.length !== videoMatchNames.length || uniqueAudio.length !== audioDisplayNames.length) {
    console.warn(
      "[Premiere Toolkit] Removed duplicate effect names from catalog:",
      videoMatchNames.length - uniqueVideo.length,
      "video,",
      audioDisplayNames.length - uniqueAudio.length,
      "audio"
    );
  }
  return { videoMatchNames: uniqueVideo, audioDisplayNames: uniqueAudio };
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
  matchName: string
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
      const insertAt = 0;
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
  displayName: string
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
      const insertAt = 2;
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
  effectId: string
): Promise<{ ok: boolean; message: string }> {
  const { kind, key } = parseEffectId(effectId);
  if (kind === "audio") {
    return applyAudioEffectDisplayName(project, sequence, key);
  }
  return applyVideoEffectMatchName(project, sequence, key);
}