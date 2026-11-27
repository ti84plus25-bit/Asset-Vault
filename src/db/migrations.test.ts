import { afterEach, describe, expect, it } from 'vitest'
import { applyBackup, createBackupFile, readBackupFile } from '../backup/backup'
import { createDb, type VaultDB } from './db'
import { MIGRATIONS, fullStores, migrateTableData, type Migration } from './migrations'

describe('regels voor migraties', () => {
  it('versienummers stijgen strikt', () => {
    for (let i = 1; i < MIGRATIONS.length; i++) {
      expect(MIGRATIONS[i].version).toBeGreaterThan(MIGRATIONS[i - 1].version)
    }
  })

  it('geen enkele versie verwijdert een tabel', () => {
    for (const m of MIGRATIONS) {
      for (const [name, spec] of Object.entries(m.stores)) {
        expect(spec, `${name} in versie ${m.version}`).not.toBeNull()
        expect(typeof spec).toBe('string')
      }
    }
  })

  it('geen enkele versie verandert de primaire sleutel van een bestaande tabel', () => {
    let prev: Record<string, string> = {}
    for (const m of MIGRATIONS) {
      const cur = fullStores(MIGRATIONS, m.version)
      for (const [name, spec] of Object.entries(prev)) {
        expect(cur[name].split(',')[0].trim(), name).toBe(spec.split(',')[0].trim())
      }
      prev = cur
    }
  })
})

// Een fictieve versie 2 om het migratiemechanisme zelf te testen.
const V2: Migration[] = [
  ...MIGRATIONS.filter((m) => m.version === 1),
  {
    version: 2,
    stores: { items: 'id, status, type, category, bulkPurchaseId, purchaseDate, updatedAt, storage', tags: 'id' },
    tables: ['items'],
    migrate: (data) => {
      for (const it of data.items) it.storage = it.location ?? 'onbekend'
    },
  },
]

const opened: VaultDB[] = []
afterEach(async () => {
  for (const db of opened.splice(0)) await db.delete()
})

describe('migratiemechanisme', () => {
  it('upgrade van een bestaande database behoudt alle data', async () => {
    const name = `mig-${crypto.randomUUID()}`
    const v1 = createDb(name, MIGRATIONS.filter((m) => m.version === 1))
    await v1.table('items').bulkAdd([
      { id: 'a', name: 'A', location: 'kelder' },
      { id: 'b', name: 'B' },
    ])
    await v1.table('accounts').add({ id: 'x', name: 'Bank', balanceCents: 100 })
    v1.close()

    const v2 = createDb(name, V2)
    opened.push(v2)
    expect(await v2.table('items').get('a')).toMatchObject({ name: 'A', storage: 'kelder' })
    expect(await v2.table('items').get('b')).toMatchObject({ name: 'B', storage: 'onbekend' })
    expect(await v2.table('accounts').get('x')).toMatchObject({ balanceCents: 100 })
    expect(await v2.table('tags').count()).toBe(0)
  })

  it('een backup uit versie 1 wordt bij herstel naar versie 2 omgezet', async () => {
    const v1 = createDb(`b1-${crypto.randomUUID()}`, MIGRATIONS.filter((m) => m.version === 1))
    opened.push(v1)
    await v1.table('items').add({ id: 'a', name: 'A', location: 'zolder' })
    const file = await createBackupFile('een lang wachtwoord', v1, { iterations: 100_000 })

    const v2 = createDb(`b2-${crypto.randomUUID()}`, V2)
    opened.push(v2)
    const preview = await readBackupFile(file.bytes, 'een lang wachtwoord', V2)
    expect(preview.schemaVersion).toBe(1)
    await applyBackup(preview, v2)
    expect(await v2.table('items').get('a')).toMatchObject({ storage: 'zolder' })
  })

  it('migrateTableData wijzigt de invoer niet', () => {
    const input = { items: [{ id: 'a' }] }
    migrateTableData(input, 1, V2)
    expect(input.items[0]).toEqual({ id: 'a' })
  })

  it('een nieuwere database wordt nooit gewist door een oudere app', async () => {
    const name = `down-${crypto.randomUUID()}`
    const v2 = createDb(name, V2)
    await v2.table('items').add({ id: 'a', name: 'A' })
    v2.close()
    // Dexie 4 opent een nieuwere database gewoon op haar eigen versie.
    const v1 = createDb(name, MIGRATIONS.filter((m) => m.version === 1))
    await v1.open()
    expect(await v1.table('items').count()).toBe(1)
    v1.close()
    const again = createDb(name, V2)
    opened.push(again)
    expect(await again.table('items').count()).toBe(1)
  })
})
