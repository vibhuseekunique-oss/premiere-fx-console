import { setupPluginEntrypoints } from "./src/entrypoints";
import { bootstrapFxConsole } from "./src/ui/bootstrap";

function bootPanelUi(): void {
  try {
    bootstrapFxConsole(document);
  } catch (err) {
    console.error("[Premiere Toolkit] Failed to mount FX Console:", err);
    const status = document.getElementById("status-text");
    if (status) {
      status.textContent = `UI failed to start: ${String(err)}`;
    }
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootPanelUi);
} else {
  bootPanelUi();
}

try {
  setupPluginEntrypoints();
} catch (err) {
  console.error("[Premiere Toolkit] entrypoints.setup failed (commands may be unavailable):", err);
}