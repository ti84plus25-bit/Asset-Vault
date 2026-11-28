import { useEffect, useState } from 'react'
import { applySourceToUnassigned, categorizeTx, ftables, saveSource, setSourceArchived } from '../../db/finance'
import { INCOME_KIND_LABEL, type IncomeKind, type IncomeSource, type Recurrence } from '../../db/types'
import { useSources } from '../../data'
import { formatEuro } from '../../lib/money'
import { goBack, navigate } from '../../router'
import { Banner, Button, Empty, Field, List, ListLink, Page } from '../../ui/kit'
import { MoneyField, SelectField } from '../../ui/fields'
import { LinkedFrom } from '../../ui/network'

const REC_LABEL: Record<Recurrence, string> = { eenmalig: 'Eenmalig / onregelmatig', maandelijks: 'Maandelijks', jaarlijks: 'Jaarlijks' }

export function SourcesList() {
  const sources = useSources()
  if (!sources) return null
  return (
    <Page title="Inkomstenbronnen" back="/inkomsten">
      <p className="text-[15px] text-slate-600 dark:text-slate-400">
        Verkopen uit de verkoopmodule tellen automatisch mee. Hier beheer je andere bronnen zoals loon of freelance.
      </p>
      {sources.length === 0 ? (
        <Empty icon="cash" title="Nog geen bronnen" text='Bv. "Loon", "Freelance", "Huur garage".' />
      ) : (
        <List>
          {sources.map((s) => (
            <ListLink
              key={s.id}
              icon="cash"
              label={s.archived ? `${s.name} (gearchiveerd)` : s.name}
              sub={`${INCOME_KIND_LABEL[s.kind]} · ${REC_LABEL[s.recurrence]}${s.expectedCents != null ? ` · ${formatEuro(s.expectedCents)}` : ''}`}
              href={`/inkomsten/bron/${s.id}`}
            />
          ))}
        </List>
      )}
      <Button onClick={() => navigate('/inkomsten/bron/nieuw')}>Bron toevoegen</Button>
    </Page>
  )
}

export function SourceForm({ id, fromTx }: { id: string | null; fromTx: string | null }) {
  const [src, setSrc] = useState<IncomeSource | null>(null)
  const [name, setName] = useState('')
  const [kind, setKind] = useState<IncomeKind>('loon')
  const [recurrence, setRecurrence] = useState<Recurrence>('maandelijks')
  const [expected, setExpected] = useState<number | null | undefined>(null)
  const [day, setDay] = useState('')
  const [matchText, setMatchText] = useState('')
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    if (id) {
      void ftables().incomeSources.get(id).then((s) => {
        if (!s) return
        setSrc(s)
        setName(s.name)
        setKind(s.kind)
        setRecurrence(s.recurrence)
        setExpected(s.expectedCents)
        setDay(s.expectedDay == null ? '' : String(s.expectedDay))
        setMatchText(s.matchText)
      })
    } else if (fromTx) {
      void ftables().bankTransactions.get(fromTx).then((t) => {
        if (!t) return
        setMatchText(t.counterparty)
        setName(t.counterparty)
        setExpected(t.amountCents)
        setDay(String(Number(t.date.slice(8, 10))))
      })
    }
  }, [id, fromTx])

  if (id && !src) return null
  const dayNum = day.trim() === '' ? null : Number(day)
  const dayOk = dayNum == null || (Number.isInteger(dayNum) && dayNum >= 1 && dayNum <= 31)
  const valid = name.trim() !== '' && expected !== undefined && dayOk

  return (
    <Page title={id ? 'Bron bewerken' : 'Nieuwe bron'} back="/inkomsten/bronnen">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!valid) return
          const sid = await saveSource({ name, kind, recurrence, expectedCents: expected ?? null, expectedDay: recurrence === 'maandelijks' ? dayNum : null, matchText: matchText.trim() }, id)
          if (fromTx) await categorizeTx(fromTx, { category: 'inkomst', incomeSourceId: sid })
          const n = await applySourceToUnassigned(sid)
          if (n > 0) {
            setMsg(`${n} bestaande ${n === 1 ? 'ontvangst werd' : 'ontvangsten werden'} aan deze bron gekoppeld.`)
            setTimeout(() => goBack('/inkomsten/bronnen'), 1500)
          } else goBack('/inkomsten/bronnen')
        }}
      >
        <Field label="Naam" value={name} onChange={(e) => setName(e.target.value)} placeholder="Bv. Loon" />
        <SelectField label="Soort" value={kind} onChange={(e) => setKind(e.target.value as IncomeKind)}>
          {(Object.keys(INCOME_KIND_LABEL) as IncomeKind[]).map((k) => (
            <option key={k} value={k}>
              {INCOME_KIND_LABEL[k]}
            </option>
          ))}
        </SelectField>
        <SelectField label="Hoe vaak" value={recurrence} onChange={(e) => setRecurrence(e.target.value as Recurrence)}>
          {(Object.keys(REC_LABEL) as Recurrence[]).map((r) => (
            <option key={r} value={r}>
              {REC_LABEL[r]}
            </option>
          ))}
        </SelectField>
        <MoneyField label="Verwacht bedrag (optioneel)" cents={expected ?? null} onCents={setExpected} />
        {recurrence === 'maandelijks' && (
          <Field
            label="Komt meestal binnen op dag (optioneel)"
            inputMode="numeric"
            value={day}
            onChange={(e) => setDay(e.target.value.replace(/\D/g, '').slice(0, 2))}
            hint={dayOk ? 'Dan krijg je een melding als het een paar dagen later nog niet binnen is.' : 'Kies 1 tot 31.'}
          />
        )}
        <Field
          label="Herkennen in bankimport aan (optioneel)"
          value={matchText}
          onChange={(e) => setMatchText(e.target.value)}
          hint="Tekst uit de naam van de tegenpartij of omschrijving, bv. de naam van je werkgever."
        />
        {kind === 'verkoop' && <Banner level="warn">Verkopen uit de verkoopmodule tellen al automatisch. Gebruik deze soort alleen voor verkopen die je daar niet bijhoudt.</Banner>}
        {msg && <Banner level="ok">{msg}</Banner>}
        <Button type="submit" disabled={!valid}>
          Bewaren
        </Button>
      </form>
      {src && (
        <Button variant="secondary" onClick={() => void setSourceArchived(src.id, !src.archived).then(() => navigate('/inkomsten/bronnen', { replace: true }))}>
          {src.archived ? 'Terug actief maken' : 'Archiveren'}
        </Button>
      )}
      {src && <LinkedFrom toId={src.id} />}
    </Page>
  )
}
