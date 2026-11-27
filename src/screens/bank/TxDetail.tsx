import { useLiveQuery } from 'dexie-react-hooks'
import { categorizeTx, ftables } from '../../db/finance'
import { TX_CATEGORY_LABEL, type BankTransaction, type TxCategory } from '../../db/types'
import { useAccounts, useBankTx, useItems, useSales, useSources } from '../../data'
import { suggestSalesForTx } from '../../lib/income'
import { formatDate } from '../../lib/dates'
import { formatEuro } from '../../lib/money'
import { goBack, navigate } from '../../router'
import { Button, Card, Empty, Page, SectionTitle, cx } from '../../ui/kit'
import { TxList } from './AccountDetail'

export function TxDetail({ id }: { id: string }) {
  const tx = useLiveQuery(async () => (await ftables().bankTransactions.get(id)) ?? null, [id])
  const accounts = useAccounts()
  if (tx === undefined || !accounts) return null
  if (tx === null)
    return (
      <Page title="Transactie" back="/bank">
        <Empty icon="bank" title="Transactie niet gevonden" text="" />
      </Page>
    )
  const acc = accounts.find((a) => a.id === tx.accountId)
  return (
    <Page title="Transactie" back={`/bank/${tx.accountId}`}>
      <Card>
        <p className={cx('text-3xl font-bold tabular-nums', tx.amountCents > 0 && 'text-emerald-700 dark:text-emerald-400')}>{formatEuro(tx.amountCents)}</p>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
          <dt className="text-slate-500 dark:text-slate-400">Datum</dt>
          <dd>{formatDate(tx.date)}</dd>
          <dt className="text-slate-500 dark:text-slate-400">Rekening</dt>
          <dd>{acc?.name}</dd>
          {tx.counterparty && (
            <>
              <dt className="text-slate-500 dark:text-slate-400">Tegenpartij</dt>
              <dd className="break-words">{tx.counterparty}</dd>
            </>
          )}
          {tx.counterpartyIban && (
            <>
              <dt className="text-slate-500 dark:text-slate-400">Rekening</dt>
              <dd className="break-all">{tx.counterpartyIban}</dd>
            </>
          )}
        </dl>
        {tx.description && <p className="mt-2 break-words text-[15px] text-slate-700 dark:text-slate-300">{tx.description}</p>}
      </Card>
      <CategoryPicker tx={tx} onDone={() => goBack(`/bank/${tx.accountId}`)} />
    </Page>
  )
}

export function CategoryPicker({ tx, onDone, compact }: { tx: BankTransaction; onDone?: () => void; compact?: boolean }) {
  const sources = useSources()
  const sales = useSales()
  const items = useItems()
  if (!sources || !sales || !items) return null
  const cats: TxCategory[] = tx.amountCents > 0 ? ['inkomst', 'verkoop', 'intern', 'uitgave', 'onbekend'] : ['uitgave', 'intern', 'onbekend']
  const active = sources.filter((s) => !s.archived)
  const suggestions = tx.amountCents > 0 ? suggestSalesForTx(tx, sales).slice(0, 5) : []
  const itemName = new Map(items.map((i) => [i.id, i.name]))

  async function set(category: TxCategory, extra: { incomeSourceId?: string | null; saleId?: string | null } = {}) {
    await categorizeTx(tx.id, { category, ...extra })
    onDone?.()
  }

  return (
    <section className="space-y-3">
      {!compact && <SectionTitle>Wat is dit?</SectionTitle>}
      {tx.amountCents > 0 && (
        <div>
          <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">Inkomst van…</p>
          <div className="grid grid-cols-2 gap-2">
            {active.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={tx.category === 'inkomst' && tx.incomeSourceId === s.id}
                onClick={() => void set('inkomst', { incomeSourceId: s.id })}
                className={cx(
                  'min-h-12 truncate rounded-xl px-2 text-[15px] font-semibold ring-1',
                  tx.category === 'inkomst' && tx.incomeSourceId === s.id ? 'bg-emerald-700 text-white ring-emerald-700' : 'bg-white ring-slate-300 dark:bg-slate-900 dark:ring-slate-700',
                )}
              >
                {s.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => navigate(`/inkomsten/bron/nieuw?tx=${tx.id}`)}
              className="min-h-12 rounded-xl border-2 border-dashed border-slate-300 px-2 text-[15px] font-semibold text-brand-800 dark:border-slate-700 dark:text-brand-100"
            >
              + Nieuwe bron
            </button>
          </div>
        </div>
      )}
      {suggestions.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">Uitbetaling van een verkoop? (telt niet dubbel)</p>
          <div className="space-y-2">
            {suggestions.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={tx.saleId === s.id}
                onClick={() => void set('verkoop', { saleId: s.id })}
                className={cx(
                  'flex min-h-12 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-[15px] ring-1',
                  tx.saleId === s.id ? 'bg-amber-100 ring-amber-400 dark:bg-amber-950' : 'bg-white ring-slate-300 dark:bg-slate-900 dark:ring-slate-700',
                )}
              >
                <span className="truncate">{itemName.get(s.itemId)}</span>
                <span className="shrink-0 text-slate-500">{formatDate(s.soldAt)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        {cats
          .filter((c) => c !== 'inkomst')
          .map((c) => (
            <Button key={c} variant={tx.category === c ? 'primary' : 'secondary'} onClick={() => void set(c)}>
              {c === 'verkoop' ? 'Verkoop' : TX_CATEGORY_LABEL[c]}
            </Button>
          ))}
      </div>
      {tx.amountCents > 0 && (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          "Verkoop" = uitbetaling van iets dat je in de verkoopmodule registreerde. Die verkoop telt al als inkomst, dus deze transactie niet nog
          eens. "Interne overschrijving" = geld van een eigen rekening, geen inkomst.
        </p>
      )}
    </section>
  )
}

/** Alle nog niet ingedeelde transacties, snel na elkaar indelen. */
export function Indelen() {
  const tx = useBankTx()
  const accounts = useAccounts()
  const sources = useSources()
  if (!tx || !accounts || !sources) return null
  const todo = tx.filter((t) => t.category === 'onbekend').sort((a, b) => b.date.localeCompare(a.date))
  const first = todo[0]
  return (
    <Page title="Indelen" back="/bank">
      {first ? (
        <>
          <p className="text-[15px] text-slate-600 dark:text-slate-400">Nog {todo.length} in te delen.</p>
          <TxList txs={[first]} sourceNames={new Map(sources.map((s) => [s.id, s.name]))} showAccount={new Map(accounts.map((a) => [a.id, a.name]))} />
          {first.description && <p className="break-words text-sm text-slate-600 dark:text-slate-400">{first.description}</p>}
          <CategoryPicker key={first.id} tx={first} compact />
        </>
      ) : (
        <Empty icon="check" title="Alles ingedeeld" text="Er zijn geen transacties meer om in te delen." />
      )}
    </Page>
  )
}
