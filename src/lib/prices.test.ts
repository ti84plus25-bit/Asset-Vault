import { describe, expect, it } from 'vitest'
import { fetchPrices, PriceError, priceFor, searchCoins } from './prices'
import { decToString } from './decimal'
import type { CryptoAsset } from '../db/types'

function fakeFetch(status: number, body: unknown, seen: string[] = []): typeof fetch {
  return (async (url: string) => {
    seen.push(url)
    return new Response(JSON.stringify(body), { status })
  }) as unknown as typeof fetch
}

describe('CoinGecko', () => {
  it('haalt koersen op zonder floatfouten in de opslag', async () => {
    const seen: string[] = []
    const p = await fetchPrices(['bitcoin', 'shiba-inu', 'bitcoin'], fakeFetch(200, { bitcoin: { eur: 61234.56 }, 'shiba-inu': { eur: 1.234e-5 } }, seen))
    expect(decToString(p.get('bitcoin')!)).toBe('61234.56')
    expect(decToString(p.get('shiba-inu')!)).toBe('0.00001234')
    expect(seen).toHaveLength(1)
    expect(seen[0]).toBe('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,shiba-inu&vs_currencies=eur')
  })
  it('foutmeldingen in het Nederlands', async () => {
    await expect(fetchPrices(['bitcoin'], fakeFetch(429, {}))).rejects.toThrow(/te veel aanvragen/)
    const offline = (async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof fetch
    await expect(fetchPrices(['bitcoin'], offline)).rejects.toBeInstanceOf(PriceError)
  })
  it('zoeken', async () => {
    const r = await searchCoins('bit', fakeFetch(200, { coins: [{ id: 'bitcoin', symbol: 'btc', name: 'Bitcoin' }] }))
    expect(r).toEqual([{ id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin' }])
  })
  it('manuele koers gaat voor', () => {
    const a: CryptoAsset = { id: 'a', coingeckoId: 'bitcoin', symbol: 'BTC', name: 'Bitcoin', manualPriceEur: '100', createdAt: '' }
    const cache = new Map([['bitcoin', { coinId: 'bitcoin', priceEur: '60000', fetchedAt: 'x' }]])
    expect(decToString(priceFor(a, cache).price!)).toBe('100')
    expect(decToString(priceFor({ ...a, manualPriceEur: null }, cache).price!)).toBe('60000')
    expect(priceFor({ ...a, manualPriceEur: null, coingeckoId: '' }, cache).price).toBeNull()
  })
})
