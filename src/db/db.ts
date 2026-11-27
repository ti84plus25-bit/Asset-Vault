import Dexie from 'dexie'
import { MIGRATIONS, fullStores, type Migration, type TableData } from './migrations'

/** Unieke naam: andere apps op dezelfde github.io-origin gebruiken een andere. */
export const DB_NAME = 'asset-vault'

export type VaultDB = Dexie

export function createDb(name: string = DB_NAME, migrations: Migration[] = MIGRATIONS): VaultDB {
  const db = new Dexie(name)
  for (const m of migrations) {
    const v = db.version(m.version).stores(m.stores)
    const migrate = m.migrate
    if (migrate) {
      const touched = m.tables ?? Object.keys(fullStores(migrations, m.version))
      v.upgrade(async (tx) => {
        const data: TableData = {}
        for (const t of touched) data[t] = (await tx.table(t).toArray()) as TableData[string]
        migrate(data)
        for (const t of touched) {
          await tx.table(t).clear()
          await tx.table(t).bulkAdd(data[t] ?? [])
        }
      })
    }
  }
  return db
}

export const db: VaultDB = createDb()

/** Tabellen die geen "eigen data" zijn (tellen niet mee voor "heb je data?"). */
const NON_USER_TABLES = new Set(['settings', 'priceCache', 'snapshots'])

export async function countRows(database: VaultDB = db): Promise<Record<string, number>> {
  const out: Record<string, number> = {}
  for (const t of database.tables) out[t.name] = await t.count()
  return out
}

export function hasUserData(counts: Record<string, number>): boolean {
  return Object.entries(counts).some(([k, n]) => !NON_USER_TABLES.has(k) && n > 0)
}

export function newId(): string {
  return crypto.randomUUID()
}
