import type {createClient} from "@/utils/supabase/server";
export type GalleryPhotoRow={id:string;person_id:string|null;storage_path:string;file_name:string;created_at:string};
export async function getPersonGalleryPhotos(sb:Awaited<ReturnType<typeof createClient>>,viewer:string,personId:string,limit=48,offset=0){
 // The invoker RPC checks auth.uid() and the caller's active tree record; RLS still applies.
 if(!viewer)return {photos:[] as GalleryPhotoRow[],error:"Authentication required"};
 const {data,error}=await sb.rpc("read_my_person_gallery",{subject_id:personId,requested_limit:limit,requested_offset:offset});
 return {photos:(data??[]) as GalleryPhotoRow[],error:error?.message};
}
