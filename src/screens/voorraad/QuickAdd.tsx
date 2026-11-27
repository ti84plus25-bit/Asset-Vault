import { useRef, useState } from 'react'
import { createItem, emptyItem, type NewPhoto } from '../../db/repo'
import { useDistinct, useItems } from '../../data'
import { navigate } from '../../router'
import { Banner, Button, Field, Page } from '../../ui/kit'
import { DateField, MoneyField, Segmented, SuggestField } from '../../ui/fields'
import { PhotoButtons, PhotoStrip } from '../../ui/PhotoPicker'
import type { ItemType } from '../../db/types'

/**
 * Snel invoeren: foto → naam → aankoopprijs → bewaren. Categorie, datum,
 * plaats en type blijven staan bij "bewaren en volgende".
 */
export function QuickAdd() {
  const items = useItems()
  const categories = useDistinct(items, 'category')
  const places = useDistinct(items, 'purchasedFrom')
  const nameRef = useRef<HTMLInputElement>(null)

  const [photos, setPhotos] = useState<(NewPhoto & { key: string })[]>([])
  const [name, setName] = useState('')
  const [price, setPrice] = useState<number | null | undefined>(null)
  const [category, setCategory] = useState('')
  const [purchasedFrom, setPurchasedFrom] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(emptyItem().purchaseDate)
  const [type, setType] = useState<ItemType>('verkopen')
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const valid = name.trim() !== '' && price !== undefined

  async function save(next: boolean) {
    if (!valid || busy) return
    setBusy(true)
    setError(null)
    try {
      const id = await createItem(
        { ...emptyItem(), name, purchasePriceCents: price ?? 0, category: category.trim(), purchasedFrom: purchasedFrom.trim(), purchaseDate, type },
        photos,
      )
      if (next) {
        setPhotos([])
        setName('')
        setPrice(null)
        setSaved((n) => n + 1)
        nameRef.current?.focus()
        window.scrollTo(0, 0)
      } else {
        navigate(`/voorraad/${id}`, { replace: true })
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bewaren mislukt')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page title="Nieuw item" back="/voorraad">
      {saved > 0 && <Banner level="ok">{saved === 1 ? '1 item bewaard.' : `${saved} items bewaard.`} Volgende!</Banner>}
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save(false)
        }}
      >
        <PhotoButtons
          big={photos.length === 0}
          onPhotos={(p) => {
            setPhotos((cur) => [...cur, ...p.map((x) => ({ ...x, key: crypto.randomUUID() }))])
            setTimeout(() => nameRef.current?.focus(), 50)
          }}
        />
        <PhotoStrip photos={photos} onRemove={(k) => setPhotos((cur) => cur.filter((p) => p.key !== k))} />
        <Field
          ref={nameRef}
          label="Naam"
          value={name}
          onChange={(e) => setName(e.target.value)}
          enterKeyHint="next"
          autoComplete="off"
          autoCapitalize="sentences"
        />
        <MoneyField label="Aankoopprijs (totaal)" cents={price ?? null} onCents={setPrice} />

        <button type="button" className="text-sm font-semibold text-brand-800 underline dark:text-brand-100" onClick={() => setMore((m) => !m)}>
          {more ? 'Minder velden' : `Categorie, datum, plaats${category || purchasedFrom ? ` (${[category, purchasedFrom].filter(Boolean).join(', ')})` : ''}`}
        </button>
        {more && (
          <div className="space-y-4">
            <Segmented
              label="Type"
              value={type}
              onChange={setType}
              options={[
                { value: 'verkopen', label: 'Om te verkopen' },
                { value: 'persoonlijk', label: 'Persoonlijk' },
              ]}
            />
            <SuggestField label="Categorie" value={category} onChange={setCategory} options={categories} />
            <SuggestField label="Gekocht bij" value={purchasedFrom} onChange={setPurchasedFrom} options={places} />
            <DateField label="Aankoopdatum" value={purchaseDate} onValue={setPurchaseDate} />
            <p className="text-sm text-slate-500 dark:text-slate-400">Deze velden blijven staan bij "Bewaren en volgende".</p>
          </div>
        )}

        {error && <Banner level="error">{error}</Banner>}
        <div className="grid grid-cols-2 gap-2">
          <Button type="submit" variant="secondary" disabled={!valid || busy}>
            Bewaren
          </Button>
          <Button type="button" disabled={!valid || busy} onClick={() => void save(true)}>
            Bewaren en volgende
          </Button>
        </div>
      </form>
    </Page>
  )
}
