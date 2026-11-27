import { afterEach, describe, expect, it } from 'vitest'
import { createDb, type VaultDB } from './db'
import {
  completeSale,
  createBulkPurchase,
  createItem,
  deleteItem,
  deleteSale,
  emptyItem,
  registerSale,
  returnSale,
  saveListing,
  tables,
  type ListingInput,
  type SaleInput,
} from './repo'

const opened: VaultDB[] = []
function fresh(): VaultDB {
  const d = createDb(`repo-${crypto.randomUUID()}`)
  opened.push(d)
  return d
}
afterEach(async () => {
  for (const d of opened.splice(0)) await d.delete()
})

function listing(itemId: string, p: Partial<ListingInput> = {}): ListingInput {
  return { itemId, platform: 'vinted', platformName: '', askingCents: 3000, minimumCents: 2500, url: '', listedAt: '2026-11-01', status: 'actief', offlineAt: null, ...p }
}
function saleIn(itemId: string, p: Partial<SaleInput> = {}): SaleInput {
  return { itemId, listingId: null, platform: 'vinted', platformName: '', quantity: 1, soldAt: '2026-11-10', salePriceCents: 2800, shippingCents: 0, platformFeeCents: 0, otherCostsCents: 0, note: '', ...p }
}

describe('voorraad en verkoop (database)', () => {
  it('listing zet item op te koop; verkoop haalt andere listings op en zet status', async () => {
    const d = fresh()
    const id = await createItem({ ...emptyItem(), name: '  Jas  ', purchasePriceCents: 1000 }, [], d)
    const t = tables(d)
    expect((await t.items.get(id))!.name).toBe('Jas')
    const l1 = await saveListing(listing(id), null, d)
    const l2 = await saveListing(listing(id, { platform: '2dehands' }), null, d)
    expect((await t.items.get(id))!.status).toBe('te_koop')

    const r = await registerSale(saleIn(id, { listingId: l1 }), d)
    expect(r.toTakeOffline.map((l) => l.id)).toEqual([l2])
    expect((await t.listings.get(l1))!.status).toBe('verkocht')
    expect((await t.items.get(id))!.status).toBe('verkocht')

    await completeSale(r.saleId, true, d)
    expect((await t.items.get(id))!.status).toBe('afgerond')

    await returnSale(r.saleId, true, d)
    expect((await t.items.get(id))!.status).toBe('in_bezit')

    await expect(deleteItem(id, d)).rejects.toThrow(/verkopen/)
    await deleteSale(r.saleId, d)
    await deleteItem(id, d)
    expect(await t.items.count()).toBe(0)
    expect(await t.listings.count()).toBe(0)
  })

  it('kan niet meer stuks verkopen dan er zijn', async () => {
    const d = fresh()
    const id = await createItem({ ...emptyItem(), name: 'Kabels', quantity: 3 }, [], d)
    await registerSale(saleIn(id, { quantity: 2 }), d)
    expect((await tables(d).items.get(id))!.status).toBe('in_bezit')
    await expect(registerSale(saleIn(id, { quantity: 2 }), d)).rejects.toThrow(/nog maar 1/)
    const r = await registerSale(saleIn(id, { quantity: 1 }), d)
    expect(r.toTakeOffline).toEqual([])
    expect((await tables(d).items.get(id))!.status).toBe('verkocht')
  })

  it('bulkaankoop verdeelt exact over de items', async () => {
    const d = fresh()
    const a = await createItem({ ...emptyItem(), name: 'A', estimatedValueCents: 3000 }, [], d)
    const b = await createItem({ ...emptyItem(), name: 'B', estimatedValueCents: 1000 }, [], d)
    const c = await createItem({ ...emptyItem(), name: 'C', estimatedValueCents: 0 }, [], d)
    const bulk = await createBulkPurchase(
      { description: 'Doos rommelmarkt', totalCents: 1001, date: '2026-11-20', purchasedFrom: 'Rommelmarkt', method: 'waarde' },
      [a, b, c],
      d,
    )
    const items = await tables(d).items.bulkGet([a, b, c])
    expect(items.map((i) => i!.purchasePriceCents)).toEqual([751, 250, 0])
    expect(items.every((i) => i!.bulkPurchaseId === bulk && i!.purchasedFrom === 'Rommelmarkt')).toBe(true)
  })
})
