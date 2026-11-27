import { describe, expect, it } from 'vitest'
import { parseCsv } from './bankcsv'
import { CRYPTO_TEMPLATE, buildCryptoRows, cryptoRowKeys, guessCryptoMapping, normalizeType } from './cryptocsv'

describe('crypto-CSV', () => {
  it('leest het eigen sjabloon', () => {
    const t = parseCsv(CRYPTO_TEMPLATE, ';')
    const m = guessCryptoMapping(t[0])
    expect(m).toMatchObject({ date: 0, type: 1, asset: 2, quantity: 3, eur: 4, fee: 5, toAsset: 6, toQuantity: 7, note: 8 })
    const r = buildCryptoRows(t, { mapping: m, hasHeader: true, decimal: ',', dateFormat: 'dd/mm/jjjj', defaultType: 'koop' })
    expect(r.errors).toEqual([])
    expect(r.rows).toHaveLength(3)
    expect(r.rows[0]).toMatchObject({ date: '2026-11-01', type: 'koop', symbol: 'BTC', quantity: '0.01', eurCents: 60000, feeEurCents: 150 })
    expect(r.rows[2]).toMatchObject({ type: 'swap', toSymbol: 'ETH', toQuantity: '0.1' })
  })
  it('exchange-stijl met punt als decimaalteken en 18 decimalen', () => {
    const csv = 'Timestamp,Type,Currency,Amount,EUR Value,Fee\n2026-11-01,Buy,eth,0.123456789012345678,"1,234.50",2.00\n2026-11-02,Staking Reward,ETH,0.000000000000000001,0.01,\n2026-11-03,Withdrawal,ETH,1,0,'
    const t = parseCsv(csv, ',')
    const m = guessCryptoMapping(t[0])
    const r = buildCryptoRows(t, { mapping: m, hasHeader: true, decimal: '.', dateFormat: 'jjjj-mm-dd', defaultType: 'koop' })
    expect(r.rows[0]).toMatchObject({ type: 'koop', symbol: 'ETH', quantity: '0.123456789012345678', eurCents: 123450, feeEurCents: 200 })
    expect(r.rows[1]).toMatchObject({ type: 'reward', quantity: '0.000000000000000001', eurCents: 1 })
    expect(r.errors).toEqual([{ line: 4, message: 'Type "Withdrawal" onbekend (transfers voer je manueel in)' }])
  })
  it('types', () => {
    expect(normalizeType('KOOP')).toBe('koop')
    expect(normalizeType('Staking reward')).toBe('reward')
    expect(normalizeType('Trade')).toBe('swap')
    expect(normalizeType('Deposit')).toBeNull()
  })
  it('sleutels voor dubbels', () => {
    const row = { line: 1, date: '2026-01-01', type: 'koop' as const, symbol: 'BTC', quantity: '1', eurCents: 1, feeEurCents: 0, toSymbol: null, toQuantity: null, note: '' }
    const k = cryptoRowKeys('w', [row, row])
    expect(k[0]).not.toBe(k[1])
    expect(cryptoRowKeys('w', [row, row])).toEqual(k)
  })
})
