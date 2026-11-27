/** Live-queries voor de schermen (herrenderen automatisch bij wijzigingen). */
import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { tables } from './db/repo'
import type { Item, Listing, Photo, Sale } from './db/types'

export function useItems(): Item[] | undefined {
  return useLiveQuery(() => tables().items.toArray(), [])
}
export function useItem(id: string): Item | null | undefined {
  return useLiveQuery(async () => (await tables().items.get(id)) ?? null, [id])
}
export function useSales(): Sale[] | undefined {
  return useLiveQuery(() => tables().sales.toArray(), [])
}
export function useListings(): Listing[] | undefined {
  return useLiveQuery(() => tables().listings.toArray(), [])
}
export function usePhotos(ownerId: string): Photo[] | undefined {
  return useLiveQuery(async () => (await tables().photos.where('ownerId').equals(ownerId).toArray()).sort((a, b) => a.order - b.order), [ownerId])
}
/** Eerste miniatuur per item. */
export function useThumbs(): Map<string, Blob> | undefined {
  return useLiveQuery(async () => {
    const m = new Map<string, { order: number; thumb: Blob }>()
    await tables().photos.each((p) => {
      const cur = m.get(p.ownerId)
      if (!cur || p.order < cur.order) m.set(p.ownerId, { order: p.order, thumb: p.thumb })
    })
    return new Map([...m].map(([k, v]) => [k, v.thumb]))
  }, [])
}

/** Unieke, niet-lege waarden van een veld (voor suggesties). */
export function useDistinct(items: Item[] | undefined, key: 'category' | 'purchasedFrom' | 'storageLocation'): string[] {
  return useMemo(() => {
    const s = new Set<string>()
    for (const i of items ?? []) if (i[key]?.trim()) s.add(i[key].trim())
    return [...s].sort((a, b) => a.localeCompare(b, 'nl'))
  }, [items, key])
}

export function useObjectUrl(blob: Blob | undefined | null): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) {
      setUrl(undefined)
      return
    }
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url
}
