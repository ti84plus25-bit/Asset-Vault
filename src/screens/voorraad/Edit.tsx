import { useEffect, useState } from 'react'
import { updateItem, type ItemInput } from '../../db/repo'
import { CONDITION_LABEL, STATUSES, STATUS_LABEL, type Condition, type ItemStatus } from '../../db/types'
import { useDistinct, useItem, useItems } from '../../data'
import { goBack } from '../../router'
import { Banner, Button, Field, Page } from '../../ui/kit'
import { DateField, MoneyField, NumberField, Segmented, SelectField, SuggestField, TextAreaField } from '../../ui/fields'

export function ItemEdit({ id }: { id: string }) {
  const item = useItem(id)
  const items = useItems()
  const categories = useDistinct(items, 'category')
  const places = useDistinct(items, 'purchasedFrom')
  const locations = useDistinct(items, 'storageLocation')
  const [f, setF] = useState<ItemInput | null>(null)
  const [price, setPrice] = useState<number | null | undefined>(0)
  const [extra, setExtra] = useState<number | null | undefined>(0)
  const [estimate, setEstimate] = useState<number | null | undefined>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (item && !f) {
      const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = item
      setF(rest)
      setPrice(item.purchasePriceCents)
      setExtra(item.extraCostsCents)
      setEstimate(item.estimatedValueCents)
    }
  }, [item, f])

  if (!f) return null
  const set = <K extends keyof ItemInput>(k: K, v: ItemInput[K]) => setF({ ...f, [k]: v })
  const valid = f.name.trim() !== '' && price !== undefined && extra !== undefined && estimate !== undefined

  async function save() {
    if (!f || !valid) return
    try {
      await updateItem(id, { ...f, name: f.name.trim(), purchasePriceCents: price ?? 0, extraCostsCents: extra ?? 0, estimatedValueCents: estimate ?? null })
      goBack(`/voorraad/${id}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bewaren mislukt')
    }
  }

  return (
    <Page title="Item bewerken" back={`/voorraad/${id}`}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <Field label="Naam" value={f.name} onChange={(e) => set('name', e.target.value)} />
        <Segmented
          label="Type"
          value={f.type}
          onChange={(v) => set('type', v)}
          options={[
            { value: 'verkopen', label: 'Om te verkopen' },
            { value: 'persoonlijk', label: 'Persoonlijk' },
          ]}
        />
        <SelectField label="Status" value={f.status} onChange={(e) => set('status', e.target.value as ItemStatus)}>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </SelectField>
        <SuggestField label="Categorie" value={f.category} onChange={(v) => set('category', v)} options={categories} />
        <SelectField label="Staat" value={f.condition ?? ''} onChange={(e) => set('condition', (e.target.value || null) as Condition | null)}>
          <option value="">–</option>
          {(Object.keys(CONDITION_LABEL) as Condition[]).map((c) => (
            <option key={c} value={c}>
              {CONDITION_LABEL[c]}
            </option>
          ))}
        </SelectField>
        <NumberField label="Aantal" value={f.quantity} onValue={(n) => set('quantity', n)} />
        <MoneyField label="Aankoopprijs (alle stuks samen)" cents={price ?? null} onCents={setPrice} />
        <MoneyField label="Extra kosten" cents={extra ?? null} onCents={setExtra} hint="Bv. verzending, onderdelen, schoonmaak" />
        <MoneyField label="Geschatte verkoopwaarde per stuk" cents={estimate ?? null} onCents={setEstimate} />
        <DateField label="Aankoopdatum" value={f.purchaseDate} onValue={(v) => set('purchaseDate', v)} />
        <SuggestField label="Gekocht bij" value={f.purchasedFrom} onChange={(v) => set('purchasedFrom', v)} options={places} />
        <SuggestField label="Opslagplaats" value={f.storageLocation} onChange={(v) => set('storageLocation', v)} options={locations} />
        <TextAreaField label="Notities" value={f.notes} onChange={(e) => set('notes', e.target.value)} />
        {f.bulkPurchaseId && (
          <Banner level="info">Dit item hoort bij een bulkaankoop. De aankoopprijs is het aandeel van dit item.</Banner>
        )}
        {error && <Banner level="error">{error}</Banner>}
        <Button type="submit" disabled={!valid}>
          Bewaren
        </Button>
      </form>
    </Page>
  )
}
