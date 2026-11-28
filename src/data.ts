/** Live-queries voor de schermen (herrenderen automatisch bij wijzigingen). */
import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { tables } from './db/repo'
import type { Account, BankTransaction, CryptoAsset, CryptoTx, Income, IncomeSource, Item, Listing, Photo, PriceCacheEntry, Sale, Wallet } from './db/types'
import { ctables } from './db/cryptoRepo'
import { ntables } from './db/network'
import type { Connection, Knowledge, Link } from './db/types'
import { computePortfolio, portfolioTotals, viewPosition, type Portfolio, type PortfolioTotals, type PositionView } from './lib/crypto'
import { priceFor } from './lib/prices'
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
  const assets = useCryptoAssets()
  const ctx = useCryptoTx()
  return useMemo(() => {
    if (!sources || !incomes || !bankTx || !items || !sales || !assets || !ctx) return undefined
    const p = computePortfolio(ctx)
    const crypto = { realized: p.realized, rewards: p.rewards, symbols: new Map(assets.map((a) => [a.id, a.symbol])) }
    return incomeEntries({ sources, incomes, bankTx, items, sales, crypto })
  }, [sources, incomes, bankTx, items, sales, assets, ctx])
}

export function useCryptoAssets(): CryptoAsset[] | undefined {
  return useLiveQuery(async () => (await ctables().assets.toArray()).sort((a, b) => a.symbol.localeCompare(b.symbol)), [])
}
export function useWallets(): Wallet[] | undefined {
  return useLiveQuery(async () => (await ctables().wallets.toArray()).sort((a, b) => a.name.localeCompare(b.name, 'nl')), [])
}
export function useCryptoTx(): CryptoTx[] | undefined {
  return useLiveQuery(() => ctables().tx.toArray(), [])
}
export function usePriceCache(): Map<string, PriceCacheEntry> | undefined {
  return useLiveQuery(async () => new Map((await ctables().prices.toArray()).map((p) => [p.coinId, p])), [])
}

export interface CryptoState {
  assets: Map<string, CryptoAsset>
  portfolio: Portfolio
  views: PositionView[]
  totals: PortfolioTotals
  /** Oudste koers die gebruikt wordt (ISO) of null. */
  oldestPriceAt: string | null
}

export function useCrypto(): CryptoState | undefined {
  const assets = useCryptoAssets()
  const txs = useCryptoTx()
  const cache = usePriceCache()
  return useMemo(() => {
    if (!assets || !txs || !cache) return undefined
    const byId = new Map(assets.map((a) => [a.id, a]))
    const portfolio = computePortfolio(txs)
    let oldest: string | null = null
    const views = [...portfolio.positions.values()].map((p) => {
      const pr = priceFor(byId.get(p.assetId), cache)
      if (p.qty > 0n && pr.fetchedAt && (!oldest || pr.fetchedAt < oldest)) oldest = pr.fetchedAt
      return viewPosition(p, pr.price)
    })
    views.sort((a, b) => (b.valueCents ?? b.costCents) - (a.valueCents ?? a.costCents))
    return { assets: byId, portfolio, views, totals: portfolioTotals(views), oldestPriceAt: oldest }
  }, [assets, txs, cache])
}

export function useConnections(): Connection[] | undefined {
  return useLiveQuery(async () => (await ntables().connections.toArray()).sort((a, b) => a.name.localeCompare(b.name, 'nl')), [])
}
export function useKnowledge(): Knowledge[] | undefined {
  return useLiveQuery(async () => (await ntables().knowledge.toArray()).sort((a, b) => a.title.localeCompare(b.title, 'nl')), [])
}
export function useLinks(): Link[] | undefined {
  return useLiveQuery(() => ntables().links.toArray(), [])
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
