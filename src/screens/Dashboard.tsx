import { useMemo } from 'react'
import { backupReminder } from '../lib/attention'
import { daysBetweenDates, inventoryTotals, summarizeSales } from '../lib/calc'
import { todayIso } from '../lib/dates'
import { formatEuro } from '../lib/money'
import { useCounts, useSettings, useStorageStatus } from '../hooks'
import { useItems, useListings, useSales } from '../data'
import { navigate } from '../router'
import { Banner, Button, Card, Page, SectionTitle } from '../ui/kit'
import { Stat } from '../ui/items'
import { STALE_LISTING_DAYS } from './verkoop/Overview'

export function Dashboard() {
  const settings = useSettings()
  const data = useCounts()
  const [storage] = useStorageStatus()
  const items = useItems()
  const sales = useSales()
  const listings = useListings()
  const reminder = settings && data ? backupReminder(settings.lastBackupAt, data.hasData) : undefined

  const month = todayIso().slice(0, 7)
  const stock = useMemo(() => (items && sales ? inventoryTotals(items, sales) : null), [items, sales])
  const monthSales = useMemo(() => (items && sales ? summarizeSales(items, sales, (s) => s.soldAt.startsWith(month)) : null), [items, sales, month])
  const stale = useMemo(() => {
    const today = todayIso()
    return (listings ?? []).filter((l) => l.status === 'actief' && (daysBetweenDates(l.listedAt, today) ?? 0) > STALE_LISTING_DAYS)
  }, [listings])
  const toShip = (sales ?? []).filter((s) => !s.completedAt && !s.returnedAt).length

  const warnings = [
    reminder && reminder.level !== 'ok' && (
      <Banner key="backup" level={reminder.level} action={<Button icon="disk" onClick={() => navigate('/meer/backup')}>Naar backup</Button>}>
        {reminder.message}
      </Banner>
    ),
    storage && storage.persisted === false && (
      <Banner key="persist" level="warn" action={<Button variant="secondary" onClick={() => navigate('/meer/opslag')}>Meer uitleg</Button>}>
        De opslag is nog niet persistent: de browser mag je data wissen als het toestel vol raakt. Installeer de app op je beginscherm.
      </Banner>
    ),
    toShip > 0 && (
      <Banner key="ship" level="info" action={<Button variant="secondary" onClick={() => navigate('/verkoop')}>Naar verkoop</Button>}>
        {toShip === 1 ? '1 verkoop is' : `${toShip} verkopen zijn`} nog niet afgehandeld (verzenden/betaling).
      </Banner>
    ),
    stale.length > 0 && (
      <Banner key="stale" level="info" action={<Button variant="secondary" onClick={() => navigate('/verkoop')}>Bekijk listings</Button>}>
        {stale.length === 1 ? '1 listing staat' : `${stale.length} listings staan`} al meer dan {STALE_LISTING_DAYS} dagen online. Prijs
        verlagen of opnieuw plaatsen?
      </Banner>
    ),
  ].filter(Boolean)

  return (
    <Page title="Dashboard">
      <Card>
        <p className="text-sm text-slate-500 dark:text-slate-400">Voorraad om te verkopen</p>
        <p className="mt-1 text-3xl font-bold tabular-nums">{formatEuro(stock?.expectedCents ?? 0)}</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">verwachte verkoopwaarde</p>
        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 dark:border-slate-800">
          <Stat label="Aankoopwaarde" value={formatEuro(stock?.costCents ?? 0)} sub={`${stock?.units ?? 0} stuks`} />
          <Stat
            label="Winst deze maand"
            value={formatEuro(monthSales?.net ?? 0)}
            sub={`${monthSales?.count ?? 0} verkopen`}
            tone={(monthSales?.net ?? 0) < 0 ? 'neg' : (monthSales?.net ?? 0) > 0 ? 'pos' : undefined}
          />
        </div>
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Bank, crypto en het totale vermogen volgen in fase c–e.</p>
      </Card>

      <section>
        <SectionTitle>Aandachtspunten</SectionTitle>
        <div className="space-y-3">
          {warnings.length ? warnings : <Banner level="ok">Alles in orde. {reminder?.message}</Banner>}
        </div>
      </section>
    </Page>
  )
}
