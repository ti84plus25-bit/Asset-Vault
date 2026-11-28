/**
 * Crypto-portefeuille volgens de methode "gemiddelde aankoopprijs" per munt
 * (over alle wallets samen).
 *
 *  koop:     aantal +, kostprijs + (bedrag + fee)
 *  verkoop:  gerealiseerd = (opbrengst - fee) - kostprijs van de verkochte stuks
 *  swap:     verkoop van A + koop van B tegen dezelfde EUR-waarde; fee verlaagt de opbrengst
 *  transfer: geen winst; enkel de netwerkfee (in munten) gaat verloren
 *  fee:      munten gaan verloren: hun kostprijs wordt een gerealiseerd verlies
 *  reward:   aantal +, kostprijs + waarde bij ontvangst; telt als inkomst
 */
import type { CryptoTx } from '../db/types'
import { decFromString, mulDiv, unitPrice, valueCents, ZERO, type Dec } from './decimal'

export interface Position {
  assetId: string
  qty: Dec
  costCents: number
  realizedCents: number
  rewardsCents: number
}

export interface RealizedEvent {
  txId: string
  date: string
  assetId: string
  /** Opbrengst na fee (0 bij fee/transferverlies). */
  proceedsCents: number
  costCents: number
  gainCents: number
}

export interface RewardEvent {
  txId: string
  date: string
  assetId: string
  quantity: Dec
  eurCents: number
  /** Inkomstenbron; null = crypto-reward. */
  incomeSourceId: string | null
}

export interface PortfolioWarning {
  txId: string
  message: string
}

export interface Portfolio {
  positions: Map<string, Position>
  /** Saldo per wallet per munt. */
  wallets: Map<string, Map<string, Dec>>
  realized: RealizedEvent[]
  rewards: RewardEvent[]
  warnings: PortfolioWarning[]
}

export function sortTx(txs: CryptoTx[]): CryptoTx[] {
  return [...txs].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
}

