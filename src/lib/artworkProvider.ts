import PQueue from "p-queue";
import { distance } from "fastest-levenshtein";
import {
  ITUNES_RATE_LIMIT,
  ITUNES_SEARCH_ENDPOINT,
  MATCH_THRESHOLD,
  MAX_RETRIES,
  MIN_FIELD_SCORE,
  NETWORK_TIMEOUT_MS,
} from "../config.js";
import type { ArtworkMatch, TrackTags } from "../types.js";

export class ArtworkNotFoundError extends Error {
  constructor(message = "No sufficiently confident artwork match found.") {
    super(message);
    this.name = "ArtworkNotFoundError";
  }
}

interface ItunesResult {
  artistName?: string;
  collectionArtistName?: string;
  collectionName?: string;
  trackName?: string;
  artworkUrl100?: string;
  collectionType?: string;
  wrapperType?: string;
}

interface ItunesResponse {
  resultCount: number;
  results: ItunesResult[];
}

const queue = new PQueue({
  concurrency: 4,
  intervalCap: ITUNES_RATE_LIMIT.intervalCap,
  interval: ITUNES_RATE_LIMIT.interval,
});

/** Cache of normalized "artist||album" (or "artist||title") -> resolved artwork (or null = confirmed miss). */
const artworkCache = new Map<string, ArtworkMatch | null>();

export async function findArtwork(tags: TrackTags): Promise<ArtworkMatch> {
  const artist = tags.albumArtist ?? tags.artist;
  const albumCacheKey =
    artist && tags.album
      ? `album:${normalize(artist)}||${normalize(tags.album)}`
      : undefined;

  if (albumCacheKey) {
    const cached = artworkCache.get(albumCacheKey);
    if (cached) return cached;
    if (!artworkCache.has(albumCacheKey)) {
      const match = await lookupAlbum(artist!, tags.album!);
      artworkCache.set(albumCacheKey, match);
      if (match) return match;
    }
  }

  if (artist && tags.title) {
    const trackCacheKey = `track:${normalize(artist)}||${normalize(tags.title)}`;
    const cached = artworkCache.get(trackCacheKey);
    if (cached) return cached;
    if (!artworkCache.has(trackCacheKey)) {
      const match = await lookupTrack(artist, tags.title, tags.album);
      artworkCache.set(trackCacheKey, match);
      if (match) {
        // A track-level lookup resolved artwork for the whole album; reuse
        // it for the rest of the album's tracks instead of re-searching.
        if (albumCacheKey) artworkCache.set(albumCacheKey, match);
        return match;
      }
    }
  }

  throw new ArtworkNotFoundError(
    !artist
      ? "File is missing artist metadata needed to search for artwork."
      : undefined,
  );
}

async function lookupAlbum(
  artist: string,
  album: string,
): Promise<ArtworkMatch | null> {
  const response = await searchWithRetry({
    term: `${artist} ${album}`,
    entity: "album",
    limit: "5",
  });
  if (!response) return null;

  let best: { result: ItunesResult; score: number } | undefined;
  for (const result of response.results) {
    const resultArtist = result.artistName ?? result.collectionArtistName ?? "";
    const artistScore = similarity(resultArtist, artist);
    const albumScore = similarity(result.collectionName ?? "", album);

    // Both fields must independently look plausible — a perfect album-title
    // match on a completely different artist (two unrelated releases can
    // share a name) must not be accepted just because one field is perfect.
    if (artistScore < MIN_FIELD_SCORE || albumScore < MIN_FIELD_SCORE) continue;

    const score = combinedScore(artistScore, albumScore);
    if (!best || score > best.score) best = { result, score };
  }

  if (!best || best.score < MATCH_THRESHOLD || !best.result.artworkUrl100) {
    return null;
  }

  return downloadArtwork(best.result.artworkUrl100, `album:${artist} - ${album}`);
}

