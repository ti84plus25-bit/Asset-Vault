import { db as defaultDb, newId, type VaultDB } from './db'
import type { CryptoAsset, CryptoTx, PriceCacheEntry, Wallet } from './types'

export const ctables = (d: VaultDB = defaultDb) => ({
  assets: d.table<CryptoAsset, string>('cryptoAssets'),
  wallets: d.table<Wallet, string>('wallets'),
  tx: d.table<CryptoTx, string>('cryptoTx'),
  prices: d.table<PriceCacheEntry, string>('priceCache'),
})

const now = () => new Date().toISOString()

export async function saveAsset(input: Omit<CryptoAsset, 'id' | 'createdAt'>, id: string | null, d: VaultDB = defaultDb): Promise<string> {
  const t = ctables(d)
  const clean = { ...input, symbol: input.symbol.trim().toUpperCase(), name: input.name.trim(), coingeckoId: input.coingeckoId.trim() }
  if (id) {
    await t.assets.update(id, clean)
    return id
  }
  if (clean.coingeckoId) {
    const existing = await t.assets.where('coingeckoId').equals(clean.coingeckoId).first()
    if (existing) return existing.id
  }
  const aid = newId()
  await t.assets.add({ ...clean, id: aid, createdAt: now() })
  return aid
}

export async function deleteAsset(id: string, d: VaultDB = defaultDb): Promise<void> {
  const t = ctables(d)
  const used = (await t.tx.where('assetId').equals(id).count()) + (await t.tx.filter((x) => x.toAssetId === id).count())
  if (used > 0) throw new Error('Deze munt wordt gebruikt in transacties.')
  await t.assets.delete(id)
}

export async function saveWallet(name: string, id: string | null, d: VaultDB = defaultDb): Promise<string> {
  const t = ctables(d)
  if (id) {
    await t.wallets.update(id, { name: name.trim() })
    return id
  }
  const wid = newId()
  await t.wallets.add({ id: wid, name: name.trim(), createdAt: now() })
  return wid
}

export async function deleteWallet(id: string, d: VaultDB = defaultDb): Promise<void> {
  const t = ctables(d)
  const used = (await t.tx.where('walletId').equals(id).count()) + (await t.tx.filter((x) => x.toWalletId === id).count())
  if (used > 0) throw new Error('Deze wallet wordt gebruikt in transacties.')
  await t.wallets.delete(id)
}

/** Standaardwallet als er nog geen is. */
export async function ensureWallet(d: VaultDB = defaultDb): Promise<string> {
  const first = await ctables(d).wallets.toCollection().first()
  return first?.id ?? saveWallet('Mijn wallet', null, d)
}

export type CryptoTxInput = Omit<CryptoTx, 'id' | 'createdAt' | 'updatedAt'>

export async function saveCryptoTx(input: CryptoTxInput, id: string | null, d: VaultDB = defaultDb): Promise<string> {
  const t = ctables(d)
  const ts = now()
  if (id) {
    await t.tx.update(id, { ...input, updatedAt: ts })
    return id
  }
  const tid = newId()
  await t.tx.add({ ...input, id: tid, createdAt: ts, updatedAt: ts })
  return tid
}

export async function deleteCryptoTx(id: string, d: VaultDB = defaultDb): Promise<void> {
  await ctables(d).tx.delete(id)
}

/** Importeert transacties; bestaande importHash = dubbel. */
export async function importCryptoTx(rows: CryptoTxInput[], d: VaultDB = defaultDb): Promise<{ added: number; duplicates: number }> {
  const t = ctables(d)
  const hashes = rows.map((r) => r.importHash).filter(Boolean)
  const existing = new Set((await t.tx.where('importHash').anyOf(hashes).toArray()).map((x) => x.importHash))
  const fresh = rows.filter((r) => !r.importHash || !existing.has(r.importHash))
  const ts = now()
  await t.tx.bulkAdd(fresh.map((r, i) => ({ ...r, id: newId(), createdAt: `${ts}#${String(i).padStart(6, '0')}`, updatedAt: ts })))
  return { added: fresh.length, duplicates: rows.length - fresh.length }
}
