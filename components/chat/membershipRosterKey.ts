// A read receipt updates last_read_at and updated_at without changing the roster.
export function membershipRosterKey(row: Record<string, unknown>) {
  const fields = ["left_at", "nickname", "muted_at", "muted_until", "message_alerts", "play_sounds", "notification_tone"];
  if (!fields.every(field => Object.hasOwn(row, field))) return undefined;
  const timestamp = (value: unknown) => typeof value === "string" ? Date.parse(value) : null;
  return JSON.stringify([
    Boolean(row.left_at), row.nickname, timestamp(row.muted_at), timestamp(row.muted_until),
    row.message_alerts, row.play_sounds && row.notification_tone !== "default" ? row.notification_tone : "silent",
  ]);
}
