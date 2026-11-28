/**
 * Inkomsten worden afgeleid uit drie bronnen, zonder kopieën:
 *  - manuele inkomsten (tabel incomes)
 *  - banktransacties met categorie "inkomst"
 *  - verkopen (uit de verkoopmodule; omzet = inkomst, netto = winst)
 * Banktransacties met categorie "verkoop" of "intern" tellen NOOIT mee:
 * zo wordt een verkoop nooit dubbel geteld en is een overschrijving naar
 * jezelf geen inkomst.
 */
import type { BankTransaction, Income, IncomeKind, IncomeSource, Item, Sale } from '../db/types'
import { activeSales, daysBetweenDates, saleCostBasis, saleResult } from './calc'
import type { Cents } from './money'
import type { RealizedEvent, RewardEvent } from './crypto'
import { formatDec } from './decimal'

export const SALES_SOURCE = '__verkoop'
export const UNASSIGNED_SOURCE = '__bank'

export interface IncomeEntry {
  key: string
  date: string
  /** Bruto inkomst (bij verkoop: de verkoopprijs). */
  amountCents: Cents
  /** Winst (bij verkoop: netto na kosten en kostprijs; anders = bedrag). */
  profitCents: Cents
  sourceKey: string
  sourceName: string
  kind: IncomeKind
  origin: 'manueel' | 'bank' | 'verkoop' | 'crypto'
  refId: string
  label: string
}

export const CRYPTO_SOURCE = '__crypto'

export interface CryptoIncomeInput {
  realized: RealizedEvent[]
  rewards: RewardEvent[]
  symbols: Map<string, string>
}

export function incomeEntries(input: {
  sources: IncomeSource[]
  incomes: Income[]
  bankTx: BankTransaction[]
  items: Item[]
  sales: Sale[]
  crypto?: CryptoIncomeInput
}): IncomeEntry[] {
  const src = new Map(input.sources.map((s) => [s.id, s]))
  const out: IncomeEntry[] = []
  for (const i of input.incomes) {
    const s = src.get(i.sourceId)
    out.push({
      key: `m:${i.id}`,
      date: i.date,
      amountCents: i.amountCents,
      profitCents: i.amountCents,
      sourceKey: i.sourceId,
      sourceName: s?.name ?? 'Onbekende bron',
      kind: s?.kind ?? 'andere',
      origin: 'manueel',
      refId: i.id,
      label: i.note,
    })
  }
  for (const t of input.bankTx) {
    if (t.category !== 'inkomst' || t.amountCents <= 0) continue
    const s = t.incomeSourceId ? src.get(t.incomeSourceId) : undefined
    out.push({
      key: `b:${t.id}`,
      date: t.date,
      amountCents: t.amountCents,
      profitCents: t.amountCents,
      sourceKey: s ? s.id : UNASSIGNED_SOURCE,
      sourceName: s?.name ?? 'Bank (zonder bron)',
      kind: s?.kind ?? 'andere',
      origin: 'bank',
      refId: t.id,
      label: t.counterparty || t.description,
    })
  }
  const items = new Map(input.items.map((i) => [i.id, i]))
  const bases = new Map<string, Cents>()
  for (const it of input.items) for (const [k, v] of saleCostBasis(it, input.sales)) bases.set(k, v)
  for (const s of activeSales(input.sales)) {
    const r = saleResult(s, bases.get(s.id) ?? 0, null)
    out.push({
      key: `s:${s.id}`,
      date: s.soldAt,
      amountCents: r.revenue,
      profitCents: r.net,
      sourceKey: SALES_SOURCE,
      sourceName: 'Verkopen',
      kind: 'verkoop',
      origin: 'verkoop',
      refId: s.id,
      label: items.get(s.itemId)?.name ?? '',
    })
  }
  // Crypto: rewards (waarde bij ontvangst) en gerealiseerde winst/verlies bij verkoop, swap of fee.
  const c = input.crypto
  if (c) {
    for (const r of c.rewards) {
      // Ontvangen als betaling van een eigen bron (bv. freelance in USDC): telt onder die bron.
      const s = r.incomeSourceId ? src.get(r.incomeSourceId) : undefined
      const sym = c.symbols.get(r.assetId) ?? ''
      out.push({
        key: `cr:${r.txId}`,
        date: r.date,
        amountCents: r.eurCents,
        profitCents: r.eurCents,
        sourceKey: s ? s.id : CRYPTO_SOURCE,
        sourceName: s ? s.name : 'Crypto',
        kind: s ? s.kind : 'crypto',
        origin: 'crypto',
        refId: r.txId,
        label: s ? `ontvangen in ${formatDec(r.quantity, 8)} ${sym}`.trim() : `reward ${sym}`.trim(),
      })
    }
    for (const r of c.realized) {
      if (r.gainCents === 0) continue
      out.push({
        key: `cg:${r.txId}:${r.assetId}`,
        date: r.date,
        amountCents: r.gainCents,
        profitCents: r.gainCents,
        sourceKey: CRYPTO_SOURCE,
        sourceName: 'Crypto',
        kind: 'crypto',
        origin: 'crypto',
        refId: r.txId,
        label: `gerealiseerd ${c.symbols.get(r.assetId) ?? ''}`.trim(),
      })
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key))
}

