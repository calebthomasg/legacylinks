// JPEG/JFIF files share the same decode path. Keep filename validation separate
// from content decoding (the thumbnail endpoint still uses the Sharp decoder).
const photoExtensions = /\.(?:jpg|jpeg|jfif|jpe|jif|png|webp|avif|heic|heif)$/i;
const thumbnailExtensions = /\.(?:jpg|jpeg|jfif|jpe|jif|png|webp|avif|heic|heif|gif|bmp|tiff?)$/i;
export const isMemoryPhotoPath = (path:string) => photoExtensions.test(path);
export const isThumbnailImagePath = (path:string) => thumbnailExtensions.test(path);
export function canonicalUploadExtension(name:string,mime:string):string|null {
 const typed:Record<string,string>={"image/jpeg":"jpg","image/jpg":"jpg","image/pjpeg":"jpg","image/jfif":"jpg","image/png":"png","image/webp":"webp","image/avif":"avif","image/heic":"heic","image/heif":"heif","image/gif":"gif","image/bmp":"bmp","image/x-ms-bmp":"bmp","image/tiff":"tiff"};
 const normalized=mime.toLowerCase().trim();
 if(Object.prototype.hasOwnProperty.call(typed,normalized))return typed[normalized];
 if(normalized&&normalized!=="application/octet-stream")return null;
 if(!isThumbnailImagePath(name))return null;
 const ext=name.slice(name.lastIndexOf(".")+1).toLowerCase();
 return /^(jpeg|jfif|jpe|jif)$/.test(ext)?"jpg":ext;
}
