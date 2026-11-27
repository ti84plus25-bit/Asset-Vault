import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import { Icon, type IconName } from './icons'
import { navigate } from '../router'

export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(' ')
}

export function Page({ title, back, children }: { title: string; back?: string; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md px-4 pb-32 pt-safe">
      <header className="flex min-h-14 items-center gap-2 pt-3">
        {back && (
          <button
            type="button"
            onClick={() => navigate(back)}
            className="-ml-2 grid h-12 w-12 place-items-center rounded-full active:bg-slate-200 dark:active:bg-slate-800"
            aria-label="Terug"
          >
            <Icon name="back" />
          </button>
        )}
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      </header>
      <div className="mt-3 space-y-4">{children}</div>
    </div>
  )
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cx('rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800', className)}>
      {children}
    </section>
  )
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-3 text-lg font-semibold">{children}</h2>
}

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'

export function Button({
  variant = 'primary',
  className,
  icon,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: IconName }) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        'flex min-h-14 w-full items-center justify-center gap-2 rounded-xl px-4 text-base font-semibold transition active:scale-[.98] disabled:opacity-50 disabled:active:scale-100',
        variant === 'primary' && 'bg-brand-800 text-white active:bg-brand-900',
        variant === 'secondary' && 'bg-slate-100 text-slate-900 ring-1 ring-slate-300 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700',
        variant === 'danger' && 'bg-red-700 text-white active:bg-red-800',
        variant === 'ghost' && 'text-brand-800 dark:text-brand-100',
        className,
      )}
    >
      {icon && <Icon name={icon} />}
      {children}
    </button>
  )
}

export function Field({
  label,
  hint,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</span>
      <input
        {...rest}
        className={cx(
          'block min-h-13 w-full rounded-xl border-0 bg-white px-4 py-3 text-base ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-700 focus:outline-none dark:bg-slate-900 dark:ring-slate-700',
          rest.className,
        )}
      />
      {hint && <span className="mt-1 block text-sm text-slate-500 dark:text-slate-400">{hint}</span>}
    </label>
  )
}

const BANNER: Record<'ok' | 'info' | 'warn' | 'error', { cls: string; icon: IconName }> = {
  ok: { cls: 'bg-emerald-50 text-emerald-900 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-100 dark:ring-emerald-900', icon: 'check' },
  info: { cls: 'bg-sky-50 text-sky-900 ring-sky-200 dark:bg-sky-950 dark:text-sky-100 dark:ring-sky-900', icon: 'info' },
  warn: { cls: 'bg-amber-50 text-amber-950 ring-amber-300 dark:bg-amber-950 dark:text-amber-100 dark:ring-amber-800', icon: 'alert' },
  error: { cls: 'bg-red-50 text-red-900 ring-red-300 dark:bg-red-950 dark:text-red-100 dark:ring-red-800', icon: 'alert' },
}

export function Banner({
  level,
  children,
  action,
}: {
  level: 'ok' | 'info' | 'warn' | 'error'
  children: ReactNode
  action?: ReactNode
}) {
  const b = BANNER[level]
  return (
    <div role={level === 'error' || level === 'warn' ? 'alert' : 'status'} className={cx('rounded-xl p-3 ring-1', b.cls)}>
      <div className="flex gap-3">
        <Icon name={b.icon} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1 text-[15px] leading-snug">{children}</div>
      </div>
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

export function ListLink({
  icon,
  label,
  sub,
  href,
  disabled,
}: {
  icon: IconName
  label: string
  sub?: string
  href?: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => href && navigate(href)}
      className="flex min-h-16 w-full items-center gap-4 px-4 py-3 text-left active:bg-slate-100 disabled:opacity-50 dark:active:bg-slate-800"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-800 dark:bg-brand-900 dark:text-brand-100">
        <Icon name={icon} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        {sub && <span className="block text-sm text-slate-500 dark:text-slate-400">{sub}</span>}
      </span>
      {!disabled && <Icon name="chevron" className="shrink-0 text-slate-400" />}
    </button>
  )
}

export function List({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 dark:divide-slate-800 dark:bg-slate-900 dark:ring-slate-800">
      {children}
    </div>
  )
}

export function Empty({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-slate-300 p-8 text-center dark:border-slate-700">
      <Icon name={icon} className="mx-auto h-10 w-10 text-slate-400" width={40} height={40} />
      <p className="mt-3 font-semibold">{title}</p>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{text}</p>
    </div>
  )
}
