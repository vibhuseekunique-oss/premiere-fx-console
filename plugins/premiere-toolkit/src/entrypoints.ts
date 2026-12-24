import { applyFavoriteSlot, showFxConsolePanel } from "./commands/applyFavorite";
import { getFxConsolePanelApi, setFxConsolePanelApi } from "./ui/panelApi";
import { resetFxConsoleMount } from "./ui/fxConsole";
import { bootstrapFxConsole } from "./ui/bootstrap";

const PANEL_ENTRY_ID = "toolkitPanel";

export function setupPluginEntrypoints(): void {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { entrypoints } = require("uxp") as typeof import("uxp");

  const spec = {
    plugin: {
      create() {
        console.log("Premiere Toolkit plugin loaded.");
      },
      destroy() {
        resetFxConsoleMount();
        setFxConsolePanelApi(null);
      },
    },
    panels: {
      toolkitPanel: {
        create(rootNode: HTMLElement) {
          bootstrapFxConsole(rootNode.ownerDocument);
        },
        show() {
          getFxConsolePanelApi()?.focusSearch();
        },
      },
    },
    commands: {
      async focusFxConsole() {
        await showFxConsolePanel(PANEL_ENTRY_ID);
        getFxConsolePanelApi()?.focusSearch();
      },
      applyFavorite1: () => applyFavoriteSlot(0),
      applyFavorite2: () => applyFavoriteSlot(1),
      applyFavorite3: () => applyFavoriteSlot(2),
      applyFavorite4: () => applyFavoriteSlot(3),
      applyFavorite5: () => applyFavoriteSlot(4),
      applyFavorite6: () => applyFavoriteSlot(5),
      applyFavorite7: () => applyFavoriteSlot(6),
      applyFavorite8: () => applyFavoriteSlot(7),
      applyFavorite9: () => applyFavoriteSlot(8),
    },
  };

  entrypoints.setup(spec as never);
}