export function computePortfolio(txs: CryptoTx[]): Portfolio {
  const positions = new Map<string, Position>()
  const wallets = new Map<string, Map<string, Dec>>()
  const realized: RealizedEvent[] = []
  const rewards: RewardEvent[] = []
  const warnings: PortfolioWarning[] = []

  const pos = (assetId: string): Position => {
    let p = positions.get(assetId)
    if (!p) {
      p = { assetId, qty: ZERO, costCents: 0, realizedCents: 0, rewardsCents: 0 }
      positions.set(assetId, p)
    }
    return p
  }
  const wal = (walletId: string, assetId: string, delta: Dec) => {
    let w = wallets.get(walletId)
    if (!w) {
      w = new Map()
      wallets.set(walletId, w)
    }
    w.set(assetId, (w.get(assetId) ?? ZERO) + delta)
  }
  const add = (assetId: string, qty: Dec, cost: number) => {
    const p = pos(assetId)
    p.qty += qty
    p.costCents += cost
  }
  /** Haalt `qty` weg aan gemiddelde kostprijs; geeft de kostprijs van die stuks. */
  const remove = (tx: CryptoTx, assetId: string, qty: Dec): number => {
    const p = pos(assetId)
    if (qty <= 0n) return 0
    if (p.qty <= 0n) {
      warnings.push({ txId: tx.id, message: 'Meer verkocht of verstuurd dan in bezit (kostprijs 0 gebruikt).' })
      p.qty -= qty
      return 0
    }
    let take = qty
    if (qty > p.qty) {
      warnings.push({ txId: tx.id, message: 'Meer verkocht of verstuurd dan in bezit (kostprijs 0 gebruikt voor het tekort).' })
      take = p.qty
    }
    const cost = Number(mulDiv(BigInt(p.costCents), take, p.qty))
    p.costCents -= cost
    p.qty -= qty
    if (p.qty <= 0n) p.costCents = 0
    return cost
  }
  const realize = (tx: CryptoTx, assetId: string, proceeds: number, cost: number) => {
    const gain = proceeds - cost
    pos(assetId).realizedCents += gain
    realized.push({ txId: tx.id, date: tx.date, assetId, proceedsCents: proceeds, costCents: cost, gainCents: gain })
  }

  for (const tx of sortTx(txs)) {
    const q = decFromString(tx.quantity)
    if (q < 0n) {
      warnings.push({ txId: tx.id, message: 'Negatieve hoeveelheid genegeerd.' })
      continue
    }
    switch (tx.type) {
      case 'koop':
        add(tx.assetId, q, tx.eurCents + tx.feeEurCents)
        wal(tx.walletId, tx.assetId, q)
        break
      case 'reward':
        add(tx.assetId, q, tx.eurCents)
        pos(tx.assetId).rewardsCents += tx.eurCents
        rewards.push({ txId: tx.id, date: tx.date, assetId: tx.assetId, quantity: q, eurCents: tx.eurCents, incomeSourceId: tx.incomeSourceId ?? null })
        wal(tx.walletId, tx.assetId, q)
        break
      case 'verkoop': {
        const cost = remove(tx, tx.assetId, q)
        realize(tx, tx.assetId, tx.eurCents - tx.feeEurCents, cost)
        wal(tx.walletId, tx.assetId, -q)
        break
      }
      case 'swap': {
        if (!tx.toAssetId || !tx.toQuantity) {
          warnings.push({ txId: tx.id, message: 'Swap zonder ontvangen munt.' })
          break
        }
        const cost = remove(tx, tx.assetId, q)
        realize(tx, tx.assetId, tx.eurCents - tx.feeEurCents, cost)
        wal(tx.walletId, tx.assetId, -q)
        const q2 = decFromString(tx.toQuantity)
        add(tx.toAssetId, q2, tx.eurCents)
        wal(tx.walletId, tx.toAssetId, q2)
        break
      }
      case 'transfer': {
        const fee = decFromString(tx.feeQuantity)
        wal(tx.walletId, tx.assetId, -(q + fee))
        if (tx.toWalletId) wal(tx.toWalletId, tx.assetId, q)
        if (fee > 0n) realize(tx, tx.assetId, 0, remove(tx, tx.assetId, fee))
        break
      }
      case 'fee': {
        const cost = remove(tx, tx.assetId, q)
        realize(tx, tx.assetId, 0, cost)
        wal(tx.walletId, tx.assetId, -q)
        break
      }
    }
  }
  return { positions, wallets, realized, rewards, warnings }
}

export interface PositionView extends Position {
  /** Gemiddelde aankoopprijs per stuk (EUR, geschaald). */
  avgPrice: Dec | null
  price: Dec | null
  valueCents: number | null
  unrealizedCents: number | null
}

export function viewPosition(p: Position, price: Dec | null): PositionView {
  const value = price != null && p.qty > 0n ? valueCents(p.qty, price) : p.qty > 0n ? null : 0
  return {
    ...p,
    avgPrice: p.qty > 0n ? unitPrice(p.costCents, p.qty) : null,
    price,
    valueCents: value,
    unrealizedCents: value != null && p.qty > 0n ? value - p.costCents : p.qty > 0n ? null : 0,
  }
}

export interface PortfolioTotals {
  valueCents: number
  costCents: number
  unrealizedCents: number
  /** Munten in bezit zonder koers (tellen aan kostprijs mee in de waarde). */
  withoutPrice: number
}

export function portfolioTotals(views: PositionView[]): PortfolioTotals {
  const t: PortfolioTotals = { valueCents: 0, costCents: 0, unrealizedCents: 0, withoutPrice: 0 }
  for (const v of views) {
    if (v.qty <= 0n) continue
    t.costCents += v.costCents
    if (v.valueCents == null) {
      t.withoutPrice++
      t.valueCents += v.costCents
    } else {
      t.valueCents += v.valueCents
      t.unrealizedCents += v.unrealizedCents ?? 0
    }
  }
  return t
}
