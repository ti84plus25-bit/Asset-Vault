/**
 * Exacte decimale getallen voor crypto: BigInt geschaald met 10^18.
 * Nooit floats. Opslag als string ("0.000000000000000001").
 */
export type Dec = bigint

export const SCALE = 18
export const ONE: Dec = 10n ** 18n
export const ZERO: Dec = 0n

const POW10 = (n: number): bigint => 10n ** BigInt(n)

/** Deling met afronding "half weg van nul". */
export function divRound(a: bigint, b: bigint): bigint {
  if (b === 0n) throw new RangeError('Deling door nul')
  const neg = a < 0n !== b < 0n
  const aa = a < 0n ? -a : a
  const bb = b < 0n ? -b : b
  const q = (aa * 2n + bb) / (bb * 2n)
  return neg ? -q : q
}

export function mulDiv(a: bigint, b: bigint, c: bigint): bigint {
  return divRound(a * b, c)
}

export interface ParseOptions {
  /** Meer dan 18 decimalen afronden i.p.v. weigeren (voor API-koersen). */
  round?: boolean
}

/**
 * Leest "0,5", "1.234,56", "1,234.56", "0.000000000000000001", "1.2e-7".
 * Met maar één soort scheidingsteken is dat het decimaalteken.
 */
export function parseDec(input: string, opts: ParseOptions = {}): Dec | null {
  let s = input.trim().replace(/[\s  ']/g, '')
  if (!s) return null
  let exp = 0
  const em = /^(.*?)[eE]([+-]?\d{1,3})$/.exec(s)
  if (em) {
    s = em[1]
    exp = Number(em[2])
  }
  let neg = false
  if (s.startsWith('-') || s.startsWith('−')) {
    neg = true
    s = s.slice(1)
  } else if (s.startsWith('+')) s = s.slice(1)
  const lastC = s.lastIndexOf(',')
  const lastD = s.lastIndexOf('.')
  let dec: string | null = null
  if (lastC >= 0 && lastD >= 0) {
    dec = lastC > lastD ? ',' : '.'
    const th = dec === ',' ? '.' : ','
    s = s.split(th).join('')
  } else if (lastC >= 0) dec = ','
  else if (lastD >= 0) dec = '.'
  const parts = dec ? s.split(dec) : [s]
  if (parts.length > 2) return null
  const [intPart, frac = ''] = parts
  if (!/^\d*$/.test(intPart) || !/^\d*$/.test(frac) || intPart + frac === '') return null
  const digits = BigInt(intPart + frac || '0')
  // waarde = digits * 10^(exp - frac.length); geschaald: * 10^18
  const shift = SCALE + exp - frac.length
  let v: bigint
  if (shift >= 0) v = digits * POW10(shift)
  else {
    const div = POW10(-shift)
    if (!opts.round && digits % div !== 0n) return null
    v = divRound(digits, div)
  }
  return neg ? -v : v
}

/** Canonieke opslagvorm: "-12.5", "0.000000000000000001", "0". */
export function decToString(d: Dec): string {
  const neg = d < 0n
  const a = neg ? -d : d
  const int = a / ONE
  const frac = (a % ONE).toString().padStart(SCALE, '0').replace(/0+$/, '')
  return `${neg ? '-' : ''}${int}${frac ? `.${frac}` : ''}`
}

export function decFromString(s: string | null | undefined): Dec {
  if (!s) return 0n
  const v = parseDec(s, { round: true })
  if (v === null) throw new RangeError(`Ongeldig getal: ${s}`)
  return v
}

/** Belgische notatie: 1234.5 -> "1.234,5". Max. `maxFrac` decimalen (afgerond), nullen weg. */
export function formatDec(d: Dec, maxFrac = 8): string {
  let v = d
  if (maxFrac < SCALE) {
    const unit = POW10(SCALE - maxFrac)
    v = divRound(d, unit) * unit
    // Klein maar niet nul: toon volledige precisie i.p.v. "0".
    if (v === 0n && d !== 0n) return formatDec(d, SCALE)
  }
  const neg = v < 0n
  const a = neg ? -v : v
  const int = (a / ONE).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const frac = (a % ONE).toString().padStart(SCALE, '0').slice(0, maxFrac).replace(/0+$/, '')
  return `${neg ? '-' : ''}${int}${frac ? `,${frac}` : ''}`
}

export function decMin(a: Dec, b: Dec): Dec {
  return a < b ? a : b
}

/** Waarde in centen van `qty` stuks aan `price` EUR per stuk (beide geschaald 10^18). */
export function valueCents(qty: Dec, price: Dec): number {
  const c = mulDiv(qty, price, POW10(2 * SCALE - 2))
  const n = Number(c)
  if (!Number.isSafeInteger(n)) throw new RangeError('Bedrag te groot')
  return n
}

/** Prijs per stuk (EUR, geschaald) uit een totaal in centen en een hoeveelheid. */
export function unitPrice(cents: number, qty: Dec): Dec | null {
  if (qty === 0n) return null
  return mulDiv(BigInt(cents) * POW10(SCALE - 2), ONE, qty)
}

/**
 * Koers per stuk als tekst: "€ 61.234,56", kleine koersen met meer
 * decimalen ("€ 0,00001234"). Werkt voor elke grootte (geen overflow).
 */
export function formatPriceEur(price: Dec): string {
  const neg = price < 0n
  const a = neg ? -price : price
  let body: string
  if (a >= ONE / 100n) {
    const cents = divRound(a, POW10(SCALE - 2))
    const int = (cents / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
    body = `${int},${(cents % 100n).toString().padStart(2, '0')}`
  } else {
    // 4 significante cijfers
    const s = a.toString().padStart(SCALE, '0')
    const firstNz = s.search(/[1-9]/)
    const keep = firstNz < 0 ? 2 : Math.min(SCALE, firstNz + 4)
    body = formatDec(a, keep)
    if (!body.includes(',')) body += ',00'
  }
  return `€ ${neg ? '-' : ''}${body}`
}

/** Een getal uit JSON (float) zonder precisieverlies in de weergave omzetten. */
export function decFromJsonNumber(n: number): Dec | null {
  if (!Number.isFinite(n)) return null
  return parseDec(String(n), { round: true })
}
