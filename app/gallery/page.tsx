import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import AppShell from "@/components/layout/AppShell";
import ImageGallery from "@/components/gallery/ImageGallery";
import TrailheadGallery from "@/components/gallery/TrailheadGallery";
import Link from "next/link";
import {thumbnailUrl} from "@/utils/images/thumbnail";
import {signStoragePaths} from "@/utils/images/signStoragePaths";
import { getProfileNavHref } from "@/utils/people/getProfileNavHref";

const PAGE_SIZE=24;
export default async function GalleryPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const params=await searchParams;
  const raw=Number(params.page??0);
  const page=Number.isSafeInteger(raw)&&raw>=0&&raw<10000?raw:0;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/gallery");

  const [profileHref,{data:profile},{data:allRows,error}]=await Promise.all([getProfileNavHref(user.id),supabase.from("profiles").select("first_name,last_name").eq("id",user.id).single(),supabase.from("journal_entry_images").select(`id, storage_path, file_name, created_at, journal_entries (id, title, entry_date, created_at)`).eq("user_id", user.id).order("created_at", { ascending: false }).order("id",{ascending:false}).range(page*PAGE_SIZE,(page+1)*PAGE_SIZE)]);
  const imageRows=(allRows??[]).slice(0,PAGE_SIZE);
  if (error) console.error("Gallery image query error:", error.message);

  const focus=typeof params.image==="string"&&/^[a-f0-9-]{36}$/i.test(params.image)?params.image:undefined;
  if(focus&&!imageRows.some(row=>row.id===focus)){
    const {data}=await supabase.from("journal_entry_images").select(`id, storage_path, file_name, created_at, journal_entries (id, title, entry_date, created_at)`).eq("user_id",user.id).eq("id",focus).maybeSingle();
    if(data)imageRows.unshift(data);
  }
  const imageIds = (imageRows ?? []).map((image) => image.id);
  const [{data:imageLikes},{data:commentRows}]=await Promise.all([imageIds.length ? supabase.from("journal_image_likes").select("image_id, user_id").in("image_id", imageIds) : { data: [] },imageIds.length ? supabase.from("journal_image_comments").select("id, image_id, user_id, parent_comment_id, body, created_at").in("image_id", imageIds).order("created_at", { ascending: true }) : { data: [] }]);
  const commentIds = (commentRows ?? []).map((comment) => comment.id);
  const commentAuthorIds = Array.from(new Set((commentRows ?? []).map((comment) => comment.user_id)));
  const { data: commentLikes } = commentIds.length ? await supabase.from("journal_image_comment_likes").select("comment_id, user_id").in("comment_id", commentIds) : { data: [] };
  const { data: commentAuthors } = commentAuthorIds.length ? await supabase.from("profiles").select("id, first_name, last_name").in("id", commentAuthorIds) : { data: [] };

  const authorNamesById = new Map((commentAuthors ?? []).map((author) => [author.id, [author.first_name, author.last_name].filter(Boolean).join(" ") || "LegacyLink user"]));
  const imageLikesByImageId = new Map<string, Set<string>>();
  (imageLikes ?? []).forEach((like) => { if (!imageLikesByImageId.has(like.image_id)) imageLikesByImageId.set(like.image_id, new Set()); imageLikesByImageId.get(like.image_id)?.add(like.user_id); });
  const commentLikesByCommentId = new Map<string, Set<string>>();
  (commentLikes ?? []).forEach((like) => { if (!commentLikesByCommentId.has(like.comment_id)) commentLikesByCommentId.set(like.comment_id, new Set()); commentLikesByCommentId.get(like.comment_id)?.add(like.user_id); });
  const commentsByImageId = new Map<string, { id:string; imageId:string; userId:string; parentCommentId:string|null; body:string; createdAt:string; authorName:string; likeCount:number; isLikedByCurrentUser:boolean }[]>();
  (commentRows ?? []).forEach((comment) => { const likes = commentLikesByCommentId.get(comment.id) ?? new Set(); const comments = commentsByImageId.get(comment.image_id) ?? []; comments.push({ id:comment.id, imageId:comment.image_id, userId:comment.user_id, parentCommentId:comment.parent_comment_id, body:comment.body, createdAt:comment.created_at, authorName:authorNamesById.get(comment.user_id) ?? "LegacyLink user", likeCount:likes.size, isLikedByCurrentUser:likes.has(user.id) }); commentsByImageId.set(comment.image_id, comments); });

  const urls=await signStoragePaths(supabase,"journal-images",imageRows.map(image=>image.storage_path),3600);
  const galleryImages = imageRows.map((image) => {
    const entry = Array.isArray(image.journal_entries) ? image.journal_entries[0] : image.journal_entries;
    return { id:image.id, signedUrl:urls.get(image.storage_path)??null, thumbnailUrl:thumbnailUrl(user.id,"journal-images",image.storage_path), fileName:image.file_name, dateAdded:image.created_at, entryId:entry?.id ?? null, entryTitle:entry?.title ?? "Untitled journal entry", entryCreatedAt:entry?.entry_date ?? entry?.created_at ?? null, likeCount:imageLikesByImageId.get(image.id)?.size ?? 0, isLikedByCurrentUser:imageLikesByImageId.get(image.id)?.has(user.id) ?? false, comments:commentsByImageId.get(image.id) ?? [] };
  });

  const { data: trailRows, error: trailError } = await supabase.from("gallery_media").select("id, storage_bucket, storage_path, file_name, created_at, treasure_box_id, caches(title)").eq("user_id", user.id).eq("source_type", "trailhead_find").order("created_at", { ascending:false });
  if (trailError) console.error("Trailhead gallery query error:", trailError.message);

  const trailheadImages = (trailRows ?? []).map((image) => {
    const storage = supabase.storage.from(image.storage_bucket);
    const publicResult = storage.getPublicUrl(image.storage_path);
    const publicUrl = publicResult.data.publicUrl;
    const treasure = Array.isArray(image.caches) ? image.caches[0] : image.caches;
    return { id:image.id, signedUrl:publicUrl, thumbnailUrl:publicUrl, fileName:image.file_name, dateAdded:image.created_at, treasureBoxId:image.treasure_box_id, treasureBoxTitle:treasure?.title ?? "Trailhead treasure box" };
  });

  const currentUserName = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") || user.email || "You";

  return <AppShell active="gallery" userEmail={user.email} profileHref={profileHref}>
    <section className="mx-auto max-w-6xl px-6 py-10">
      <div><p className="text-sm font-semibold uppercase tracking-wide text-night-sky/60">Gallery</p><h1 className="mt-2 text-4xl font-bold tracking-tight text-night-sky">Your photos</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-night-sky/70">The pictures you collect across LegacyLink, from journal entries to the adventures you find on Trailhead.</p></div>
      <div className="mt-10"><TrailheadGallery images={trailheadImages} />{focus&&!imageIds.includes(focus)&&<p role="status">This image is unavailable.</p>}<ImageGallery key={focus??page} initialImage={focus} images={galleryImages} currentUserId={user.id} currentUserName={currentUserName} /><nav aria-label="Journal photo pages" className="mt-6 flex gap-3">{page>0&&<Link prefetch={false} className="button-secondary" href={`/gallery?page=${page-1}`}>Previous photos</Link>}{(allRows?.length??0)>PAGE_SIZE&&<Link prefetch={false} className="button-secondary" href={`/gallery?page=${page+1}`}>More photos</Link>}</nav></div>
    </section>
  </AppShell>;
}

