/** Accept only local, same-origin return paths, never external or protocol-relative URLs. */
export function getSafeReturnPath(value: string | null | undefined) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(value)) return null;
  try {
    const base="https://legacylinks.invalid";
    const url=new URL(value,base);
    if(url.origin!==base || url.pathname.startsWith("//") || /^\/(login|signup|auth)(\/|$)/.test(url.pathname))return null;
    return url.pathname+url.search+url.hash;
  }catch{return null;}
}

export function withReturnPath(path: string, returnPath: string | null) {
  const safe=getSafeReturnPath(returnPath);
  return safe ? `${path}?next=${encodeURIComponent(safe)}` : path;
}
