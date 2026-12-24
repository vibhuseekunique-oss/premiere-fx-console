export type FxConsolePanelApi = {
  focusSearch: () => void;
};

let panelApi: FxConsolePanelApi | null = null;

export function setFxConsolePanelApi(api: FxConsolePanelApi | null): void {
  panelApi = api;
}

export function getFxConsolePanelApi(): FxConsolePanelApi | null {
  return panelApi;
}