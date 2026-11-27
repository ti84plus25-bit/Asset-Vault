import { useEffect, useState } from 'react'
import { deleteAccount, ftables, saveAccount, setAccountArchived } from '../../db/finance'
import { ACCOUNT_KIND_LABEL, type Account, type AccountKind } from '../../db/types'
import { todayIso } from '../../lib/dates'
import { navigate } from '../../router'
import { Banner, Button, Field, Page } from '../../ui/kit'
import { DateField, MoneyField, SelectField } from '../../ui/fields'

export function AccountForm({ id }: { id: string | null }) {
  const [acc, setAcc] = useState<Account | null>(null)
  const [name, setName] = useState('')
  const [kind, setKind] = useState<AccountKind>('zicht')
  const [iban, setIban] = useState('')
  const [balance, setBalance] = useState<number | null | undefined>(null)
  const [date, setDate] = useState(todayIso())
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    void ftables().accounts.get(id).then((a) => {
      if (!a) return
      setAcc(a)
      setName(a.name)
      setKind(a.kind)
      setIban(a.iban)
      setBalance(a.balanceCents)
      setDate(a.balanceDate)
    })
  }, [id])

  if (id && !acc) return null
  const valid = name.trim() !== '' && balance != null && date !== ''

  return (
    <Page title={id ? 'Rekening bewerken' : 'Nieuwe rekening'} back={id ? `/bank/${id}` : '/bank'}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!valid || balance == null) return
          try {
            const aid = await saveAccount({ name, kind, iban, balanceCents: balance, balanceDate: date }, id)
            navigate(`/bank/${aid}`, { replace: true })
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Bewaren mislukt')
          }
        }}
      >
        <Field label="Naam" value={name} onChange={(e) => setName(e.target.value)} placeholder="Bv. Zichtrekening, Spaarpot, Portefeuille" />
        <SelectField label="Soort" value={kind} onChange={(e) => setKind(e.target.value as AccountKind)}>
          {(Object.keys(ACCOUNT_KIND_LABEL) as AccountKind[]).map((k) => (
            <option key={k} value={k}>
              {ACCOUNT_KIND_LABEL[k]}
            </option>
          ))}
        </SelectField>
        <MoneyField label="Saldo" cents={balance ?? null} onCents={setBalance} />
        <DateField label="Saldo op datum" value={date} onValue={setDate} />
        {kind !== 'cash' && (
          <Field
            label="IBAN (optioneel)"
            value={iban}
            onChange={(e) => setIban(e.target.value)}
            autoCapitalize="characters"
            autoComplete="off"
            hint="Alleen om overschrijvingen tussen je eigen rekeningen te herkennen. Vul nooit pincodes of wachtwoorden in."
          />
        )}
        {error && <Banner level="error">{error}</Banner>}
        <Button type="submit" disabled={!valid}>
          Bewaren
        </Button>
      </form>
      {acc && (
        <div className="space-y-2 pt-4">
          <Button variant="secondary" onClick={() => void setAccountArchived(acc.id, !acc.archived).then(() => navigate('/bank', { replace: true }))}>
            {acc.archived ? 'Terug actief maken' : 'Archiveren (telt niet meer mee)'}
          </Button>
          <Button
            variant="ghost"
            className="!text-red-700 dark:!text-red-400"
            onClick={async () => {
              if (!window.confirm(`Rekening "${acc.name}" verwijderen, met alle transacties en saldohistoriek?`)) return
              await deleteAccount(acc.id)
              navigate('/bank', { replace: true })
            }}
          >
            Rekening verwijderen
          </Button>
        </div>
      )}
    </Page>
  )
}
