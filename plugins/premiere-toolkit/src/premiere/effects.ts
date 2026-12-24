import type {
  AudioClipTrackItem,
  Project,
  Sequence,
  VideoClipTrackItem,
} from "@adobe/premierepro";

import { ppro } from "./host";

export async function listVideoEffectMatchNames(): Promise<string[]> {
  return ppro.VideoFilterFactory.getMatchNames();
}

function isVideoClipTrackItem(
  item: AudioClipTrackItem | VideoClipTrackItem
): item is VideoClipTrackItem {
  // @ts-expect-error UXP runtime provides instanceof on DOM types
  return item instanceof ppro.VideoClipTrackItem;
}

export async function getSelectedVideoClipTrackItems(
  sequence: Sequence
): Promise<VideoClipTrackItem[]> {
  const selection = await sequence.getSelection();
  const trackItems = await selection.getTrackItems();
  return trackItems.filter(isVideoClipTrackItem);
}

/**
 * Inserts a video effect on all selected video clips in one undo step.
 */
export async function applyVideoEffectMatchName(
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
      clip,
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
    message: `Applied ${matchName} to ${clips.length} clip(s).`,
  };
}