import { useMemo, useState } from 'react'
import { INCOME_KIND_LABEL } from '../../db/types'
import { useIncomeEntries, useSources } from '../../data'
import { missingRecurring, monthLabel, possibleDuplicates, shiftMonth, sumEntries, totalsBySource, type IncomeEntry } from '../../lib/income'
import { formatDate, todayIso } from '../../lib/dates'
import { formatEuro } from '../../lib/money'
import { navigate } from '../../router'
import { Banner, Button, Card, Empty, Page, SectionTitle, cx } from '../../ui/kit'
import { Stat } from '../../ui/items'

const ORIGIN_LABEL: Record<IncomeEntry['origin'], string> = { manueel: 'manueel', bank: 'bank', verkoop: 'verkoop', crypto: 'crypto' }

export function entryHref(e: IncomeEntry): string {
  if (e.origin === 'manueel') return `/inkomsten/${e.refId}`
  if (e.origin === 'bank') return `/bank/tx/${e.refId}`
  if (e.origin === 'crypto') return `/crypto/tx/${e.refId}`
  return `/verkoop/${e.refId}`
}

export function Inkomsten() {
  const entries = useIncomeEntries()
  const sources = useSources()
  const [month, setMonth] = useState(todayIso().slice(0, 7))
  const inMonth = useMemo(() => (entries ?? []).filter((e) => e.date.startsWith(month)), [entries, month])
  const dups = useMemo(() => possibleDuplicates(entries ?? []), [entries])
  if (!entries || !sources) return null
  const total = sumEntries(inMonth)
  const bySource = totalsBySource(inMonth)
  const year = month.slice(0, 4)
  const yearTotal = sumEntries(entries.filter((e) => e.date.startsWith(year)))
  const missing = month === todayIso().slice(0, 7) ? missingRecurring(sources, entries, todayIso()) : []

  return (
    <Page title="Inkomsten" back="/meer">
      <div className="flex items-center justify-between gap-2">
        <button type="button" aria-label="Vorige maand" onClick={() => setMonth(shiftMonth(month, -1))} className="grid h-12 w-12 place-items-center rounded-xl text-2xl ring-1 ring-slate-300 dark:ring-slate-700">
          ‹
        </button>
        <p className="text-lg font-semibold">{monthLabel(month)}</p>
        <button type="button" aria-label="Volgende maand" onClick={() => setMonth(shiftMonth(month, 1))} className="grid h-12 w-12 place-items-center rounded-xl text-2xl ring-1 ring-slate-300 dark:ring-slate-700">
          ›
        </button>
      </div>
      <Card>
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Inkomsten" value={formatEuro(total.amountCents)} sub={`${inMonth.length} posten`} />
          <Stat label="Winst" value={formatEuro(total.profitCents)} sub={`${year}: ${formatEuro(yearTotal.profitCents)}`} tone={total.profitCents < 0 ? 'neg' : undefined} />
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Bij verkopen is de inkomst de verkoopprijs en de winst wat overblijft na kosten en aankoopprijs. Bij crypto tellen rewards en
          gerealiseerde winst (of verlies).
        </p>
      </Card>

      {missing.map((s) => (
        <Banner
          key={s.id}
          level="info"
          action={
            <Button variant="secondary" onClick={() => navigate(`/inkomsten/nieuw?bron=${s.id}`)}>
              Manueel invoeren
            </Button>
          }
        >
          <strong>{s.name}</strong> is deze maand nog niet binnen (verwacht rond de {s.expectedDay}e). Importeer je bank of voer het manueel in.
        </Banner>
      ))}

      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => navigate('/inkomsten/nieuw')}>Inkomst toevoegen</Button>
        <Button variant="secondary" onClick={() => navigate('/inkomsten/bronnen')}>
          Bronnen
        </Button>
      </div>

      {bySource.length > 0 && (
        <section>
          <SectionTitle>Per bron</SectionTitle>
          <Card className="!p-3">
            <ul className="space-y-2">
              {bySource.map((s) => (
                <li key={s.sourceKey} className="flex items-center justify-between gap-2 text-[15px]">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{s.sourceName}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {INCOME_KIND_LABEL[s.kind]} · {s.count}×
                    </span>
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    <span className="block font-semibold">{formatEuro(s.amountCents)}</span>
                    {s.profitCents !== s.amountCents && <span className="block text-xs text-slate-500">winst {formatEuro(s.profitCents)}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      <section>
        <SectionTitle>Posten</SectionTitle>
        {inMonth.length === 0 ? (
          <Empty icon="cash" title="Geen inkomsten deze maand" text="Verkopen tellen automatisch mee. Loon en andere inkomsten komen uit je bankimport of voeg je manueel toe." />
        ) : (
          <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 dark:divide-slate-800 dark:bg-slate-900 dark:ring-slate-800">
            {inMonth.map((e) => (
              <li key={e.key}>
                <button type="button" onClick={() => navigate(entryHref(e))} className="flex w-full items-center gap-3 px-3 py-3 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{e.sourceName}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-slate-500 dark:text-slate-400">
                      <span>{formatDate(e.date)}</span>
                      <span>{ORIGIN_LABEL[e.origin]}</span>
                      {e.label && <span className="truncate">{e.label}</span>}
                      {dups.has(e.key) && <span className="rounded-full bg-amber-100 px-2 text-xs font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">mogelijk dubbel</span>}
                    </span>
                  </span>
                  <span className={cx('shrink-0 font-semibold tabular-nums', e.profitCents < 0 && 'text-red-700 dark:text-red-400')}>{formatEuro(e.amountCents)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Page>
  )
}
