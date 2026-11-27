/**
 * Alle berekeningen voor voorraad en verkoop. Pure functies, alles in
 * gehele centen. Verhoudingen (marge, ROI) zijn gewone getallen en worden
 * enkel getoond, nooit opgeteld als geld.
 */
import type { Item, Listing, Sale } from '../db/types'
import type { Cents } from './money'

const DAY_MS = 86_400_000

/**
 * Verdeelt een totaalbedrag exact over gewichten (grootste-restmethode).
 * De som van het resultaat is altijd exact `total`.
 */
export function splitCents(total: Cents, weights: number[]): Cents[] {
  if (!Number.isSafeInteger(total)) throw new RangeError('Totaal moet een geheel aantal centen zijn')
  if (weights.length === 0) return []
  if (weights.some((w) => !(w >= 0) || !Number.isFinite(w))) throw new RangeError('Ongeldig gewicht')
  let ws = weights
  let sum = ws.reduce((a, b) => a + b, 0)
  if (sum === 0) {
    ws = weights.map(() => 1)
    sum = ws.length
  }
  const sign = total < 0 ? -1 : 1
  const abs = Math.abs(total)
  const raw = ws.map((w) => (abs * w) / sum)
  const base = raw.map(Math.floor)
  let rest = abs - base.reduce((a, b) => a + b, 0)
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i)
  for (const { i } of order) {
    if (rest <= 0) break
    base[i]++
    rest--
  }
  return base.map((c) => c * sign)
}

export function itemTotalCost(item: Pick<Item, 'purchasePriceCents' | 'extraCostsCents'>): Cents {
  return item.purchasePriceCents + item.extraCostsCents
}

export function activeSales(sales: Sale[]): Sale[] {
  return sales.filter((s) => !s.returnedAt)
}

export function soldUnits(itemId: string, sales: Sale[]): number {
  return activeSales(sales)
    .filter((s) => s.itemId === itemId)
    .reduce((a, s) => a + s.quantity, 0)
}

export function remainingUnits(item: Pick<Item, 'id' | 'quantity' | 'status'>, sales: Sale[]): number {
  if (item.status === 'geretourneerd') return 0
  return Math.max(0, item.quantity - soldUnits(item.id, sales))
}

/**
 * Kostprijs per verkoop: de totale kost van het item wordt verdeeld over de
 * verkochte stuks, cumulatief afgerond zodat bij volledige verkoop de som
 * exact de totale kost is. Teruggestuurde verkopen tellen niet mee.
 */
export function saleCostBasis(item: Item, sales: Sale[]): Map<string, Cents> {
  const total = itemTotalCost(item)
  const q = Math.max(1, item.quantity)
  const mine = activeSales(sales)
    .filter((s) => s.itemId === item.id)
    .sort((a, b) => a.soldAt.localeCompare(b.soldAt) || a.createdAt.localeCompare(b.createdAt))
  const out = new Map<string, Cents>()
  let before = 0
  for (const s of mine) {
    const after = Math.min(q, before + s.quantity)
    out.set(s.id, Math.round((total * after) / q) - Math.round((total * before) / q))
    before = after
  }
  return out
}

export interface SaleResult {
  revenue: Cents
  costs: Cents
  costBasis: Cents
  net: Cents
  /** net / omzet; null bij omzet 0. */
  margin: number | null
  /** net / kostprijs; null bij kostprijs 0. */
  roi: number | null
  /** Dagen van eerste listing (of aankoop) tot verkoop. */
  days: number | null
}

export function saleCosts(s: Pick<Sale, 'shippingCents' | 'platformFeeCents' | 'otherCostsCents'>): Cents {
  return s.shippingCents + s.platformFeeCents + s.otherCostsCents
}

export function daysBetweenDates(from: string, to: string): number | null {
  const a = Date.parse(`${from}T00:00:00Z`)
  const b = Date.parse(`${to}T00:00:00Z`)
  if (Number.isNaN(a) || Number.isNaN(b)) return null
  return Math.round((b - a) / DAY_MS)
}

export function saleResult(
  sale: Pick<Sale, 'salePriceCents' | 'shippingCents' | 'platformFeeCents' | 'otherCostsCents' | 'soldAt'>,
  costBasis: Cents,
  startDate: string | null,
): SaleResult {
  const revenue = sale.salePriceCents
  const costs = saleCosts(sale)
  const net = revenue - costs - costBasis
  return {
    revenue,
    costs,
    costBasis,
    net,
    margin: revenue !== 0 ? net / revenue : null,
    roi: costBasis !== 0 ? net / costBasis : null,
    days: startDate ? daysBetweenDates(startDate, sale.soldAt) : null,
  }
}

/** Startdatum voor "dagen tot verkoop": eerste listing, anders aankoopdatum. */
export function saleStartDate(item: Item, listings: Listing[]): string | null {
  const dates = listings.filter((l) => l.itemId === item.id).map((l) => l.listedAt).sort()
  return dates[0] ?? item.purchaseDate ?? null
}

export interface InventoryTotals {
  /** Aantal items met nog stuks in bezit. */
  count: number
  units: number
  /** Resterende aankoopwaarde (incl. extra kosten), pro rata de resterende stuks. */
  costCents: Cents
  /** Verwachte verkoopwaarde van de resterende stuks (items zonder schatting: aankoopwaarde). */
  expectedCents: Cents
  /** Items zonder geschatte waarde. */
  missingEstimate: number
}

export function inventoryTotals(items: Item[], sales: Sale[], type: Item['type'] = 'verkopen'): InventoryTotals {
  const t: InventoryTotals = { count: 0, units: 0, costCents: 0, expectedCents: 0, missingEstimate: 0 }
  for (const item of items) {
    if (item.type !== type || item.status === 'geretourneerd' || item.status === 'afgerond') continue
    const left = remainingUnits(item, sales)
    if (left <= 0) continue
    const q = Math.max(1, item.quantity)
    const cost = itemTotalCost(item)
    const sold = q - left
    const remainingCost = cost - (Math.round((cost * sold) / q))
    t.count++
    t.units += left
    t.costCents += remainingCost
    if (item.estimatedValueCents == null) {
      t.missingEstimate++
      t.expectedCents += remainingCost
    } else {
      t.expectedCents += item.estimatedValueCents * left
    }
  }
  return t
}

export interface SalesSummary {
  count: number
  revenue: Cents
  costs: Cents
  costBasis: Cents
  net: Cents
}

export function summarizeSales(items: Item[], sales: Sale[], filter: (s: Sale) => boolean = () => true): SalesSummary {
  const byId = new Map(items.map((i) => [i.id, i]))
  const out: SalesSummary = { count: 0, revenue: 0, costs: 0, costBasis: 0, net: 0 }
  const bases = new Map<string, Cents>()
  for (const item of items) for (const [k, v] of saleCostBasis(item, sales)) bases.set(k, v)
  for (const s of activeSales(sales)) {
    if (!filter(s) || !byId.has(s.itemId)) continue
    const r = saleResult(s, bases.get(s.id) ?? 0, null)
    out.count++
    out.revenue += r.revenue
    out.costs += r.costs
    out.costBasis += r.costBasis
    out.net += r.net
  }
  return out
}

/** 0.1234 -> "12,3 %" */
export function formatPercent(ratio: number | null): string {
  if (ratio == null || !Number.isFinite(ratio)) return '–'
  return `${(ratio * 100).toFixed(1).replace('.', ',').replace('-0,0', '0,0')} %`
}
