/**
 * Schema en migraties van de lokale database.
 *
 * REGELS (bewaakt door migrations.test.ts):
 * - Een versie mag een tabel NOOIT verwijderen (geen `null`). Een update van
 *   de app mag geen data wissen.
 * - Versienummers stijgen strikt.
 * - Data omzetten gebeurt in `migrate`, een pure functie op gewone arrays.
 *   Dezelfde functie draait bij het openen van de database én bij het
 *   herstellen van een backup uit een oudere versie.
 */

export type Row = Record<string, unknown>
export type TableData = Record<string, Row[]>

export interface Migration {
  version: number
  /** Enkel nieuwe of gewijzigde tabellen (Dexie-syntax). */
  stores: Record<string, string>
  /** Tabellen die `migrate` leest of wijzigt. */
  tables?: string[]
  migrate?: (data: TableData) => void
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    stores: {
      settings: 'key',
      photos: 'id, ownerId',
      items: 'id, status, type, category, bulkPurchaseId, purchaseDate, updatedAt',
      bulkPurchases: 'id, date',
      listings: 'id, itemId, platform, status',
      sales: 'id, itemId, soldAt',
      accounts: 'id',
      balanceHistory: 'id, accountId, date',
      bankTransactions: 'id, accountId, date, &dedupeHash',
      importProfiles: 'id',
      incomeSources: 'id',
      incomes: 'id, sourceId, date, &[origin+originId]',
      cryptoAssets: 'id, &coingeckoId',
      wallets: 'id',
      cryptoTx: 'id, date, walletId, importHash',
      priceCache: 'coinId',
      snapshots: 'date',
      connections: 'id, followUpDate',
      knowledge: 'id, kind',
      links: 'id, fromId, toId',
    },
  },
  {
    // Fase c: transacties opzoeken per importbatch (ongedaan maken) en categorie.
    version: 2,
    stores: {
      bankTransactions: 'id, accountId, date, &dedupeHash, importBatchId, category',
    },
  },
  {
    // Fase d: munten zonder CoinGecko-id (leeg) mogen meermaals voorkomen.
    version: 3,
    stores: {
      cryptoAssets: 'id, coingeckoId, symbol',
      cryptoTx: 'id, date, walletId, assetId, importHash',
    },
  },
]

export function latestVersion(migrations: Migration[] = MIGRATIONS): number {
  return migrations[migrations.length - 1].version
}

/** Volledige tabeldefinitie zoals ze geldt na `upTo`. */
export function fullStores(migrations: Migration[], upTo: number): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of migrations) {
    if (m.version > upTo) break
    Object.assign(out, m.stores)
  }
  return out
}

/**
 * Zet tabeldata van `fromVersion` om naar de laatste versie. Wordt gebruikt
 * voor backups die met een oudere app-versie gemaakt zijn.
 */
export function migrateTableData(
  data: TableData,
  fromVersion: number,
  migrations: Migration[] = MIGRATIONS,
): TableData {
  const out: TableData = {}
  for (const [k, rows] of Object.entries(data)) out[k] = rows.map((r) => ({ ...r }))
  for (const m of migrations) {
    if (m.version <= fromVersion) continue
    for (const name of Object.keys(m.stores)) out[name] ??= []
    m.migrate?.(out)
  }
  return out
}
