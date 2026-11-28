/**
 * Verzonnen demodata om de app uit te proberen. Bevat geen echte gegevens.
 */
import { createItem, emptyItem, registerSale, saveListing, tables } from './repo'
import { db as defaultDb, type VaultDB } from './db'
import { commitImport, ftables, previewImport, saveAccount, saveSource } from './finance'
import type { ParsedTx } from '../lib/bankcsv'
import { ctables, saveAsset, saveCryptoTx, saveWallet } from './cryptoRepo'
import { ntables, saveConnection, saveKnowledge, toggleLink } from './network'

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

  // Bank en inkomsten (verzonnen)
  if ((await ftables(d).accounts.count()) === 0) {
    const zicht = await saveAccount({ name: 'Demo zichtrekening', kind: 'zicht', iban: 'BE00 0000 0000 0001', balanceCents: 0, balanceDate: daysAgo(40) }, null, d)
    await saveAccount({ name: 'Demo spaarrekening', kind: 'spaar', iban: 'BE00 0000 0000 0002', balanceCents: 500000, balanceDate: daysAgo(2) }, null, d)
    await saveAccount({ name: 'Cash', kind: 'cash', iban: '', balanceCents: 8500, balanceDate: daysAgo(1) }, null, d)
    await saveSource({ name: 'Demo loon', kind: 'loon', recurrence: 'maandelijks', expectedCents: 215000, expectedDay: 1, matchText: 'Demo Werkgever' }, null, d)
    const rows: ParsedTx[] = [
      { line: 1, date: daysAgo(30), amountCents: 215000, counterparty: 'Demo Werkgever NV', counterpartyIban: '', description: 'Loon', balanceCents: null },
      { line: 2, date: daysAgo(20), amountCents: -50000, counterparty: 'Eigen spaarrekening', counterpartyIban: 'BE0000000000000002', description: 'Sparen', balanceCents: null },
      { line: 3, date: daysAgo(5), amountCents: 2850, counterparty: 'Vinted', counterpartyIban: '', description: 'Uitbetaling', balanceCents: null },
      { line: 4, date: daysAgo(3), amountCents: 1200, counterparty: 'Een vriend', counterpartyIban: '', description: 'Terugbetaling etentje', balanceCents: 245100 },
    ]
    await commitImport(zicht, await previewImport(zicht, rows, d), d)
  }

  // Netwerk en kennis (verzonnen)
  if ((await ntables(d).connections.count()) === 0) {
    const c1 = await saveConnection({ name: 'Demo – Verzamelaar Tom', offers: 'Koopt complete Lego-sets op', contact: 'Ontmoet op de beurs (verzonnen)', followUpDate: daysAgo(1), tags: ['lego', 'koper'], score: 4, notes: '' }, null, d)
    await saveConnection({ name: 'Demo – Fietsenmaker Sara', offers: 'Herstelt fietsen tegen vriendenprijs', contact: '', followUpDate: null, tags: ['fiets'], score: 5, notes: '' }, null, d)
    const k1 = await saveKnowledge({ kind: 'inkoopplek', title: 'Demo – Zondagsrommelmarkt', body: 'Vroeg gaan, cash meenemen. Veel speelgoed rond 7u.', tags: ['lego', 'rommelmarkt'], score: 4 }, null, d)
    await saveKnowledge({ kind: 'idee', title: 'Demo – Bundels maken van losse games', body: 'Losse games apart verkopen bracht minder op dan als set.', tags: ['games'], score: null }, null, d)
    await toggleLink('connection', c1, 'item', lego, d)
    await toggleLink('knowledge', k1, 'item', lego, d)
  }

  // Crypto (verzonnen hoeveelheden)
  if ((await ctables(d).tx.count()) === 0) {
    const btc = await saveAsset({ coingeckoId: 'bitcoin', symbol: 'BTC', name: 'Bitcoin', manualPriceEur: null }, null, d)
    const eth = await saveAsset({ coingeckoId: 'ethereum', symbol: 'ETH', name: 'Ethereum', manualPriceEur: null }, null, d)
    const ex = await saveWallet('Demo exchange', null, d)
    const hw = await saveWallet('Demo hardware wallet', null, d)
    const base = { toWalletId: null, toAssetId: null, toQuantity: null, feeEurCents: 0, feeQuantity: null, note: '', importHash: '' }
    await saveCryptoTx({ ...base, date: daysAgo(200), type: 'koop', walletId: ex, assetId: btc, quantity: '0.02', eurCents: 100000, feeEurCents: 250 }, null, d)
    await saveCryptoTx({ ...base, date: daysAgo(150), type: 'koop', walletId: ex, assetId: eth, quantity: '0.5', eurCents: 120000 }, null, d)
    await saveCryptoTx({ ...base, date: daysAgo(120), type: 'transfer', walletId: ex, toWalletId: hw, assetId: btc, quantity: '0.015', feeQuantity: '0.0001', eurCents: 0 }, null, d)
    await saveCryptoTx({ ...base, date: daysAgo(15), type: 'reward', walletId: ex, assetId: eth, quantity: '0.0042', eurCents: 1050, note: 'staking' }, null, d)
    await saveCryptoTx({ ...base, date: daysAgo(4), type: 'verkoop', walletId: ex, assetId: btc, quantity: '0.0049', eurCents: 30000, feeEurCents: 150 }, null, d)
  }
}
