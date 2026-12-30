// Event titles are optional for named types; custom events need an explicit title.
export function lifeEventTitle(type, title) {
  const supplied = title.trim();
  if (supplied) return supplied;
  if (type === "custom") return "";
  return type.replaceAll("_"," ").split(" ").map(word=>word.charAt(0).toUpperCase()+word.slice(1)).join(" ");
}
export function upsertLifeEvent(events, saved) {
  return [...events.filter(event=>event.id!==saved.id),saved].sort((a,b)=>(b.event_date??"").localeCompare(a.event_date??""));
}
