import type { SupabaseClient } from "@supabase/supabase-js";

export async function signStoragePaths(client: SupabaseClient, bucket: string, paths: string[], seconds: number) {
  const unique = [...new Set(paths)];
  const urls = new Map<string, string>();
  for (let start = 0; start < unique.length; start += 100) {
    const { data } = await client.storage.from(bucket).createSignedUrls(unique.slice(start, start + 100), seconds);
    for (const row of data ?? []) {
      if (row.path && row.signedUrl) urls.set(row.path, row.signedUrl);
    }
  }
  return urls;
}
