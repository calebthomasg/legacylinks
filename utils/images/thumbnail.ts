// Only these private buckets are eligible. The route rechecks the viewer and Storage RLS.
export const thumbnailSizes = {
  avatar: [192, 192],
  cover: [1600, 1000],
  tile: [480, 480],
  memory: [480, 320],
} as const;
export type ThumbnailSize = keyof typeof thumbnailSizes;
export const thumbnailBuckets = ["person-photos", "person-cover-photos", "journal-images", "home-feed-private", "legacy-gallery-photos"] as const;
export type ThumbnailBucket = typeof thumbnailBuckets[number];
export function thumbnailUrl(viewer: string, bucket: ThumbnailBucket, path: string | null | undefined, size: ThumbnailSize = "tile") {
  if (!path) return null;
  return "/api/media/thumbnail?" + new URLSearchParams({viewer, bucket, path, size}).toString();
}