async function lookupTrack(
  artist: string,
  title: string,
  album: string | undefined,
): Promise<ArtworkMatch | null> {
  const response = await searchWithRetry({
    term: `${artist} ${title}`,
    entity: "song",
    limit: "5",
  });
  if (!response) return null;

  let best: { result: ItunesResult; score: number } | undefined;
  for (const result of response.results) {
    const artistScore = similarity(result.artistName ?? "", artist);
    const titleScore = similarity(result.trackName ?? "", title);

    // Artist and title must each independently look plausible — see the
    // matching comment in lookupAlbum() for why this gate exists.
    if (artistScore < MIN_FIELD_SCORE || titleScore < MIN_FIELD_SCORE) continue;

    const albumScore = album
      ? similarity(result.collectionName ?? "", album)
      : undefined;
    const score =
      albumScore === undefined
        ? combinedScore(artistScore, titleScore)
        : combinedScore(artistScore, titleScore, albumScore);
    if (!best || score > best.score) best = { result, score };
  }

  if (!best || best.score < MATCH_THRESHOLD || !best.result.artworkUrl100) {
    return null;
  }

  return downloadArtwork(best.result.artworkUrl100, `track:${artist} - ${title}`);
}

async function searchWithRetry(
  params: Record<string, string>,
): Promise<ItunesResponse | null> {
  const url = new URL(ITUNES_SEARCH_ENDPOINT);
  url.searchParams.set("media", "music");
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  return queue.add(
    async () => {
      let lastError: unknown;
      for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
        try {
          const res = await fetchWithTimeout(url);
          if (res.status === 429 || res.status >= 500) {
            throw new Error(`iTunes API returned HTTP ${res.status}`);
          }
          if (!res.ok) {
            // Client errors (other than 429) won't be fixed by retrying.
            return null;
          }
          return (await res.json()) as ItunesResponse;
        } catch (error) {
          lastError = error;
          if (attempt < MAX_RETRIES) {
            await delay(backoffMs(attempt));
          }
        }
      }
      throw lastError instanceof Error
        ? lastError
        : new Error("Failed to reach iTunes Search API.");
    },
    { throwOnTimeout: true },
  );
}

async function downloadArtwork(
  smallUrl: string,
  matchedVia: string,
): Promise<ArtworkMatch> {
  const url = upscaleArtworkUrl(smallUrl);
  let lastError: unknown;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const res = await fetchWithTimeout(new URL(url));
      if (!res.ok) throw new Error(`Artwork download failed: HTTP ${res.status}`);
      const buffer = new Uint8Array(await res.arrayBuffer());
      const mimeType = res.headers.get("content-type") ?? "image/jpeg";
      return { imageBytes: buffer, mimeType, matchedVia };
    } catch (error) {
      lastError = error;
      if (attempt < MAX_RETRIES) await delay(backoffMs(attempt));
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("Failed to download artwork.");
}

/** Requests the highest resolution Apple's CDN will serve for this artwork. */
function upscaleArtworkUrl(url: string): string {
  if (url.includes("100x100bb")) {
    return url.replace("100x100bb", "600x600bb");
  }
  return url;
}

async function fetchWithTimeout(url: URL): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NETWORK_TIMEOUT_MS);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "tagger-cli (album cover sync tool)" },
    });
  } finally {
    clearTimeout(timer);
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function backoffMs(attempt: number): number {
  return 500 * 2 ** attempt;
}

/**
 * Combines multiple 0-1 field scores into one overall score using the
 * geometric mean, so a weak field drags the whole score down instead of
 * being averaged away by a strong one (see MIN_FIELD_SCORE gating above,
 * which is the primary safeguard — this is a secondary one).
 */
function combinedScore(...scores: number[]): number {
  const product = scores.reduce((acc, s) => acc * s, 1);
  return product ** (1 / scores.length);
}

/** Normalizes strings for cache keys and comparisons (case/diacritics/punctuation-insensitive). */
function normalize(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    // Strip parenthetical/bracketed suffixes entirely: edition tags like
    // "(Deluxe)", "(Japanese Version)", "(feat. X)", "[Explicit]" etc. are
    // noise for matching purposes, not signal.
    .replace(/\([^)]*\)/g, "")
    .replace(/\[[^\]]*\]/g, "")
    // Common iTunes suffixes for single/EP releases.
    .replace(/-\s*(single|ep)\s*$/i, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Returns a 0-1 similarity score between two strings (1 = identical). */
function similarity(a: string, b: string): number {
  const na = normalize(a);
  const nb = normalize(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;

  // One title fully containing the other (e.g. "detox" vs. "detox japanese
  // version") usually indicates the same underlying release, so score it
  // highly rather than penalizing for the length difference.
  if (na.includes(nb) || nb.includes(na)) {
    const lengthRatio = Math.min(na.length, nb.length) / Math.max(na.length, nb.length);
    return 0.85 + 0.15 * lengthRatio;
  }

  const maxLen = Math.max(na.length, nb.length);
  return 1 - distance(na, nb) / maxLen;
}
