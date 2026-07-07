import type { ComponentType } from "react";
import { SyncCoversFeature } from "./syncCovers/SyncCoversFeature.js";

export interface FeatureProps {
  /** Return to the main menu. Features should only call this when idle (no run in progress). */
  onExitToMenu: () => void;
}

export interface MenuEntry {
  id: string;
  label: string;
  description: string;
  Component: ComponentType<FeatureProps>;
}

/**
 * Central registry of main-menu features. To add a new feature later, drop
 * its screen component in `src/features/<name>/` and add one entry here.
 */
export const MENU_ENTRIES: MenuEntry[] = [
  {
    id: "sync-covers",
    label: "Sync song covers",
    description: "Find and embed correct album art for songs missing a cover.",
    Component: SyncCoversFeature,
  },
];
