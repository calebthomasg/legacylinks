CREATE OR REPLACE FUNCTION memory_moment_private.valid_photo_ref(b text, p text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select b in ('legacy-gallery-photos','journal-images','person-photos','home-feed-private') and p is not null and char_length(p) between 3 and 1024
 and p !~ '(^|/)\.\.?(/|$)' and p !~ '[[:cntrl:]]' and position(chr(92) in p)=0
 and p ~* '\.(jpg|jpeg|jfif|jpe|jif|png|webp|avif|heic|heif)$';
$function$
