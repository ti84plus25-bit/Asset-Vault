import { afterEach, describe, expect, it } from 'vitest'
import { createDb, type VaultDB } from './db'
import { applySourceToUnassigned, categorizeTx, commitImport, ftables, previewImport, saveAccount, saveSource, setBalance, undoImport } from './finance'
import { buildTransactions, guessMapping, parseCsv } from '../lib/bankcsv'
import { MIGRATIONS } from './migrations'

const opened: VaultDB[] = []
function fresh(): VaultDB {
  const d = createDb(`fin-${crypto.randomUUID()}`)
  opened.push(d)
  return d
}
afterEach(async () => {
  for (const d of opened.splice(0)) await d.delete()
})

const CSV = [
  'Boekingsdatum;Omschrijving;Bedrag;Naam tegenpartij;Rekening tegenpartij;Saldo',
  '01/11/2026;Loon november;2.150,00;Werkgever Demo NV;BE11 1111 1111 1111;3.150,00',
  '02/11/2026;Bakkerij;-3,50;Bakker Jan;;3.146,50',
  '02/11/2026;Bakkerij;-3,50;Bakker Jan;;3.143,00',
  '05/11/2026;Sparen;-500,00;Mezelf;BE22 2222 2222 2222;2.643,00',
  '07/11/2026;Vinted uitbetaling;28,00;Vinted;;2.671,00',
].join('\n')

function rows(csv: string) {
  const t = parseCsv(csv, ';')
  return buildTransactions(t, { mapping: guessMapping(t[0]), hasHeader: true, decimal: ',', dateFormat: 'dd/mm/jjjj' }).rows
}

describe('rekeningen en bankimport', () => {
  it('saldo aanpassen bewaart historiek (één punt per dag)', async () => {
    const d = fresh()
    const id = await saveAccount({ name: 'Zicht', kind: 'zicht', iban: '', balanceCents: 1000, balanceDate: '2026-11-01' }, null, d)
    await setBalance(id, 2000, '2026-11-10', d)
    await setBalance(id, 2500, '2026-11-10', d)
    await setBalance(id, 500, '2026-10-01', d) // ouder: overschrijft huidig saldo niet
    const acc = await ftables(d).accounts.get(id)
    expect(acc).toMatchObject({ balanceCents: 2500, balanceDate: '2026-11-10' })
    const hist = await ftables(d).balanceHistory.where('accountId').equals(id).sortBy('date')
    expect(hist.map((h) => [h.date, h.balanceCents])).toEqual([
      ['2026-10-01', 500],
      ['2026-11-01', 1000],
      ['2026-11-10', 2500],
    ])
  })

  it('import: categorieën, interne overschrijving, saldo, dubbels bij herimport, ongedaan maken', async () => {
    const d = fresh()
    const zicht = await saveAccount({ name: 'Zicht', kind: 'zicht', iban: 'BE00 0000 0000 0000', balanceCents: 0, balanceDate: '2026-10-31' }, null, d)
    await saveAccount({ name: 'Spaar', kind: 'spaar', iban: 'be22 2222 2222 2222', balanceCents: 0, balanceDate: '2026-10-31' }, null, d)
    const loon = await saveSource({ name: 'Loon', kind: 'loon', recurrence: 'maandelijks', expectedCents: null, expectedDay: 1, matchText: 'Werkgever' }, null, d)

    const p = await previewImport(zicht, rows(CSV), d)
    expect(p.map((r) => r.category)).toEqual(['inkomst', 'uitgave', 'uitgave', 'intern', 'onbekend'])
    expect(p[0].incomeSourceId).toBe(loon)
    const r = await commitImport(zicht, p, d)
    expect(r).toMatchObject({ added: 5, duplicates: 0, balanceUpdated: true })
    expect((await ftables(d).accounts.get(zicht))!.balanceCents).toBe(267100)

    // Zelfde bestand + 1 nieuwe regel opnieuw importeren
    const p2 = await previewImport(zicht, rows(`${CSV}\n08/11/2026;Bakkerij;-3,50;Bakker Jan;;2.667,50`), d)
    expect(p2.filter((x) => x.duplicate)).toHaveLength(5)
    const r2 = await commitImport(zicht, p2, d)
    expect(r2).toMatchObject({ added: 1, duplicates: 5 })
    expect(await ftables(d).bankTransactions.count()).toBe(6)

    await undoImport(r2.batchId, d)
    expect(await ftables(d).bankTransactions.count()).toBe(5)
  })

  it('interne overschrijving tussen twee eigen rekeningen zonder IBAN, en manuele keuze blijft', async () => {
    const d = fresh()
    const a = await saveAccount({ name: 'A', kind: 'zicht', iban: '', balanceCents: 0, balanceDate: '2026-10-01' }, null, d)
    const b = await saveAccount({ name: 'B', kind: 'spaar', iban: '', balanceCents: 0, balanceDate: '2026-10-01' }, null, d)
    await commitImport(a, await previewImport(a, rows('Datum;Bedrag;Omschrijving\n05/11/2026;-500,00;Naar B\n06/11/2026;-20,00;Winkel'), d), d)
    const out = (await ftables(d).bankTransactions.toArray()).find((x) => x.amountCents === -2000)!
    await categorizeTx(out.id, { category: 'uitgave' }, d)
    await commitImport(b, await previewImport(b, rows('Datum;Bedrag;Omschrijving\n06/11/2026;500,00;Van A\n06/11/2026;20,00;Terugbetaling'), d), d)
    const all = await ftables(d).bankTransactions.toArray()
    const cat = (amt: number) => all.find((x) => x.amountCents === amt)!.category
    expect(cat(-50000)).toBe('intern')
    expect(cat(50000)).toBe('intern')
    expect(cat(-2000)).toBe('uitgave') // door gebruiker gekozen: niet overschreven
  })

  it('nieuwe bron toepassen op bestaande ontvangsten', async () => {
    const d = fresh()
    const a = await saveAccount({ name: 'A', kind: 'zicht', iban: '', balanceCents: 0, balanceDate: '2026-10-01' }, null, d)
    await commitImport(a, await previewImport(a, rows('Datum;Bedrag;Naam tegenpartij\n01/11/2026;800,00;Klant BV\n02/11/2026;10,00;Iemand'), d), d)
    const s = await saveSource({ name: 'Klant', kind: 'freelance', recurrence: 'eenmalig', expectedCents: null, expectedDay: null, matchText: 'klant bv' }, null, d)
    expect(await applySourceToUnassigned(s, d)).toBe(1)
  })
})

describe('migratie naar versie 2', () => {
  it('bestaande banktransacties blijven behouden en zijn op batch op te zoeken', async () => {
    const name = `m2-${crypto.randomUUID()}`
    const v1 = createDb(name, MIGRATIONS.filter((m) => m.version === 1))
    await v1.table('bankTransactions').add({ id: 't1', accountId: 'a', date: '2026-01-01', dedupeHash: 'h', importBatchId: 'b1', category: 'onbekend' })
    v1.close()
    const v2 = createDb(name)
    opened.push(v2)
    expect(await v2.table('bankTransactions').where('importBatchId').equals('b1').count()).toBe(1)
  })
})
