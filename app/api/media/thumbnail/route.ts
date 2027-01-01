import {createClient} from "@/utils/supabase/server";
import {thumbnailBuckets, thumbnailSizes, type ThumbnailBucket, type ThumbnailSize} from "@/utils/images/thumbnail";
import sharp from "sharp";
import {isThumbnailImagePath} from "@/utils/images/imageFormats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function failure(status: number) {
  return new Response(null, {status, headers: {"Cache-Control": "private, no-store"}});
}

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const viewer = q.get("viewer") ?? "";
  const bucket = q.get("bucket") ?? "";
  const path = q.get("path") ?? "";
  const size = q.get("size") ?? "";
  if (!thumbnailBuckets.includes(bucket as ThumbnailBucket) ||
      !Object.prototype.hasOwnProperty.call(thumbnailSizes, size) ||
      !path || path.length > 1024 || path.split("/").some(p => !p || p === "." || p === "..") ||
      /[\\\x00-\x1f]/.test(path) || !isThumbnailImagePath(path)) return failure(400);
  const sb = await createClient();
  const {data:{user}} = await sb.auth.getUser();
  if (!user || user.id !== viewer) return failure(401);
  // Download through the caller's authenticated storage client, never a service-role key.
  // Private source authorization is enforced by existing Storage RLS.
  const storage = sb.storage.from(bucket);
  const [width,height] = thumbnailSizes[size as ThumbnailSize];
  const {data,error} = await storage.download(path);
  if (error || !data) return failure(404);
  if (data.size > 50 * 1024 * 1024) return failure(413);
  try {
    const image = await sharp(Buffer.from(await data.arrayBuffer()), {limitInputPixels: 64_000_000})
      .rotate().resize(width,height,{fit:size === "cover" ? "inside" : "cover",withoutEnlargement:true})
      .webp({quality:74}).toBuffer();
    return new Response(new Uint8Array(image), {headers:{
      "Content-Type":"image/webp",
      "Cache-Control":"private, max-age=300",
      "Vary":"Cookie",
      "X-Content-Type-Options":"nosniff",
    }});
  } catch {
    return failure(422);
  }
}
