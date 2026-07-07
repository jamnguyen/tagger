import path from "node:path";
import { fileURLToPath } from "node:url";

const moduleDir = path.dirname(fileURLToPath(import.meta.url));

/**
 * `npm start` runs the plain `tsc` output (dev build). The standalone,
 * double-clickable release build is produced by esbuild, which bakes this
 * flag in at build time via `--define` (see `scripts/build-release.mjs`),
 * so the release binary knows its own build type without depending on any
 * environment variable being set at launch (Finder double-clicks don't
 * pass along a shell environment).
 */
export const IS_RELEASE_BUILD = process.env.TAGGER_RELEASE_BUILD === "1";

/**
 * In dev, the project root is one level up from the compiled module's
 * directory (`dist/`). Not meaningful for the release build, which instead
 * scans the current working directory (see SONGS_FOLDER_PATH below).
 */
export const APP_ROOT = path.resolve(moduleDir, "..");

/** Dev-only: folder (next to the project) where test songs are dropped. */
export const SONGS_FOLDER_NAME = "music";

/**
 * The folder that gets scanned for audio files.
 * - Dev build: a fixed `music/` folder next to the project, so it doesn't
 *   collide with real files while iterating on the code.
 * - Release build: the current working directory — the idea is you copy
 *   the single release file directly into your music folder and run it
 *   from there (or `cd` into that folder before running it).
 */
export const SONGS_FOLDER_PATH = IS_RELEASE_BUILD
  ? (process.env.TAGGER_RELEASE_CWD ?? process.cwd())
  : path.join(APP_ROOT, SONGS_FOLDER_NAME);

/** Hidden file used to persist batch-job progress for pause/resume. */
export const STATE_FILE_NAME = ".tagger-state.json";
export const STATE_FILE_PATH = path.join(SONGS_FOLDER_PATH, STATE_FILE_NAME);

/** Extensions node-taglib-sharp can read/write embedded artwork for. */
export const SUPPORTED_EXTENSIONS = [
  ".mp3",
  ".m4a",
  ".m4b",
  ".mp4",
  ".flac",
  ".wma",
  ".ogg",
  ".oga",
  ".wav",
  ".aiff",
  ".aif",
  ".ape",
];

/** Known DRM-protected iTunes format that cannot be modified. */
export const DRM_EXTENSIONS = [".m4p"];

/** All extensions the scanner should notice (supported + known-unsupported). */
export const RECOGNIZED_EXTENSIONS = [
  ...SUPPORTED_EXTENSIONS,
  ...DRM_EXTENSIONS,
];

export const ITUNES_SEARCH_ENDPOINT = "https://itunes.apple.com/search";

/** Stay comfortably under Apple's informal ~20 req/min throttle. */
export const ITUNES_RATE_LIMIT = {
  intervalCap: 15,
  interval: 60_000,
};

export const NETWORK_TIMEOUT_MS = 10_000;
export const MAX_RETRIES = 2;

/** Minimum combined similarity score (0-1) to accept an artwork match. */
export const MATCH_THRESHOLD = 0.55;

/**
 * Minimum similarity (0-1) required on EACH field (artist, and title/album)
 * for a candidate to be considered at all — regardless of the combined
 * score. This prevents a coincidental exact match on one field (e.g. two
 * unrelated albums both named "Detox") from masking a totally different
 * artist and producing a confidently wrong match.
 */
export const MIN_FIELD_SCORE = 0.45;
