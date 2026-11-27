import { useEffect, useState, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { parseEuro, centsToInput, type Cents } from '../lib/money'
import { decToString, parseDec } from '../lib/decimal'
import { cx } from './kit'

const INPUT =
  'block min-h-13 w-full rounded-xl border-0 bg-white px-4 py-3 text-base ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-700 focus:outline-none dark:bg-slate-900 dark:ring-slate-700'

/** Label rond het veld; de hulptekst staat erbuiten zodat ze niet in de naam van het veld belandt. */
export function Label({ text, children, hint }: { text: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <div>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{text}</span>
        {children}
      </label>
      {hint && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  )
}

export function SelectField({
  label,
  hint,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: ReactNode }) {
  return (
    <Label text={label} hint={hint}>
      <select {...rest} className={cx(INPUT, rest.className)}>
        {children}
      </select>
    </Label>
  )
}

export function TextAreaField({ label, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  return (
    <Label text={label}>
      <textarea rows={3} {...rest} className={cx(INPUT, rest.className)} />
    </Label>
  )
}

/** Tekst-invoer met suggesties uit bestaande waarden. */
export function SuggestField({
  label,
  value,
  onChange,
  options,
  placeholder,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: string[]
  placeholder?: string
}) {
  const id = `dl-${label.replace(/\W/g, '')}`
  return (
    <Label text={label}>
      <input className={INPUT} value={value} onChange={(e) => onChange(e.target.value)} list={id} placeholder={placeholder} autoComplete="off" />
      <datalist id={id}>
        {options.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
    </Label>
  )
}

/**
 * Bedrag-invoer met numeriek toetsenbord. Houdt de tekst bij en meldt het
 * bedrag in centen (null = leeg, undefined = ongeldig).
 */
export function MoneyField({
  label,
  cents,
  onCents,
  hint,
  autoFocus,
  allowEmpty = true,
  name,
}: {
  label: string
  cents: Cents | null
  onCents: (c: Cents | null | undefined) => void
  hint?: ReactNode
  autoFocus?: boolean
  allowEmpty?: boolean
  name?: string
}) {
  const [text, setText] = useState(cents == null ? '' : centsToInput(cents))
  // Externe reset (bv. "bewaren en volgende")
  useEffect(() => {
    const parsed = text.trim() === '' ? null : parseEuro(text)
    if (parsed !== cents) setText(cents == null ? '' : centsToInput(cents))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cents])
  const invalid = text.trim() !== '' && parseEuro(text) === null
  return (
    <Label text={label} hint={invalid ? <span className="text-red-700 dark:text-red-400">Ongeldig bedrag</span> : hint}>
      <div className="relative">
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-slate-500">
          €
        </span>
        <input
          name={name}
          className={cx(INPUT, 'pl-9 tabular-nums', invalid && 'ring-2 ring-red-600')}
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          autoFocus={autoFocus}
          placeholder={allowEmpty ? '' : '0,00'}
          value={text}
          onChange={(e) => {
            const v = e.target.value
            setText(v)
            if (v.trim() === '') onCents(null)
            else {
              const p = parseEuro(v)
              onCents(p === null ? undefined : p)
            }
          }}
        />
      </div>
    </Label>
  )
}

/** Exacte hoeveelheid (crypto): tot 18 decimalen, als string bewaard. */
export function DecField({
  label,
  value,
  onValue,
  hint,
  unit,
}: {
  label: string
  /** Canonieke string of '' */
  value: string
  onValue: (canonical: string | null | undefined) => void
  hint?: ReactNode
  unit?: string
}) {
  const [text, setText] = useState(value ? value.replace('.', ',') : '')
  useEffect(() => {
    const p = text.trim() === '' ? '' : parseDec(text)
    const cur = p === null || p === '' ? p : decToString(p)
    if (cur !== value && !(cur === null)) setText(value ? value.replace('.', ',') : '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  const invalid = text.trim() !== '' && parseDec(text) === null
  return (
    <Label text={label} hint={invalid ? <span className="text-red-700 dark:text-red-400">Ongeldig getal (max. 18 decimalen)</span> : hint}>
      <div className="relative">
        <input
          className={cx(INPUT, 'tabular-nums', unit && 'pr-16', invalid && 'ring-2 ring-red-600')}
          inputMode="decimal"
          autoComplete="off"
          value={text}
          onChange={(e) => {
            const v = e.target.value
            setText(v)
            if (v.trim() === '') onValue(null)
            else {
              const p = parseDec(v)
              onValue(p === null || p < 0n ? undefined : decToString(p))
            }
          }}
        />
        {unit && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm font-semibold text-slate-500">
            {unit}
          </span>
        )}
      </div>
    </Label>
  )
}

export function NumberField({
  label,
  value,
  onValue,
  min = 1,
}: {
  label: string
  value: number
  onValue: (n: number) => void
  min?: number
}) {
  return (
    <Label text={label}>
      <div className="flex items-stretch gap-2">
        <button type="button" aria-label="Minder" onClick={() => onValue(Math.max(min, value - 1))} className="min-h-13 w-14 rounded-xl bg-slate-100 text-2xl font-semibold ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-700">
          −
        </button>
        <input
          className={cx(INPUT, 'text-center tabular-nums')}
          inputMode="numeric"
          value={String(value)}
          onChange={(e) => {
            const n = Number(e.target.value.replace(/\D/g, ''))
            onValue(Number.isFinite(n) && n >= min ? n : min)
          }}
        />
        <button type="button" aria-label="Meer" onClick={() => onValue(value + 1)} className="min-h-13 w-14 rounded-xl bg-slate-100 text-2xl font-semibold ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-700">
          +
        </button>
      </div>
    </Label>
  )
}

export function DateField({ label, value, onValue }: { label: string; value: string; onValue: (v: string) => void }) {
  return (
    <Label text={label}>
      <input type="date" className={INPUT} value={value} onChange={(e) => onValue(e.target.value)} />
    </Label>
  )
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label?: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div>
      {label && <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</span>}
      <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-xl bg-slate-200 p-1 dark:bg-slate-800">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={cx(
              'min-h-11 flex-1 rounded-lg px-2 text-[15px] font-semibold',
              value === o.value ? 'bg-white shadow-sm dark:bg-slate-950' : 'text-slate-600 dark:text-slate-400',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}
