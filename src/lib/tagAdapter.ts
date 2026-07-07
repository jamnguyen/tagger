import { ByteVector, File as TagFile, Picture, PictureType } from "node-taglib-sharp";
import { DRM_EXTENSIONS } from "../config.js";
import type { ArtworkMatch, TrackTags } from "../types.js";

export class DrmProtectedError extends Error {
  constructor() {
    super("File is DRM-protected (iTunes .m4p) and cannot be modified.");
    this.name = "DrmProtectedError";
  }
}

/** Reads the tags relevant to matching + cover-art detection from a file. */
export function readTrackTags(absolutePath: string, extension: string): TrackTags {
  if (DRM_EXTENSIONS.includes(extension)) {
    throw new DrmProtectedError();
  }

  const file = TagFile.createFromPath(absolutePath);
  try {
    const tag = file.tag;
    return {
      title: firstNonEmpty(tag.title),
      artist: firstNonEmpty(tag.performers?.[0]),
      albumArtist: firstNonEmpty(tag.albumArtists?.[0]),
      album: firstNonEmpty(tag.album),
      composer: firstNonEmpty(tag.composers?.[0]),
      hasEmbeddedCover: (tag.pictures?.length ?? 0) > 0,
    };
  } finally {
    file.dispose();
  }
}

/** Embeds the given artwork as the sole front-cover picture and saves the file. */
export function writeCoverArt(absolutePath: string, artwork: ArtworkMatch): void {
  const file = TagFile.createFromPath(absolutePath);
  try {
    const picture = Picture.fromFullData(
      ByteVector.fromByteArray(artwork.imageBytes),
      PictureType.FrontCover,
      artwork.mimeType,
      "Cover",
    );
    file.tag.pictures = [picture];
    file.save();
  } finally {
    file.dispose();
  }
}

function firstNonEmpty(value: string | undefined | null): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}
