import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { backupReminder } from '../lib/attention'
import { daysBetweenDates } from '../lib/calc'
import { formatDate, todayIso } from '../lib/dates'
import { missingRecurring, monthLabel, possibleDuplicates, totalsBySource } from '../lib/income'
import { formatEuro } from '../lib/money'
import { computeNetWorth, evolution, monthlyTotals, totalOf, type Range } from '../lib/networth'
import { useCounts, useSettings, useStorageStatus } from '../hooks'
import { useAccounts, useBankTx, useConnections, useCrypto, useIncomeEntries, useItems, useListings, useSales, useSources } from '../data'
import { dueFollowUps } from '../db/network'
import { recordSnapshot, snapshotsTable } from '../db/snapshots'
import { setSetting } from '../db/settings'
import { navigate } from '../router'
import { Banner, Button, Card, Page, SectionTitle } from '../ui/kit'
import { Segmented } from '../ui/fields'
import { Legend, LineChart, MonthBars, SegmentedBar, TableToggle } from '../ui/charts'
import { STALE_LISTING_DAYS } from './verkoop/Overview'
import { STALE_BALANCE_DAYS } from './bank/BankOverview'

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
  const crypto = useCrypto()
  const connections = useConnections()
  const snapshots = useLiveQuery(() => snapshotsTable().toArray(), [])
  const today = todayIso()
  const month = today.slice(0, 7)
  const [selMonth, setSelMonth] = useState(month)
  const [evoTable, setEvoTable] = useState(false)
  const [monthTable, setMonthTable] = useState(false)

  // Keuzes direct tonen (lokaal) en op de achtergrond bewaren.
  const [local, setLocal] = useState<{ includePersonal?: boolean; stockAt?: 'verwacht' | 'aankoop'; range?: Range }>({})
  const includePersonal = local.includePersonal ?? settings?.includePersonal ?? false
  const stockAt = local.stockAt ?? settings?.stockAt ?? 'verwacht'
  const range: Range = local.range ?? settings?.evolutionRange ?? '90d'
  const choose = {
    includePersonal: (v: boolean) => {
      setLocal((l) => ({ ...l, includePersonal: v }))
      void setSetting('includePersonal', v)
    },
    stockAt: (v: 'verwacht' | 'aankoop') => {
      setLocal((l) => ({ ...l, stockAt: v }))
      void setSetting('stockAt', v)
    },
    range: (v: Range) => {
      setLocal((l) => ({ ...l, range: v }))
      void setSetting('evolutionRange', v)
    },
  }

  const nw = useMemo(
    () => (accounts && items && sales && crypto ? computeNetWorth({ accounts, items, sales, cryptoCents: crypto.totals.valueCents }) : null),
    [accounts, items, sales, crypto],
  )

  // Eén snapshot per dag (later op de dag overschreven met de nieuwste stand).
  useEffect(() => {
    if (nw && data?.hasData) void recordSnapshot(today, nw)
  }, [nw, data?.hasData, today])

  const opts = { includePersonal, stockAt }
  const total = nw ? totalOf(nw, opts) : 0
  const points = useMemo(() => (snapshots ? evolution(snapshots, range, today, { includePersonal, stockAt }) : []), [snapshots, range, today, includePersonal, stockAt])
  const months = useMemo(() => (entries ? monthlyTotals(entries, month, 12) : []), [entries, month])
  const selEntries = useMemo(() => (entries ?? []).filter((e) => e.date.startsWith(selMonth)), [entries, selMonth])
  const bySource = totalsBySource(selEntries)
  const selTotal = months.find((m) => m.month === selMonth)

  const reminder = settings && data ? backupReminder(settings.lastBackupAt, data.hasData) : undefined
  const stale = (listings ?? []).filter((l) => l.status === 'actief' && (daysBetweenDates(l.listedAt, today) ?? 0) > STALE_LISTING_DAYS)
  const toShip = (sales ?? []).filter((s) => !s.completedAt && !s.returnedAt).length
  const unassigned = (bankTx ?? []).filter((t) => t.category === 'onbekend').length
  const staleBalances = (accounts ?? []).filter((a) => !a.archived && (daysBetweenDates(a.balanceDate, today) ?? 0) > STALE_BALANCE_DAYS)
  const missing = sources && entries ? missingRecurring(sources, entries, today) : []
  const dups = entries ? possibleDuplicates(entries).size : 0
  const followUps = connections ? dueFollowUps(connections, today) : []
  const cryptoWarnings = crypto?.portfolio.warnings.length ?? 0
  const cryptoNoPrice = crypto?.totals.withoutPrice ?? 0
  const oldPrices = crypto?.oldestPriceAt && Date.now() - Date.parse(crypto.oldestPriceAt) > 2 * 86_400_000

  const parts = nw
    ? [
        { label: 'Bank en cash', value: nw.bankCents, color: 'var(--series-1)' },
        { label: 'Crypto', value: nw.cryptoCents, color: 'var(--series-2)' },
        { label: stockAt === 'verwacht' ? 'Voorraad (verwacht)' : 'Voorraad (aankoop)', value: stockAt === 'verwacht' ? nw.stockExpectedCents : nw.stockCostCents, color: 'var(--series-3)' },
        ...(includePersonal ? [{ label: 'Persoonlijke assets', value: nw.personalCents, color: 'var(--series-4)' }] : []),
      ]
    : []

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
    cryptoWarnings > 0 && (
      <Banner key="cw" level="warn" action={<Button variant="secondary" onClick={() => navigate('/crypto/transacties')}>Controleren</Button>}>
        {cryptoWarnings === 1 ? '1 crypto-transactie verkoopt' : `${cryptoWarnings} crypto-transacties verkopen`} meer dan je had.
      </Banner>
    ),
    followUps.length > 0 && (
      <Banner key="follow" level="info" action={<Button variant="secondary" onClick={() => navigate(followUps.length === 1 ? `/netwerk/${followUps[0].id}` : '/netwerk')}>Naar netwerk</Button>}>
        Opvolgen: {followUps.slice(0, 3).map((c) => c.name).join(', ')}
        {followUps.length > 3 ? ` en nog ${followUps.length - 3}` : ''}.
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
    (oldPrices || cryptoNoPrice > 0) && (
      <Banner key="prices" level="info" action={<Button variant="secondary" onClick={() => navigate('/crypto')}>Naar crypto</Button>}>
        {oldPrices ? 'De crypto-koersen zijn meer dan 2 dagen oud.' : `${cryptoNoPrice} ${cryptoNoPrice === 1 ? 'munt heeft' : 'munten hebben'} geen koers.`}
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
        <p className="text-sm text-slate-500 dark:text-slate-400">Totaal vermogen</p>
        <p className="mt-1 text-5xl font-bold tracking-tight" data-testid="hero">
          {formatEuro(total)}
        </p>
        {nw && (
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {stockAt === 'verwacht' ? 'met voorraad aan aankoopwaarde' : 'met voorraad aan verwachte waarde'}:{' '}
            {formatEuro(totalOf(nw, { includePersonal, stockAt: stockAt === 'verwacht' ? 'aankoop' : 'verwacht' }))}
          </p>
        )}
        <div className="mt-4 space-y-3">
          <SegmentedBar parts={parts} />
          <ul className="space-y-1.5 text-[15px]">
            {parts.map((p) => (
              <li key={p.label} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
                  {p.label}
                </span>
                <span className="font-semibold tabular-nums">{formatEuro(p.value)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-4 space-y-3 border-t border-slate-200 pt-3 dark:border-slate-800">
          <Segmented
            label="Voorraad tellen aan"
            value={stockAt}
            onChange={choose.stockAt}
            options={[
              { value: 'verwacht', label: 'Verwachte waarde' },
              { value: 'aankoop', label: 'Aankoopwaarde' },
            ]}
          />
          <label className="flex min-h-11 items-center gap-3 text-[15px]">
            <input type="checkbox" className="h-6 w-6 accent-emerald-800" checked={includePersonal} onChange={(e) => choose.includePersonal(e.target.checked)} />
            Persoonlijke assets meetellen{nw && nw.personalCents > 0 ? ` (${formatEuro(nw.personalCents)})` : ''}
          </label>
        </div>
      </Card>

      <section>
        <SectionTitle>Aandachtspunten</SectionTitle>
        <div className="space-y-3">{warnings.length ? warnings : <Banner level="ok">Alles in orde. {reminder?.message}</Banner>}</div>
      </section>

      <Card>
        <h2 className="mb-1 text-lg font-semibold">Evolutie vermogen</h2>
        <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">Eén meting per dag, telkens als je het dashboard opent.</p>
        <div className="mb-3">
          <Segmented
            value={range}
            onChange={choose.range}
            options={[
              { value: '30d', label: '30 d' },
              { value: '90d', label: '90 d' },
              { value: '1j', label: '1 jaar' },
              { value: 'alles', label: 'Alles' },
            ]}
          />
        </div>
        {points.length >= 2 ? (
          <LineChart points={points} label="Totaal vermogen" />
        ) : (
          <p className="rounded-xl bg-slate-50 p-4 text-[15px] text-slate-600 dark:bg-slate-800/50 dark:text-slate-400">
            {points.length === 1 ? `Eerste meting op ${formatDate(points[0].date)}. ` : ''}De grafiek verschijnt vanaf de tweede dag dat je de app opent.
          </p>
        )}
        {points.length > 0 && <TableToggle open={evoTable} onToggle={() => setEvoTable((o) => !o)} />}
        {evoTable && (
          <table className="w-full text-[15px]">
            <thead>
              <tr className="text-left text-sm text-slate-500">
                <th className="py-1 font-medium">Datum</th>
                <th className="py-1 text-right font-medium">Vermogen</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {[...points].reverse().map((p) => (
                <tr key={p.date} className="border-t border-slate-200 dark:border-slate-800">
                  <td className="py-1">{formatDate(p.date)}</td>
                  <td className="py-1 text-right">{formatEuro(p.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Inkomsten en winst per maand</h2>
        <div className="mb-2">
          <Legend
            items={[
              { label: 'Inkomsten', color: 'var(--series-1)' },
              { label: 'Winst', color: 'var(--series-2)' },
            ]}
          />
        </div>
        <MonthBars months={months} selected={selMonth} onSelect={setSelMonth} />
        <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">
          <p className="font-semibold">{monthLabel(selMonth)}</p>
          <div className="mt-1 flex justify-between text-[15px]">
            <span className="text-slate-600 dark:text-slate-400">Inkomsten</span>
            <span className="font-semibold tabular-nums">{formatEuro(selTotal?.amountCents ?? 0)}</span>
          </div>
          <div className="flex justify-between text-[15px]">
            <span className="text-slate-600 dark:text-slate-400">Winst</span>
            <span className="font-semibold tabular-nums">{formatEuro(selTotal?.profitCents ?? 0)}</span>
          </div>
          {bySource.length > 0 ? (
            <ul className="mt-2 space-y-1 text-[15px]">
              {bySource.map((s) => (
                <li key={s.sourceKey} className="flex justify-between gap-2">
                  <span className="truncate text-slate-600 dark:text-slate-400">{s.sourceName}</span>
                  <span className="shrink-0 tabular-nums">
                    {formatEuro(s.amountCents)}
                    {s.profitCents !== s.amountCents && <span className="text-slate-500"> · winst {formatEuro(s.profitCents)}</span>}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-slate-500">Geen inkomsten in deze maand.</p>
          )}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <TableToggle open={monthTable} onToggle={() => setMonthTable((o) => !o)} />
          <button type="button" className="min-h-11 text-sm font-semibold text-brand-800 underline dark:text-brand-100" onClick={() => navigate('/inkomsten')}>
            Alle inkomsten
          </button>
        </div>
        {monthTable && (
          <table className="w-full text-[15px]">
            <thead>
              <tr className="text-left text-sm text-slate-500">
                <th className="py-1 font-medium">Maand</th>
                <th className="py-1 text-right font-medium">Inkomsten</th>
                <th className="py-1 text-right font-medium">Winst</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {[...months].reverse().map((m) => (
                <tr key={m.month} className="border-t border-slate-200 dark:border-slate-800">
                  <td className="py-1">{monthLabel(m.month)}</td>
                  <td className="py-1 text-right">{formatEuro(m.amountCents)}</td>
                  <td className="py-1 text-right">{formatEuro(m.profitCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </Page>
  )
}
