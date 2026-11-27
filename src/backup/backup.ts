import { db as defaultDb, type VaultDB } from '../db/db'
import { MIGRATIONS, fullStores, latestVersion, migrateTableData, type Migration, type TableData } from '../db/migrations'
import { setSetting } from '../db/settings'
import { todayIso } from '../lib/dates'
import type { Bytes } from './bytes'
import { BackupError, decryptBackup, dearmor, encryptBackup, type BackupHeader, type EncryptOptions } from './crypto'
import { packTables, unpackTables } from './pack'

export const MIN_PASSWORD_LENGTH = 10

export interface BackupFile {
  bytes: Bytes
  filename: string
  createdAt: string
  counts: Record<string, number>
}

export async function exportTables(database: VaultDB = defaultDb): Promise<TableData> {
  return database.transaction('r', database.tables, async () => {
    const out: TableData = {}
    for (const t of database.tables) out[t.name] = (await t.toArray()) as TableData[string]
    return out
  })
}

function counts(tables: TableData): Record<string, number> {
  return Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length]))
}

export async function createBackupFile(
  password: string,
  database: VaultDB = defaultDb,
  opts: EncryptOptions = {},
): Promise<BackupFile> {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Gebruik een wachtwoord van minstens ${MIN_PASSWORD_LENGTH} tekens.`)
  }
  const now = opts.now ?? new Date()
  const tables = await exportTables(database)
  const plain = await packTables(tables, database.verno, now)
  const bytes = await encryptBackup(plain, password, { ...opts, now })
  return {
    bytes,
    filename: `asset-vault-backup-${todayIso(now)}.avault`,
    createdAt: now.toISOString(),
    counts: counts(tables),
  }
}

/** Markeer een backup als "veilig opgeslagen" (na delen of downloaden). */
export async function markBackupDone(createdAt: string, database: VaultDB = defaultDb): Promise<void> {
  await setSetting('lastBackupAt', createdAt, database)
}

export interface BackupPreview {
  header: BackupHeader
  schemaVersion: number
  counts: Record<string, number>
  tables: TableData
}

/** Ontsleutel en controleer een backup, zonder iets te wijzigen. */
export async function readBackupFile(
  file: Uint8Array,
  password: string,
  migrations: Migration[] = MIGRATIONS,
): Promise<BackupPreview> {
  const binary = dearmor(file)
  const { header, plain } = await decryptBackup(binary, password)
  const unpacked = unpackTables(plain)
  const latest = latestVersion(migrations)
  if (unpacked.schemaVersion > latest) {
    throw new BackupError('newer', 'Deze backup komt van een nieuwere versie van de app. Vernieuw eerst de app.')
  }
  const tables = migrateTableData(unpacked.tables, unpacked.schemaVersion, migrations)
  const known = fullStores(migrations, latest)
  for (const name of Object.keys(tables)) {
    if (!(name in known)) throw new BackupError('schema', `Onbekende tabel in backup: ${name}. Er werd niets gewijzigd.`)
  }
  return { header, schemaVersion: unpacked.schemaVersion, counts: counts(tables), tables }
}

/**
 * Vervang ALLE data door de backup, in één transactie: bij een fout blijft
 * de huidige data onaangeroerd.
 */
export async function applyBackup(
  preview: BackupPreview,
  database: VaultDB = defaultDb,
  now: Date = new Date(),
): Promise<void> {
  await database.transaction('rw', database.tables, async () => {
    for (const t of database.tables) await t.clear()
    for (const t of database.tables) {
      const rows = preview.tables[t.name]
      if (rows?.length) await t.bulkAdd(rows)
    }
    await setSetting('lastBackupAt', preview.header.createdAt, database)
    await setSetting('lastRestoreAt', now.toISOString(), database)
  })
}
