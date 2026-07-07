import { EventEmitter } from "node:events";
import { DRM_EXTENSIONS, SUPPORTED_EXTENSIONS } from "../config.js";
import { scanSongsFolder } from "./fileScanner.js";
import { loadJobState, saveJobState, createJobState } from "./jobState.js";
import { readTrackTags, writeCoverArt, DrmProtectedError } from "./tagAdapter.js";
import { findArtwork, ArtworkNotFoundError } from "./artworkProvider.js";
import { computeStatusCounts } from "../types.js";
import type { FileRecord, JobState, ScannedFile, StatusCounts } from "../types.js";

export interface ProgressEvent {
  currentRelativePath: string;
  counts: StatusCounts;
}

export interface PrepareResult {
  state: JobState;
  counts: StatusCounts;
  /** True when a prior (incomplete or completed) run was found on disk for this folder. */
  hasPriorRun: boolean;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Orchestrates scanning a folder, matching artwork, and writing covers,
 * while persisting progress so the batch can be paused/stopped/resumed.
 */
export class SyncCoversJob extends EventEmitter {
  private state!: JobState;
  private filesByRelPath = new Map<string, ScannedFile>();
  private paused = false;
  private stopRequested = false;

  constructor(private readonly folderPath: string) {
    super();
  }

  getState(): JobState {
    return this.state;
  }

  getCounts(): StatusCounts {
    return computeStatusCounts(this.state);
  }

  async prepare(): Promise<PrepareResult> {
    const scanned = await scanSongsFolder(this.folderPath);
    this.filesByRelPath = new Map(scanned.map((f) => [f.relativePath, f]));

    const existing = await loadJobState();
    const hasPriorRun = Boolean(existing && existing.folderPath === this.folderPath);
    this.state = existing && hasPriorRun ? existing : createJobState(this.folderPath);

    // Reconcile: drop records for files no longer present, add newly seen files.
    const nextFiles: Record<string, FileRecord> = {};
    for (const file of scanned) {
      const prior = this.state.files[file.relativePath];
      nextFiles[file.relativePath] = prior ?? {
        relativePath: file.relativePath,
        status: "pending",
        updatedAt: new Date().toISOString(),
      };
    }
    this.state.files = nextFiles;
    this.state.updatedAt = new Date().toISOString();
    await saveJobState(this.state);

    return { state: this.state, counts: this.getCounts(), hasPriorRun };
  }

  private pendingPaths(): string[] {
    return [...this.filesByRelPath.keys()].filter(
      (relPath) => this.state.files[relPath]?.status === "pending",
    );
  }

  /** Marks failed/not-found files as pending again so the next run retries them. */
  markFailedForRetry(): void {
    for (const record of Object.values(this.state.files)) {
      if (record.status === "failed" || record.status === "not-found") {
        record.status = "pending";
        record.reason = undefined;
      }
    }
  }

  /** Marks already-covered files as pending again, tagged for forced overwrite. */
  markExistingForOverride(): Set<string> {
    const forced = new Set<string>();
    for (const record of Object.values(this.state.files)) {
      if (record.status === "skipped-has-cover") {
        record.status = "pending";
        forced.add(record.relativePath);
      }
    }
    return forced;
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
  }

  requestStop(): void {
    this.stopRequested = true;
    this.paused = false;
  }

  isPaused(): boolean {
    return this.paused;
  }

  async run(forceOverridePaths?: Set<string>): Promise<JobState> {
    this.stopRequested = false;
    this.state.runStatus = "in-progress";

    for (const relPath of this.pendingPaths()) {
      if (this.stopRequested) break;

      while (this.paused && !this.stopRequested) {
        await delay(150);
      }
      if (this.stopRequested) break;

      await this.processFile(relPath, forceOverridePaths?.has(relPath) ?? false);
      this.state.updatedAt = new Date().toISOString();
      await saveJobState(this.state);
      this.emit("progress", {
        currentRelativePath: relPath,
        counts: this.getCounts(),
      } satisfies ProgressEvent);
    }

    this.state.runStatus = this.stopRequested ? "stopped" : "completed";
    this.state.updatedAt = new Date().toISOString();
    await saveJobState(this.state);
    this.emit("done", this.state);
    return this.state;
  }

  private setStatus(
    relPath: string,
    status: FileRecord["status"],
    reason?: string,
    matchedVia?: string,
  ): void {
    this.state.files[relPath] = {
      relativePath: relPath,
      status,
      reason,
      matchedVia,
      updatedAt: new Date().toISOString(),
    };
  }

  private async processFile(relPath: string, forceOverride: boolean): Promise<void> {
    const scanned = this.filesByRelPath.get(relPath);
    if (!scanned) {
      this.setStatus(relPath, "failed", "File disappeared during processing.");
      return;
    }

    if (DRM_EXTENSIONS.includes(scanned.extension)) {
      this.setStatus(relPath, "unsupported", new DrmProtectedError().message);
      return;
    }
    if (!SUPPORTED_EXTENSIONS.includes(scanned.extension)) {
      this.setStatus(
        relPath,
        "unsupported",
        `Unsupported file type "${scanned.extension}".`,
      );
      return;
    }

    try {
      const tags = readTrackTags(scanned.absolutePath, scanned.extension);

      if (tags.hasEmbeddedCover && !forceOverride) {
        this.setStatus(relPath, "skipped-has-cover");
        return;
      }

      const artwork = await findArtwork(tags);
      writeCoverArt(scanned.absolutePath, artwork);
      this.setStatus(relPath, "success", undefined, artwork.matchedVia);
    } catch (error) {
      if (error instanceof ArtworkNotFoundError) {
        this.setStatus(relPath, "not-found", error.message);
      } else if (error instanceof DrmProtectedError) {
        this.setStatus(relPath, "unsupported", error.message);
      } else {
        const message = error instanceof Error ? error.message : String(error);
        this.setStatus(relPath, "failed", message);
      }
    }
  }
}
