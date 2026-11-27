import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ftables } from '../../db/finance'
import { ACCOUNT_KIND_LABEL, type BankTransaction, type TxCategory } from '../../db/types'
import { useAccounts, useBankTx, useSources } from '../../data'
import { formatDate } from '../../lib/dates'
import { formatEuro } from '../../lib/money'
import { navigate } from '../../router'
import { Button, Card, Empty, Page, SectionTitle, cx } from '../../ui/kit'
import { BalanceSheet } from './BalanceSheet'

type Filter = 'alle' | 'onbekend' | 'inkomst' | 'intern'

export function AccountDetail({ id }: { id: string }) {
  const accounts = useAccounts()
  const tx = useBankTx()
  const sources = useSources()
  const history = useLiveQuery(async () => (await ftables().balanceHistory.where('accountId').equals(id).sortBy('date')).reverse(), [id])
  const [sheet, setSheet] = useState(false)
  const [filter, setFilter] = useState<Filter>('alle')
  const [limit, setLimit] = useState(50)
  const acc = accounts?.find((a) => a.id === id)
  const mine = useMemo(
    () => (tx ?? []).filter((t) => t.accountId === id && (filter === 'alle' || t.category === filter)).sort((a, b) => b.date.localeCompare(a.date)),
    [tx, id, filter],
  )
  if (!accounts || !tx || !sources || !history) return null
  if (!acc)
    return (
      <Page title="Rekening" back="/bank">
        <Empty icon="bank" title="Rekening niet gevonden" text="Misschien werd ze verwijderd." />
      </Page>
    )
  const src = new Map(sources.map((s) => [s.id, s.name]))

  return (
    <Page title={acc.name} back="/bank">
      <Card>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {ACCOUNT_KIND_LABEL[acc.kind]} · saldo op {formatDate(acc.balanceDate)}
        </p>
        <p className="mt-1 text-3xl font-bold tabular-nums">{formatEuro(acc.balanceCents)}</p>
        <div className="mt-3">
          <Button onClick={() => setSheet(true)}>Saldo aanpassen</Button>
        </div>
      </Card>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" icon="file" onClick={() => navigate(`/bank/import?account=${acc.id}`)}>
          CSV importeren
        </Button>
        <Button variant="secondary" onClick={() => navigate(`/bank/${acc.id}/bewerk`)}>
          Bewerken
        </Button>
      </div>

      {history.length > 1 && (
        <section>
          <SectionTitle>Saldohistoriek</SectionTitle>
          <Card className="!p-3">
            <ul className="space-y-1 text-[15px]">
              {history.slice(0, 6).map((h) => (
                <li key={h.id} className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">
                    {formatDate(h.date)} {h.source === 'import' && '· import'}
                  </span>
                  <span className="tabular-nums">{formatEuro(h.balanceCents)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      <section>
        <SectionTitle>Transacties</SectionTitle>
        <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
          {(
            [
              ['alle', 'Alle'],
              ['onbekend', 'In te delen'],
              ['inkomst', 'Inkomsten'],
              ['intern', 'Intern'],
            ] as [Filter, string][]
          ).map(([v, l]) => (
            <button
              key={v}
              type="button"
              aria-pressed={filter === v}
              onClick={() => setFilter(v)}
              className={cx(
                'min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold ring-1',
                filter === v ? 'bg-brand-800 text-white ring-brand-800' : 'bg-white text-slate-700 ring-slate-300 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700',
              )}
            >
              {l}
            </button>
          ))}
        </div>
        {mine.length === 0 ? (
          <p className="text-[15px] text-slate-500 dark:text-slate-400">Geen transacties. Importeer een CSV van je bank.</p>
        ) : (
          <TxList txs={mine.slice(0, limit)} sourceNames={src} />
        )}
        {mine.length > limit && (
          <div className="mt-3">
            <Button variant="secondary" onClick={() => setLimit((l) => l + 100)}>
              Meer tonen ({mine.length - limit})
            </Button>
          </div>
        )}
      </section>
      {sheet && <BalanceSheet account={acc} onClose={() => setSheet(false)} />}
    </Page>
  )
}

const CAT_CLS: Record<TxCategory, string> = {
  onbekend: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
  inkomst: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  uitgave: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
  intern: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200',
  verkoop: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
}
const CAT_SHORT: Record<TxCategory, string> = { onbekend: 'in te delen', inkomst: 'inkomst', uitgave: 'uitgave', intern: 'intern', verkoop: 'verkoop' }

export function TxList({ txs, sourceNames, showAccount }: { txs: BankTransaction[]; sourceNames: Map<string, string>; showAccount?: Map<string, string> }) {
  return (
    <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 dark:divide-slate-800 dark:bg-slate-900 dark:ring-slate-800">
      {txs.map((t) => (
        <li key={t.id}>
          <button type="button" onClick={() => navigate(`/bank/tx/${t.id}`)} className="flex w-full items-center gap-3 px-3 py-3 text-left">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{t.counterparty || t.description || '—'}</span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-slate-500 dark:text-slate-400">
                <span>{formatDate(t.date)}</span>
                {showAccount && <span className="truncate">{showAccount.get(t.accountId)}</span>}
                <span className={cx('rounded-full px-2 py-0.5 text-xs font-semibold', CAT_CLS[t.category])}>
                  {t.category === 'inkomst' && t.incomeSourceId ? (sourceNames.get(t.incomeSourceId) ?? 'inkomst') : CAT_SHORT[t.category]}
                </span>
              </span>
            </span>
            <span className={cx('shrink-0 font-semibold tabular-nums', t.amountCents > 0 ? 'text-emerald-700 dark:text-emerald-400' : '')}>{formatEuro(t.amountCents)}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
