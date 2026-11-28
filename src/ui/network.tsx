import { useState } from 'react'
import { toggleLink } from '../db/network'
import { KNOWLEDGE_KIND_LABEL, type LinkFrom, type LinkTo } from '../db/types'
import { useConnections, useItems, useKnowledge, useLinks, useSources } from '../data'
import { navigate } from '../router'
import { Button, Sheet, cx } from './kit'
import { Icon } from './icons'

/** Tags toevoegen met Enter of komma; suggesties uit bestaande tags. */
export function TagsInput({ label = 'Tags', value, onChange, suggestions }: { label?: string; value: string[]; onChange: (t: string[]) => void; suggestions: string[] }) {
  const [text, setText] = useState('')
  const add = (t: string) => {
    const clean = t.trim().replace(/^#/, '')
    if (clean && !value.some((v) => v.toLowerCase() === clean.toLowerCase())) onChange([...value, clean])
    setText('')
  }
  const open = suggestions.filter((s) => !value.some((v) => v.toLowerCase() === s.toLowerCase()) && (!text || s.toLowerCase().includes(text.toLowerCase()))).slice(0, 8)
  return (
    <div>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</span>
        <div className="flex min-h-13 flex-wrap items-center gap-1.5 rounded-xl bg-white px-3 py-2 ring-1 ring-slate-300 focus-within:ring-2 focus-within:ring-brand-700 dark:bg-slate-900 dark:ring-slate-700">
          {value.map((t) => (
            <span key={t} className="flex items-center gap-1 rounded-full bg-brand-50 py-1 pr-1 pl-3 text-sm font-medium text-brand-900 dark:bg-brand-900 dark:text-brand-50">
              {t}
              <button type="button" aria-label={`Tag ${t} verwijderen`} onClick={() => onChange(value.filter((v) => v !== t))} className="grid h-6 w-6 place-items-center rounded-full">
                ✕
              </button>
            </span>
          ))}
          <input
            value={text}
            onChange={(e) => {
              const v = e.target.value
              if (v.endsWith(',')) add(v.slice(0, -1))
              else setText(v)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                add(text)
              } else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1))
            }}
            onBlur={() => text && add(text)}
            enterKeyHint="enter"
            className="min-w-24 flex-1 bg-transparent py-1 text-base outline-none"
            placeholder={value.length ? '' : 'Typ en druk op Enter'}
          />
        </div>
      </label>
      {open.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {open.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="min-h-9 rounded-full px-3 text-sm ring-1 ring-slate-300 dark:ring-slate-700">
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function TagChips({ tags }: { tags: string[] }) {
  if (!tags.length) return null
  return (
    <span className="flex flex-wrap gap-1">
      {tags.map((t) => (
        <span key={t} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          #{t}
        </span>
      ))}
    </span>
  )
}

/** Score 1-5; nogmaals op dezelfde ster tikken wist de score. */
export function ScoreInput({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Score (optioneel)</span>
      <div className="flex gap-1" role="radiogroup" aria-label="Score">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} van 5`}
            onClick={() => onChange(value === n ? null : n)}
            className={cx('grid h-12 w-12 place-items-center rounded-xl text-2xl', value != null && n <= value ? 'text-amber-500' : 'text-slate-300 dark:text-slate-600')}
          >
            ★
          </button>
        ))}
      </div>
    </div>
  )
}

export function ScoreView({ value }: { value: number | null }) {
  if (value == null) return null
  return (
    <span className="text-sm text-amber-500" aria-label={`score ${value} van 5`}>
      {'★'.repeat(value)}
      <span className="text-slate-300 dark:text-slate-600">{'★'.repeat(5 - value)}</span>
    </span>
  )
}

/** Koppelingen van een connectie/kennisitem naar items en inkomstenbronnen. */
export function LinkedTargets({ fromType, fromId }: { fromType: LinkFrom; fromId: string }) {
  const links = useLinks()
  const items = useItems()
  const sources = useSources()
  const [sheet, setSheet] = useState(false)
  if (!links || !items || !sources) return null
  const mine = links.filter((l) => l.fromId === fromId)
  const itemName = new Map(items.map((i) => [i.id, i.name]))
  const sourceName = new Map(sources.map((s) => [s.id, s.name]))
  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">Gekoppeld aan</h2>
      {mine.length === 0 ? (
        <p className="mb-3 text-[15px] text-slate-500 dark:text-slate-400">Nog niets gekoppeld.</p>
      ) : (
        <ul className="mb-3 space-y-2">
          {mine.map((l) => {
            const name = l.toType === 'item' ? itemName.get(l.toId) : sourceName.get(l.toId)
            return (
              <li key={l.id}>
                <button
                  type="button"
                  onClick={() => navigate(l.toType === 'item' ? `/voorraad/${l.toId}` : `/inkomsten/bron/${l.toId}`)}
                  className="flex min-h-12 w-full items-center gap-3 rounded-xl bg-white px-3 text-left ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
                >
                  <Icon name={l.toType === 'item' ? 'box' : 'cash'} className="shrink-0 text-slate-400" />
                  <span className="min-w-0 flex-1 truncate">{name ?? '(verwijderd)'}</span>
                  <span className="text-xs text-slate-500">{l.toType === 'item' ? 'item' : 'inkomstenbron'}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <Button variant="secondary" onClick={() => setSheet(true)}>
        Koppelen aan item of inkomstenbron
      </Button>
      {sheet && <LinkSheet fromType={fromType} fromId={fromId} onClose={() => setSheet(false)} />}
    </section>
  )
}

function LinkSheet({ fromType, fromId, onClose }: { fromType: LinkFrom; fromId: string; onClose: () => void }) {
  const links = useLinks()
  const items = useItems()
  const sources = useSources()
  const [tab, setTab] = useState<LinkTo>('item')
  const [q, setQ] = useState('')
  if (!links || !items || !sources) return null
  const linked = new Set(links.filter((l) => l.fromId === fromId).map((l) => `${l.toType}:${l.toId}`))
  const needle = q.trim().toLowerCase()
  const options =
    tab === 'item'
      ? items.filter((i) => !needle || i.name.toLowerCase().includes(needle)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((i) => ({ id: i.id, label: i.name }))
      : sources.filter((s) => !needle || s.name.toLowerCase().includes(needle)).map((s) => ({ id: s.id, label: s.name }))
  return (
    <Sheet title="Koppelen" onClose={onClose}>
      <div className="flex gap-1 rounded-xl bg-slate-200 p-1 dark:bg-slate-800" role="tablist">
        {(['item', 'source'] as LinkTo[]).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cx('min-h-11 flex-1 rounded-lg font-semibold', tab === t ? 'bg-white shadow-sm dark:bg-slate-950' : 'text-slate-600 dark:text-slate-400')}
          >
            {t === 'item' ? 'Items' : 'Inkomstenbronnen'}
          </button>
        ))}
      </div>
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Zoeken"
        aria-label="Zoeken"
        className="block min-h-12 w-full rounded-xl bg-white px-4 ring-1 ring-slate-300 dark:bg-slate-900 dark:ring-slate-700"
      />
      <ul className="max-h-[50vh] space-y-1 overflow-y-auto">
        {options.length === 0 && <li className="p-2 text-slate-500">Niets gevonden.</li>}
        {options.map((o) => {
          const on = linked.has(`${tab}:${o.id}`)
          return (
            <li key={o.id}>
              <label className="flex min-h-12 items-center gap-3 rounded-xl px-2">
                <input type="checkbox" className="h-6 w-6 shrink-0 accent-emerald-800" checked={on} onChange={() => void toggleLink(fromType, fromId, tab, o.id)} />
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
              </label>
            </li>
          )
        })}
      </ul>
      <Button onClick={onClose}>Klaar</Button>
    </Sheet>
  )
}

/** Omgekeerd: welke connecties en kennis horen bij dit item of deze bron. */
export function LinkedFrom({ toId }: { toId: string }) {
  const links = useLinks()
  const conns = useConnections()
  const know = useKnowledge()
  if (!links || !conns || !know) return null
  const mine = links.filter((l) => l.toId === toId)
  if (mine.length === 0) return null
  const c = new Map(conns.map((x) => [x.id, x]))
  const k = new Map(know.map((x) => [x.id, x]))
  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">Netwerk en kennis</h2>
      <ul className="space-y-2">
        {mine.map((l) => {
          const label = l.fromType === 'connection' ? c.get(l.fromId)?.name : k.get(l.fromId)?.title
          const sub = l.fromType === 'connection' ? 'connectie' : (k.get(l.fromId) ? KNOWLEDGE_KIND_LABEL[k.get(l.fromId)!.kind].toLowerCase() : '')
          return (
            <li key={l.id}>
              <button
                type="button"
                onClick={() => navigate(l.fromType === 'connection' ? `/netwerk/${l.fromId}` : `/kennis/${l.fromId}`)}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl bg-white px-3 text-left ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
              >
                <Icon name={l.fromType === 'connection' ? 'people' : 'bulb'} className="shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1 truncate">{label ?? '(verwijderd)'}</span>
                <span className="text-xs text-slate-500">{sub}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
