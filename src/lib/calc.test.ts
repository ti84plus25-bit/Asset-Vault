import { describe, expect, it } from 'vitest'
import type { Item, Listing, Sale } from '../db/types'
import {
  daysBetweenDates,
  formatPercent,
  inventoryTotals,
  remainingUnits,
  saleCostBasis,
  saleResult,
  saleStartDate,
  splitCents,
  summarizeSales,
} from './calc'

function item(p: Partial<Item> = {}): Item {
  return {
    id: 'i1',
    name: 'Test',
    category: '',
    condition: null,
    quantity: 1,
    purchasePriceCents: 1000,
    purchaseDate: '2026-01-01',
    purchasedFrom: '',
    extraCostsCents: 0,
    estimatedValueCents: null,
    storageLocation: '',
    notes: '',
    type: 'verkopen',
    status: 'in_bezit',
    bulkPurchaseId: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...p,
  }
}

let n = 0
function sale(p: Partial<Sale> = {}): Sale {
  n++
  return {
    id: `s${n}`,
    itemId: 'i1',
    listingId: null,
    platform: 'vinted',
    platformName: '',
    quantity: 1,
    soldAt: '2026-02-01',
    salePriceCents: 2000,
    shippingCents: 0,
    platformFeeCents: 0,
    otherCostsCents: 0,
    note: '',
    completedAt: null,
    returnedAt: null,
    createdAt: `2026-02-01T00:00:0${n % 10}Z`,
    updatedAt: '',
    ...p,
  }
}

describe('splitCents (bulkaankoop verdelen)', () => {
  it('verdeelt exact, ook met rest', () => {
    expect(splitCents(1000, [1, 1, 1])).toEqual([334, 333, 333])
    expect(splitCents(100, [1, 1, 1, 1, 1, 1, 1])).toEqual([15, 15, 14, 14, 14, 14, 14])
  })
  it('naar gewicht', () => {
    expect(splitCents(10000, [3000, 1000])).toEqual([7500, 2500])
    expect(splitCents(999, [1, 2])).toEqual([333, 666])
  })
  it('alle gewichten 0 = gelijk verdelen', () => {
    expect(splitCents(10, [0, 0])).toEqual([5, 5])
  })
  it('som is altijd exact het totaal (willekeurige gevallen)', () => {
    for (let k = 0; k < 500; k++) {
      const total = Math.floor(Math.random() * 1_000_000)
      const weights = Array.from({ length: 1 + Math.floor(Math.random() * 12) }, () => Math.floor(Math.random() * 50000))
      const parts = splitCents(total, weights)
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total)
      expect(parts.every((p) => Number.isInteger(p) && p >= 0)).toBe(true)
    }
  })
  it('negatieve totalen', () => {
    expect(splitCents(-10, [1, 1, 1])).toEqual([-4, -3, -3])
  })
})

describe('verkoopresultaat', () => {
  it('netto winst, marge, ROI en dagen', () => {
    const r = saleResult(
      { salePriceCents: 5000, shippingCents: 450, platformFeeCents: 250, otherCostsCents: 0, soldAt: '2026-03-11' },
      2000,
      '2026-03-01',
    )
    expect(r.costs).toBe(700)
    expect(r.net).toBe(2300)
    expect(r.margin).toBeCloseTo(0.46)
    expect(r.roi).toBeCloseTo(1.15)
    expect(r.days).toBe(10)
  })
  it('kostprijs 0 = geen ROI; omzet 0 = geen marge', () => {
    expect(saleResult({ salePriceCents: 1000, shippingCents: 0, platformFeeCents: 0, otherCostsCents: 0, soldAt: '2026-01-01' }, 0, null).roi).toBeNull()
    expect(saleResult({ salePriceCents: 0, shippingCents: 0, platformFeeCents: 0, otherCostsCents: 0, soldAt: '2026-01-01' }, 10, null).margin).toBeNull()
  })
  it('verlies', () => {
    const r = saleResult({ salePriceCents: 500, shippingCents: 100, platformFeeCents: 0, otherCostsCents: 0, soldAt: '2026-01-01' }, 1000, null)
    expect(r.net).toBe(-600)
    expect(formatPercent(r.roi)).toBe('-60,0 %')
  })
  it('dagen over zomertijd heen', () => {
    expect(daysBetweenDates('2026-03-28', '2026-03-30')).toBe(2)
    expect(daysBetweenDates('2026-10-24', '2026-10-26')).toBe(2)
  })
  it('startdatum = eerste listing, anders aankoop', () => {
    const it1 = item({ purchaseDate: '2026-01-01' })
    const ls = [{ itemId: 'i1', listedAt: '2026-02-10' }, { itemId: 'i1', listedAt: '2026-02-05' }] as Listing[]
    expect(saleStartDate(it1, ls)).toBe('2026-02-05')
    expect(saleStartDate(it1, [])).toBe('2026-01-01')
  })
})

