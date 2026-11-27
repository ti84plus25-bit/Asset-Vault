import { useMemo } from 'react'
import { backupReminder } from '../lib/attention'
import { daysBetweenDates, inventoryTotals } from '../lib/calc'
import { todayIso } from '../lib/dates'
import { missingRecurring, possibleDuplicates, sumEntries, totalsBySource } from '../lib/income'
import { formatEuro } from '../lib/money'
import { useCounts, useSettings, useStorageStatus } from '../hooks'
import { useAccounts, useBankTx, useCrypto, useIncomeEntries, useItems, useListings, useSales, useSources } from '../data'
import { formatDateTime } from '../lib/dates'
import { navigate } from '../router'
import { Banner, Button, Card, Page, SectionTitle } from '../ui/kit'
import { Stat } from '../ui/items'
import { STALE_LISTING_DAYS } from './verkoop/Overview'
import { STALE_BALANCE_DAYS, bankTotal } from './bank/BankOverview'

export function Dashboard() {
  const settings = useSettings()
  const data = useCounts()
  const [storage] = useStorageStatus()
  const items = useItems()
  const sales = useSales()
  const listings = useListings()
  const accounts = useAccounts()
  const bankTx = useBankTx()
  const sources = useSources()
  const entries = useIncomeEntries()
  const reminder = settings && data ? backupReminder(settings.lastBackupAt, data.hasData) : undefined

  const today = todayIso()
  const month = today.slice(0, 7)
  const stock = useMemo(() => (items && sales ? inventoryTotals(items, sales) : null), [items, sales])
  const monthEntries = useMemo(() => (entries ?? []).filter((e) => e.date.startsWith(month)), [entries, month])
  const monthTotal = sumEntries(monthEntries)
  const bySource = totalsBySource(monthEntries)
  const bank = accounts ? bankTotal(accounts) : 0
  const crypto = useCrypto()
  const cryptoValue = crypto?.totals.valueCents ?? 0

  const stale = (listings ?? []).filter((l) => l.status === 'actief' && (daysBetweenDates(l.listedAt, today) ?? 0) > STALE_LISTING_DAYS)
  const toShip = (sales ?? []).filter((s) => !s.completedAt && !s.returnedAt).length
  const unassigned = (bankTx ?? []).filter((t) => t.category === 'onbekend').length
  const staleBalances = (accounts ?? []).filter((a) => !a.archived && (daysBetweenDates(a.balanceDate, today) ?? 0) > STALE_BALANCE_DAYS)
  const missing = sources && entries ? missingRecurring(sources, entries, today) : []
  const dups = entries ? possibleDuplicates(entries).size : 0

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
    dups > 0 && (
      <Banner key="dups" level="warn" action={<Button variant="secondary" onClick={() => navigate('/inkomsten')}>Bekijk inkomsten</Button>}>
        Er zijn mogelijk dubbel getelde inkomsten (manueel én via de bank).
      </Banner>
    ),
    unassigned > 0 && (
      <Banner key="unassigned" level="info" action={<Button variant="secondary" onClick={() => navigate('/bank/indelen')}>Indelen</Button>}>
        {unassigned === 1 ? '1 banktransactie is' : `${unassigned} banktransacties zijn`} nog niet ingedeeld.
      </Banner>
    ),
    ...missing.map((s) => (
      <Banner key={`miss-${s.id}`} level="info" action={<Button variant="secondary" onClick={() => navigate('/inkomsten')}>Naar inkomsten</Button>}>
        {s.name} is deze maand nog niet binnen.
      </Banner>
    )),
    staleBalances.length > 0 && (
      <Banner key="bal" level="info" action={<Button variant="secondary" onClick={() => navigate('/bank')}>Saldo bijwerken</Button>}>
        Saldo van {staleBalances.map((a) => a.name).join(', ')} is meer dan {STALE_BALANCE_DAYS} dagen oud.
      </Banner>
    ),
    toShip > 0 && (
      <Banner key="ship" level="info" action={<Button variant="secondary" onClick={() => navigate('/verkoop')}>Naar verkoop</Button>}>
        {toShip === 1 ? '1 verkoop is' : `${toShip} verkopen zijn`} nog niet afgehandeld (verzenden/betaling).
      </Banner>
    ),
    stale.length > 0 && (
      <Banner key="stale" level="info" action={<Button variant="secondary" onClick={() => navigate('/verkoop')}>Bekijk listings</Button>}>
        {stale.length === 1 ? '1 listing staat' : `${stale.length} listings staan`} al meer dan {STALE_LISTING_DAYS} dagen online. Prijs verlagen of
        opnieuw plaatsen?
      </Banner>
    ),
  ].filter(Boolean)

  return (
    <Page title="Dashboard">
      <Card>
        <p className="text-sm text-slate-500 dark:text-slate-400">Vermogen (voorraad aan verwachte waarde)</p>
        <p className="mt-1 text-3xl font-bold tabular-nums">{formatEuro(bank + cryptoValue + (stock?.expectedCents ?? 0))}</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">voorraad aan aankoopwaarde: {formatEuro(bank + cryptoValue + (stock?.costCents ?? 0))}</p>
        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 dark:border-slate-800">
          <Stat label="Bank en cash" value={formatEuro(bank)} sub={`${(accounts ?? []).filter((a) => !a.archived).length} rekeningen`} />
          <Stat
            label="Crypto"
            value={formatEuro(cryptoValue)}
            sub={crypto?.oldestPriceAt ? `koers ${formatDateTime(crypto.oldestPriceAt)}` : crypto?.totals.withoutPrice ? 'deels zonder koers' : undefined}
          />
          <Stat label="Voorraad (verwacht)" value={formatEuro(stock?.expectedCents ?? 0)} sub={`aankoop ${formatEuro(stock?.costCents ?? 0)}`} />
        </div>
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Grafieken en evolutie volgen in fase e.</p>
      </Card>

      <Card>
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Inkomsten deze maand" value={formatEuro(monthTotal.amountCents)} />
          <Stat label="Winst deze maand" value={formatEuro(monthTotal.profitCents)} tone={monthTotal.profitCents < 0 ? 'neg' : monthTotal.profitCents > 0 ? 'pos' : undefined} />
        </div>
        {bySource.length > 0 && (
          <ul className="mt-3 space-y-1 border-t border-slate-200 pt-3 text-[15px] dark:border-slate-800">
            {bySource.map((s) => (
              <li key={s.sourceKey} className="flex justify-between gap-2">
                <span className="truncate text-slate-600 dark:text-slate-400">{s.sourceName}</span>
                <span className="shrink-0 tabular-nums">{formatEuro(s.amountCents)}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3">
          <Button variant="secondary" onClick={() => navigate('/inkomsten')}>
            Alle inkomsten
          </Button>
        </div>
      </Card>

      <section>
        <SectionTitle>Aandachtspunten</SectionTitle>
        <div className="space-y-3">{warnings.length ? warnings : <Banner level="ok">Alles in orde. {reminder?.message}</Banner>}</div>
      </section>
    </Page>
  )
}
