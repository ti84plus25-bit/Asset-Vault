/** Live-queries voor de schermen (herrenderen automatisch bij wijzigingen). */
import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { tables } from './db/repo'
import type { Account, BankTransaction, Income, IncomeSource, Item, Listing, Photo, Sale } from './db/types'
import { ftables } from './db/finance'
import { incomeEntries, type IncomeEntry } from './lib/income'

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

export function useAccounts(): Account[] | undefined {
  return useLiveQuery(async () => (await ftables().accounts.toArray()).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)), [])
}
export function useBankTx(): BankTransaction[] | undefined {
  return useLiveQuery(() => ftables().bankTransactions.toArray(), [])
}
export function useSources(): IncomeSource[] | undefined {
  return useLiveQuery(async () => (await ftables().incomeSources.toArray()).sort((a, b) => a.name.localeCompare(b.name, 'nl')), [])
}
export function useIncomes(): Income[] | undefined {
  return useLiveQuery(() => ftables().incomes.toArray(), [])
}

/** Alle inkomsten (manueel + bank + verkopen), zonder dubbels. */
export function useIncomeEntries(): IncomeEntry[] | undefined {
  const sources = useSources()
  const incomes = useIncomes()
  const bankTx = useBankTx()
  const items = useItems()
  const sales = useSales()
  return useMemo(
    () => (sources && incomes && bankTx && items && sales ? incomeEntries({ sources, incomes, bankTx, items, sales }) : undefined),
    [sources, incomes, bankTx, items, sales],
  )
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