describe('kostprijs bij meerdere stuks', () => {
  it('verdeelt de totale kost cumulatief exact', () => {
    const it3 = item({ quantity: 3, purchasePriceCents: 1000, extraCostsCents: 0 })
    const s1 = sale({ soldAt: '2026-02-01' })
    const s2 = sale({ soldAt: '2026-02-02' })
    const s3 = sale({ soldAt: '2026-02-03' })
    const b = saleCostBasis(it3, [s3, s1, s2])
    expect([b.get(s1.id), b.get(s2.id), b.get(s3.id)]).toEqual([333, 334, 333])
    expect(remainingUnits(it3, [s1, s2, s3])).toBe(0)
  })
  it('extra kosten tellen mee in de kostprijs', () => {
    const it1 = item({ purchasePriceCents: 1000, extraCostsCents: 250 })
    const s = sale()
    expect(saleCostBasis(it1, [s]).get(s.id)).toBe(1250)
  })
  it('teruggestuurde verkoop telt niet mee', () => {
    const it2 = item({ quantity: 2, purchasePriceCents: 1000 })
    const a = sale({ returnedAt: '2026-02-05' })
    const b2 = sale()
    expect(remainingUnits(it2, [a, b2])).toBe(1)
    expect(saleCostBasis(it2, [a, b2]).has(a.id)).toBe(false)
    expect(saleCostBasis(it2, [a, b2]).get(b2.id)).toBe(500)
  })
})

describe('voorraadwaarde', () => {
  it('telt enkel verkoopitems met resterende stuks, pro rata', () => {
    const items = [
      item({ id: 'a', quantity: 4, purchasePriceCents: 1000, estimatedValueCents: 600 }),
      item({ id: 'b', purchasePriceCents: 500, estimatedValueCents: null }),
      item({ id: 'c', type: 'persoonlijk', purchasePriceCents: 99999 }),
      item({ id: 'd', status: 'geretourneerd', purchasePriceCents: 77777 }),
      item({ id: 'e', purchasePriceCents: 300, status: 'verkocht' }),
    ]
    const sales = [sale({ itemId: 'a' }), sale({ itemId: 'e' })]
    const t = inventoryTotals(items, sales)
    expect(t.count).toBe(2)
    expect(t.units).toBe(4)
    expect(t.costCents).toBe(750 + 500)
    expect(t.expectedCents).toBe(3 * 600 + 500)
    expect(t.missingEstimate).toBe(1)
    expect(inventoryTotals(items, sales, 'persoonlijk').costCents).toBe(99999)
  })
})

describe('verkoopoverzicht', () => {
  it('somt netto winst op en negeert retours', () => {
    const items = [item({ id: 'a', purchasePriceCents: 1000 }), item({ id: 'b', purchasePriceCents: 400 })]
    const sales = [
      sale({ itemId: 'a', salePriceCents: 2500, shippingCents: 300 }),
      sale({ itemId: 'b', salePriceCents: 1000, returnedAt: '2026-02-03' }),
    ]
    const s = summarizeSales(items, sales)
    expect(s).toEqual({ count: 1, revenue: 2500, costs: 300, costBasis: 1000, net: 1200 })
  })
})

describe('formatPercent', () => {
  it('Belgische notatie', () => {
    expect(formatPercent(0.1234)).toBe('12,3 %')
    expect(formatPercent(null)).toBe('–')
    expect(formatPercent(-0.0001)).toBe('0,0 %')
  })
})
