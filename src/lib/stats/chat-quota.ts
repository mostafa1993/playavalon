/**
 * How many questions a player may ask the stats chat a day (UTC):
 * STATS_CHAT_DAILY_LIMIT, 30 unless set. Counted in the app's memory (one app
 * process; a restart starts the day's counts again).
 */

const counts = new Map<string, { day: string; n: number }>();

export function dailyLimit(): number {
  const n = Number(process.env.STATS_CHAT_DAILY_LIMIT ?? 30);
  return Number.isInteger(n) && n > 0 ? n : 30;
}

export function takeQuestion(userId: string, now = new Date()): { ok: boolean; limit: number; left: number } {
  const limit = dailyLimit();
  const day = now.toISOString().slice(0, 10);
  const c = counts.get(userId);
  const used = c && c.day === day ? c.n : 0;
  if (used >= limit) return { ok: false, limit, left: 0 };
  counts.set(userId, { day, n: used + 1 });
  return { ok: true, limit, left: limit - used - 1 };
}
