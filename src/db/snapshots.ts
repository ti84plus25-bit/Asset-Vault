import { db as defaultDb, type VaultDB } from './db'
import { sameValues, type NetWorth, type Snapshot } from '../lib/networth'

export const snapshotsTable = (d: VaultDB = defaultDb) => d.table<Snapshot, string>('snapshots')

/**
 * Bewaart de stand van vandaag. Maximaal één snapshot per dag: een latere
 * meting op dezelfde dag overschrijft die van eerder op de dag.
 * Geeft true als er iets geschreven werd.
 */
export async function recordSnapshot(date: string, nw: NetWorth, d: VaultDB = defaultDb): Promise<boolean> {
  const t = snapshotsTable(d)
  const cur = await t.get(date)
  if (cur && sameValues(cur, nw)) return false
  await t.put({ ...nw, date, updatedAt: new Date().toISOString() })
  return true
}
