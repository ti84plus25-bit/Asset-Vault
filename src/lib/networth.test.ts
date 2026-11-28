import { afterEach, describe, expect, it } from 'vitest'
import type { Account, Item } from '../db/types'
import { createDb, type VaultDB } from '../db/db'
import { recordSnapshot, snapshotsTable } from '../db/snapshots'
import { compactEuro, computeNetWorth, evolution, monthlyTotals, niceTicks, rangeStart, totalOf, type Snapshot } from './networth'
import type { IncomeEntry } from './income'

const acc = (p: Partial<Account>): Account => ({ id: 'a', name: 'A', kind: 'zicht', iban: '', balanceCents: 0, balanceDate: '2026-01-01', archived: false, order: 0, createdAt: '', updatedAt: '', ...p })
const item = (p: Partial<Item>): Item => ({
  id: 'i', name: 'x', category: '', condition: null, quantity: 1, purchasePriceCents: 0, purchaseDate: '2026-01-01', purchasedFrom: '', extraCostsCents: 0,
  estimatedValueCents: null, storageLocation: '', notes: '', type: 'verkopen', status: 'in_bezit', bulkPurchaseId: null, createdAt: '', updatedAt: '', ...p,
})

describe('vermogen', () => {
  const nw = computeNetWorth({
    accounts: [acc({ balanceCents: 100000 }), acc({ id: 'b', balanceCents: 5000, archived: true })],
    items: [item({ purchasePriceCents: 1000, estimatedValueCents: 3000 }), item({ id: 'p', type: 'persoonlijk', purchasePriceCents: 50000, estimatedValueCents: 20000 })],
    sales: [],
    cryptoCents: 70000,
  })
  it('componenten', () => {
    expect(nw).toEqual({ bankCents: 100000, cryptoCents: 70000, stockCostCents: 1000, stockExpectedCents: 3000, personalCents: 20000 })
  })
  it('totaal met keuzes', () => {
    expect(totalOf(nw, { includePersonal: false, stockAt: 'verwacht' })).toBe(173000)
    expect(totalOf(nw, { includePersonal: false, stockAt: 'aankoop' })).toBe(171000)
    expect(totalOf(nw, { includePersonal: true, stockAt: 'verwacht' })).toBe(193000)
  })
})

const opened: VaultDB[] = []
afterEach(async () => {
  for (const d of opened.splice(0)) await d.delete()
})

describe('snapshots', () => {
  it('maximaal één per dag; ongewijzigd = geen schrijfactie', async () => {
    const d = createDb(`snap-${crypto.randomUUID()}`)
    opened.push(d)
    const base = { bankCents: 1, cryptoCents: 2, stockCostCents: 3, stockExpectedCents: 4, personalCents: 5 }
    expect(await recordSnapshot('2026-11-01', base, d)).toBe(true)
    expect(await recordSnapshot('2026-11-01', base, d)).toBe(false)
    expect(await recordSnapshot('2026-11-01', { ...base, bankCents: 10 }, d)).toBe(true)
    expect(await recordSnapshot('2026-11-02', base, d)).toBe(true)
    const all = await snapshotsTable(d).toArray()
    expect(all).toHaveLength(2)
    expect(all.find((s) => s.date === '2026-11-01')!.bankCents).toBe(10)
  })

  it('evolutie per periode, gesorteerd', () => {
    const s = (date: string, bank: number): Snapshot => ({ date, bankCents: bank, cryptoCents: 0, stockCostCents: 0, stockExpectedCents: 0, personalCents: 0, updatedAt: '' })
    const snaps = [s('2026-11-20', 3), s('2025-01-01', 1), s('2026-10-01', 2)]
    const opts = { includePersonal: false, stockAt: 'verwacht' as const }
    expect(evolution(snaps, 'alles', '2026-11-28', opts).map((p) => p.date)).toEqual(['2025-01-01', '2026-10-01', '2026-11-20'])
    expect(evolution(snaps, '30d', '2026-11-28', opts).map((p) => p.value)).toEqual([3])
    expect(rangeStart('1j', '2026-11-28')).toBe('2025-11-28')
  })
})

describe('maandtotalen en assen', () => {
  it('12 maanden, ook lege, over de jaargrens', () => {
    const e = (date: string, a: number, p: number) => ({ date, amountCents: a, profitCents: p }) as IncomeEntry
    const m = monthlyTotals([e('2026-11-03', 100, 50), e('2026-11-20', 10, 10), e('2025-12-31', 7, 7), e('2025-11-30', 999, 999)], '2026-11')
    expect(m).toHaveLength(12)
    expect(m[0]).toEqual({ month: '2025-12', amountCents: 7, profitCents: 7 })
    expect(m[11]).toEqual({ month: '2026-11', amountCents: 110, profitCents: 60 })
  })
  it('ronde schaalwaarden', () => {
    expect(niceTicks(0, 950000)).toEqual([0, 250000, 500000, 750000, 1000000])
    expect(niceTicks(-30000, 100000)).toEqual([-50000, 0, 50000, 100000])
    expect(niceTicks(0, 0)).toEqual([0, 100])
  })
  it('compacte bedragen', () => {
    expect(compactEuro(125000)).toBe('1.250')
    expect(compactEuro(1250000)).toBe('12,5k')
    expect(compactEuro(120000000)).toBe('1,2 mln')
    expect(compactEuro(-5000000)).toBe('-50k')
  })
})
