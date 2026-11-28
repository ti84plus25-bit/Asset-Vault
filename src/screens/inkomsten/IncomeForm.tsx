import { useEffect, useState } from 'react'
import { deleteIncome, ftables, saveIncome } from '../../db/finance'
import { useSources } from '../../data'
import { todayIso } from '../../lib/dates'
import { goBack, navigate } from '../../router'
import { Banner, Button, Field, Page } from '../../ui/kit'
import { DateField, MoneyField, Segmented, SelectField } from '../../ui/fields'

export function IncomeForm({ id, sourceId: initialSource }: { id: string | null; sourceId: string | null }) {
  const sources = useSources()
  const [loaded, setLoaded] = useState(!id)
  const [sourceId, setSourceId] = useState(initialSource ?? '')
  const [amount, setAmount] = useState<number | null | undefined>(null)
  const [date, setDate] = useState(todayIso())
  const [note, setNote] = useState('')

  useEffect(() => {
    if (!id) return
    void ftables().incomes.get(id).then((i) => {
      if (i) {
        setSourceId(i.sourceId)
        setAmount(i.amountCents)
        setDate(i.date)
        setNote(i.note)
      }
      setLoaded(true)
    })
  }, [id])

  useEffect(() => {
    // Verwacht bedrag als voorstel
    if (id || amount != null || !sources) return
    const s = sources.find((x) => x.id === sourceId)
    if (s?.expectedCents != null) setAmount(s.expectedCents)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceId, sources])

  if (!sources || !loaded) return null
  const active = sources.filter((s) => !s.archived || s.id === sourceId)
  const valid = sourceId !== '' && amount != null && amount > 0 && date !== ''

  if (active.length === 0) {
    return (
      <Page title="Inkomst toevoegen" back="/inkomsten">
        <Banner level="info">Maak eerst een inkomstenbron aan, bv. "Loon" of "Freelance".</Banner>
        <Button onClick={() => navigate('/inkomsten/bron/nieuw', { replace: true })}>Bron aanmaken</Button>
      </Page>
    )
  }

  return (
    <Page title={id ? 'Inkomst bewerken' : 'Inkomst toevoegen'} back="/inkomsten">
      {!id && (
        <Segmented
          label="Ontvangen in"
          value="euro"
          onChange={(v) => {
            if (v === 'crypto') navigate(`/crypto/tx/nieuw?type=reward${sourceId ? `&bron=${sourceId}` : ''}`, { replace: true })
          }}
          options={[
            { value: 'euro', label: 'Euro' },
            { value: 'crypto', label: 'Crypto' },
          ]}
        />
      )}
      <Banner level="info">
        Verkopen tellen automatisch mee. Komt dit bedrag ook via je bankimport binnen, deel dan liever die transactie in, anders telt het dubbel.
      </Banner>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!valid || amount == null) return
          await saveIncome({ sourceId, amountCents: amount, date, note }, id)
          goBack('/inkomsten')
        }}
      >
        <SelectField label="Bron" value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
          <option value="">Kies…</option>
          {active.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </SelectField>
        <MoneyField label="Bedrag" cents={amount ?? null} onCents={setAmount} />
        <DateField label="Datum" value={date} onValue={setDate} />
        <Field label="Notitie" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Bv. factuur 2026-014" />
        <Button type="submit" disabled={!valid}>
          Bewaren
        </Button>
      </form>
      {id && (
        <Button
          variant="ghost"
          className="!text-red-700 dark:!text-red-400"
          onClick={async () => {
            if (!window.confirm('Deze inkomst verwijderen?')) return
            await deleteIncome(id)
            goBack('/inkomsten')
          }}
        >
          Verwijderen
        </Button>
      )}
    </Page>
  )
}
