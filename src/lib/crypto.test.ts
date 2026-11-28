import { describe, expect, it } from 'vitest'
import type { CryptoTx } from '../db/types'
import { computePortfolio, portfolioTotals, viewPosition } from './crypto'
import { decFromString, decToString, formatDec, formatPriceEur, parseDec, unitPrice, valueCents } from './decimal'

describe('decimalen (18+, nooit floats)', () => {
  it('leest Belgische en internationale notatie', () => {
    expect(decToString(parseDec('0,5')!)).toBe('0.5')
    expect(decToString(parseDec('1.234,56')!)).toBe('1234.56')
    expect(decToString(parseDec('1,234.56')!)).toBe('1234.56')
    expect(decToString(parseDec('0.000000000000000001')!)).toBe('0.000000000000000001')
    expect(decToString(parseDec('-2')!)).toBe('-2')
    expect(decToString(parseDec('1.2e-7')!)).toBe('0.00000012')
    expect(decToString(parseDec('6.5E+4')!)).toBe('65000')
  })
  it('weigert meer dan 18 decimalen, tenzij afronden gevraagd', () => {
    expect(parseDec('0.0000000000000000001')).toBeNull()
    expect(decToString(parseDec('0.0000000000000000015', { round: true })!)).toBe('0.000000000000000002')
    expect(parseDec('abc')).toBeNull()
    expect(parseDec('1.2.3')).toBeNull()
  })
  it('exact: 0,1 + 0,2 = 0,3', () => {
    expect(decToString(parseDec('0,1')! + parseDec('0,2')!)).toBe('0.3')
  })
  it('weergave', () => {
    expect(formatDec(parseDec('1234.5')!)).toBe('1.234,5')
    expect(formatDec(parseDec('0.123456789')!)).toBe('0,12345679')
    expect(formatDec(parseDec('0.000000000000000001')!)).toBe('0,000000000000000001')
    expect(formatDec(parseDec('-0.5')!)).toBe('-0,5')
  })
  it('koersweergave: groot, klein en extreem zonder crash', () => {
    expect(formatPriceEur(parseDec('61234.567')!)).toBe('€ 61.234,57')
    expect(formatPriceEur(parseDec('0.00001234')!)).toBe('€ 0,00001234')
    expect(formatPriceEur(parseDec('0.5')!)).toBe('€ 0,50')
    expect(formatPriceEur(parseDec('0')!)).toBe('€ 0,00')
    expect(formatPriceEur(unitPrice(1, parseDec('0.000000000000000001')!)!)).toBe('€ 10.000.000.000.000.000,00')
  })
  it('waarde en eenheidsprijs in centen', () => {
    expect(valueCents(parseDec('0.5')!, parseDec('60000')!)).toBe(3000000)
    expect(valueCents(parseDec('0.000001')!, parseDec('60000')!)).toBe(6)
    expect(decToString(unitPrice(3000000, parseDec('0.5')!)!)).toBe('60000')
  })
})

let n = 0
function tx(p: Partial<CryptoTx>): CryptoTx {
  n++
  return {
    id: `t${String(n).padStart(3, '0')}`,
    date: '2026-01-01',
    type: 'koop',
    walletId: 'w1',
    toWalletId: null,
    assetId: 'btc',
    quantity: '0',
    toAssetId: null,
    toQuantity: null,
    eurCents: 0,
    feeEurCents: 0,
    feeQuantity: null,
    note: '',
    importHash: '',
    createdAt: `2026-01-01T00:00:${String(n % 60).padStart(2, '0')}Z`,
    updatedAt: '',
    ...p,
  }
}

