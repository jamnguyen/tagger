import fs from "node:fs/promises";
import path from "node:path";
import { RECOGNIZED_EXTENSIONS } from "../config.js";
import type { ScannedFile } from "../types.js";

/**
 * Recursively scans `rootDir` for recognized audio files, skipping the
 * hidden state file and dotfiles/dot-directories (e.g. `.DS_Store`, `.git`).
 */
export async function scanSongsFolder(
  rootDir: string,
): Promise<ScannedFile[]> {
  const results: ScannedFile[] = [];

  async function walk(dir: string): Promise<void> {
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;

      const absolutePath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(absolutePath);
        continue;
      }
      if (!entry.isFile()) continue;

      const extension = path.extname(entry.name).toLowerCase();
      if (!RECOGNIZED_EXTENSIONS.includes(extension)) continue;

      results.push({
        absolutePath,
        relativePath: path.relative(rootDir, absolutePath),
        extension,
      });
    }
  }

  await walk(rootDir);
  results.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  return results;
}

export async function folderExists(dir: string): Promise<boolean> {
  try {
    const stat = await fs.stat(dir);
    return stat.isDirectory();
  } catch {
    return false;
  }
}

export async function ensureFolderExists(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
}
