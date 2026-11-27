/**
 * Datums worden intern bewaard als "jjjj-mm-dd" (lokale kalenderdag) en
 * tijdstippen als ISO-string. Getoond wordt altijd dd/mm/jjjj.
 */
export type IsoDate = string

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

export function toIsoDate(d: Date): IsoDate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function todayIso(now: Date = new Date()): IsoDate {
  return toIsoDate(now)
}

export function isValidIsoDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const dt = new Date(y, mo - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d
}

/** "2026-11-27" -> "27/11/2026" */
export function formatDate(iso: IsoDate): string {
  if (!isValidIsoDate(iso)) return iso
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

/** "27/11/2026" (ook 27-11-2026 of 27.11.26) -> "2026-11-27", anders null. */
export function parseDateNl(input: string): IsoDate | null {
  const m = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\s*$/.exec(input)
  if (!m) return null
  let y = Number(m[3])
  if (m[3].length === 2) y += 2000
  const iso = `${y}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`
  return isValidIsoDate(iso) ? iso : null
}

/** Tijdstip (ISO) -> "27/11/2026 14:05" in lokale tijd. */
export function formatDateTime(isoDateTime: string): string {
  const d = new Date(isoDateTime)
  if (Number.isNaN(d.getTime())) return isoDateTime
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const DAY_MS = 86_400_000

/** Aantal volledige dagen tussen twee tijdstippen (afgerond naar beneden). */
export function daysBetween(fromIso: string, now: Date = new Date()): number {
  return Math.floor((now.getTime() - new Date(fromIso).getTime()) / DAY_MS)
}

export function relativeDays(days: number): string {
  if (days <= 0) return 'vandaag'
  if (days === 1) return 'gisteren'
  return `${days} dagen geleden`
}
