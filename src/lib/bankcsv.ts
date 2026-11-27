/**
 * Inlezen van CSV-exports van banken. Geen vaste bankformaten: de gebruiker
 * kiest de kolommen; wij raden alvast op basis van de kolomkoppen.
 */
import type { ColumnMapping, DateFormat } from '../db/types'
import type { Cents } from './money'

/** RFC 4180-achtig: aanhalingstekens, "" binnen quotes, regeleinden binnen quotes. */
export function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  const s = text.replace(/^﻿/, '')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          field += '"'
          i++
        } else quoted = false
      } else field += c
    } else if (c === '"' && field === '') {
      quoted = true
    } else if (c === delimiter) {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      row.push(field)
      field = ''
      if (row.some((f) => f.trim() !== '')) rows.push(row)
      row = []
    } else field += c
  }
  row.push(field)
  if (row.some((f) => f.trim() !== '')) rows.push(row)
  return rows.map((r) => r.map((f) => f.trim()))
}

export function detectDelimiter(text: string): string {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim()).slice(0, 10)
  let best = ';'
  let bestScore = -1
  for (const d of [';', ',', '\t', '|']) {
    const counts = lines.map((l) => parseCsv(l, d)[0]?.length ?? 0)
    if (!counts.length) continue
    const min = Math.min(...counts)
    // Consistent aantal kolommen > 1 wint; bij gelijkstand het meeste kolommen.
    const consistent = counts.filter((c) => c === counts[counts.length - 1]).length
    const score = min > 1 ? consistent * 100 + counts[counts.length - 1] : 0
    if (score > bestScore) {
      best = d
      bestScore = score
    }
  }
  return best
}

/** Leest bytes als UTF-8; valt terug op Windows-1252 (oudere bankexports). */
export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const GUESS: { key: keyof ColumnMapping; words: string[] }[] = [
  { key: 'counterpartyIban', words: ['rekening tegenpartij', 'tegenrekening', 'iban tegenpartij', 'rekeningnummer tegenpartij', 'counterparty account', 'tegenpartij rekening'] },
  { key: 'counterparty', words: ['naam tegenpartij', 'tegenpartij', 'naam', 'begunstigde', 'counterparty', 'name'] },
  { key: 'description', words: ['mededeling', 'omschrijving', 'beschrijving', 'details', 'description', 'communicatie', 'vrije mededeling'] },
  { key: 'debit', words: ['debet', 'debit', 'uitgaand'] },
  { key: 'credit', words: ['credit', 'inkomend'] },
  { key: 'balance', words: ['saldo', 'balance'] },
  { key: 'amount', words: ['bedrag', 'amount'] },
  { key: 'date', words: ['uitvoeringsdatum', 'boekingsdatum', 'datum', 'date', 'valutadatum'] },
]

export function guessMapping(headers: string[]): ColumnMapping {
  const m: ColumnMapping = { date: -1, amount: null, debit: null, credit: null, counterparty: null, counterpartyIban: null, description: null, balance: null }
  const used = new Set<number>()
  const hs = headers.map(norm)
  for (const g of GUESS) {
    for (const w of g.words) {
      const idx = hs.findIndex((h, i) => !used.has(i) && (h === w || h.startsWith(`${w} `) || h.includes(w)))
      if (idx >= 0) {
        ;(m[g.key] as number) = idx
        used.add(idx)
        break
      }
    }
  }
  if (m.amount !== null && (m.debit !== null || m.credit !== null)) {
    m.debit = null
    m.credit = null
  }
  if (m.date < 0) m.date = 0
  return m
}

/** Bedrag uit een bankexport. Ondersteunt "1.234,56", "-12,50", "+3.00", "12,50-" en "(12,50)". */
export function parseAmount(raw: string, decimal: ',' | '.'): Cents | null {
  let s = raw.replace(/[\s  €]/g, '').replace(/EUR/gi, '')
  if (!s) return null
  let neg = false
  if (/^\(.*\)$/.test(s)) {
    neg = true
    s = s.slice(1, -1)
  }
  if (s.endsWith('-')) {
    neg = !neg
    s = s.slice(0, -1)
  }
  if (s.startsWith('-') || s.startsWith('−')) {
    neg = !neg
    s = s.slice(1)
  } else if (s.startsWith('+')) s = s.slice(1)
  const thousands = decimal === ',' ? '.' : ','
  s = s.split(thousands).join('')
  const parts = s.split(decimal)
  if (parts.length > 2) return null
  const [int, frac = ''] = parts
  if (!/^\d+$/.test(int || '0') || !/^\d*$/.test(frac)) return null
  if (frac.length > 2 && /[1-9]/.test(frac.slice(2))) return null
  const cents = Number(int || '0') * 100 + Number(frac.slice(0, 2).padEnd(2, '0'))
  if (!Number.isSafeInteger(cents)) return null
  return neg ? -cents : cents
}

