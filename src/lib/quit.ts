import { useApp } from "ink";
import { IS_RELEASE_BUILD } from "../config.js";

/** Shared Quit menu item — present on every screen that shows a menu. */
export const QUIT_MENU_ITEM = { value: "__quit", label: "Quit" } as const;

/**
 * Returns Ink's `exit()` handler. In dev this ends the Node process and
 * returns you to your shell; in release it also closes the Terminal.app
 * window (handled in cli.tsx after waitUntilExit() resolves).
 */
export function useQuit() {
  const { exit } = useApp();
  return exit;
}

/** Hint text shown under menus (optional). */
export function quitHint(): string {
  return IS_RELEASE_BUILD
    ? "Quit closes this window."
    : "Quit returns to your shell.";
}
