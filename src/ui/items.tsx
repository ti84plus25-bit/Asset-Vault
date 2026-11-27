import type { ItemStatus } from '../db/types'
import { STATUS_LABEL } from '../db/types'
import { useObjectUrl } from '../data'
import { Icon } from './icons'
import { cx } from './kit'

const STATUS_CLS: Record<ItemStatus, string> = {
  in_bezit: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  klaar: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
  te_koop: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  gereserveerd: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  verkocht: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200',
  afgerond: 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
  geretourneerd: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200',
}

export function StatusBadge({ status }: { status: ItemStatus }) {
  return <span className={cx('inline-block rounded-full px-2 py-0.5 text-xs font-semibold', STATUS_CLS[status])}>{STATUS_LABEL[status]}</span>
}

export function Thumb({ blob, size = 56, alt = '' }: { blob?: Blob | null; size?: number; alt?: string }) {
  const url = useObjectUrl(blob)
  return (
    <span
      className="grid shrink-0 place-items-center overflow-hidden rounded-xl bg-slate-200 text-slate-400 dark:bg-slate-800"
      style={{ width: size, height: size }}
    >
      {url ? <img src={url} alt={alt} className="h-full w-full object-cover" /> : <Icon name="camera" />}
    </span>
  )
}

export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'pos' | 'neg' }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p
        className={cx(
          'truncate text-lg font-bold tabular-nums',
          tone === 'pos' && 'text-emerald-700 dark:text-emerald-400',
          tone === 'neg' && 'text-red-700 dark:text-red-400',
        )}
      >
        {value}
      </p>
      {sub && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{sub}</p>}
    </div>
  )
}
