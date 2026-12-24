import { loadFxConfig } from "../config/fxConfig";
import { applyEffectById, buildValidEffectIdSet, loadEffectCatalog } from "../premiere/effects";
import { getActiveProject, getActiveSequence, ppro } from "../premiere/host";

const PLUGIN_ID = "com.vibhu.premiere-toolkit";

async function postMessage(message: string, isError = false): Promise<void> {
  try {
    const type = isError
      ? ppro.PluginSupport.EVENT_TYPE_WARNING
      : ppro.PluginSupport.EVENT_TYPE_INFORMATION;
    await ppro.PluginSupport.setSDKEventMessage(message, type);
  } catch {
    console.log(message);
  }
}

export async function applyFavoriteSlot(zeroBasedIndex: number): Promise<void> {
  const catalog = await loadEffectCatalog();
  const valid = buildValidEffectIdSet(catalog);
  const { config } = await loadFxConfig(valid);
  const effectId = config.favorites[zeroBasedIndex];
  const slotLabel = zeroBasedIndex + 1;

  if (!effectId) {
    await postMessage(`FX Console: no favorite in slot ${slotLabel}. Pin effects in the panel first.`, true);
    return;
  }

  const project = await getActiveProject();
  if (!project) {
    await postMessage("FX Console: no active project.", true);
    return;
  }
  const sequence = await getActiveSequence(project);
  if (!sequence) {
    await postMessage("FX Console: no active sequence.", true);
    return;
  }

  const result = await applyEffectById(project, sequence, effectId, config.apply);
  await postMessage(result.ok ? `FX Console: ${result.message}` : result.message, !result.ok);
}

export async function showFxConsolePanel(panelEntryId: string): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const uxp = require("uxp") as typeof import("uxp");
  const raw = uxp.pluginManager?.plugins;
  const plugins: Array<{ id: string; showPanel(id: string): Promise<void> }> = Array.isArray(raw)
    ? raw
    : raw
      ? Object.values(raw)
      : [];
  if (!plugins.length) {
    console.warn("PluginManager.plugins unavailable; open Window → UXP Plugins → Premiere Toolkit manually.");
    return;
  }
  const self = plugins.find((p) => p.id === PLUGIN_ID);
  if (!self) {
    console.warn(`Plugin ${PLUGIN_ID} not found in PluginManager.`);
    return;
  }
  await self.showPanel(panelEntryId);
}