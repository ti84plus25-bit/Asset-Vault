import { useEffect, useState } from 'react'
import { deleteListing, saveListing, tables, type ListingInput } from '../../db/repo'
import { PLATFORMS, PLATFORM_LABEL, type ListingStatus, type Platform } from '../../db/types'
import { useItem } from '../../data'
import { todayIso } from '../../lib/dates'
import { goBack } from '../../router'
import { Banner, Button, Field, Page } from '../../ui/kit'
import { DateField, MoneyField, SelectField } from '../../ui/fields'
import { cx } from '../../ui/kit'

function validUrl(u: string): boolean {
  if (!u.trim()) return true
  try {
    const x = new URL(u.trim())
    return x.protocol === 'https:' || x.protocol === 'http:'
  } catch {
    return false
  }
}

export function ListingForm({ listingId, itemId }: { listingId: string | null; itemId: string | null }) {
  const [f, setF] = useState<ListingInput | null>(null)
  const [asking, setAsking] = useState<number | null | undefined>(null)
  const [minimum, setMinimum] = useState<number | null | undefined>(null)
  const [error, setError] = useState<string | null>(null)
  const item = useItem(f?.itemId ?? itemId ?? '')

  useEffect(() => {
    if (f) return
    if (listingId) {
      void tables().listings.get(listingId).then((l) => {
        if (!l) return setError('Listing niet gevonden')
        const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = l
        setF(rest)
        setAsking(l.askingCents)
        setMinimum(l.minimumCents)
      })
    } else if (itemId) {
      setF({ itemId, platform: 'vinted', platformName: '', askingCents: null, minimumCents: null, url: '', listedAt: todayIso(), status: 'actief', offlineAt: null })
    }
  }, [listingId, itemId, f])

  useEffect(() => {
    // Voorstel vraagprijs: geschatte waarde
    if (!listingId && item && asking === null && item.estimatedValueCents != null) setAsking(item.estimatedValueCents)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item])

  if (!f) return error ? <Page title="Listing" back="/verkoop"><Banner level="error">{error}</Banner></Page> : null
  const set = <K extends keyof ListingInput>(k: K, v: ListingInput[K]) => setF({ ...f, [k]: v })
  const urlOk = validUrl(f.url)
  const minTooHigh = asking != null && minimum != null && minimum > asking
  const valid = asking !== undefined && minimum !== undefined && urlOk && (f.platform !== 'andere' || f.platformName.trim() !== '')

  async function save() {
    if (!f || !valid) return
    try {
      await saveListing(
        {
          ...f,
          url: f.url.trim(),
          askingCents: asking ?? null,
          minimumCents: minimum ?? null,
          offlineAt: f.status === 'actief' ? null : (f.offlineAt ?? todayIso()),
        },
        listingId,
      )
      goBack(`/voorraad/${f.itemId}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bewaren mislukt')
    }
  }

  return (
    <Page title={listingId ? 'Listing bewerken' : 'Online zetten'} back={`/voorraad/${f.itemId}`}>
      {item && <p className="font-semibold">{item.name}</p>}
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div>
          <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Platform</span>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Platform">
            {PLATFORMS.map((p: Platform) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={f.platform === p}
                onClick={() => set('platform', p)}
                className={cx(
                  'min-h-12 rounded-xl text-[15px] font-semibold ring-1',
                  f.platform === p ? 'bg-brand-800 text-white ring-brand-800' : 'bg-white ring-slate-300 dark:bg-slate-900 dark:ring-slate-700',
                )}
              >
                {PLATFORM_LABEL[p]}
              </button>
            ))}
          </div>
        </div>
        {f.platform === 'andere' && <Field label="Naam platform" value={f.platformName} onChange={(e) => set('platformName', e.target.value)} />}
        <MoneyField label="Vraagprijs" cents={asking ?? null} onCents={setAsking} />
        <MoneyField
          label="Minimumprijs"
          cents={minimum ?? null}
          onCents={setMinimum}
          hint={minTooHigh ? <span className="text-amber-700 dark:text-amber-400">Hoger dan de vraagprijs.</span> : 'Enkel voor jezelf: laagste bod dat je aanvaardt.'}
        />
        <Field
          label="Link naar advertentie"
          type="url"
          inputMode="url"
          placeholder="https://"
          value={f.url}
          onChange={(e) => set('url', e.target.value)}
          hint={!urlOk ? <span className="text-red-700 dark:text-red-400">Ongeldige link</span> : undefined}
        />
        <DateField label="Online sinds" value={f.listedAt} onValue={(v) => set('listedAt', v)} />
        {listingId && (
          <SelectField label="Status" value={f.status} onChange={(e) => set('status', e.target.value as ListingStatus)}>
            <option value="actief">Actief</option>
            <option value="offline">Offline</option>
            <option value="verkocht">Verkocht</option>
          </SelectField>
        )}
        {error && <Banner level="error">{error}</Banner>}
        <Button type="submit" disabled={!valid}>
          Bewaren
        </Button>
        {listingId && (
          <Button
            variant="ghost"
            className="!text-red-700 dark:!text-red-400"
            onClick={async () => {
              if (!window.confirm('Deze listing verwijderen?')) return
              await deleteListing(listingId)
              goBack(`/voorraad/${f.itemId}`)
            }}
          >
            Listing verwijderen
          </Button>
        )}
      </form>
    </Page>
  )
}
