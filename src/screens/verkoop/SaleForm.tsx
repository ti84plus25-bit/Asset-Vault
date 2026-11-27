import { useMemo, useState } from 'react'
import { registerSale, setListingOffline } from '../../db/repo'
import { PLATFORMS, PLATFORM_LABEL, platformName, type Listing, type Platform } from '../../db/types'
import { useItems, useListings, useSales, useThumbs } from '../../data'
import { formatPercent, remainingUnits, saleCostBasis, saleResult, saleStartDate } from '../../lib/calc'
import { todayIso } from '../../lib/dates'
import { formatEuro } from '../../lib/money'
import { navigate } from '../../router'
import { Banner, Button, Card, Empty, Field, Page, SectionTitle, cx } from '../../ui/kit'
import { DateField, MoneyField, NumberField } from '../../ui/fields'
import { Stat, Thumb } from '../../ui/items'
import type { Item, Sale } from '../../db/types'

export function SaleForm({ itemId }: { itemId: string | null }) {
  const items = useItems()
  const sales = useSales()
  const listings = useListings()
  const thumbs = useThumbs()
  const [picked, setPicked] = useState<string | null>(itemId)
  const [q, setQ] = useState('')

  if (!items || !sales || !listings) return null
  const item = picked ? items.find((i) => i.id === picked) : undefined

  if (!item) {
    const needle = q.trim().toLowerCase()
    const open = items
      .filter((i) => remainingUnits(i, sales) > 0)
      .filter((i) => !needle || i.name.toLowerCase().includes(needle))
      .sort((a, b) => (a.status === 'te_koop' || a.status === 'gereserveerd' ? -1 : 1) - (b.status === 'te_koop' || b.status === 'gereserveerd' ? -1 : 1))
    return (
      <Page title="Wat is verkocht?" back="/verkoop">
        <Field label="Zoeken" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        {open.length === 0 ? (
          <Empty icon="box" title="Niets te verkopen" text="Er zijn geen items met stuks in bezit." />
        ) : (
          <Card className="!p-0">
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {open.map((i) => (
                <li key={i.id}>
                  <button type="button" onClick={() => setPicked(i.id)} className="flex min-h-16 w-full items-center gap-3 px-3 py-2 text-left">
                    <Thumb blob={thumbs?.get(i.id)} size={44} />
                    <span className="min-w-0 flex-1 truncate font-medium">{i.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </Page>
    )
  }
  return <SaleFormFor key={item.id} item={item} sales={sales} listings={listings} />
}

function SaleFormFor({ item, sales, listings }: { item: Item; sales: Sale[]; listings: Listing[] }) {
  const itemId = item.id
  const active = useMemo(() => listings.filter((l) => l.itemId === itemId && l.status === 'actief'), [listings, itemId])
  const left = remainingUnits(item, sales)

  const first = active[0]
  const [listingId, setListingId] = useState<string | null>(first?.id ?? null)
  const [platform, setPlatform] = useState<Platform>(first?.platform ?? 'vinted')
  const [otherName, setOtherName] = useState(first?.platformName ?? '')
  const [quantity, setQuantity] = useState(left)
  const [soldAt, setSoldAt] = useState(todayIso())
  const [price, setPrice] = useState<number | null | undefined>(first?.askingCents ?? null)
  const [shipping, setShipping] = useState<number | null | undefined>(null)
  const [fee, setFee] = useState<number | null | undefined>(null)
  const [other, setOther] = useState<number | null | undefined>(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ saleId: string; offline: Listing[] } | null>(null)

  const valid = price != null && shipping !== undefined && fee !== undefined && other !== undefined && quantity >= 1 && quantity <= left

  const preview = useMemo(() => {
    if (price == null) return null
    const draft: Sale = {
      id: '__preview',
      itemId,
      listingId,
      platform,
      platformName: otherName,
      quantity,
      soldAt,
      salePriceCents: price,
      shippingCents: shipping ?? 0,
      platformFeeCents: fee ?? 0,
      otherCostsCents: other ?? 0,
      note,
      completedAt: null,
      returnedAt: null,
      createdAt: '9999',
      updatedAt: '',
    }
    const basis = saleCostBasis(item, [...sales, draft]).get('__preview') ?? 0
    return saleResult(draft, basis, saleStartDate(item, listings))
  }, [price, shipping, fee, other, quantity, soldAt, item, sales, listings, itemId, listingId, platform, otherName, note])

  function chooseListing(l: Listing | null) {
    setListingId(l?.id ?? null)
    if (l) {
      setPlatform(l.platform)
      setOtherName(l.platformName)
      if (price == null && l.askingCents != null) setPrice(l.askingCents)
    }
  }

  async function save() {
    if (!valid || price == null || busy) return
    setBusy(true)
    setError(null)
    try {
      const r = await registerSale({
        itemId,
        listingId,
        platform,
        platformName: platform === 'andere' ? otherName.trim() : '',
        quantity,
        soldAt,
        salePriceCents: price,
        shippingCents: shipping ?? 0,
        platformFeeCents: fee ?? 0,
        otherCostsCents: other ?? 0,
        note: note.trim(),
      })
      setDone({ saleId: r.saleId, offline: r.toTakeOffline })
      window.scrollTo(0, 0)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bewaren mislukt')
    } finally {
      setBusy(false)
    }
  }

  if (done) return <AfterSale item={item.name} saleId={done.saleId} offline={done.offline} />

  return (
    <Page title="Verkocht!" back={`/voorraad/${itemId}`}>
      <p className="font-semibold">{item.name}</p>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        {active.length > 0 && (
          <div>
            <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Via welke listing?</span>
            <div className="grid grid-cols-2 gap-2">
              {active.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  aria-pressed={listingId === l.id}
                  onClick={() => chooseListing(l)}
                  className={cx('min-h-12 rounded-xl px-2 text-[15px] font-semibold ring-1', listingId === l.id ? 'bg-brand-800 text-white ring-brand-800' : 'bg-white ring-slate-300 dark:bg-slate-900 dark:ring-slate-700')}
                >
                  {platformName(l)}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={listingId === null}
                onClick={() => chooseListing(null)}
                className={cx('min-h-12 rounded-xl px-2 text-[15px] font-semibold ring-1', listingId === null ? 'bg-brand-800 text-white ring-brand-800' : 'bg-white ring-slate-300 dark:bg-slate-900 dark:ring-slate-700')}
              >
                Ander kanaal
              </button>
            </div>
          </div>
        )}
        {listingId === null && (
          <div>
            <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Platform</span>
            <div className="grid grid-cols-3 gap-2">
              {PLATFORMS.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={platform === p}
                  onClick={() => setPlatform(p)}
                  className={cx('min-h-12 rounded-xl text-[15px] font-semibold ring-1', platform === p ? 'bg-brand-800 text-white ring-brand-800' : 'bg-white ring-slate-300 dark:bg-slate-900 dark:ring-slate-700')}
                >
                  {PLATFORM_LABEL[p]}
                </button>
              ))}
            </div>
            {platform === 'andere' && (
              <div className="mt-3">
                <Field label="Naam (bv. vriend, beurs)" value={otherName} onChange={(e) => setOtherName(e.target.value)} />
              </div>
            )}
          </div>
        )}
        {item.quantity > 1 && <NumberField label={`Aantal (nog ${left} in bezit)`} value={quantity} onValue={(n) => setQuantity(Math.min(left, n))} />}
        <MoneyField label="Verkoopprijs (wat de koper betaalt)" cents={price ?? null} onCents={setPrice} />
        <div className="grid grid-cols-2 gap-3">
          <MoneyField label="Verzendkosten" cents={shipping ?? null} onCents={setShipping} />
          <MoneyField label="Platformkosten" cents={fee ?? null} onCents={setFee} />
        </div>
        <MoneyField label="Andere kosten" cents={other ?? null} onCents={setOther} hint="Bv. verpakking, parking" />
        <DateField label="Verkocht op" value={soldAt} onValue={setSoldAt} />
        <Field label="Notitie" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Bv. naam koper" />

        {preview && (
          <Card>
            <div className="grid grid-cols-2 gap-3">
              <Stat label="Netto winst" value={formatEuro(preview.net)} tone={preview.net >= 0 ? 'pos' : 'neg'} />
              <Stat label="Kostprijs" value={formatEuro(preview.costBasis)} />
              <Stat label="Marge" value={formatPercent(preview.margin)} />
              <Stat label="ROI" value={formatPercent(preview.roi)} sub={preview.days != null ? `${preview.days} dagen tot verkoop` : undefined} />
            </div>
          </Card>
        )}
        {error && <Banner level="error">{error}</Banner>}
        <Button type="submit" disabled={!valid || busy}>
          Verkoop bewaren
        </Button>
      </form>
    </Page>
  )
}

function AfterSale({ item, saleId, offline }: { item: string; saleId: string; offline: Listing[] }) {
  const [handled, setHandled] = useState<Set<string>>(new Set())
  return (
    <Page title="Bewaard" back="/verkoop">
      <Banner level="ok">
        Verkoop van <strong>{item}</strong> bewaard.
      </Banner>
      {offline.length > 0 && (
        <section>
          <SectionTitle>Haal deze listings offline</SectionTitle>
          <p className="mb-3 text-[15px] text-slate-600 dark:text-slate-400">
            Open de advertentie, verwijder ze op het platform en vink ze daarna hier af.
          </p>
          <div className="space-y-2">
            {offline.map((l) => {
              const ok = handled.has(l.id)
              return (
                <Card key={l.id} className="!p-3">
                  <div className="flex items-center gap-2">
                    <span className={cx('min-w-0 flex-1 font-semibold', ok && 'text-slate-400 line-through')}>{platformName(l)}</span>
                    {l.url && (
                      <a href={l.url} target="_blank" rel="noopener noreferrer" className="grid min-h-12 place-items-center rounded-xl px-4 font-semibold ring-1 ring-slate-300 dark:ring-slate-700">
                        Open
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={ok}
                      onClick={async () => {
                        await setListingOffline(l.id)
                        setHandled(new Set(handled).add(l.id))
                      }}
                      className="min-h-12 rounded-xl bg-brand-800 px-4 font-semibold text-white disabled:bg-slate-300 dark:disabled:bg-slate-700"
                    >
                      {ok ? '✓ Offline' : 'Is offline'}
                    </button>
                  </div>
                </Card>
              )
            })}
          </div>
        </section>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => navigate(`/verkoop/${saleId}`, { replace: true })}>
          Bekijk verkoop
        </Button>
        <Button onClick={() => navigate('/verkoop', { replace: true })}>Klaar</Button>
      </div>
    </Page>
  )
}
