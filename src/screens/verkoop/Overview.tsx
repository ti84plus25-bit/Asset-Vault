import { useMemo, useState } from 'react'
import { useItems, useListings, useSales, useThumbs } from '../../data'
import { PLATFORMS, platformName, PLATFORM_LABEL } from '../../db/types'
import { daysBetweenDates, saleCostBasis, saleResult, summarizeSales } from '../../lib/calc'
import { formatDate, todayIso } from '../../lib/dates'
import { formatEuro } from '../../lib/money'
import { navigate } from '../../router'
import { Button, Card, Empty, Page, cx } from '../../ui/kit'
import { Segmented } from '../../ui/fields'
import { Stat, Thumb } from '../../ui/items'

export const STALE_LISTING_DAYS = 30

export function VerkoopOverview() {
  const items = useItems()
  const sales = useSales()
  const listings = useListings()
  const thumbs = useThumbs()
  const [tab, setTab] = useState<'online' | 'verkocht'>('online')

  const month = todayIso().slice(0, 7)
  const year = todayIso().slice(0, 4)
  const stats = useMemo(() => {
    if (!items || !sales) return null
    return {
      month: summarizeSales(items, sales, (s) => s.soldAt.startsWith(month)),
      year: summarizeSales(items, sales, (s) => s.soldAt.startsWith(year)),
    }
  }, [items, sales, month, year])

  const byId = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items])
  const bases = useMemo(() => {
    const m = new Map<string, number>()
    for (const i of items ?? []) for (const [k, v] of saleCostBasis(i, sales ?? [])) m.set(k, v)
    return m
  }, [items, sales])

  if (!items || !sales || !listings || !stats) return null
  const active = listings.filter((l) => l.status === 'actief')
  const today = todayIso()

  return (
    <Page title="Verkoop">
      <Card>
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Winst deze maand" value={formatEuro(stats.month.net)} sub={`${stats.month.count} verkopen · omzet ${formatEuro(stats.month.revenue)}`} tone={stats.month.net >= 0 ? 'pos' : 'neg'} />
          <Stat label={`Winst ${year}`} value={formatEuro(stats.year.net)} sub={`${stats.year.count} verkopen`} tone={stats.year.net >= 0 ? 'pos' : 'neg'} />
        </div>
      </Card>
      <Button icon="tag" onClick={() => navigate('/verkoop/verkocht')}>
        Verkoop registreren
      </Button>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'online', label: `Online (${active.length})` },
          { value: 'verkocht', label: `Verkocht (${sales.length})` },
        ]}
      />

      {tab === 'online' ? (
        active.length === 0 ? (
          <Empty icon="tag" title="Niets online" text='Open een item in de voorraad en tik op "Zet online".' />
        ) : (
          PLATFORMS.filter((p) => active.some((l) => l.platform === p)).map((p) => (
            <section key={p}>
              <h2 className="mb-2 font-semibold text-slate-600 dark:text-slate-400">{PLATFORM_LABEL[p]}</h2>
              <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 dark:divide-slate-800 dark:bg-slate-900 dark:ring-slate-800">
                {active
                  .filter((l) => l.platform === p)
                  .sort((a, b) => a.listedAt.localeCompare(b.listedAt))
                  .map((l) => {
                    const item = byId.get(l.itemId)
                    const days = daysBetweenDates(l.listedAt, today) ?? 0
                    return (
                      <li key={l.id}>
                        <button type="button" onClick={() => navigate(`/voorraad/${l.itemId}`)} className="flex w-full items-center gap-3 px-3 py-3 text-left">
                          <Thumb blob={thumbs?.get(l.itemId)} size={48} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold">{item?.name ?? '?'}</span>
                            <span className="block text-sm text-slate-500 dark:text-slate-400">
                              {p === 'andere' ? `${platformName(l)} · ` : ''}
                              {l.askingCents != null ? formatEuro(l.askingCents) : 'geen prijs'}
                              {l.minimumCents != null && ` (min. ${formatEuro(l.minimumCents)})`}
                            </span>
                          </span>
                          <span
                            className={cx(
                              'shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold',
                              days > STALE_LISTING_DAYS ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
                            )}
                          >
                            {days} d
                          </span>
                        </button>
                      </li>
                    )
                  })}
              </ul>
            </section>
          ))
        )
      ) : sales.length === 0 ? (
        <Empty icon="tag" title="Nog geen verkopen" text="Registreer je eerste verkoop." />
      ) : (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 dark:divide-slate-800 dark:bg-slate-900 dark:ring-slate-800">
          {[...sales]
            .sort((a, b) => b.soldAt.localeCompare(a.soldAt) || b.createdAt.localeCompare(a.createdAt))
            .map((s) => {
              const r = saleResult(s, bases.get(s.id) ?? 0, null)
              return (
                <li key={s.id}>
                  <button type="button" onClick={() => navigate(`/verkoop/${s.id}`)} className="flex w-full items-center gap-3 px-3 py-3 text-left">
                    <Thumb blob={thumbs?.get(s.itemId)} size={48} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{byId.get(s.itemId)?.name ?? '?'}</span>
                      <span className="block text-sm text-slate-500 dark:text-slate-400">
                        {formatDate(s.soldAt)} · {platformName(s)} {!s.completedAt && !s.returnedAt && '· te verzenden'}
                      </span>
                    </span>
                    <span className={cx('shrink-0 font-bold tabular-nums', s.returnedAt ? 'text-slate-400 line-through' : r.net >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400')}>
                      {formatEuro(r.net)}
                    </span>
                  </button>
                </li>
              )
            })}
        </ul>
      )}
    </Page>
  )
}
