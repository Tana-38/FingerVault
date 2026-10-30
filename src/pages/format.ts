// Small formatting helpers shared by my pages.

/** Browser time in ms -> "14:05:09". */
export function formatTime(ms: number | null): string {
  if (ms === null) return '-'
  return new Date(ms).toLocaleTimeString()
}

/** Minutes -> "8 h 30 min", "45 min" or "0 min". */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h > 0 ? `${h} h ${m} min` : `${m} min`
}

/** Browser time in ms -> "2026-10-30 14:05:09" (used in the CSV). */
export function formatDateTime(ms: number): string {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}
