import { useMemo, useState } from 'react'
import { useItems, useListings, useSales, useThumbs } from '../../data'
import { inventoryTotals, remainingUnits } from '../../lib/calc'
import { formatEuro } from '../../lib/money'
import { navigate } from '../../router'
import type { Item } from '../../db/types'
import { Icon } from '../../ui/icons'
import { StatusBadge, Stat, Thumb } from '../../ui/items'
import { Button, Card, Empty, Page, cx } from '../../ui/kit'

type Filter = 'voorraad' | 'te_koop' | 'niet_online' | 'verkocht' | 'persoonlijk' | 'alles'
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'voorraad', label: 'Voorraad' },
  { value: 'niet_online', label: 'Nog niet online' },
  { value: 'te_koop', label: 'Te koop' },
  { value: 'verkocht', label: 'Verkocht' },
  { value: 'persoonlijk', label: 'Persoonlijk' },
  { value: 'alles', label: 'Alles' },
]

const KEY = 'voorraad.filter'
function loadFilter(): Filter {
  try {
    const v = sessionStorage.getItem(KEY)
    return FILTERS.some((f) => f.value === v) ? (v as Filter) : 'voorraad'
  } catch {
    return 'voorraad'
  }
}

export function VoorraadList() {
  const items = useItems()
  const sales = useSales()
  const listings = useListings()
  const thumbs = useThumbs()
  const [filter, setFilterState] = useState<Filter>(loadFilter)
  const [q, setQ] = useState('')
  const setFilter = (f: Filter) => {
    setFilterState(f)
    try {
      sessionStorage.setItem(KEY, f)
    } catch {
      /* niet erg */
    }
  }

  const totals = useMemo(() => (items && sales ? inventoryTotals(items, sales) : undefined), [items, sales])

  const shown = useMemo(() => {
    if (!items || !sales || !listings) return []
    const activeListing = new Set(listings.filter((l) => l.status === 'actief').map((l) => l.itemId))
    const needle = q.trim().toLowerCase()
    const pass = (i: Item): boolean => {
      const sell = i.type === 'verkopen'
      switch (filter) {
        case 'voorraad':
          return sell && remainingUnits(i, sales) > 0 && i.status !== 'afgerond'
        case 'niet_online':
          return sell && remainingUnits(i, sales) > 0 && !activeListing.has(i.id) && (i.status === 'in_bezit' || i.status === 'klaar')
        case 'te_koop':
          return sell && (i.status === 'te_koop' || i.status === 'gereserveerd')
        case 'verkocht':
          return i.status === 'verkocht' || i.status === 'afgerond'
        case 'persoonlijk':
          return i.type === 'persoonlijk'
        default:
          return true
      }
    }
    return items
      .filter(pass)
      .filter((i) => !needle || [i.name, i.category, i.storageLocation, i.notes, i.purchasedFrom].some((s) => s.toLowerCase().includes(needle)))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [items, sales, listings, filter, q])

  if (!items) return null

  return (
    <Page title="Voorraad">
      {totals && (
        <Card>
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Aankoopwaarde" value={formatEuro(totals.costCents)} sub={`${totals.units} stuks in ${totals.count} items`} />
            <Stat
              label="Verwachte verkoop"
              value={formatEuro(totals.expectedCents)}
              sub={totals.missingEstimate ? `${totals.missingEstimate} zonder schatting` : 'alle items geschat'}
            />
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button icon="camera" onClick={() => navigate('/voorraad/nieuw')}>
          Nieuw item
        </Button>
        <Button variant="secondary" onClick={() => navigate('/voorraad/bulk')}>
          Bulkaankoop
        </Button>
      </div>

      <input
        type="search"
        placeholder="Zoeken op naam, categorie, plaats…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="block min-h-12 w-full rounded-xl border-0 bg-white px-4 ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-700 focus:outline-none dark:bg-slate-900 dark:ring-slate-700"
        aria-label="Zoeken"
      />
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Filter">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            role="tab"
            aria-selected={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={cx(
              'min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold ring-1',
              filter === f.value
                ? 'bg-brand-800 text-white ring-brand-800'
                : 'bg-white text-slate-700 ring-slate-300 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <Empty
          icon="box"
          title={items.length === 0 ? 'Nog geen items' : 'Niets gevonden'}
          text={items.length === 0 ? 'Tik op "Nieuw item": foto, naam, prijs, klaar.' : 'Probeer een andere filter of zoekterm.'}
        />
      ) : (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 dark:divide-slate-800 dark:bg-slate-900 dark:ring-slate-800">
          {shown.map((i) => {
            const left = sales ? remainingUnits(i, sales) : i.quantity
            return (
              <li key={i.id}>
                <button
                  type="button"
                  onClick={() => navigate(`/voorraad/${i.id}`)}
                  className="flex w-full items-center gap-3 px-3 py-3 text-left active:bg-slate-100 dark:active:bg-slate-800"
                >
                  <Thumb blob={thumbs?.get(i.id)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{i.name}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
                      <StatusBadge status={i.status} />
                      {i.quantity > 1 && <span>{left}/{i.quantity} st.</span>}
                      {i.category && <span className="truncate">{i.category}</span>}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold tabular-nums">{formatEuro(i.purchasePriceCents + i.extraCostsCents)}</span>
                    {i.estimatedValueCents != null && (
                      <span className="block text-xs text-slate-500 tabular-nums dark:text-slate-400">→ {formatEuro(i.estimatedValueCents * i.quantity)}</span>
                    )}
                  </span>
                  <Icon name="chevron" className="shrink-0 text-slate-400" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Page>
  )
}
