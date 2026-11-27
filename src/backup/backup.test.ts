import { afterEach, describe, expect, it } from 'vitest'
import { createDb, type VaultDB } from '../db/db'
import { MIGRATIONS, type Migration } from '../db/migrations'
import { getSetting, setSetting } from '../db/settings'
import { applyBackup, createBackupFile, readBackupFile } from './backup'
import { utf8 } from './bytes'
import { BackupError, armor, decryptBackup, encryptBackup } from './crypto'
import { packTables } from './pack'

// Snelle KDF in tests (min. toegelaten); één test gebruikt de echte waarde.
const FAST = { iterations: 100_000 }
const PW = 'correct paard batterij nietje'

const opened: VaultDB[] = []
function freshDb(migrations: Migration[] = MIGRATIONS): VaultDB {
  const db = createDb(`test-${crypto.randomUUID()}`, migrations)
  opened.push(db)
  return db
}
afterEach(async () => {
  for (const db of opened.splice(0)) await db.delete()
})

const photoBytes = Uint8Array.from({ length: 5000 }, (_, i) => (i * 37) % 256)

async function seed(db: VaultDB) {
  await db.table('items').bulkAdd([
    { id: 'i1', name: 'Lego 10497 Galaxy Explorer', status: 'te koop', type: 'verkopen', purchasePriceCents: 4550, purchaseDate: '2026-10-01' },
    { id: 'i2', name: 'Fiets “Café” – ünïcødé', status: 'in bezit', type: 'persoonlijk', purchasePriceCents: 0, notes: null },
  ])
  await db.table('photos').add({ id: 'p1', ownerId: 'i1', blob: new Blob([photoBytes], { type: 'image/jpeg' }), raw: photoBytes.buffer.slice(0, 10) })
  await db.table('accounts').add({ id: 'a1', name: 'Zichtrekening', balanceCents: 123456 })
  await setSetting('lastBackupAt', '2020-01-01T00:00:00.000Z', db)
}

