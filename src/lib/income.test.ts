import { describe, expect, it } from 'vitest'
import type { BankTransaction, Income, IncomeSource, Item, Sale } from '../db/types'
import { detectInternal, incomeEntries, missingRecurring, monthLabel, possibleDuplicates, shiftMonth, SALES_SOURCE, suggestSalesForTx, sumEntries, totalsBySource } from './income'

const loon: IncomeSource = { id: 'loon', name: 'Loon', kind: 'loon', recurrence: 'maandelijks', expectedCents: 215000, expectedDay: 1, matchText: 'werkgever', archived: false, createdAt: '', updatedAt: '' }
const freelance: IncomeSource = { ...loon, id: 'fl', name: 'Freelance', kind: 'freelance', recurrence: 'eenmalig', expectedDay: null, matchText: '' }

function tx(p: Partial<BankTransaction>): BankTransaction {
  return { id: Math.random().toString(36), accountId: 'a', date: '2026-11-01', amountCents: 0, counterparty: '', counterpartyIban: '', description: '', dedupeHash: '', importBatchId: '', category: 'onbekend', incomeSourceId: null, saleId: null, manual: false, createdAt: '', ...p }
}
const item: Item = { id: 'i', name: 'Jas', category: '', condition: null, quantity: 1, purchasePriceCents: 1000, purchaseDate: '2026-10-01', purchasedFrom: '', extraCostsCents: 0, estimatedValueCents: null, storageLocation: '', notes: '', type: 'verkopen', status: 'verkocht', bulkPurchaseId: null, createdAt: '', updatedAt: '' }
const sale: Sale = { id: 's', itemId: 'i', listingId: null, platform: 'vinted', platformName: '', quantity: 1, soldAt: '2026-11-10', salePriceCents: 3000, shippingCents: 0, platformFeeCents: 200, otherCostsCents: 0, note: '', completedAt: null, returnedAt: null, createdAt: '', updatedAt: '' }
const manual: Income = { id: 'm1', sourceId: 'fl', date: '2026-11-15', amountCents: 50000, origin: 'manueel', originId: 'm1', note: 'Website', createdAt: '', updatedAt: '' }

describe('inkomsten zonder dubbels', () => {
  const bank = [
    tx({ id: 'b-loon', amountCents: 215000, category: 'inkomst', incomeSourceId: 'loon' }),
    tx({ id: 'b-vinted', amountCents: 2800, category: 'verkoop', saleId: 's', date: '2026-11-12' }),
    tx({ id: 'b-intern', amountCents: 50000, category: 'intern' }),
    tx({ id: 'b-uit', amountCents: -350, category: 'uitgave' }),
    tx({ id: 'b-onb', amountCents: 1000, category: 'onbekend' }),
  ]
  const entries = incomeEntries({ sources: [loon, freelance], incomes: [manual], bankTx: bank, items: [item], sales: [sale] })

  it('verkoop telt één keer (uit de verkoopmodule), bankuitbetaling niet', () => {
    expect(entries.filter((e) => e.origin === 'verkoop')).toHaveLength(1)
    expect(entries.some((e) => e.refId === 'b-vinted')).toBe(false)
  })
  it('interne overschrijvingen, uitgaven en niet-ingedeelde ontvangsten zijn geen inkomst', () => {
    expect(entries.map((e) => e.refId).sort()).toEqual(['b-loon', 'm1', 's'])
  })
  it('totalen per bron: verkoop = omzet als inkomst, netto als winst', () => {
    const t = totalsBySource(entries)
    expect(t.find((x) => x.sourceKey === SALES_SOURCE)).toMatchObject({ amountCents: 3000, profitCents: 1800 })
    expect(t.find((x) => x.sourceKey === 'loon')).toMatchObject({ amountCents: 215000, profitCents: 215000 })
    expect(sumEntries(entries)).toEqual({ amountCents: 268000, profitCents: 266800 })
  })
  it('teruggestuurde verkoop telt niet', () => {
    const e = incomeEntries({ sources: [], incomes: [], bankTx: [], items: [item], sales: [{ ...sale, returnedAt: '2026-11-20' }] })
    expect(e).toHaveLength(0)
  })
})

describe('crypto-inkomsten', () => {
  it('rewards en gerealiseerde winst/verlies tellen, onder bron Crypto', () => {
    const e = incomeEntries({
      sources: [],
      incomes: [],
      bankTx: [],
      items: [],
      sales: [],
      crypto: {
        rewards: [{ txId: 'r', date: '2026-11-02', assetId: 'eth', quantity: 1n, eurCents: 500, incomeSourceId: null }],
        realized: [
          { txId: 's', date: '2026-11-03', assetId: 'btc', proceedsCents: 3000, costCents: 2000, gainCents: 1000 },
          { txId: 'f', date: '2026-11-04', assetId: 'btc', proceedsCents: 0, costCents: 30, gainCents: -30 },
          { txId: 'z', date: '2026-11-05', assetId: 'btc', proceedsCents: 10, costCents: 10, gainCents: 0 },
        ],
        symbols: new Map([
          ['eth', 'ETH'],
          ['btc', 'BTC'],
        ]),
      },
    })
    expect(e.map((x) => [x.label, x.amountCents])).toEqual([
      ['gerealiseerd BTC', -30],
      ['gerealiseerd BTC', 1000],
      ['reward ETH', 500],
    ])
    expect(totalsBySource(e)[0]).toMatchObject({ sourceName: 'Crypto', amountCents: 1470, kind: 'crypto' })
  })
})

