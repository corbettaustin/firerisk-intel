const HOUR = 3_600_000;

/** Counts AI memos in memory: 5 per visitor per hour and 100 per UTC day in total. A restart resets both. */
export class MemoLimits {
  private visitors = new Map<string, number[]>();
  private day = "";
  private used = 0;

  constructor(private now: () => number = Date.now, private perVisitor = 5, private perDay = 100) {}

  take(visitor: string): "ok" | "visitor" | "day" {
    const now = this.now();
    const today = new Date(now).toISOString().slice(0, 10);
    if (today !== this.day) {
      this.day = today;
      this.used = 0;
      // Forget visitors whose hour is over, and keep the rest, so midnight doesn't reset the hourly limit.
      for (const [v, times] of this.visitors) if (times.every((t) => now - t >= HOUR)) this.visitors.delete(v);
    }
    const recent = (this.visitors.get(visitor) ?? []).filter((t) => now - t < HOUR);
    if (recent.length >= this.perVisitor) return "visitor";
    if (this.used >= this.perDay) return "day";
    this.visitors.set(visitor, [...recent, now]);
    this.used++;
    return "ok";
  }
}
