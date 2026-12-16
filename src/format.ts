export const usd = (v: number) => `${v < 0 ? "−" : ""}$${Math.abs(Math.round(v)).toLocaleString("en-US")}`;

/** Short dollars for charts and sentences: $4.0B, $37.3M, $820K. */
export function usdShort(v: number): string {
  if (v < 0) return `−${usdShort(-v)}`;
  const step = (n: number, unit: string) => `$${n >= 100 ? Math.round(n) : n.toFixed(1)}${unit}`;
  if (v >= 1e9) return step(v / 1e9, "B");
  if (v >= 1e6) return step(v / 1e6, "M");
  if (v >= 1e3) return step(v / 1e3, "K");
  return `$${Math.round(v)}`;
}

export const percent = (share: number) => `${Math.round(share * 100)}%`;
export const countyName = (c: string | null) => (c ? `${c} County` : "County not given");

const utcDay = (date: string, year?: "numeric") => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d)).toLocaleDateString("en-US", { month: "short", day: "numeric", year, timeZone: "UTC" });
};

export const longDate = (date: string) => utcDay(date, "numeric");

/** "2026-12-16T00:00:00" is NASA's stamp for the overnight pass, at about 1:30 am local time. */
export function passLabel(pass: string): string {
  const [date = "", time = ""] = pass.split("T");
  return `${utcDay(date)}, ${time.startsWith("12") ? "afternoon pass (about 1:30 pm)" : "overnight pass (about 1:30 am)"}`;
}

export const clock = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });

export const acres = (sqKm: number) => Math.round((sqKm * 247.105) / 10) * 10;
