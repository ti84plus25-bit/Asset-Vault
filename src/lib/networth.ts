/**
 * Totaal vermogen en de dagelijkse evolutie (max. één snapshot per dag).
 */
import type { Account, Item, Sale } from '../db/types'
import { inventoryTotals } from './calc'
import type { IncomeEntry } from './income'
import { shiftMonth } from './income'

export interface NetWorth {
  bankCents: number
  cryptoCents: number
  stockCostCents: number
  stockExpectedCents: number
  personalCents: number
}

export interface Snapshot extends NetWorth {
  /** jjjj-mm-dd, primaire sleutel: één per dag. */
  date: string
  updatedAt: string
}

export function computeNetWorth(input: { accounts: Account[]; items: Item[]; sales: Sale[]; cryptoCents: number }): NetWorth {
  const stock = inventoryTotals(input.items, input.sales, 'verkopen')
  const personal = inventoryTotals(input.items, input.sales, 'persoonlijk')
  return {
    bankCents: input.accounts.filter((a) => !a.archived).reduce((s, a) => s + a.balanceCents, 0),
    cryptoCents: input.cryptoCents,
    stockCostCents: stock.costCents,
    stockExpectedCents: stock.expectedCents,
    personalCents: personal.expectedCents,
  }
}

/** Totaal: bank + crypto + voorraad (verwacht of aan aankoopwaarde) + optioneel persoonlijke assets. */
export function totalOf(n: NetWorth, opts: { includePersonal: boolean; stockAt: 'verwacht' | 'aankoop' }): number {
  return n.bankCents + n.cryptoCents + (opts.stockAt === 'verwacht' ? n.stockExpectedCents : n.stockCostCents) + (opts.includePersonal ? n.personalCents : 0)
}

export function sameValues(a: NetWorth, b: NetWorth): boolean {
  return (
    a.bankCents === b.bankCents &&
    a.cryptoCents === b.cryptoCents &&
    a.stockCostCents === b.stockCostCents &&
    a.stockExpectedCents === b.stockExpectedCents &&
    a.personalCents === b.personalCents
  )
}

export type Range = '30d' | '90d' | '1j' | 'alles'

export function rangeStart(range: Range, today: string): string | null {
  if (range === 'alles') return null
  const d = new Date(`${today}T00:00:00Z`)
  if (range === '30d') d.setUTCDate(d.getUTCDate() - 30)
  if (range === '90d') d.setUTCDate(d.getUTCDate() - 90)
  if (range === '1j') d.setUTCFullYear(d.getUTCFullYear() - 1)
  return d.toISOString().slice(0, 10)
}

export interface SeriesPoint {
  date: string
  value: number
}

export function evolution(snapshots: Snapshot[], range: Range, today: string, opts: { includePersonal: boolean; stockAt: 'verwacht' | 'aankoop' }): SeriesPoint[] {
  const start = rangeStart(range, today)
  return [...snapshots]
    .filter((s) => !start || s.date >= start)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((s) => ({ date: s.date, value: totalOf(s, opts) }))
}

export interface MonthTotal {
  month: string
  amountCents: number
  profitCents: number
}

/** De laatste `count` maanden t.e.m. `endMonth`, ook maanden zonder inkomsten. */
export function monthlyTotals(entries: IncomeEntry[], endMonth: string, count = 12): MonthTotal[] {
  const months = Array.from({ length: count }, (_, i) => shiftMonth(endMonth, i - count + 1))
  const map = new Map(months.map((m) => [m, { month: m, amountCents: 0, profitCents: 0 }]))
  for (const e of entries) {
    const t = map.get(e.date.slice(0, 7))
    if (!t) continue
    t.amountCents += e.amountCents
    t.profitCents += e.profitCents
  }
  return months.map((m) => map.get(m)!)
}

/** Mooie, ronde schaalwaarden voor een as (0 inbegrepen). */
export function niceTicks(min: number, max: number, count = 4): number[] {
  const lo = Math.min(0, min)
  const hi = Math.max(0, max)
  if (hi === lo) return [0, hi === 0 ? 100 : hi]
  const raw = (hi - lo) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((f) => f * mag).find((s) => s >= raw) ?? 10 * mag
  const start = Math.floor(lo / step) * step
  const out: number[] = []
  for (let v = start; v <= hi + step * 0.0001; v += step) out.push(Math.round(v))
  if (out[out.length - 1] < hi) out.push(out[out.length - 1] + step)
  return out
}

/** Compacte euro voor assen: 1.250 -> "1.250", 12.500 -> "12,5k", 1.200.000 -> "1,2 mln". Waarde in centen. */
export function compactEuro(cents: number): string {
  const e = cents / 100
  const a = Math.abs(e)
  const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace('.', ','))
  if (a >= 1_000_000) return `${fmt(Math.round(e / 100_000) / 10)} mln`
  if (a >= 10_000) return `${fmt(Math.round(e / 100) / 10)}k`
  return Math.round(e).toLocaleString('nl-BE')
}
