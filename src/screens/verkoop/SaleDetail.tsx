import { useLiveQuery } from 'dexie-react-hooks'
import { completeSale, deleteSale, returnSale, tables } from '../../db/repo'
import { platformName } from '../../db/types'
import { useItems, useListings, useSales } from '../../data'
import { formatPercent, saleCostBasis, saleResult, saleStartDate } from '../../lib/calc'
import { formatDate } from '../../lib/dates'
import { formatEuro } from '../../lib/money'
import { goBack, navigate } from '../../router'
import { Banner, Button, Card, Empty, Page } from '../../ui/kit'
import { Stat } from '../../ui/items'

export function SaleDetail({ id }: { id: string }) {
  const sale = useLiveQuery(async () => (await tables().sales.get(id)) ?? null, [id])
  const items = useItems()
  const sales = useSales()
  const listings = useListings()
  if (sale === undefined || !items || !sales || !listings) return null
  if (sale === null)
    return (
      <Page title="Verkoop" back="/verkoop">
        <Empty icon="tag" title="Verkoop niet gevonden" text="Misschien werd ze verwijderd." />
      </Page>
    )
  const item = items.find((i) => i.id === sale.itemId)
  const basis = item ? (saleCostBasis(item, sales).get(sale.id) ?? 0) : 0
  const r = saleResult(sale, basis, item ? saleStartDate(item, listings) : null)

  return (
    <Page title="Verkoop" back="/verkoop">
      {item && (
        <button type="button" className="text-left text-lg font-semibold text-brand-800 underline dark:text-brand-100" onClick={() => navigate(`/voorraad/${item.id}`)}>
          {item.name}
        </button>
      )}
      <p className="text-[15px] text-slate-600 dark:text-slate-400">
        {formatDate(sale.soldAt)} · {platformName(sale)}
        {sale.quantity > 1 && ` · ${sale.quantity} stuks`}
        {sale.note && ` · ${sale.note}`}
      </p>
      {sale.returnedAt ? (
        <Banner level="warn">Teruggestuurd op {formatDate(sale.returnedAt)}. Deze verkoop telt niet mee.</Banner>
      ) : (
        <Card>
          <div className="grid grid-cols-2 gap-4">
            <Stat label="Netto winst" value={formatEuro(r.net)} tone={r.net >= 0 ? 'pos' : 'neg'} />
            <Stat label="Verkoopprijs" value={formatEuro(r.revenue)} />
            <Stat label="Kostprijs item" value={formatEuro(r.costBasis)} />
            <Stat label="Verkoopkosten" value={formatEuro(r.costs)} sub={`verz. ${formatEuro(sale.shippingCents)} · platf. ${formatEuro(sale.platformFeeCents)}`} />
            <Stat label="Marge" value={formatPercent(r.margin)} />
            <Stat label="ROI" value={formatPercent(r.roi)} />
            <Stat label="Dagen tot verkoop" value={r.days != null ? String(r.days) : '–'} />
            <Stat label="Afgehandeld" value={sale.completedAt ? formatDate(sale.completedAt) : 'nog niet'} />
          </div>
        </Card>
      )}
      {!sale.returnedAt && (
        <Button variant={sale.completedAt ? 'secondary' : 'primary'} onClick={() => void completeSale(sale.id, !sale.completedAt)}>
          {sale.completedAt ? 'Toch nog niet afgehandeld' : 'Afgehandeld (verzonden en betaald)'}
        </Button>
      )}
      <Button
        variant="secondary"
        onClick={() => {
          if (sale.returnedAt || window.confirm('Heeft de koper het teruggestuurd? De verkoop telt dan niet meer mee en het item is terug in bezit.')) {
            void returnSale(sale.id, !sale.returnedAt)
          }
        }}
      >
        {sale.returnedAt ? 'Retour ongedaan maken' : 'Koper stuurde terug (retour)'}
      </Button>
      <Button
        variant="ghost"
        className="!text-red-700 dark:!text-red-400"
        onClick={async () => {
          if (!window.confirm('Deze verkoop definitief verwijderen?')) return
          await deleteSale(sale.id)
          goBack('/verkoop')
        }}
      >
        Verkoop verwijderen
      </Button>
    </Page>
  )
}
