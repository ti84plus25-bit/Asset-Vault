/**
 * Kleine SVG-grafieken zonder externe library.
 * Volgens de dataviz-regels: dunne markeringen, één as, haarlijn-raster,
 * legenda bij 2+ reeksen, tooltip bij aanraken, tabelweergave apart.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { formatDate } from '../lib/dates'
import { formatEuro } from '../lib/money'
import { compactEuro, niceTicks, type MonthTotal, type SeriesPoint } from '../lib/networth'

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(320)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      if (el.clientWidth > 0) setW(el.clientWidth)
    }
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    measure()
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

const PAD = { top: 12, right: 12, bottom: 24, left: 44 }

export function Legend({ items }: { items: { label: string; color: string; value?: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />
          <span>{i.label}</span>
          {i.value && <span className="font-semibold text-slate-900 dark:text-slate-100">{i.value}</span>}
        </li>
      ))}
    </ul>
  )
}

function Tooltip({ x, width, children }: { x: number; width: number; children: ReactNode }) {
  const left = Math.max(0, Math.min(width - 150, x - 75))
  return (
    <div
      role="status"
      className="pointer-events-none absolute top-0 z-10 w-[150px] rounded-lg bg-white px-2.5 py-1.5 text-xs shadow-lg ring-1 ring-black/10 dark:bg-slate-800 dark:ring-white/10"
      style={{ left }}
    >
      {children}
    </div>
  )
}

/** Eén reeks over de tijd (totaal vermogen). */
export function LineChart({ points, height = 180, label }: { points: SeriesPoint[]; height?: number; label: string }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  if (points.length === 0) return null
  const values = points.map((p) => p.value)
  const ticks = niceTicks(Math.min(...values), Math.max(...values))
  const yMin = ticks[0]
  const yMax = ticks[ticks.length - 1]
  const iw = Math.max(10, width - PAD.left - PAD.right)
  const ih = height - PAD.top - PAD.bottom
  const t0 = Date.parse(points[0].date)
  const t1 = Date.parse(points[points.length - 1].date)
  const x = (d: string) => PAD.left + (t1 === t0 ? iw / 2 : ((Date.parse(d) - t0) / (t1 - t0)) * iw)
  const y = (v: number) => PAD.top + ih - ((v - yMin) / (yMax - yMin || 1)) * ih
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join('')
  const area = `${path}L${x(points[points.length - 1].date).toFixed(1)},${y(Math.max(yMin, 0))}L${x(points[0].date).toFixed(1)},${y(Math.max(yMin, 0))}Z`
  const last = points[points.length - 1]
  const h = hover != null ? points[hover] : null

  function onMove(clientX: number) {
    const el = ref.current
    if (!el) return
    const px = clientX - el.getBoundingClientRect().left
    let best = 0
    let bestD = Infinity
    points.forEach((p, i) => {
      const d = Math.abs(x(p.date) - px)
      if (d < bestD) {
        bestD = d
        best = i
      }
    })
    setHover(best)
  }

  return (
    <div ref={ref} className="relative select-none" style={{ height, touchAction: 'pan-y' }}>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={`${label}: van ${formatEuro(points[0].value)} op ${formatDate(points[0].date)} naar ${formatEuro(last.value)} op ${formatDate(last.date)}`}
        onPointerMove={(e) => onMove(e.clientX)}
        onPointerDown={(e) => onMove(e.clientX)}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? 'var(--chart-axis)' : 'var(--chart-grid)'} strokeWidth={1} />
            <text x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--chart-muted)" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {compactEuro(t)}
            </text>
          </g>
        ))}
        <text x={PAD.left} y={height - 6} fontSize={11} fill="var(--chart-muted)">
          {formatDate(points[0].date)}
        </text>
        {points.length > 1 && (
          <text x={width - PAD.right} y={height - 6} textAnchor="end" fontSize={11} fill="var(--chart-muted)">
            {formatDate(last.date)}
          </text>
        )}
        {points.length > 1 && <path d={area} fill="var(--series-1)" opacity={0.1} />}
        {points.length > 1 && <path d={path} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
        {h && <line x1={x(h.date)} x2={x(h.date)} y1={PAD.top} y2={PAD.top + ih} stroke="var(--chart-axis)" strokeWidth={1} />}
        <circle cx={x((h ?? last).date)} cy={y((h ?? last).value)} r={5} fill="var(--series-1)" stroke="var(--chart-surface)" strokeWidth={2} />
      </svg>
      {h && (
        <Tooltip x={x(h.date)} width={width}>
          <div className="text-slate-500 dark:text-slate-400">{formatDate(h.date)}</div>
          <div className="font-semibold text-slate-900 dark:text-slate-100">{formatEuro(h.value)}</div>
        </Tooltip>
      )}
    </div>
  )
}

