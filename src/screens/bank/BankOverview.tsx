import { useState } from 'react'
import { ACCOUNT_KIND_LABEL, type Account } from '../../db/types'
import { useAccounts, useBankTx } from '../../data'
import { daysBetweenDates } from '../../lib/calc'
import { formatDate, todayIso } from '../../lib/dates'
import { formatEuro } from '../../lib/money'
import { navigate } from '../../router'
import { Button, Card, Empty, Page, cx } from '../../ui/kit'
import { Icon } from '../../ui/icons'
import { BalanceSheet } from './BalanceSheet'

export const STALE_BALANCE_DAYS = 30

export function bankTotal(accounts: Account[]): number {
  return accounts.filter((a) => !a.archived).reduce((s, a) => s + a.balanceCents, 0)
}

export function BankOverview() {
  const accounts = useAccounts()
  const tx = useBankTx()
  const [sheet, setSheet] = useState<Account | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  if (!accounts || !tx) return null
  const visible = accounts.filter((a) => showArchived || !a.archived)
  const unassigned = tx.filter((t) => t.category === 'onbekend').length
  const today = todayIso()

  return (
    <Page title="Bank en cash" back="/meer">
      <Card>
        <p className="text-sm text-slate-500 dark:text-slate-400">Totaal bank en cash</p>
        <p className="mt-1 text-3xl font-bold tabular-nums">{formatEuro(bankTotal(accounts))}</p>
      </Card>

      {unassigned > 0 && (
        <button type="button" onClick={() => navigate('/bank/indelen')} className="block w-full rounded-xl bg-sky-50 p-3 text-left text-sky-900 ring-1 ring-sky-200 dark:bg-sky-950 dark:text-sky-100 dark:ring-sky-900">
          <strong>{unassigned}</strong> {unassigned === 1 ? 'transactie' : 'transacties'} nog in te delen →
        </button>
      )}

      {visible.length === 0 ? (
        <Empty icon="bank" title="Nog geen rekeningen" text="Voeg je zichtrekening, spaarrekening of cash toe." />
      ) : (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 dark:divide-slate-800 dark:bg-slate-900 dark:ring-slate-800">
          {visible.map((a) => {
            const age = daysBetweenDates(a.balanceDate, today) ?? 0
            return (
              <li key={a.id} className="flex items-center">
                <button type="button" onClick={() => navigate(`/bank/${a.id}`)} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-800 dark:bg-brand-900 dark:text-brand-100">
                    <Icon name={a.kind === 'cash' ? 'cash' : 'bank'} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cx('block truncate font-semibold', a.archived && 'text-slate-400')}>{a.name}</span>
                    <span className={cx('block text-sm', age > STALE_BALANCE_DAYS ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400')}>
                      {ACCOUNT_KIND_LABEL[a.kind]} · {formatDate(a.balanceDate)}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{formatEuro(a.balanceCents)}</span>
                </button>
                {!a.archived && (
                  <button
                    type="button"
                    onClick={() => setSheet(a)}
                    className="mr-2 min-h-12 shrink-0 rounded-xl px-3 text-sm font-semibold text-brand-800 ring-1 ring-slate-300 dark:text-brand-100 dark:ring-slate-700"
                    aria-label={`Saldo ${a.name} aanpassen`}
                  >
                    Saldo
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => navigate('/bank/nieuw')}>Rekening toevoegen</Button>
        <Button variant="secondary" icon="file" onClick={() => navigate('/bank/import')} disabled={accounts.length === 0}>
          CSV importeren
        </Button>
      </div>
      {accounts.some((a) => a.archived) && (
        <Button variant="ghost" onClick={() => setShowArchived((s) => !s)}>
          {showArchived ? 'Verberg gearchiveerde' : 'Toon gearchiveerde'}
        </Button>
      )}
      {sheet && <BalanceSheet account={sheet} onClose={() => setSheet(null)} />}
    </Page>
  )
}
