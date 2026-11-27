import { describe, expect, it } from 'vitest'
import {
  buildTransactions,
  decodeText,
  dedupeKeys,
  detectDateFormat,
  detectDecimal,
  detectDelimiter,
  guessMapping,
  parseAmount,
  parseCsv,
  parseDateAs,
} from './bankcsv'

// Verzonnen voorbeeld in de stijl van een Belgische bankexport.
const SAMPLE = [
  'Rekeningnummer;Boekingsdatum;Omschrijving;Bedrag;Valuta;Naam tegenpartij;Rekening tegenpartij;Saldo',
  'BE00 0000 0000 0000;01/11/2026;"Loon november; ref ""X1""";2.150,00;EUR;Werkgever Demo NV;BE11 1111 1111 1111;3.150,00',
  'BE00 0000 0000 0000;02/11/2026;Bakkerij;-3,50;EUR;Bakker Jan;;3.146,50',
  'BE00 0000 0000 0000;02/11/2026;Bakkerij;-3,50;EUR;Bakker Jan;;3.143,00',
  'BE00 0000 0000 0000;05/11/2026;Naar spaarrekening;-500,00;EUR;Mezelf;BE22 2222 2222 2222;2.643,00',
].join('\r\n')

describe('CSV-parser', () => {
  it('quotes, puntkomma in veld, dubbele quotes', () => {
    const t = parseCsv(SAMPLE, ';')
    expect(t).toHaveLength(5)
    expect(t[1][2]).toBe('Loon november; ref "X1"')
    expect(t[1]).toHaveLength(8)
  })
  it('regeleinde binnen quotes en lege regels', () => {
    expect(parseCsv('a,"b\nc"\n\n1,2\n', ',')).toEqual([
      ['a', 'b\nc'],
      ['1', '2'],
    ])
  })
  it('herkent scheidingsteken', () => {
    expect(detectDelimiter(SAMPLE)).toBe(';')
    expect(detectDelimiter('Date,Amount,Description\n2026-11-01,"1,234.50",Salary\n')).toBe(',')
    expect(detectDelimiter('a\tb\tc\n1\t2\t3')).toBe('\t')
  })
  it('valt terug op Windows-1252', () => {
    expect(decodeText(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toBe('café')
    expect(decodeText(new TextEncoder().encode('café'))).toBe('café')
  })
})

describe('bedragen en datums', () => {
  it.each([
    ['2.150,00', ',', 215000],
    ['-3,50', ',', -350],
    ['+12,5', ',', 1250],
    ['12,50-', ',', -1250],
    ['(7,00)', ',', -700],
    ['1,234.56', '.', 123456],
    ['-0.99', '.', -99],
    ['€ 1 000,00', ',', 100000],
    ['10,000', ',', 1000],
    ['−12,00', ',', -1200],
  ] as const)('%s (%s) -> %i', (raw, dec, cents) => {
    expect(parseAmount(raw, dec)).toBe(cents)
  })
  it('ongeldig', () => {
    expect(parseAmount('abc', ',')).toBeNull()
    expect(parseAmount('1,234', ',')).toBeNull()
    expect(parseAmount('', ',')).toBeNull()
  })
  it('datumformaten', () => {
    expect(parseDateAs('01/11/2026', 'dd/mm/jjjj')).toBe('2026-11-01')
    expect(parseDateAs('1-11-26', 'dd-mm-jjjj')).toBe('2026-11-01')
    expect(parseDateAs('2026-11-01T10:00:00', 'jjjj-mm-dd')).toBe('2026-11-01')
    expect(parseDateAs('20261101', 'jjjjmmdd')).toBe('2026-11-01')
    expect(parseDateAs('31/02/2026', 'dd/mm/jjjj')).toBeNull()
    expect(detectDateFormat(['01/11/2026', '25/11/2026'])).toBe('dd/mm/jjjj')
    expect(detectDateFormat(['2026-11-01'])).toBe('jjjj-mm-dd')
    expect(detectDecimal(['-3,50', '2.150,00'])).toBe(',')
    expect(detectDecimal(['-3.50', '1,234.50'])).toBe('.')
  })
})

describe('kolommen raden en transacties opbouwen', () => {
  it('raadt kolommen uit de koppen', () => {
    const t = parseCsv(SAMPLE, ';')
    const m = guessMapping(t[0])
    expect(m).toMatchObject({ date: 1, description: 2, amount: 3, counterparty: 5, counterpartyIban: 6, balance: 7 })
  })
  it('bouwt transacties en meldt fouten per regel', () => {
    const t = parseCsv(`${SAMPLE}\r\nBE00;xx/11/2026;Fout;1,00;EUR;;;`, ';')
    const r = buildTransactions(t, { mapping: guessMapping(t[0]), hasHeader: true, decimal: ',', dateFormat: 'dd/mm/jjjj' })
    expect(r.rows).toHaveLength(4)
    expect(r.rows[0]).toMatchObject({ date: '2026-11-01', amountCents: 215000, counterparty: 'Werkgever Demo NV', counterpartyIban: 'BE11111111111111', balanceCents: 315000 })
    expect(r.errors).toEqual([{ line: 6, message: 'Datum "xx/11/2026" onleesbaar' }])
  })
  it('aparte debet- en creditkolommen', () => {
    const t = parseCsv('Datum;Debet;Credit;Omschrijving\n01/11/2026;;100,00;In\n02/11/2026;25,00;;Uit', ';')
    const m = guessMapping(t[0])
    expect(m.amount).toBeNull()
    const r = buildTransactions(t, { mapping: m, hasHeader: true, decimal: ',', dateFormat: 'dd/mm/jjjj' })
    expect(r.rows.map((x) => x.amountCents)).toEqual([10000, -2500])
  })
  it('identieke transacties op dezelfde dag krijgen elk een eigen sleutel', () => {
    const rows = [
      { date: '2026-11-02', amountCents: -350, counterparty: 'Bakker Jan', description: 'Bakkerij' },
      { date: '2026-11-02', amountCents: -350, counterparty: 'BAKKER  jan', description: 'bakkerij' },
    ]
    const k = dedupeKeys('acc', rows)
    expect(k[0]).not.toBe(k[1])
    // Opnieuw importeren geeft dezelfde sleutels
    expect(dedupeKeys('acc', rows)).toEqual(k)
  })
})
