import fs from "node:fs/promises";
import { STATE_FILE_PATH } from "../config.js";
import type { JobState } from "../types.js";

export async function loadJobState(): Promise<JobState | undefined> {
  try {
    const raw = await fs.readFile(STATE_FILE_PATH, "utf8");
    const parsed = JSON.parse(raw) as JobState;
    if (parsed.version !== 1) return undefined;
    return parsed;
  } catch {
    return undefined;
  }
}

export async function saveJobState(state: JobState): Promise<void> {
  const tmpPath = `${STATE_FILE_PATH}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(state, null, 2), "utf8");
  await fs.rename(tmpPath, STATE_FILE_PATH);
}

export function createJobState(folderPath: string): JobState {
  const now = new Date().toISOString();
  return {
    version: 1,
    folderPath,
    runStatus: "in-progress",
    createdAt: now,
    updatedAt: now,
    files: {},
  };
}
