import { describe, expect, it } from 'vitest'
import { csvAmount, toCsv } from './csv'

describe('CSV', () => {
  it('puntkomma, BOM, quotes en formule-injectie', () => {
    const csv = toCsv(
      [
        { a: 'Jas; "vintage"', b: 1 },
        { a: '=HYPERLINK("x")', b: null },
        { a: 'regel\nnieuw', b: 2 },
      ],
      [
        { header: 'Naam', value: (r) => r.a },
        { header: 'Getal', value: (r) => r.b },
      ],
    )
    expect(csv.startsWith('﻿Naam;Getal\r\n')).toBe(true)
    expect(csv).toContain('"Jas; ""vintage""";1')
    expect(csv).toContain(`"'=HYPERLINK(""x"")";`)
    expect(csv).toContain('"regel\nnieuw";2')
  })
  it('bedragen met decimale komma, zonder duizendtallen', () => {
    expect(csvAmount(123456)).toBe('1234,56')
    expect(csvAmount(-5)).toBe('-0,05')
    expect(csvAmount(null)).toBe('')
  })
})
