export interface ActivityRecord { occurredAt: Date | string; type: string; userId?: number; resourceId?: number; }
export interface ActivitySummary { total: number; byType: Record<string, number>; byDay: Record<string, number>; activeUsers: number; }

export function summarizeActivity(records: ActivityRecord[], from?: Date, to?: Date): ActivitySummary {
  const selected = records.filter((item) => {
    const date = new Date(item.occurredAt);
    return Number.isFinite(date.getTime()) && (!from || date >= from) && (!to || date <= to);
  });
  const byType: Record<string, number> = {}; const byDay: Record<string, number> = {}; const users = new Set<number>();
  for (const item of selected) {
    const day = new Date(item.occurredAt).toISOString().slice(0, 10);
    byType[item.type] = (byType[item.type] ?? 0) + 1;
    byDay[day] = (byDay[day] ?? 0) + 1;
    if (item.userId !== undefined) users.add(item.userId);
  }
  return { total: selected.length, byType, byDay, activeUsers: users.size };
}
