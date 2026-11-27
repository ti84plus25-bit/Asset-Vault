/**
 * Koersen via de gratis CoinGecko API. Enkel munt-id's worden verstuurd,
 * nooit hoeveelheden of bedragen. Resultaten worden lokaal gecachet; zonder
 * internet gebruikt de app de laatst bekende koers.
 */
import { ctables } from '../db/cryptoRepo'
import type { CryptoAsset, PriceCacheEntry } from '../db/types'
import { decFromJsonNumber, decFromString, decToString, type Dec } from './decimal'

const API = 'https://api.coingecko.com/api/v3'
export const PRICE_MAX_AGE_MS = 5 * 60 * 1000

export class PriceError extends Error {}

type Fetch = typeof fetch

export async function fetchPrices(coinIds: string[], f: Fetch = fetch): Promise<Map<string, Dec>> {
  const ids = [...new Set(coinIds.filter(Boolean))]
  const out = new Map<string, Dec>()
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100)
    const url = `${API}/simple/price?ids=${chunk.map(encodeURIComponent).join(',')}&vs_currencies=eur`
    let res: Response
    try {
      res = await f(url, { headers: { accept: 'application/json' }, referrerPolicy: 'no-referrer', credentials: 'omit' })
    } catch {
      throw new PriceError('Geen verbinding met CoinGecko. De laatst bekende koersen worden gebruikt.')
    }
    if (res.status === 429) throw new PriceError('CoinGecko vraagt even te wachten (te veel aanvragen). Probeer binnen een minuut opnieuw.')
    if (!res.ok) throw new PriceError(`CoinGecko gaf een fout (${res.status}).`)
    const json = (await res.json()) as Record<string, { eur?: number }>
    for (const id of chunk) {
      const p = json[id]?.eur
      const d = typeof p === 'number' ? decFromJsonNumber(p) : null
      if (d != null) out.set(id, d)
    }
  }
  return out
}

export async function refreshPrices(assets: CryptoAsset[], f: Fetch = fetch): Promise<{ updated: number; at: string }> {
  const ids = assets.map((a) => a.coingeckoId).filter(Boolean)
  if (!ids.length) return { updated: 0, at: new Date().toISOString() }
  const prices = await fetchPrices(ids, f)
  const at = new Date().toISOString()
  await ctables().prices.bulkPut([...prices].map(([coinId, p]) => ({ coinId, priceEur: decToString(p), fetchedAt: at })))
  return { updated: prices.size, at }
}

export interface CoinSearchResult {
  id: string
  symbol: string
  name: string
}

export async function searchCoins(query: string, f: Fetch = fetch): Promise<CoinSearchResult[]> {
  const q = query.trim()
  if (q.length < 2) return []
  let res: Response
  try {
    res = await f(`${API}/search?query=${encodeURIComponent(q)}`, { referrerPolicy: 'no-referrer', credentials: 'omit' })
  } catch {
    throw new PriceError('Geen verbinding met CoinGecko.')
  }
  if (!res.ok) throw new PriceError(res.status === 429 ? 'Even wachten, te veel aanvragen.' : `CoinGecko gaf een fout (${res.status}).`)
  const json = (await res.json()) as { coins?: { id: string; symbol: string; name: string }[] }
  return (json.coins ?? []).slice(0, 15).map((c) => ({ id: c.id, symbol: c.symbol.toUpperCase(), name: c.name }))
}

/** Koers voor een munt: manueel, anders de gecachte CoinGecko-koers. */
export function priceFor(asset: CryptoAsset | undefined, cache: Map<string, PriceCacheEntry>): { price: Dec | null; fetchedAt: string | null; manual: boolean } {
  if (!asset) return { price: null, fetchedAt: null, manual: false }
  if (asset.manualPriceEur) return { price: decFromString(asset.manualPriceEur), fetchedAt: null, manual: true }
  const c = asset.coingeckoId ? cache.get(asset.coingeckoId) : undefined
  return c ? { price: decFromString(c.priceEur), fetchedAt: c.fetchedAt, manual: false } : { price: null, fetchedAt: null, manual: false }
}
