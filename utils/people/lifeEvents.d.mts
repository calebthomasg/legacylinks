export function lifeEventTitle(type: string, title: string): string;
export function upsertLifeEvent<T extends {id: string; event_date: string|null}>(events: T[], saved: T): T[];