export const DATE_FORMATS: DateFormat[] = ['dd/mm/jjjj', 'dd-mm-jjjj', 'dd.mm.jjjj', 'jjjj-mm-dd', 'jjjjmmdd', 'mm/dd/jjjj']

function valid(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export function parseDateAs(raw: string, format: DateFormat): string | null {
  const s = raw.trim().split(/[ T]/)[0]
  let m: RegExpExecArray | null
  switch (format) {
    case 'dd/mm/jjjj':
    case 'dd-mm-jjjj':
    case 'dd.mm.jjjj': {
      const sep = format[2] === '.' ? '\\.' : format[2]
      m = new RegExp(`^(\\d{1,2})${sep}(\\d{1,2})${sep}(\\d{2}|\\d{4})$`).exec(s)
      return m ? valid(+m[3], +m[2], +m[1]) : null
    }
    case 'mm/dd/jjjj':
      m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(s)
      return m ? valid(+m[3], +m[1], +m[2]) : null
    case 'jjjj-mm-dd':
      m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s)
      return m ? valid(+m[1], +m[2], +m[3]) : null
    case 'jjjjmmdd':
      m = /^(\d{4})(\d{2})(\d{2})$/.exec(s)
      return m ? valid(+m[1], +m[2], +m[3]) : null
  }
}

/** Kiest het eerste datumformaat dat alle voorbeeldwaarden kan lezen. */
export function detectDateFormat(samples: string[]): DateFormat {
  const xs = samples.filter((x) => x.trim())
  return DATE_FORMATS.find((f) => xs.length > 0 && xs.every((x) => parseDateAs(x, f) !== null)) ?? 'dd/mm/jjjj'
}

export function detectDecimal(samples: string[]): ',' | '.' {
  let comma = 0
  let dot = 0
  for (const x of samples) {
    if (/,\d{1,2}-?$/.test(x.trim())) comma++
    else if (/\.\d{1,2}-?$/.test(x.trim())) dot++
  }
  return dot > comma ? '.' : ','
}

export interface ParsedTx {
  line: number
  date: string
  amountCents: Cents
  counterparty: string
  counterpartyIban: string
  description: string
  balanceCents: Cents | null
}

export interface ParseResult {
  rows: ParsedTx[]
  errors: { line: number; message: string }[]
}

export function buildTransactions(
  table: string[][],
  opts: { mapping: ColumnMapping; hasHeader: boolean; decimal: ',' | '.'; dateFormat: DateFormat },
): ParseResult {
  const { mapping: m } = opts
  const out: ParseResult = { rows: [], errors: [] }
  const start = opts.hasHeader ? 1 : 0
  const col = (r: string[], i: number | null) => (i == null || i < 0 ? '' : (r[i] ?? ''))
  for (let k = start; k < table.length; k++) {
    const r = table[k]
    const line = k + 1
    const date = parseDateAs(col(r, m.date), opts.dateFormat)
    if (!date) {
      out.errors.push({ line, message: `Datum "${col(r, m.date)}" onleesbaar` })
      continue
    }
    let amount: Cents | null
    if (m.amount != null) {
      amount = parseAmount(col(r, m.amount), opts.decimal)
    } else {
      const d = col(r, m.debit) ? parseAmount(col(r, m.debit), opts.decimal) : 0
      const c = col(r, m.credit) ? parseAmount(col(r, m.credit), opts.decimal) : 0
      amount = d === null || c === null ? null : Math.abs(c) - Math.abs(d)
    }
    if (amount === null) {
      out.errors.push({ line, message: 'Bedrag onleesbaar' })
      continue
    }
    const balRaw = col(r, m.balance)
    out.rows.push({
      line,
      date,
      amountCents: amount,
      counterparty: col(r, m.counterparty),
      counterpartyIban: col(r, m.counterpartyIban).replace(/\s/g, '').toUpperCase(),
      description: col(r, m.description).replace(/\s+/g, ' '),
      balanceCents: balRaw ? parseAmount(balRaw, opts.decimal) : null,
    })
  }
  return out
}

/**
 * Sleutel om dubbels te herkennen. Identieke transacties op dezelfde dag
 * (bv. twee keer € 3,50 bij dezelfde bakker) krijgen een volgnummer.
 */
export function dedupeKeys(accountId: string, rows: Pick<ParsedTx, 'date' | 'amountCents' | 'counterparty' | 'description'>[]): string[] {
  const seen = new Map<string, number>()
  return rows.map((r) => {
    const base = [accountId, r.date, r.amountCents, norm(r.counterparty), norm(r.description)].join('|')
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    return `${base}|${n}`
  })
}

export async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
}

export function headerSignature(headers: string[]): string {
  return headers.map(norm).join('|')
}

export function normalizeIban(s: string): string {
  return s.replace(/\s/g, '').toUpperCase()
}

export function textMatches(needle: string, ...hay: string[]): boolean {
  const n = norm(needle)
  if (!n) return false
  return hay.some((h) => norm(h).includes(n))
}
