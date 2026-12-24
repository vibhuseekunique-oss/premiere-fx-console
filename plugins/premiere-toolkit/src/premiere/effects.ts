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

export async function loadEffectCatalog(): Promise<EffectCatalog> {
  const [videoMatchNames, audioDisplayNames] = await Promise.all([
    ppro.VideoFilterFactory.getMatchNames(),
    ppro.AudioFilterFactory.getDisplayNames(),
  ]);
  videoMatchNames.sort((a, b) => a.localeCompare(b));
  audioDisplayNames.sort((a, b) => a.localeCompare(b));
  return { videoMatchNames, audioDisplayNames };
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