export interface SourceTotal {
  sourceKey: string
  sourceName: string
  kind: IncomeKind
  amountCents: Cents
  profitCents: Cents
  count: number
}

export function totalsBySource(entries: IncomeEntry[], filter: (e: IncomeEntry) => boolean = () => true): SourceTotal[] {
  const m = new Map<string, SourceTotal>()
  for (const e of entries) {
    if (!filter(e)) continue
    const t = m.get(e.sourceKey) ?? { sourceKey: e.sourceKey, sourceName: e.sourceName, kind: e.kind, amountCents: 0, profitCents: 0, count: 0 }
    t.amountCents += e.amountCents
    t.profitCents += e.profitCents
    t.count++
    m.set(e.sourceKey, t)
  }
  return [...m.values()].sort((a, b) => b.amountCents - a.amountCents)
}

export function sumEntries(entries: IncomeEntry[]): { amountCents: Cents; profitCents: Cents } {
  return entries.reduce((a, e) => ({ amountCents: a.amountCents + e.amountCents, profitCents: a.profitCents + e.profitCents }), { amountCents: 0, profitCents: 0 })
}

/**
 * Mogelijke dubbels: een manuele inkomst en een bankinkomst van dezelfde
 * bron, met hetzelfde bedrag, binnen 7 dagen.
 */
export function possibleDuplicates(entries: IncomeEntry[]): Set<string> {
  // Kandidaten: manueel, bank, en crypto ontvangen voor een eigen bron (niet de algemene "Crypto"-rewards).
  const cand = entries.filter((e) => e.origin === 'manueel' || e.origin === 'bank' || (e.origin === 'crypto' && e.sourceKey !== CRYPTO_SOURCE && e.key.startsWith('cr:')))
  const out = new Set<string>()
  for (let i = 0; i < cand.length; i++) {
    for (let j = i + 1; j < cand.length; j++) {
      const a = cand[i]
      const b = cand[j]
      if (a.origin === b.origin || a.sourceKey !== b.sourceKey) continue
      if (Math.abs(daysBetweenDates(a.date, b.date) ?? 99) > 7) continue
      // Crypto-waarde is een schatting aan dagkoers: 2% marge (min. € 1). Anders exact.
      const crypto = a.origin === 'crypto' || b.origin === 'crypto'
      const tol = crypto ? Math.max(100, Math.round(Math.max(a.amountCents, b.amountCents) * 0.02)) : 0
      if (Math.abs(a.amountCents - b.amountCents) <= tol) {
        out.add(a.key)
        out.add(b.key)
      }
    }
  }
  return out
}

/**
 * Interne overschrijvingen: een uitgaande en inkomende transactie met
 * hetzelfde bedrag op twee eigen rekeningen binnen 3 dagen, of een
 * tegenrekening die een eigen rekening is.
 */
export function detectInternal(txs: BankTransaction[], ownIbans: string[]): Set<string> {
  const own = new Set(ownIbans.map((i) => i.replace(/\s/g, '').toUpperCase()).filter(Boolean))
  const out = new Set<string>()
  for (const t of txs) if (t.counterpartyIban && own.has(t.counterpartyIban)) out.add(t.id)
  const outgoing = txs.filter((t) => t.amountCents < 0)
  const usedIn = new Set<string>()
  for (const o of outgoing) {
    const match = txs.find(
      (i) =>
        i.amountCents === -o.amountCents &&
        i.accountId !== o.accountId &&
        !usedIn.has(i.id) &&
        Math.abs(daysBetweenDates(o.date, i.date) ?? 99) <= 3,
    )
    if (match) {
      usedIn.add(match.id)
      out.add(o.id)
      out.add(match.id)
    }
  }
  return out
}

/** Terugkerende maandelijkse bronnen waarvoor deze maand nog niets binnen is, na de verwachte dag (+3). */
export function missingRecurring(sources: IncomeSource[], entries: IncomeEntry[], today: string): IncomeSource[] {
  const month = today.slice(0, 7)
  const day = Number(today.slice(8, 10))
  return sources.filter(
    (s) =>
      !s.archived &&
      s.recurrence === 'maandelijks' &&
      s.expectedDay != null &&
      day > Math.min(28, s.expectedDay) + 3 &&
      !entries.some((e) => e.sourceKey === s.id && e.date.startsWith(month)),
  )
}

/** Mogelijke verkopen voor een inkomende banktransactie (bv. uitbetaling Vinted). */
export function suggestSalesForTx(tx: BankTransaction, sales: Sale[]): Sale[] {
  return activeSales(sales)
    .map((s) => ({ s, diff: Math.abs(s.salePriceCents - s.platformFeeCents - tx.amountCents), days: Math.abs(daysBetweenDates(s.soldAt, tx.date) ?? 999) }))
    .filter((x) => x.days <= 21 && x.diff <= Math.max(100, Math.round(x.s.salePriceCents * 0.15)))
    .sort((a, b) => a.diff - b.diff || a.days - b.days)
    .map((x) => x.s)
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + delta, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december']
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}
