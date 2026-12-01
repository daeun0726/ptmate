const DAYS = "일월화수목금토";

export function fmtDate(d: Date | string) {
  const x = typeof d === "string" ? new Date(d) : d;
  return `${x.getMonth() + 1}월 ${x.getDate()}일 (${DAYS[x.getDay()]})`;
}

export function fmtTime(d: Date | string) {
  const x = typeof d === "string" ? new Date(d) : d;
  return `${String(x.getHours()).padStart(2, "0")}:${String(x.getMinutes()).padStart(2, "0")}`;
}

export function fmtDateTime(d: Date | string) {
  return `${fmtDate(d)} ${fmtTime(d)}`;
}

export function localDay(d: Date = new Date()) {
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 10);
}

export function dayDiff(iso: string) {
  const a = new Date(iso);
  const b = new Date();
  const s = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  return Math.round((s(a) - s(b)) / 86400000);
}

export function fmtSets(sets: { w: number | null; r: number | null }[]) {
  return sets
    .filter((s) => s.w != null || s.r != null)
    .map((s) => `${s.w ?? "-"}kg×${s.r ?? "-"}`)
    .join(", ");
}

/** "YYYY-MM-DD" 를 로컬 자정 Date로 */
export function dayToDate(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}