/** Inkomsten en winst per maand: twee reeksen naast elkaar, één as (euro). */
export function MonthBars({
  months,
  selected,
  onSelect,
  height = 190,
}: {
  months: MonthTotal[]
  selected: string
  onSelect: (m: string) => void
  height?: number
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const all = months.flatMap((m) => [m.amountCents, m.profitCents])
  const ticks = niceTicks(Math.min(0, ...all), Math.max(0, ...all))
  const yMin = ticks[0]
  const yMax = ticks[ticks.length - 1]
  const iw = Math.max(10, width - PAD.left - PAD.right)
  const ih = height - PAD.top - PAD.bottom
  const band = iw / months.length
  const bar = Math.max(3, Math.min(12, (band - 6) / 2))
  const y = (v: number) => PAD.top + ih - ((v - yMin) / (yMax - yMin || 1)) * ih
  const y0 = y(0)
  const LETTERS = ['j', 'f', 'm', 'a', 'm', 'j', 'j', 'a', 's', 'o', 'n', 'd']

  /** Staaf met 4px afgeronde data-kant, recht aan de basislijn. */
  const barPath = (bx: number, v: number) => {
    if (v === 0) return ''
    const top = y(v)
    const h = Math.abs(top - y0)
    const r = Math.min(4, h, bar / 2)
    if (v > 0) return `M${bx},${y0}V${top + r}Q${bx},${top} ${bx + r},${top}H${bx + bar - r}Q${bx + bar},${top} ${bx + bar},${top + r}V${y0}Z`
    return `M${bx},${y0}V${top - r}Q${bx},${top} ${bx + r},${top}H${bx + bar - r}Q${bx + bar},${top} ${bx + bar},${top - r}V${y0}Z`
  }
  const sel = months.findIndex((m) => m.month === selected)

  return (
    <div ref={ref} className="relative select-none" style={{ height }}>
      <svg width={width} height={height} role="group" aria-label="Inkomsten en winst per maand">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? 'var(--chart-axis)' : 'var(--chart-grid)'} strokeWidth={1} />
            <text x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--chart-muted)" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {compactEuro(t)}
            </text>
          </g>
        ))}
        {sel >= 0 && band > 4 && <rect x={PAD.left + sel * band + 1} y={PAD.top} width={band - 2} height={ih} rx={4} fill="var(--series-1)" opacity={0.08} />}
        {months.map((m, i) => {
          const cx = PAD.left + i * band + band / 2
          const mi = Number(m.month.slice(5, 7)) - 1
          return (
            <g key={m.month}>
              <path d={barPath(cx - bar - 1, m.amountCents)} fill="var(--series-1)" />
              <path d={barPath(cx + 1, m.profitCents)} fill="var(--series-2)" />
              <text x={cx} y={height - 6} textAnchor="middle" fontSize={11} fill={i === sel ? 'var(--chart-ink)' : 'var(--chart-muted)'} fontWeight={i === sel ? 700 : 400}>
                {LETTERS[mi]}
              </text>
              {/* Groot raakvlak per maand */}
              <rect
                x={PAD.left + i * band}
                y={0}
                width={band}
                height={height}
                fill="transparent"
                role="button"
                tabIndex={0}
                aria-label={`${m.month}: inkomsten ${formatEuro(m.amountCents)}, winst ${formatEuro(m.profitCents)}`}
                aria-pressed={i === sel}
                onClick={() => onSelect(m.month)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(m.month)}
                style={{ cursor: 'pointer', outline: 'none' }}
              />
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/** Eén geheel opgesplitst in delen (samenstelling van het vermogen). */
export function SegmentedBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0)
  if (total <= 0) return <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800" />
  const visible = parts.filter((p) => p.value > 0)
  return (
    <div
      className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full"
      role="img"
      aria-label={visible.map((p) => `${p.label} ${Math.round((p.value / total) * 100)}%`).join(', ')}
    >
      {visible.map((p) => (
        <div key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} className="h-full first:rounded-l-full last:rounded-r-full" />
      ))}
    </div>
  )
}

export function TableToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} aria-expanded={open} className="min-h-11 text-sm font-semibold text-brand-800 underline dark:text-brand-100">
      {open ? 'Verberg tabel' : 'Toon als tabel'}
    </button>
  )
}
