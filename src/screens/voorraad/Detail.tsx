import { useMemo, useState } from 'react'
import { addPhotos, deleteItem, deletePhoto, setListingOffline, updateItem } from '../../db/repo'
import { CONDITION_LABEL, STATUSES, STATUS_HELP, STATUS_LABEL, platformName, type ItemStatus, type Photo } from '../../db/types'
import { useItem, useListings, useObjectUrl, usePhotos, useSales } from '../../data'
import { formatPercent, remainingUnits, saleCostBasis, saleResult, saleStartDate } from '../../lib/calc'
import { formatDate, todayIso } from '../../lib/dates'
import { formatEuro } from '../../lib/money'
import { daysBetweenDates } from '../../lib/calc'
import { navigate } from '../../router'
import { Banner, Button, Card, Empty, Page, SectionTitle } from '../../ui/kit'
import { SelectField } from '../../ui/fields'
import { StatusBadge, Thumb } from '../../ui/items'
import { PhotoButtons } from '../../ui/PhotoPicker'
import { LinkedFrom } from '../../ui/network'

export function ItemDetail({ id }: { id: string }) {
  const item = useItem(id)
  const photos = usePhotos(id)
  const allSales = useSales()
  const allListings = useListings()
  const [full, setFull] = useState<Photo | null>(null)
  const [error, setError] = useState<string | null>(null)

  const sales = useMemo(() => (allSales ?? []).filter((s) => s.itemId === id).sort((a, b) => b.soldAt.localeCompare(a.soldAt)), [allSales, id])
  const listings = useMemo(
    () => (allListings ?? []).filter((l) => l.itemId === id).sort((a, b) => (a.status === 'actief' ? -1 : 1) - (b.status === 'actief' ? -1 : 1) || b.listedAt.localeCompare(a.listedAt)),
    [allListings, id],
  )

  if (item === undefined || !allSales || !allListings) return null
  if (item === null)
    return (
      <Page title="Item" back="/voorraad">
        <Empty icon="box" title="Item niet gevonden" text="Misschien werd het verwijderd." />
      </Page>
    )

  const left = remainingUnits(item, allSales)
  const bases = saleCostBasis(item, allSales)
  const start = saleStartDate(item, allListings)
  const cost = item.purchasePriceCents + item.extraCostsCents

  async function remove() {
    if (!item) return
    if (!window.confirm(`"${item.name}" definitief verwijderen, met foto's en listings?`)) return
    try {
      await deleteItem(item.id)
      navigate('/voorraad', { replace: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Verwijderen mislukt')
    }
  }

  return (
    <Page title={item.name} back="/voorraad">
      {photos && photos.length > 0 ? (
        <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4">
          {photos.map((p) => (
            <button key={p.id} type="button" onClick={() => setFull(p)} className="shrink-0 snap-start" aria-label="Foto vergroten">
              <Thumb blob={p.thumb} size={photos.length === 1 ? 160 : 120} />
            </button>
          ))}
        </div>
      ) : null}
      <PhotoButtons onPhotos={(p) => addPhotos(item.id, p)} />

      <Card>
        <div className="flex items-start justify-between gap-3">
          <StatusBadge status={item.status} />
          <span className="text-sm text-slate-500 dark:text-slate-400">{item.type === 'verkopen' ? 'Om te verkopen' : 'Persoonlijk'}</span>
        </div>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[15px]">
          <Row k="Aankoopprijs" v={formatEuro(item.purchasePriceCents)} />
          {item.extraCostsCents !== 0 && <Row k="Extra kosten" v={formatEuro(item.extraCostsCents)} />}
          {item.extraCostsCents !== 0 && <Row k="Totale kost" v={formatEuro(cost)} />}
          {item.estimatedValueCents != null && <Row k="Geschatte waarde" v={`${formatEuro(item.estimatedValueCents)}${item.quantity > 1 ? ' / stuk' : ''}`} />}
          {item.quantity > 1 && <Row k="Aantal" v={`${left} van ${item.quantity} nog in bezit`} />}
          <Row k="Gekocht" v={`${formatDate(item.purchaseDate)}${item.purchasedFrom ? ` · ${item.purchasedFrom}` : ''}`} />
          {item.category && <Row k="Categorie" v={item.category} />}
          {item.condition && <Row k="Staat" v={CONDITION_LABEL[item.condition]} />}
          {item.storageLocation && <Row k="Opslag" v={item.storageLocation} />}
        </dl>
        {item.notes && <p className="mt-3 whitespace-pre-wrap text-[15px] text-slate-700 dark:text-slate-300">{item.notes}</p>}
      </Card>

      <SelectField
        label="Status"
        value={item.status}
        onChange={(e) => void updateItem(item.id, { status: e.target.value as ItemStatus })}
        hint={STATUS_HELP[item.status]}
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {STATUS_LABEL[s]}
          </option>
        ))}
      </SelectField>

      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => navigate(`/verkoop/listing/nieuw?item=${item.id}`)} disabled={left === 0}>
          Zet online
        </Button>
        <Button onClick={() => navigate(`/verkoop/verkocht?item=${item.id}`)} disabled={left === 0}>
          Verkocht!
        </Button>
      </div>

      <section>
        <SectionTitle>Listings</SectionTitle>
        {listings.length === 0 ? (
          <p className="text-[15px] text-slate-500 dark:text-slate-400">Nog nergens online gezet.</p>
        ) : (
          <div className="space-y-2">
            {listings.map((l) => {
              const days = daysBetweenDates(l.listedAt, l.offlineAt ?? todayIso())
              return (
                <Card key={l.id} className="!p-3">
                  <div className="flex items-center justify-between gap-2">
                    <button type="button" className="min-w-0 text-left" onClick={() => navigate(`/verkoop/listing/${l.id}`)}>
                      <span className="block font-semibold">{platformName(l)}</span>
                      <span className="block text-sm text-slate-500 dark:text-slate-400">
                        {l.askingCents != null ? formatEuro(l.askingCents) : 'geen prijs'}
                        {l.minimumCents != null && ` · min. ${formatEuro(l.minimumCents)}`} · {l.status}
                        {days != null && ` · ${days} d`}
                      </span>
                    </button>
                    <div className="flex shrink-0 gap-2">
                      {l.url && (
                        <a href={l.url} target="_blank" rel="noopener noreferrer" className="grid min-h-11 place-items-center rounded-lg px-3 text-sm font-semibold text-brand-800 ring-1 ring-slate-300 dark:text-brand-100 dark:ring-slate-700">
                          Open
                        </a>
                      )}
                      {l.status === 'actief' && (
                        <button type="button" onClick={() => void setListingOffline(l.id)} className="min-h-11 rounded-lg px-3 text-sm font-semibold ring-1 ring-slate-300 dark:ring-slate-700">
                          Offline
                        </button>
                      )}
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </section>

      {sales.length > 0 && (
        <section>
          <SectionTitle>Verkopen</SectionTitle>
          <div className="space-y-2">
            {sales.map((s) => {
              const r = saleResult(s, bases.get(s.id) ?? 0, start)
              return (
                <button key={s.id} type="button" onClick={() => navigate(`/verkoop/${s.id}`)} className="block w-full text-left">
                  <Card className="!p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        <span className="block font-semibold">
                          {formatDate(s.soldAt)} · {platformName(s)} {s.quantity > 1 && `· ${s.quantity} st.`}
                        </span>
                        <span className="block text-sm text-slate-500 dark:text-slate-400">
                          {s.returnedAt ? 'Teruggestuurd' : `${formatEuro(s.salePriceCents)} · marge ${formatPercent(r.margin)}`}
                        </span>
                      </span>
                      {!s.returnedAt && (
                        <span className={`font-bold tabular-nums ${r.net >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                          {formatEuro(r.net)}
                        </span>
                      )}
                    </div>
                  </Card>
                </button>
              )
            })}
          </div>
        </section>
      )}

      <LinkedFrom toId={item.id} />

      {error && <Banner level="error">{error}</Banner>}
      <div className="grid grid-cols-2 gap-2 pt-2">
        <Button variant="secondary" onClick={() => navigate(`/voorraad/${item.id}/bewerk`)}>
          Bewerken
        </Button>
        <Button variant="ghost" className="!text-red-700 dark:!text-red-400" onClick={() => void remove()}>
          Verwijderen
        </Button>
      </div>

      {full && <FullPhoto photo={full} onClose={() => setFull(null)} onDelete={async () => { await deletePhoto(full.id); setFull(null) }} />}
    </Page>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <>
      <dt className="text-slate-500 dark:text-slate-400">{k}</dt>
      <dd className="min-w-0 break-words">{v}</dd>
    </>
  )
}

function FullPhoto({ photo, onClose, onDelete }: { photo: Photo; onClose: () => void; onDelete: () => void }) {
  const url = useObjectUrl(photo.blob)
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-black" role="dialog" aria-modal="true" aria-label="Foto">
      <div className="flex justify-between p-3 pt-safe">
        <button type="button" onClick={onClose} className="min-h-12 rounded-xl px-4 font-semibold text-white">
          Sluiten
        </button>
        <button
          type="button"
          onClick={() => window.confirm('Deze foto verwijderen?') && onDelete()}
          className="min-h-12 rounded-xl px-4 font-semibold text-red-400"
        >
          Verwijderen
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center">{url && <img src={url} alt="" className="max-h-full max-w-full object-contain" />}</div>
    </div>
  )
}
