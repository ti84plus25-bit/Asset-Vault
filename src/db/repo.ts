import { db as defaultDb, newId, type VaultDB } from './db'
import type { BulkPurchase, Item, ItemStatus, Listing, Photo, Sale } from './types'
import { remainingUnits, splitCents } from '../lib/calc'
import { todayIso } from '../lib/dates'

export const tables = (d: VaultDB = defaultDb) => ({
  items: d.table<Item, string>('items'),
  photos: d.table<Photo, string>('photos'),
  listings: d.table<Listing, string>('listings'),
  sales: d.table<Sale, string>('sales'),
  bulkPurchases: d.table<BulkPurchase, string>('bulkPurchases'),
})

function nowIso() {
  return new Date().toISOString()
}

export type ItemInput = Omit<Item, 'id' | 'createdAt' | 'updatedAt'>

export function emptyItem(): ItemInput {
  return {
    name: '',
    category: '',
    condition: null,
    quantity: 1,
    purchasePriceCents: 0,
    purchaseDate: todayIso(),
    purchasedFrom: '',
    extraCostsCents: 0,
    estimatedValueCents: null,
    storageLocation: '',
    notes: '',
    type: 'verkopen',
    status: 'in_bezit',
    bulkPurchaseId: null,
  }
}

export interface NewPhoto {
  blob: Blob
  thumb: Blob
  width: number
  height: number
}

export async function createItem(input: ItemInput, photos: NewPhoto[] = [], d: VaultDB = defaultDb): Promise<string> {
  const t = tables(d)
  const id = newId()
  const ts = nowIso()
  await d.transaction('rw', [t.items, t.photos], async () => {
    await t.items.add({ ...input, name: input.name.trim(), id, createdAt: ts, updatedAt: ts })
    await t.photos.bulkAdd(photos.map((p, i) => ({ ...p, id: newId(), ownerId: id, order: i, createdAt: ts })))
  })
  return id
}

export async function updateItem(id: string, patch: Partial<ItemInput>, d: VaultDB = defaultDb): Promise<void> {
  await tables(d).items.update(id, { ...patch, updatedAt: nowIso() })
}

export async function addPhotos(ownerId: string, photos: NewPhoto[], d: VaultDB = defaultDb): Promise<void> {
  const t = tables(d)
  const existing = await t.photos.where('ownerId').equals(ownerId).toArray()
  let order = existing.reduce((m, p) => Math.max(m, p.order + 1), 0)
  const ts = nowIso()
  await t.photos.bulkAdd(photos.map((p) => ({ ...p, id: newId(), ownerId, order: order++, createdAt: ts })))
}

export async function deletePhoto(id: string, d: VaultDB = defaultDb): Promise<void> {
  await tables(d).photos.delete(id)
}

/** Item verwijderen kan enkel zonder verkopen (anders klopt de winst niet meer). */
export async function deleteItem(id: string, d: VaultDB = defaultDb): Promise<void> {
  const t = tables(d)
  await d.transaction('rw', [t.items, t.photos, t.listings, t.sales, d.table('links')], async () => {
    if ((await t.sales.where('itemId').equals(id).count()) > 0) {
      throw new Error('Dit item heeft verkopen. Verwijder eerst de verkopen, of zet de status op Afgerond.')
    }
    await t.photos.where('ownerId').equals(id).delete()
    await t.listings.where('itemId').equals(id).delete()
    await t.items.delete(id)
    await d.table('links').where('toId').equals(id).delete()
  })
}

// ---- Listings ----

export type ListingInput = Omit<Listing, 'id' | 'createdAt' | 'updatedAt'>

export async function saveListing(input: ListingInput, id: string | null, d: VaultDB = defaultDb): Promise<string> {
  const t = tables(d)
  const ts = nowIso()
  const lid = id ?? newId()
  await d.transaction('rw', [t.items, t.listings], async () => {
    if (id) await t.listings.update(id, { ...input, updatedAt: ts })
    else await t.listings.add({ ...input, id: lid, createdAt: ts, updatedAt: ts })
    // Een actieve listing zet een item dat nog "in bezit"/"klaar" is op "te koop".
    const item = await t.items.get(input.itemId)
    if (item && input.status === 'actief' && (item.status === 'in_bezit' || item.status === 'klaar')) {
      await t.items.update(item.id, { status: 'te_koop', updatedAt: ts })
    }
  })
  return lid
}

export async function setListingOffline(id: string, d: VaultDB = defaultDb): Promise<void> {
  await tables(d).listings.update(id, { status: 'offline', offlineAt: todayIso(), updatedAt: nowIso() })
}

export async function deleteListing(id: string, d: VaultDB = defaultDb): Promise<void> {
  await tables(d).listings.delete(id)
}

// ---- Verkopen ----

export type SaleInput = Omit<Sale, 'id' | 'createdAt' | 'updatedAt' | 'completedAt' | 'returnedAt'>

/**
 * Registreert een verkoop. Geeft de andere actieve listings van het item
 * terug die nog offline gehaald moeten worden (enkel als alles verkocht is).
 */
