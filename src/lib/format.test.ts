import { describe, expect, it } from 'vitest'
import { backupReminder } from './attention'
import { daysBetween, formatDate, formatDateTime, parseDateNl, relativeDays } from './dates'
import { centsToInput, formatBytes, formatEuro, parseEuro } from './money'

describe('parseEuro', () => {
  it.each([
    ['1.234,56', 123456],
    ['1234,56', 123456],
    ['1234,5', 123450],
    ['€ 12', 1200],
    ['12.50', 1250],
    ['0,99', 99],
    [',5', 50],
    ['-3,99', -399],
    ['1.000.000', 100000000],
    ['1.000.000,01', 100000001],
    [' 7 ', 700],
    ['0,10', 10],
    ['0,1', 10],
    ['0,07', 7],
  ])('%s -> %i', (input, cents) => {
    expect(parseEuro(input)).toBe(cents)
  })

  it.each(['', 'abc', '1,234', '1.2.3', '12,345', '1,2,3', '--1', '1e5', '12.345.67'])('ongeldig: %s', (input) => {
    expect(parseEuro(input)).toBeNull()
  })

  it('geen floatfouten: 0,1 + 0,2 = 0,30', () => {
    expect(parseEuro('0,1')! + parseEuro('0,2')!).toBe(30)
  })
})

describe('formatEuro', () => {
  it.each([
    [123456, '€ 1.234,56'],
    [0, '€ 0,00'],
    [5, '€ 0,05'],
    [-5, '€ -0,05'],
    [100000000, '€ 1.000.000,00'],
    [-123456789, '€ -1.234.567,89'],
  ])('%i -> %s', (cents, text) => {
    expect(formatEuro(cents)).toBe(text)
  })

  it('weigert niet-gehele bedragen', () => {
    expect(() => formatEuro(1.5)).toThrow()
  })

  it('rondreis invoer <-> centen', () => {
    for (const c of [0, 1, 99, 100, 123456, -250]) expect(parseEuro(centsToInput(c))).toBe(c)
  })
})

describe('datums', () => {
  it('formatteert als dd/mm/jjjj', () => {
    expect(formatDate('2026-11-27')).toBe('27/11/2026')
    expect(formatDate('2026-01-05')).toBe('05/01/2026')
  })

  it('leest Nederlandse datums', () => {
    expect(parseDateNl('27/11/2026')).toBe('2026-11-27')
    expect(parseDateNl('5/1/26')).toBe('2026-01-05')
    expect(parseDateNl('27-11-2026')).toBe('2026-11-27')
    expect(parseDateNl('31/02/2026')).toBeNull()
    expect(parseDateNl('2026-11-27')).toBeNull()
  })

  it('tijdstip in lokale tijd', () => {
    const d = new Date(2026, 10, 27, 14, 5)
    expect(formatDateTime(d.toISOString())).toBe('27/11/2026 14:05')
  })

  it('relatieve dagen', () => {
    expect(relativeDays(0)).toBe('vandaag')
    expect(relativeDays(1)).toBe('gisteren')
    expect(relativeDays(9)).toBe('9 dagen geleden')
    expect(daysBetween('2026-11-20T10:00:00Z', new Date('2026-11-27T09:59:59Z'))).toBe(6)
  })

  it('bestandsgrootte', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1536)).toBe('1,5 kB')
    expect(formatBytes(12.3 * 1024 * 1024)).toBe('12,3 MB')
  })
})

describe('backupmelding', () => {
  const now = new Date('2026-11-27T12:00:00Z')
  it('nooit een backup + data = waarschuwing', () => {
    expect(backupReminder(undefined, true, now).level).toBe('warn')
    expect(backupReminder(undefined, false, now).level).toBe('info')
  })
  it('precies 7 dagen is nog ok, meer is waarschuwing', () => {
    expect(backupReminder('2026-11-20T12:00:00Z', true, now).level).toBe('ok')
    expect(backupReminder('2026-11-20T11:59:00Z', true, now).level).toBe('warn')
    expect(backupReminder('2026-11-20T11:59:00Z', true, now).message).toMatch(/ouder dan 7 dagen/)
  })
})
