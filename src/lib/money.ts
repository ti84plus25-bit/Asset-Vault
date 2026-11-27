/**
 * Geldbedragen in EUR worden overal als gehele centen bewaard (number,
 * altijd een veilig geheel getal). Nooit floats voor geld.
 */
export type Cents = number

const NBSP = /[\s  ]/g

/**
 * Leest een bedrag zoals een gebruiker het intikt: "1.234,56", "1234,5",
 * "€ 12", "-3,99", of "12.50" (punt als decimaalteken als er geen komma is).
 * Geeft null bij ongeldige invoer of meer dan 2 decimalen.
 */
export function parseEuro(input: string): Cents | null {
  let s = input.replace(NBSP, '').replace(/€/g, '').replace(/EUR/gi, '')
  if (s === '') return null
  let negative = false
  if (s.startsWith('-')) {
    negative = true
    s = s.slice(1)
  } else if (s.startsWith('+')) {
    s = s.slice(1)
  }
  let intPart: string
  let fracPart = ''
  if (s.includes(',')) {
    const idx = s.lastIndexOf(',')
    intPart = s.slice(0, idx)
    fracPart = s.slice(idx + 1)
    if (intPart.includes('.')) {
      if (!/^\d{1,3}(\.\d{3})+$/.test(intPart)) return null
      intPart = intPart.replace(/\./g, '')
    }
  } else if (s.includes('.')) {
    const parts = s.split('.')
    if (parts.length === 2 && parts[1].length <= 2) {
      intPart = parts[0]
      fracPart = parts[1]
    } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      intPart = s.replace(/\./g, '')
    } else {
      return null
    }
  } else {
    intPart = s
  }
  if (intPart === '') intPart = '0'
  if (!/^\d+$/.test(intPart) || !/^\d{0,2}$/.test(fracPart)) return null
  const cents = Number(intPart) * 100 + Number(fracPart.padEnd(2, '0'))
  if (!Number.isSafeInteger(cents)) return null
  return negative ? -cents : cents
}

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/** 123456 -> "€ 1.234,56"; -5 -> "€ -0,05" (Belgische notatie). */
export function formatEuro(cents: Cents): string {
  if (!Number.isSafeInteger(cents)) throw new RangeError(`Ongeldig bedrag: ${cents}`)
  const negative = cents < 0
  const abs = Math.abs(cents)
  const euros = Math.floor(abs / 100)
  const rest = abs % 100
  return `€ ${negative ? '-' : ''}${groupThousands(String(euros))},${String(rest).padStart(2, '0')}`
}

/** Bedrag zoals het in een invoerveld hoort: 123456 -> "1234,56". */
export function centsToInput(cents: Cents): string {
  const negative = cents < 0
  const abs = Math.abs(cents)
  return `${negative ? '-' : ''}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`
}

/** Bestandsgroottes: 1536 -> "1,5 kB". */
export function formatBytes(bytes: number): string {
  const units = ['B', 'kB', 'MB', 'GB']
  let v = bytes
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  const text = i === 0 ? String(v) : v.toFixed(1).replace('.', ',')
  return `${text} ${units[i]}`
}
