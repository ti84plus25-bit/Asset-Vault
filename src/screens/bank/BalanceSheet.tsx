import { useState } from 'react'
import { setBalance } from '../../db/finance'
import type { Account } from '../../db/types'
import { formatDate, todayIso } from '../../lib/dates'
import { formatEuro } from '../../lib/money'
import { Button, Sheet } from '../../ui/kit'
import { DateField, MoneyField } from '../../ui/fields'

/** Snel een nieuw saldo invullen (standaard met datum vandaag). */
export function BalanceSheet({ account, onClose }: { account: Account; onClose: () => void }) {
  const [cents, setCents] = useState<number | null | undefined>(null)
  const [date, setDate] = useState(todayIso())
  const [showDate, setShowDate] = useState(false)
  const valid = cents != null && date !== ''
  return (
    <Sheet title={`Saldo ${account.name}`} onClose={onClose}>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Nu: {formatEuro(account.balanceCents)} op {formatDate(account.balanceDate)}
      </p>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!valid || cents == null) return
          await setBalance(account.id, cents, date)
          onClose()
        }}
      >
        <MoneyField label="Nieuw saldo" cents={cents ?? null} onCents={setCents} autoFocus />
        {showDate ? (
          <DateField label="Datum" value={date} onValue={setDate} />
        ) : (
          <button type="button" className="text-sm font-semibold text-brand-800 underline dark:text-brand-100" onClick={() => setShowDate(true)}>
            Datum: vandaag ({formatDate(date)}) — wijzigen
          </button>
        )}
        <Button type="submit" disabled={!valid}>
          Saldo bewaren
        </Button>
      </form>
    </Sheet>
  )
}
