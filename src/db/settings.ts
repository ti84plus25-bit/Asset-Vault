import { db as defaultDb, type VaultDB } from './db'

export interface Settings {
  /** Tijdstip (ISO) van de laatste backup die gedeeld of gedownload werd. */
  lastBackupAt?: string
  lastRestoreAt?: string
  persistRequestedAt?: string
  /** Dashboard: persoonlijke assets meetellen in het vermogen. */
  includePersonal?: boolean
  /** Dashboard: voorraad aan verwachte verkoopwaarde of aan aankoopwaarde. */
  stockAt?: 'verwacht' | 'aankoop'
  /** Dashboard: periode van de evolutiegrafiek. */
  evolutionRange?: '30d' | '90d' | '1j' | 'alles'
}

export type SettingKey = keyof Settings

export async function getSetting<K extends SettingKey>(
  key: K,
  database: VaultDB = defaultDb,
): Promise<Settings[K] | undefined> {
  const row = (await database.table('settings').get(key)) as { value: Settings[K] } | undefined
  return row?.value
}

export async function setSetting<K extends SettingKey>(
  key: K,
  value: Settings[K],
  database: VaultDB = defaultDb,
): Promise<void> {
  await database.table('settings').put({ key, value })
}

export async function getAllSettings(database: VaultDB = defaultDb): Promise<Settings> {
  const rows = (await database.table('settings').toArray()) as { key: string; value: unknown }[]
  return Object.fromEntries(rows.map((r) => [r.key, r.value])) as Settings
}
