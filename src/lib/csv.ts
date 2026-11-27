/**
 * CSV voor Excel in België: puntkomma als scheidingsteken, decimale komma,
 * datums dd/mm/jjjj, UTF-8 met BOM zodat accenten goed tonen.
 */
export interface Column<T> {
  header: string
  value: (row: T) => string | number | null | undefined
}

function cell(v: string | number | null | undefined): string {
  if (v == null) return ''
  const s = String(v)
  // Formule-injectie voorkomen (=, +, -, @ aan het begin van tekst)
  const safe = typeof v === 'string' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return /[;"\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function toCsv<T>(rows: T[], columns: Column<T>[]): string {
  const lines = [columns.map((c) => cell(c.header)).join(';')]
  for (const r of rows) lines.push(columns.map((c) => cell(c.value(r))).join(';'))
  return `﻿${lines.join('\r\n')}\r\n`
}

/** Bedrag voor CSV: 123456 -> "1234,56" (zonder duizendtallen, zodat Excel het als getal leest). */
export function csvAmount(cents: number | null | undefined): string {
  if (cents == null) return ''
  const neg = cents < 0
  const a = Math.abs(cents)
  return `${neg ? '-' : ''}${Math.floor(a / 100)},${String(a % 100).padStart(2, '0')}`
}
