import { useMemo, useState } from 'react'
import { createBulkPurchase, planBulkSplit } from '../../db/repo'
import { useDistinct, useItems, useThumbs } from '../../data'
import { todayIso } from '../../lib/dates'
import { formatEuro } from '../../lib/money'
import { navigate } from '../../router'
import { Banner, Button, Card, Field, Page } from '../../ui/kit'
import { DateField, MoneyField, Segmented, SuggestField } from '../../ui/fields'
import { Thumb } from '../../ui/items'

/** Eén aankoopprijs (bv. een doos op de rommelmarkt) verdelen over meerdere items. */
export function BulkSplit() {
  const items = useItems()
  const thumbs = useThumbs()
  const places = useDistinct(items, 'purchasedFrom')
  const [description, setDescription] = useState('')
  const [total, setTotal] = useState<number | null | undefined>(null)
  const [date, setDate] = useState(todayIso())
  const [from, setFrom] = useState('')
  const [method, setMethod] = useState<'gelijk' | 'waarde'>('gelijk')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)

  const candidates = useMemo(
    () => (items ?? []).filter((i) => !i.bulkPurchaseId && i.status !== 'afgerond').sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [items],
  )
  const chosen = candidates.filter((i) => selected.has(i.id))
  const plan = total != null && chosen.length ? planBulkSplit(chosen, total, method) : null
  const missingEstimates = method === 'waarde' && chosen.some((i) => i.estimatedValueCents == null)
  const valid = description.trim() !== '' && total != null && chosen.length > 0

  async function save() {
    if (!valid || total == null) return
    try {
      await createBulkPurchase({ description: description.trim(), totalCents: total, date, purchasedFrom: from.trim(), method }, [...selected])
      navigate('/voorraad', { replace: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bewaren mislukt')
    }
  }

  return (
    <Page title="Bulkaankoop verdelen" back="/voorraad">
      <p className="text-[15px] text-slate-600 dark:text-slate-400">
        Voer eerst de items in (prijs mag 0 zijn), kies ze hieronder en verdeel de totaalprijs. De verdeling klopt altijd tot op de cent.
      </p>
      <Field label="Omschrijving" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Bv. doos Lego rommelmarkt" />
      <MoneyField label="Totaal betaald" cents={total ?? null} onCents={setTotal} />
      <DateField label="Datum" value={date} onValue={setDate} />
      <SuggestField label="Gekocht bij" value={from} onChange={setFrom} options={places} />
      <Segmented
        label="Verdelen"
        value={method}
        onChange={setMethod}
        options={[
          { value: 'gelijk', label: 'Gelijk per stuk' },
          { value: 'waarde', label: 'Naar geschatte waarde' },
        ]}
      />
      {missingEstimates && <Banner level="warn">Sommige items hebben geen geschatte waarde en krijgen € 0,00.</Banner>}

      {candidates.length === 0 ? (
        <Banner level="info">Er zijn geen items die nog niet aan een bulkaankoop gekoppeld zijn.</Banner>
      ) : (
        <Card className="!p-0">
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {candidates.map((i) => (
              <li key={i.id}>
                <label className="flex min-h-16 items-center gap-3 px-3 py-2">
                  <input
                    type="checkbox"
                    className="h-6 w-6 shrink-0 accent-emerald-800"
                    checked={selected.has(i.id)}
                    onChange={(e) => {
                      const s = new Set(selected)
                      if (e.target.checked) s.add(i.id)
                      else s.delete(i.id)
                      setSelected(s)
                    }}
                  />
                  <Thumb blob={thumbs?.get(i.id)} size={44} />
                  <span className="min-w-0 flex-1 truncate">{i.name}</span>
                  <span className="shrink-0 font-semibold tabular-nums">{plan?.has(i.id) ? formatEuro(plan.get(i.id)!) : ''}</span>
                </label>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {error && <Banner level="error">{error}</Banner>}
      <Button disabled={!valid} onClick={() => void save()}>
        Verdeel over {chosen.length} {chosen.length === 1 ? 'item' : 'items'}
      </Button>
    </Page>
  )
}