describe('backup en herstel', () => {
  it('maakt een backup, wist alles en herstelt identiek (incl. foto)', async () => {
    const src = freshDb()
    await seed(src)
    const now = new Date('2026-11-27T10:00:00Z')
    const file = await createBackupFile(PW, src, { ...FAST, now })
    expect(file.filename).toBe('asset-vault-backup-2026-11-27.avault')
    expect(file.counts.items).toBe(2)

    // Klare tekst mag niet in het bestand staan.
    const asText = new TextDecoder('latin1').decode(file.bytes)
    expect(asText).not.toContain('Galaxy')
    expect(asText).not.toContain('Zichtrekening')

    const target = freshDb()
    await target.table('items').add({ id: 'old', name: 'wordt overschreven' })
    const preview = await readBackupFile(file.bytes, PW)
    expect(preview.counts).toMatchObject({ items: 2, photos: 1, accounts: 1 })
    await applyBackup(preview, target, new Date('2026-11-28T08:00:00Z'))

    const items = await target.table('items').orderBy('id').toArray()
    expect(items).toEqual(await src.table('items').orderBy('id').toArray())
    const photo = await target.table('photos').get('p1')
    expect(photo.blob).toBeInstanceOf(Blob)
    expect(photo.blob.type).toBe('image/jpeg')
    expect(new Uint8Array(await photo.blob.arrayBuffer())).toEqual(photoBytes)
    expect(new Uint8Array(photo.raw)).toEqual(photoBytes.slice(0, 10))
    expect(await target.table('accounts').get('a1')).toEqual({ id: 'a1', name: 'Zichtrekening', balanceCents: 123456 })
    expect(await getSetting('lastBackupAt', target)).toBe(now.toISOString())
    expect(await getSetting('lastRestoreAt', target)).toBe('2026-11-28T08:00:00.000Z')
  })

  it('werkt met de echte KDF-instelling (600.000 iteraties)', async () => {
    const src = freshDb()
    await seed(src)
    const file = await createBackupFile(PW, src)
    const header = JSON.parse(utf8.decode(file.bytes.subarray(12, 12 + new DataView(file.bytes.buffer).getUint32(8))))
    expect(header.kdf.iterations).toBe(600_000)
    const preview = await readBackupFile(file.bytes, PW)
    expect(preview.counts.items).toBe(2)
  })

  it('weigert een fout wachtwoord zonder iets te wijzigen', async () => {
    const src = freshDb()
    await seed(src)
    const file = await createBackupFile(PW, src, FAST)
    await expect(readBackupFile(file.bytes, 'verkeerd wachtwoord')).rejects.toMatchObject({ code: 'password' })
  })

  it('detecteert een gewijzigde byte, gewijzigde header en afgekapt bestand', async () => {
    const plain = utf8.encode('x'.repeat(10_000))
    const file = await encryptBackup(plain, PW, { ...FAST, chunkSize: 1024 })

    const flipped = file.slice()
    flipped[flipped.length - 20] ^= 1
    await expect(decryptBackup(flipped, PW)).rejects.toMatchObject({ code: 'corrupt' })

    // Header aanpassen (createdAt) moet falen omdat de header geauthenticeerd is.
    const text = new TextDecoder('latin1').decode(file)
    const tampered = Uint8Array.from(text.replace(/"createdAt":"(\d)/, '"createdAt":"9'), (c) => c.charCodeAt(0))
    await expect(decryptBackup(tampered, PW)).rejects.toBeInstanceOf(BackupError)

    // Afkappen op een blokgrens: laatste-blok-vlag klopt niet meer.
    let off = 12 + new DataView(file.buffer).getUint32(8)
    const boundaries: number[] = []
    while (off < file.length) {
      off += 4 + new DataView(file.buffer).getUint32(off)
      boundaries.push(off)
    }
    expect(boundaries.length).toBe(10)
    await expect(decryptBackup(file.slice(0, boundaries[4]), PW)).rejects.toMatchObject({ code: 'corrupt' })
    // Willekeurig afkappen
    await expect(decryptBackup(file.slice(0, file.length - 3), PW)).rejects.toMatchObject({ code: 'corrupt' })
    // Onaangetast werkt het wel
    const ok = await decryptBackup(file, PW)
    expect(ok.plain).toEqual(plain)
  })

  it('herstelt ook uit de tekstversie (.avault.txt)', async () => {
    const src = freshDb()
    await seed(src)
    const file = await createBackupFile(PW, src, FAST)
    const txt = utf8.encode(armor(file.bytes))
    const preview = await readBackupFile(txt, PW)
    expect(preview.counts.photos).toBe(1)
  })

  it('weigert willekeurige bestanden', async () => {
    await expect(readBackupFile(utf8.encode('hallo'), PW)).rejects.toMatchObject({ code: 'format' })
    await expect(readBackupFile(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), PW)).rejects.toMatchObject({ code: 'format' })
  })

  it('weigert een backup van een nieuwere app-versie', async () => {
    const plain = await packTables({ items: [] }, 999)
    const file = await encryptBackup(plain, PW, FAST)
    await expect(readBackupFile(file, PW)).rejects.toMatchObject({ code: 'newer' })
  })

  it('weigert een backup met een onbekende tabel', async () => {
    const plain = await packTables({ geheim: [{ id: 1 }] }, 1)
    const file = await encryptBackup(plain, PW, FAST)
    await expect(readBackupFile(file, PW)).rejects.toMatchObject({ code: 'schema' })
  })

  it('weigert te korte wachtwoorden', async () => {
    await expect(createBackupFile('kort', freshDb(), FAST)).rejects.toThrow(/minstens/)
  })

  it('backup van een lege database herstelt naar een lege database', async () => {
    const file = await createBackupFile(PW, freshDb(), FAST)
    const target = freshDb()
    await seed(target)
    await applyBackup(await readBackupFile(file.bytes, PW), target)
    expect(await target.table('items').count()).toBe(0)
  })
})
