import { tables } from '../db/repo'
import { CONDITION_LABEL, STATUS_LABEL, platformName } from '../db/types'
import { formatPercent, saleCostBasis, saleResult, saleStartDate } from './calc'
import { csvAmount, toCsv } from './csv'
import { formatDate } from './dates'

export type ExportKind = 'items' | 'listings' | 'sales'

export async function buildExport(kind: ExportKind): Promise<{ filename: string; csv: string; rows: number }> {
  const t = tables()
  const items = await t.items.toArray()
  const byId = new Map(items.map((i) => [i.id, i]))
  const stamp = new Date().toISOString().slice(0, 10)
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
