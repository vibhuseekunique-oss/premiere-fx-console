import { mountFxConsole } from "./fxConsole";

/** Single entry for mounting — safe to call from index boot and panel create. */
export function bootstrapFxConsole(root?: Document): void {
  mountFxConsole(root ?? document);
}