import { tables } from '../db/repo'
import { CONDITION_LABEL, INCOME_KIND_LABEL, STATUS_LABEL, TX_CATEGORY_LABEL, platformName } from '../db/types'
import { ftables } from '../db/finance'
import { incomeEntries } from './income'
import { ctables } from '../db/cryptoRepo'
import { CRYPTO_TX_LABEL, KNOWLEDGE_KIND_LABEL } from '../db/types'
import { ntables } from '../db/network'
import { computePortfolio, sortTx } from './crypto'
import { formatPercent, saleCostBasis, saleResult, saleStartDate } from './calc'
import { csvAmount, toCsv } from './csv'
import { formatDate } from './dates'

export type ExportKind = 'items' | 'listings' | 'sales' | 'bank' | 'incomes' | 'crypto' | 'network'

export async function buildExport(kind: ExportKind): Promise<{ filename: string; csv: string; rows: number }> {
  const t = tables()
  const items = await t.items.toArray()
  const byId = new Map(items.map((i) => [i.id, i]))
  const stamp = new Date().toISOString().slice(0, 10)
  if (kind === 'bank') {
    const f = ftables()
    const accounts = new Map((await f.accounts.toArray()).map((a) => [a.id, a.name]))
    const sources = new Map((await f.incomeSources.toArray()).map((s) => [s.id, s.name]))
    const txs = (await f.bankTransactions.toArray()).sort((a, b) => a.date.localeCompare(b.date))
    const csv = toCsv(txs, [
      { header: 'Datum', value: (x) => formatDate(x.date) },
      { header: 'Rekening', value: (x) => accounts.get(x.accountId) ?? '' },
      { header: 'Bedrag', value: (x) => csvAmount(x.amountCents) },
      { header: 'Tegenpartij', value: (x) => x.counterparty },
      { header: 'Rekening tegenpartij', value: (x) => x.counterpartyIban },
      { header: 'Omschrijving', value: (x) => x.description },
      { header: 'Categorie', value: (x) => TX_CATEGORY_LABEL[x.category] },
      { header: 'Inkomstenbron', value: (x) => (x.incomeSourceId ? (sources.get(x.incomeSourceId) ?? '') : '') },
    ])
    return { filename: `asset-vault-bank-${stamp}.csv`, csv, rows: txs.length }
  }
  if (kind === 'network') {
    const n = ntables()
    const conns = (await n.connections.toArray()).map((c) => ({ soort: 'Connectie', titel: c.name, aanbod: c.offers, details: [c.contact, c.notes].filter(Boolean).join(' | '), opvolgen: c.followUpDate, tags: c.tags, score: c.score }))
    const know = (await n.knowledge.toArray()).map((k) => ({ soort: KNOWLEDGE_KIND_LABEL[k.kind], titel: k.title, aanbod: '', details: k.body, opvolgen: null as string | null, tags: k.tags, score: k.score }))
    const rows = [...conns, ...know]
    const csv = toCsv(rows, [
      { header: 'Soort', value: (r) => r.soort },
      { header: 'Naam/titel', value: (r) => r.titel },
      { header: 'Biedt aan', value: (r) => r.aanbod },
      { header: 'Details', value: (r) => r.details },
      { header: 'Opvolgen', value: (r) => (r.opvolgen ? formatDate(r.opvolgen) : '') },
      { header: 'Tags', value: (r) => r.tags.join(', ') },
      { header: 'Score', value: (r) => r.score ?? '' },
    ])
    return { filename: `asset-vault-netwerk-kennis-${stamp}.csv`, csv, rows: rows.length }
  }
  if (kind === 'crypto') {
    const c = ctables()
    const assets = new Map((await c.assets.toArray()).map((a) => [a.id, a.symbol]))
    const wallets = new Map((await c.wallets.toArray()).map((w) => [w.id, w.name]))
    const sourceNames = new Map((await ftables().incomeSources.toArray()).map((s) => [s.id, s.name]))
    const all = await c.tx.toArray()
    const p = computePortfolio(all)
    const gain = new Map<string, number>()
    for (const r of p.realized) gain.set(r.txId, (gain.get(r.txId) ?? 0) + r.gainCents)
    // Hoeveelheden met punt en volle precisie (18 decimalen), zodat er niets verloren gaat.
    const csv = toCsv(sortTx(all), [
      { header: 'Datum', value: (x) => formatDate(x.date) },
      { header: 'Type', value: (x) => CRYPTO_TX_LABEL[x.type] },
      { header: 'Wallet', value: (x) => wallets.get(x.walletId) ?? '' },
      { header: 'Naar wallet', value: (x) => (x.toWalletId ? (wallets.get(x.toWalletId) ?? '') : '') },
      { header: 'Munt', value: (x) => assets.get(x.assetId) ?? '' },
      { header: 'Aantal', value: (x) => x.quantity },
      { header: 'Ontvangen munt', value: (x) => (x.toAssetId ? (assets.get(x.toAssetId) ?? '') : '') },
      { header: 'Ontvangen aantal', value: (x) => x.toQuantity ?? '' },
      { header: 'EUR', value: (x) => csvAmount(x.eurCents) },
      { header: 'Fee EUR', value: (x) => csvAmount(x.feeEurCents) },
      { header: 'Fee munten', value: (x) => x.feeQuantity ?? '' },
      { header: 'Gerealiseerd', value: (x) => (gain.has(x.id) ? csvAmount(gain.get(x.id)) : '') },
      {
        header: 'Inkomstenbron',
        value: (x) => (x.type !== 'reward' ? '' : x.incomeSourceId ? (sourceNames.get(x.incomeSourceId) ?? '') : 'Crypto-reward'),
      },
      { header: 'Notitie', value: (x) => x.note },
    ])
    return { filename: `asset-vault-crypto-${stamp}.csv`, csv, rows: all.length }
  }
  if (kind === 'incomes') {
    const f = ftables()
    const c = ctables()
    const p = computePortfolio(await c.tx.toArray())
    const entries = incomeEntries({
      sources: await f.incomeSources.toArray(),
      incomes: await f.incomes.toArray(),
      bankTx: await f.bankTransactions.toArray(),
      items,
      sales: await t.sales.toArray(),
      crypto: { realized: p.realized, rewards: p.rewards, symbols: new Map((await c.assets.toArray()).map((a) => [a.id, a.symbol])) },
    }).reverse()
    const csv = toCsv(entries, [
      { header: 'Datum', value: (e) => formatDate(e.date) },
      { header: 'Bron', value: (e) => e.sourceName },
      { header: 'Soort', value: (e) => INCOME_KIND_LABEL[e.kind] },
      { header: 'Inkomst', value: (e) => csvAmount(e.amountCents) },
      { header: 'Winst', value: (e) => csvAmount(e.profitCents) },
      { header: 'Herkomst', value: (e) => e.origin },
      { header: 'Omschrijving', value: (e) => e.label },
    ])
    return { filename: `asset-vault-inkomsten-${stamp}.csv`, csv, rows: entries.length }
  }
  if (kind === 'items') {
    const csv = toCsv(items.sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [
      { header: 'Naam', value: (i) => i.name },
      { header: 'Type', value: (i) => i.type },
      { header: 'Status', value: (i) => STATUS_LABEL[i.status] },
      { header: 'Categorie', value: (i) => i.category },
      { header: 'Staat', value: (i) => (i.condition ? CONDITION_LABEL[i.condition] : '') },
      { header: 'Aantal', value: (i) => i.quantity },
      { header: 'Aankoopprijs', value: (i) => csvAmount(i.purchasePriceCents) },
      { header: 'Extra kosten', value: (i) => csvAmount(i.extraCostsCents) },
      { header: 'Geschatte waarde per stuk', value: (i) => csvAmount(i.estimatedValueCents) },
      { header: 'Aankoopdatum', value: (i) => formatDate(i.purchaseDate) },
      { header: 'Gekocht bij', value: (i) => i.purchasedFrom },
      { header: 'Opslagplaats', value: (i) => i.storageLocation },
      { header: 'Notities', value: (i) => i.notes },
    ])
    return { filename: `asset-vault-voorraad-${stamp}.csv`, csv, rows: items.length }
  }
  if (kind === 'listings') {
    const ls = (await t.listings.toArray()).sort((a, b) => a.listedAt.localeCompare(b.listedAt))
    const csv = toCsv(ls, [
      { header: 'Item', value: (l) => byId.get(l.itemId)?.name ?? '' },
      { header: 'Platform', value: (l) => platformName(l) },
      { header: 'Vraagprijs', value: (l) => csvAmount(l.askingCents) },
      { header: 'Minimumprijs', value: (l) => csvAmount(l.minimumCents) },
      { header: 'Online sinds', value: (l) => formatDate(l.listedAt) },
      { header: 'Status', value: (l) => l.status },
      { header: 'Offline sinds', value: (l) => (l.offlineAt ? formatDate(l.offlineAt) : '') },
      { header: 'Link', value: (l) => l.url },
    ])
    return { filename: `asset-vault-listings-${stamp}.csv`, csv, rows: ls.length }
  }
  const sales = await t.sales.toArray()
  const listings = await t.listings.toArray()
  const bases = new Map<string, number>()
  for (const i of items) for (const [k, v] of saleCostBasis(i, sales)) bases.set(k, v)
  const csv = toCsv(sales.sort((a, b) => a.soldAt.localeCompare(b.soldAt)), [
    { header: 'Datum', value: (s) => formatDate(s.soldAt) },
    { header: 'Item', value: (s) => byId.get(s.itemId)?.name ?? '' },
    { header: 'Platform', value: (s) => platformName(s) },
    { header: 'Aantal', value: (s) => s.quantity },
    { header: 'Verkoopprijs', value: (s) => csvAmount(s.salePriceCents) },
    { header: 'Verzendkosten', value: (s) => csvAmount(s.shippingCents) },
    { header: 'Platformkosten', value: (s) => csvAmount(s.platformFeeCents) },
    { header: 'Andere kosten', value: (s) => csvAmount(s.otherCostsCents) },
    { header: 'Kostprijs', value: (s) => csvAmount(s.returnedAt ? null : (bases.get(s.id) ?? 0)) },
    {
      header: 'Netto winst',
      value: (s) => {
        if (s.returnedAt) return ''
        return csvAmount(saleResult(s, bases.get(s.id) ?? 0, null).net)
      },
    },
    { header: 'Marge', value: (s) => (s.returnedAt ? '' : formatPercent(saleResult(s, bases.get(s.id) ?? 0, null).margin)) },
    {
      header: 'Dagen tot verkoop',
      value: (s) => {
        const it = byId.get(s.itemId)
        return it ? saleResult(s, 0, saleStartDate(it, listings)).days : ''
      },
    },
    { header: 'Afgehandeld', value: (s) => (s.completedAt ? formatDate(s.completedAt) : '') },
    { header: 'Retour', value: (s) => (s.returnedAt ? formatDate(s.returnedAt) : '') },
    { header: 'Notitie', value: (s) => s.note },
  ])
  return { filename: `asset-vault-verkopen-${stamp}.csv`, csv, rows: sales.length }
}