describe('inkomst ontvangen in crypto', () => {
  const reward = (p: Partial<{ incomeSourceId: string | null; eurCents: number; date: string }>) => ({
    txId: 'cx',
    date: '2026-11-10',
    assetId: 'usdc',
    quantity: 500n * 10n ** 18n,
    eurCents: 46000,
    incomeSourceId: null as string | null,
    ...p,
  })
  const symbols = new Map([['usdc', 'USDC']])

  it('telt onder de gekozen bron, met de soort van die bron', () => {
    const e = incomeEntries({ sources: [loon, freelance], incomes: [], bankTx: [], items: [], sales: [], crypto: { realized: [], rewards: [reward({ incomeSourceId: 'fl' })], symbols } })
    expect(e).toHaveLength(1)
    expect(e[0]).toMatchObject({ sourceKey: 'fl', sourceName: 'Freelance', kind: 'freelance', origin: 'crypto', amountCents: 46000, label: 'ontvangen in 500 USDC' })
  })
  it('zonder bron (of verwijderde bron) = crypto-reward', () => {
    const e = incomeEntries({ sources: [], incomes: [], bankTx: [], items: [], sales: [], crypto: { realized: [], rewards: [reward({ incomeSourceId: 'weg' })], symbols } })
    expect(e[0]).toMatchObject({ sourceKey: '__crypto', kind: 'crypto' })
  })
  it('zelfde inkomst ook manueel ingevoerd = mogelijk dubbel (2% marge op de koers)', () => {
    const e = incomeEntries({
      sources: [freelance],
      incomes: [{ ...manual, amountCents: 46500, date: '2026-11-12' }],
      bankTx: [],
      items: [],
      sales: [],
      crypto: { realized: [], rewards: [reward({ incomeSourceId: 'fl' })], symbols },
    })
    expect([...possibleDuplicates(e)].sort()).toEqual(['cr:cx', 'm:m1'])
    const far = incomeEntries({
      sources: [freelance],
      incomes: [{ ...manual, amountCents: 50000, date: '2026-11-12' }],
      bankTx: [],
      items: [],
      sales: [],
      crypto: { realized: [], rewards: [reward({ incomeSourceId: 'fl' })], symbols },
    })
    expect(possibleDuplicates(far).size).toBe(0)
  })
  it('gewone crypto-rewards worden nooit als dubbel gemarkeerd', () => {
    const e = incomeEntries({ sources: [], incomes: [], bankTx: [], items: [], sales: [], crypto: { realized: [], rewards: [reward({}), { ...reward({}), txId: 'cy' }], symbols } })
    expect(possibleDuplicates(e).size).toBe(0)
  })
})

describe('signalen', () => {
  it('manuele + bankinkomst van dezelfde bron = mogelijk dubbel', () => {
    const e = incomeEntries({
      sources: [loon],
      incomes: [{ ...manual, id: 'm2', sourceId: 'loon', amountCents: 215000, date: '2026-11-03' }],
      bankTx: [tx({ id: 'b1', amountCents: 215000, category: 'inkomst', incomeSourceId: 'loon', date: '2026-11-01' })],
      items: [],
      sales: [],
    })
    expect([...possibleDuplicates(e)].sort()).toEqual(['b:b1', 'm:m2'])
  })
  it('interne overschrijving tussen eigen rekeningen', () => {
    const a = tx({ id: 'out', accountId: 'zicht', amountCents: -50000, date: '2026-11-05' })
    const b = tx({ id: 'in', accountId: 'spaar', amountCents: 50000, date: '2026-11-06' })
    const c = tx({ id: 'other', accountId: 'zicht', amountCents: 50000, date: '2026-11-30' })
    const d = tx({ id: 'iban', accountId: 'zicht', amountCents: -100, counterpartyIban: 'BE22222222222222' })
    expect([...detectInternal([a, b, c, d], ['BE22 2222 2222 2222'])].sort()).toEqual(['iban', 'in', 'out'])
  })
  it('terugkerende inkomst die nog niet binnen is', () => {
    expect(missingRecurring([loon], [], '2026-11-03').map((s) => s.id)).toEqual([])
    expect(missingRecurring([loon], [], '2026-11-05').map((s) => s.id)).toEqual(['loon'])
    const got = incomeEntries({ sources: [loon], incomes: [], bankTx: [tx({ amountCents: 1, category: 'inkomst', incomeSourceId: 'loon', date: '2026-11-02' })], items: [], sales: [] })
    expect(missingRecurring([loon], got, '2026-11-20')).toEqual([])
  })
  it('stelt verkopen voor bij een uitbetaling', () => {
    expect(suggestSalesForTx(tx({ amountCents: 2800, date: '2026-11-12' }), [sale]).map((s) => s.id)).toEqual(['s'])
    expect(suggestSalesForTx(tx({ amountCents: 9000, date: '2026-11-12' }), [sale])).toEqual([])
  })
  it('maanden', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(monthLabel('2026-11')).toBe('november 2026')
  })
})