export async function registerSale(input: SaleInput, d: VaultDB = defaultDb): Promise<{ saleId: string; toTakeOffline: Listing[] }> {
  const t = tables(d)
  const ts = nowIso()
  const id = newId()
  let toTakeOffline: Listing[] = []
  await d.transaction('rw', [t.items, t.listings, t.sales], async () => {
    const item = await t.items.get(input.itemId)
    if (!item) throw new Error('Item niet gevonden')
    const sales = await t.sales.where('itemId').equals(item.id).toArray()
    const left = remainingUnits(item, sales)
    if (input.quantity < 1 || input.quantity > left) throw new Error(`Er zijn nog maar ${left} stuks beschikbaar.`)
    await t.sales.add({ ...input, id, completedAt: null, returnedAt: null, createdAt: ts, updatedAt: ts })
    if (input.listingId) await t.listings.update(input.listingId, { status: 'verkocht', offlineAt: input.soldAt, updatedAt: ts })
    const allSold = left - input.quantity === 0
    if (allSold) {
      await t.items.update(item.id, { status: 'verkocht', updatedAt: ts })
      toTakeOffline = (await t.listings.where('itemId').equals(item.id).toArray()).filter(
        (l) => l.status === 'actief' && l.id !== input.listingId,
      )
    }
  })
  return { saleId: id, toTakeOffline }
}

export async function updateSale(id: string, patch: Partial<SaleInput>, d: VaultDB = defaultDb): Promise<void> {
  await tables(d).sales.update(id, { ...patch, updatedAt: nowIso() })
}

async function refreshItemStatus(itemId: string, d: VaultDB): Promise<void> {
  const t = tables(d)
  const item = await t.items.get(itemId)
  if (!item || item.status === 'geretourneerd') return
  const sales = await t.sales.where('itemId').equals(itemId).toArray()
  const active = sales.filter((s) => !s.returnedAt)
  const left = remainingUnits(item, sales)
  let status: ItemStatus = item.status
  if (left === 0 && active.length > 0) status = active.every((s) => s.completedAt) ? 'afgerond' : 'verkocht'
  else if (left > 0 && (item.status === 'verkocht' || item.status === 'afgerond')) status = 'in_bezit'
  if (status !== item.status) await t.items.update(itemId, { status, updatedAt: nowIso() })
}

export async function completeSale(id: string, done: boolean, d: VaultDB = defaultDb): Promise<void> {
  const t = tables(d)
  await d.transaction('rw', [t.items, t.sales], async () => {
    const sale = await t.sales.get(id)
    if (!sale) return
    await t.sales.update(id, { completedAt: done ? todayIso() : null, updatedAt: nowIso() })
    await refreshItemStatus(sale.itemId, d)
  })
}

/** Koper stuurt terug: verkoop telt niet meer, stuks zijn terug in bezit. */
export async function returnSale(id: string, returned: boolean, d: VaultDB = defaultDb): Promise<void> {
  const t = tables(d)
  await d.transaction('rw', [t.items, t.sales], async () => {
    const sale = await t.sales.get(id)
    if (!sale) return
    await t.sales.update(id, { returnedAt: returned ? todayIso() : null, updatedAt: nowIso() })
    await refreshItemStatus(sale.itemId, d)
  })
}

export async function deleteSale(id: string, d: VaultDB = defaultDb): Promise<void> {
  const t = tables(d)
  await d.transaction('rw', [t.items, t.sales], async () => {
    const sale = await t.sales.get(id)
    if (!sale) return
    await t.sales.delete(id)
    await refreshItemStatus(sale.itemId, d)
  })
}

// ---- Bulkaankoop ----

/** Verdeelt een totaalprijs exact over items (gelijk of naar geschatte waarde). */
export function planBulkSplit(items: Item[], totalCents: number, method: BulkPurchase['method']): Map<string, number> {
  const weights = items.map((i) => (method === 'gelijk' ? Math.max(1, i.quantity) : (i.estimatedValueCents ?? 0) * Math.max(1, i.quantity)))
  const parts = splitCents(totalCents, weights)
  return new Map(items.map((i, k) => [i.id, parts[k]]))
}

export async function createBulkPurchase(
  input: Omit<BulkPurchase, 'id' | 'createdAt'>,
  itemIds: string[],
  d: VaultDB = defaultDb,
): Promise<string> {
  const t = tables(d)
  const id = newId()
  const ts = nowIso()
  await d.transaction('rw', [t.items, t.bulkPurchases], async () => {
    const items = (await t.items.bulkGet(itemIds)).filter((i): i is Item => !!i)
    if (items.length === 0) throw new Error('Kies minstens één item.')
    const split = planBulkSplit(items, input.totalCents, input.method)
    await t.bulkPurchases.add({ ...input, id, createdAt: ts })
    for (const item of items) {
      await t.items.update(item.id, {
        purchasePriceCents: split.get(item.id)!,
        bulkPurchaseId: id,
        purchaseDate: input.date,
        purchasedFrom: input.purchasedFrom || item.purchasedFrom,
        updatedAt: ts,
      })
    }
  })
  return id
}
