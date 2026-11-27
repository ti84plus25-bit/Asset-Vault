/**
 * Verzonnen demodata om de app uit te proberen. Bevat geen echte gegevens.
 */
import { createItem, emptyItem, registerSale, saveListing, tables } from './repo'
import { db as defaultDb, type VaultDB } from './db'

function daysAgo(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export async function loadDemoData(d: VaultDB = defaultDb): Promise<void> {
  if ((await tables(d).items.count()) > 0) throw new Error('Demodata kan enkel in een lege voorraad geladen worden.')
  const base = emptyItem()
  const lego = await createItem({ ...base, name: 'Demo – Lego ruimteschip (compleet)', category: 'Speelgoed', purchasePriceCents: 1500, purchaseDate: daysAgo(40), purchasedFrom: 'Rommelmarkt', estimatedValueCents: 4500, storageLocation: 'Zolder doos 1' }, [], d)
  const jas = await createItem({ ...base, name: 'Demo – Vintage jeansjas', category: 'Kleding', condition: 'goed', purchasePriceCents: 800, purchaseDate: daysAgo(25), purchasedFrom: 'Kringwinkel', estimatedValueCents: 3500, storageLocation: 'Kast' }, [], d)
  const games = await createItem({ ...base, name: 'Demo – Set van 3 retro games', category: 'Games', quantity: 3, purchasePriceCents: 2400, extraCostsCents: 300, purchaseDate: daysAgo(60), purchasedFrom: '2dehands', estimatedValueCents: 1800 }, [], d)
  await createItem({ ...base, name: 'Demo – Racefiets', type: 'persoonlijk', category: 'Sport', purchasePriceCents: 65000, purchaseDate: daysAgo(400), estimatedValueCents: 40000 }, [], d)
  await createItem({ ...base, name: 'Demo – Doos boeken (nog sorteren)', category: 'Boeken', purchasePriceCents: 500, purchaseDate: daysAgo(3), purchasedFrom: 'Rommelmarkt' }, [], d)

  await saveListing({ itemId: lego, platform: 'vinted', platformName: '', askingCents: 4500, minimumCents: 3800, url: '', listedAt: daysAgo(35), status: 'actief', offlineAt: null }, null, d)
  await saveListing({ itemId: lego, platform: '2dehands', platformName: '', askingCents: 4500, minimumCents: 3800, url: '', listedAt: daysAgo(35), status: 'actief', offlineAt: null }, null, d)
  const lj = await saveListing({ itemId: jas, platform: 'vinted', platformName: '', askingCents: 3500, minimumCents: 2500, url: '', listedAt: daysAgo(20), status: 'actief', offlineAt: null }, null, d)
  await registerSale({ itemId: jas, listingId: lj, platform: 'vinted', platformName: '', quantity: 1, soldAt: daysAgo(6), salePriceCents: 3000, shippingCents: 0, platformFeeCents: 0, otherCostsCents: 150, note: '' }, d)
  await saveListing({ itemId: games, platform: 'ebay', platformName: '', askingCents: 1900, minimumCents: 1500, url: '', listedAt: daysAgo(50), status: 'actief', offlineAt: null }, null, d)
  await registerSale({ itemId: games, listingId: null, platform: 'ebay', platformName: '', quantity: 1, soldAt: daysAgo(10), salePriceCents: 1900, shippingCents: 0, platformFeeCents: 245, otherCostsCents: 0, note: '' }, d)
}
