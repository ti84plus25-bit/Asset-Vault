/**
 * Crypto-CSV: vrije kolomkeuze (zoals bij de bankimport) of het eigen
 * sjabloon van de app. Munten worden op symbool gekoppeld.
 */
import type { CryptoTxType, DateFormat } from '../db/types'
import { parseAmount, parseDateAs } from './bankcsv'
import { decToString, parseDec } from './decimal'

export interface CryptoMapping {
  date: number
  type: number | null
  asset: number
  quantity: number
  eur: number | null
  fee: number | null
  toAsset: number | null
  toQuantity: number | null
  note: number | null
}

export const CRYPTO_TEMPLATE_HEADER = 'datum;type;munt;aantal;eur;fee_eur;naar_munt;naar_aantal;notitie'
export const CRYPTO_TEMPLATE = `﻿${CRYPTO_TEMPLATE_HEADER}\r\n01/11/2026;koop;BTC;0,01;600,00;1,50;;;voorbeeld\r\n05/11/2026;reward;ETH;0,002;5,00;;;;staking\r\n10/11/2026;swap;BTC;0,005;300,00;0,50;ETH;0,1;\r\n`

function norm(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

const GUESS: { key: keyof CryptoMapping; words: string[] }[] = [
  { key: 'toQuantity', words: ['naar aantal', 'received amount', 'ontvangen aantal', 'buy amount'] },
  { key: 'toAsset', words: ['naar munt', 'received currency', 'ontvangen munt', 'buy currency'] },
  { key: 'fee', words: ['fee eur', 'fee', 'kosten', 'commission'] },
  { key: 'date', words: ['datum', 'date', 'timestamp', 'tijd', 'time'] },
  { key: 'type', words: ['type', 'soort', 'transaction type', 'operation'] },
  { key: 'quantity', words: ['aantal', 'amount', 'quantity', 'hoeveelheid'] },
  { key: 'asset', words: ['munt', 'currency', 'asset', 'coin', 'symbol', 'valuta'] },
  { key: 'eur', words: ['eur', 'waarde', 'value', 'total', 'totaal', 'bedrag'] },
  { key: 'note', words: ['notitie', 'note', 'omschrijving', 'description'] },
]

export function guessCryptoMapping(headers: string[]): CryptoMapping {
  const m: CryptoMapping = { date: 0, type: null, asset: 1, quantity: 2, eur: null, fee: null, toAsset: null, toQuantity: null, note: null }
  const hs = headers.map(norm)
  const used = new Set<number>()
  for (const g of GUESS) {
    for (const w of g.words) {
      const i = hs.findIndex((h, k) => !used.has(k) && (h === w || h.startsWith(`${w} `) || (w.length > 3 && h.includes(w))))
      if (i >= 0) {
        ;(m[g.key] as number) = i
        used.add(i)
        break
      }
    }
  }
  return m
}

const TYPE_WORDS: [CryptoTxType, string[]][] = [
  ['koop', ['koop', 'kopen', 'buy', 'purchase', 'aankoop', 'bought']],
  ['verkoop', ['verkoop', 'verkopen', 'sell', 'sale', 'sold']],
  ['swap', ['swap', 'trade', 'convert', 'conversie', 'ruil', 'exchange']],
  ['reward', ['reward', 'staking', 'stake', 'interest', 'rente', 'airdrop', 'beloning', 'bonus', 'earn']],
  ['fee', ['fee', 'kosten']],
]

export function normalizeType(raw: string): CryptoTxType | null {
  const n = norm(raw)
  for (const [t, words] of TYPE_WORDS) if (words.some((w) => n === w || n.startsWith(`${w} `) || n.endsWith(` ${w}`))) return t
  return null
}

export interface ParsedCryptoRow {
  line: number
  date: string
  type: CryptoTxType
  symbol: string
  quantity: string
  eurCents: number
  feeEurCents: number
  toSymbol: string | null
  toQuantity: string | null
  note: string
}

export function buildCryptoRows(
  table: string[][],
  o: { mapping: CryptoMapping; hasHeader: boolean; decimal: ',' | '.'; dateFormat: DateFormat; defaultType: CryptoTxType },
): { rows: ParsedCryptoRow[]; errors: { line: number; message: string }[] } {
  const m = o.mapping
  const col = (r: string[], i: number | null) => (i == null || i < 0 ? '' : (r[i] ?? '').trim())
  const qtyOf = (s: string) => {
    if (!s) return null
    const cleaned = o.decimal === ',' ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
    const d = parseDec(cleaned.replace(/^-/, ''))
    return d == null ? null : decToString(d)
  }
  const rows: ParsedCryptoRow[] = []
  const errors: { line: number; message: string }[] = []
  for (let k = o.hasHeader ? 1 : 0; k < table.length; k++) {
    const r = table[k]
    const line = k + 1
    const date = parseDateAs(col(r, m.date), o.dateFormat)
    if (!date) {
      errors.push({ line, message: `Datum "${col(r, m.date)}" onleesbaar` })
      continue
    }
    const type = m.type != null ? normalizeType(col(r, m.type)) : o.defaultType
    if (!type) {
      errors.push({ line, message: `Type "${col(r, m.type)}" onbekend (transfers voer je manueel in)` })
      continue
    }
    const symbol = col(r, m.asset).toUpperCase()
    const quantity = qtyOf(col(r, m.quantity))
    if (!symbol || !quantity || quantity === '0') {
      errors.push({ line, message: 'Munt of aantal ontbreekt' })
      continue
    }
    const eurRaw = col(r, m.eur)
    const eur = eurRaw ? parseAmount(eurRaw, o.decimal) : 0
    const feeRaw = col(r, m.fee)
    const fee = feeRaw ? parseAmount(feeRaw, o.decimal) : 0
    if (eur === null || fee === null) {
      errors.push({ line, message: 'Bedrag onleesbaar' })
      continue
    }
    const toSymbol = col(r, m.toAsset).toUpperCase() || null
    const toQuantity = qtyOf(col(r, m.toQuantity))
    if (type === 'swap' && (!toSymbol || !toQuantity)) {
      errors.push({ line, message: 'Swap zonder ontvangen munt of aantal' })
      continue
    }
    rows.push({
      line,
      date,
      type,
      symbol,
      quantity,
      eurCents: Math.abs(eur),
      feeEurCents: Math.abs(fee),
      toSymbol: type === 'swap' ? toSymbol : null,
      toQuantity: type === 'swap' ? toQuantity : null,
      note: col(r, m.note),
    })
  }
  return { rows, errors }
}

export function cryptoRowKeys(walletId: string, rows: ParsedCryptoRow[]): string[] {
  const seen = new Map<string, number>()
  return rows.map((r) => {
    const base = [walletId, r.date, r.type, r.symbol, r.quantity, r.eurCents, r.toSymbol ?? '', r.toQuantity ?? ''].join('|')
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    return `${base}|${n}`
  })
}
