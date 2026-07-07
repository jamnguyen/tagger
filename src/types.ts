export type FileStatus =
  | "pending"
  | "success"
  | "skipped-has-cover"
  | "not-found"
  | "unsupported"
  | "failed";

export interface FileRecord {
  /** Path relative to the songs folder; used as the stable key. */
  relativePath: string;
  status: FileStatus;
  /** Human-readable error/reason, set for not-found / unsupported / failed. */
  reason?: string;
  /** e.g. "album:Artist - Album" or "track:Artist - Title", for debugging. */
  matchedVia?: string;
  updatedAt: string;
}

export type RunStatus = "in-progress" | "stopped" | "completed";

export interface JobState {
  version: 1;
  folderPath: string;
  runStatus: RunStatus;
  createdAt: string;
  updatedAt: string;
  files: Record<string, FileRecord>;
}

export interface TrackTags {
  title?: string;
  artist?: string;
  albumArtist?: string;
  album?: string;
  composer?: string;
  hasEmbeddedCover: boolean;
}

export interface ArtworkMatch {
  imageBytes: Uint8Array;
  mimeType: string;
  matchedVia: string;
}

export interface ScannedFile {
  absolutePath: string;
  relativePath: string;
  extension: string;
}

/** Counts derived from a JobState, used to render progress/summary UI. */
export interface StatusCounts {
  total: number;
  pending: number;
  success: number;
  skippedHasCover: number;
  notFound: number;
  unsupported: number;
  failed: number;
}

export function computeStatusCounts(state: JobState): StatusCounts {
  const counts: StatusCounts = {
    total: 0,
    pending: 0,
    success: 0,
    skippedHasCover: 0,
    notFound: 0,
    unsupported: 0,
    failed: 0,
  };
  for (const file of Object.values(state.files)) {
    counts.total += 1;
    switch (file.status) {
      case "pending":
        counts.pending += 1;
        break;
      case "success":
        counts.success += 1;
        break;
      case "skipped-has-cover":
        counts.skippedHasCover += 1;
        break;
      case "not-found":
        counts.notFound += 1;
        break;
      case "unsupported":
        counts.unsupported += 1;
        break;
      case "failed":
        counts.failed += 1;
        break;
    }
  }
  return counts;
}