describe('gemiddelde aankoopprijs, gerealiseerde en ongerealiseerde winst', () => {
  it('koop, koop, verkoop', () => {
    const p = computePortfolio([
      tx({ date: '2026-01-01', quantity: '1', eurCents: 3000000, feeEurCents: 1000 }), // 30.000 + 10 fee
      tx({ date: '2026-02-01', quantity: '1', eurCents: 5000000 }), // 50.000
      tx({ date: '2026-03-01', type: 'verkoop', quantity: '0.5', eurCents: 3000000, feeEurCents: 2000 }), // 30.000 - 20
    ]).positions.get('btc')!
    // kost 8.001.000 voor 2 BTC -> gemiddeld 40.005; 0,5 BTC kost 2.000.250
    expect(decToString(p.qty)).toBe('1.5')
    expect(p.costCents).toBe(6000750)
    expect(p.realizedCents).toBe(3000000 - 2000 - 2000250)
    const v = viewPosition(p, parseDec('60000'))
    expect(decToString(v.avgPrice!)).toBe('40005')
    expect(v.valueCents).toBe(9000000)
    expect(v.unrealizedCents).toBe(9000000 - 6000750)
  })

  it('volgorde volgens datum, niet volgens invoer', () => {
    const sell = tx({ date: '2026-05-01', type: 'verkoop', quantity: '1', eurCents: 200 })
    const buy = tx({ date: '2026-04-01', quantity: '1', eurCents: 100 })
    const p = computePortfolio([sell, buy])
    expect(p.warnings).toEqual([])
    expect(p.positions.get('btc')!.realizedCents).toBe(100)
  })

  it('swap = verkoop A + koop B aan dezelfde waarde', () => {
    const p = computePortfolio([
      tx({ quantity: '2', eurCents: 200000 }),
      tx({ date: '2026-02-01', type: 'swap', quantity: '1', toAssetId: 'eth', toQuantity: '10', eurCents: 150000, feeEurCents: 500 }),
    ])
    expect(p.positions.get('btc')!.realizedCents).toBe(150000 - 500 - 100000)
    expect(p.positions.get('eth')!.costCents).toBe(150000)
    expect(decToString(p.positions.get('eth')!.qty)).toBe('10')
  })

  it('transfer: geen winst, netwerkfee is verlies; saldo per wallet', () => {
    const p = computePortfolio([
      tx({ quantity: '1', eurCents: 100000 }),
      tx({ date: '2026-02-01', type: 'transfer', quantity: '0.5', walletId: 'w1', toWalletId: 'w2', feeQuantity: '0.01' }),
    ])
    const pos = p.positions.get('btc')!
    expect(decToString(pos.qty)).toBe('0.99')
    expect(pos.costCents).toBe(99000)
    expect(pos.realizedCents).toBe(-1000)
    expect(decToString(p.wallets.get('w1')!.get('btc')!)).toBe('0.49')
    expect(decToString(p.wallets.get('w2')!.get('btc')!)).toBe('0.5')
  })

  it('reward = inkomst en kostprijs aan marktwaarde', () => {
    const p = computePortfolio([tx({ type: 'reward', assetId: 'ada', quantity: '12.345678901234567891', eurCents: 555 })])
    const pos = p.positions.get('ada')!
    expect(decToString(pos.qty)).toBe('12.345678901234567891')
    expect(pos.costCents).toBe(555)
    expect(p.rewards).toEqual([{ txId: expect.any(String), date: '2026-01-01', assetId: 'ada', quantity: pos.qty, eurCents: 555, incomeSourceId: null }])
    // Ontvangen voor een inkomstenbron: zelfde kostprijs, bron wordt doorgegeven
    const p2 = computePortfolio([tx({ type: 'reward', assetId: 'usdc', quantity: '500', eurCents: 46000, incomeSourceId: 'fl' })])
    expect(p2.rewards[0].incomeSourceId).toBe('fl')
    expect(p2.positions.get('usdc')!.costCents).toBe(46000)
  })

  it('fee in munten: kostprijs wordt verlies', () => {
    const p = computePortfolio([tx({ quantity: '4', eurCents: 400 }), tx({ date: '2026-01-02', type: 'fee', quantity: '1' })])
    expect(p.positions.get('btc')!.realizedCents).toBe(-100)
    expect(p.positions.get('btc')!.costCents).toBe(300)
  })

  it('meer verkopen dan in bezit geeft een waarschuwing', () => {
    const p = computePortfolio([tx({ quantity: '1', eurCents: 100 }), tx({ date: '2026-01-02', type: 'verkoop', quantity: '2', eurCents: 300 })])
    expect(p.warnings).toHaveLength(1)
    expect(p.positions.get('btc')!.realizedCents).toBe(200)
    expect(decToString(p.positions.get('btc')!.qty)).toBe('-1')
  })

  it('volledig verkocht: kostprijs exact 0, som klopt tot op de cent', () => {
    const p = computePortfolio([
      tx({ quantity: '3', eurCents: 1000 }),
      tx({ date: '2026-01-02', type: 'verkoop', quantity: '1', eurCents: 500 }),
      tx({ date: '2026-01-03', type: 'verkoop', quantity: '1', eurCents: 500 }),
      tx({ date: '2026-01-04', type: 'verkoop', quantity: '1', eurCents: 500 }),
    ])
    const pos = p.positions.get('btc')!
    expect(pos.qty).toBe(0n)
    expect(pos.costCents).toBe(0)
    expect(pos.realizedCents).toBe(1500 - 1000)
    expect(p.realized.reduce((s, r) => s + r.costCents, 0)).toBe(1000)
  })

  it('totalen: munten zonder koers tellen aan kostprijs', () => {
    const p = computePortfolio([tx({ quantity: '1', eurCents: 1000 }), tx({ assetId: 'x', quantity: '5', eurCents: 700 })])
    const views = [viewPosition(p.positions.get('btc')!, parseDec('20')), viewPosition(p.positions.get('x')!, null)]
    expect(portfolioTotals(views)).toEqual({ valueCents: 2000 + 700, costCents: 1700, unrealizedCents: 1000, withoutPrice: 1 })
    expect(decFromString('0')).toBe(0n)
  })
})
