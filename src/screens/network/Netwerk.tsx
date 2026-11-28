import { useEffect, useMemo, useState } from 'react'
import { addDays, allTags, deleteNetworkEntry, dueFollowUps, hasTag, matchesSearch, ntables, saveConnection, setFollowUp, type ConnectionInput } from '../../db/network'
import { useConnections, useKnowledge } from '../../data'
import { formatDate, todayIso } from '../../lib/dates'
import { goBack, navigate } from '../../router'
import { Banner, Button, Card, Empty, Field, Page, cx } from '../../ui/kit'
import { DateField, TextAreaField } from '../../ui/fields'
import { LinkedTargets, ScoreInput, ScoreView, TagChips, TagsInput } from '../../ui/network'

export function TagFilter({ tags, value, onChange }: { tags: string[]; value: string | null; onChange: (t: string | null) => void }) {
  if (!tags.length) return null
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      <button type="button" aria-pressed={value === null} onClick={() => onChange(null)} className={chip(value === null)}>
        Alle
      </button>
      {tags.map((t) => (
        <button key={t} type="button" aria-pressed={value === t} onClick={() => onChange(value === t ? null : t)} className={chip(value === t)}>
          #{t}
        </button>
      ))}
    </div>
  )
}
const chip = (on: boolean) =>
  cx(
    'min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold ring-1',
    on ? 'bg-brand-800 text-white ring-brand-800' : 'bg-white text-slate-700 ring-slate-300 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700',
  )

export function NetwerkList() {
  const conns = useConnections()
  const [q, setQ] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const today = todayIso()
  const tags = useMemo(() => allTags(conns ?? []), [conns])
  if (!conns) return null
  const due = new Set(dueFollowUps(conns, today).map((c) => c.id))
  const shown = conns
    .filter((c) => hasTag(c, tag) && matchesSearch(q, c.name, c.offers, c.contact, c.notes, c.tags))
    .sort((a, b) => Number(due.has(b.id)) - Number(due.has(a.id)) || (a.followUpDate ?? '9999').localeCompare(b.followUpDate ?? '9999') || a.name.localeCompare(b.name, 'nl'))

  return (
    <Page title="Netwerk" back="/meer">
      <p className="text-[15px] text-slate-600 dark:text-slate-400">Mensen die iets aanbieden of kunnen. Telt niet mee in je vermogen.</p>
      {due.size > 0 && <Banner level="info">{due.size === 1 ? '1 opvolging staat' : `${due.size} opvolgingen staan`} vandaag of eerder gepland.</Banner>}
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => navigate('/netwerk/nieuw')}>Connectie</Button>
        <Button variant="secondary" onClick={() => navigate('/kennis')}>
          Naar kennis
        </Button>
      </div>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Zoeken op naam, aanbod, tag…" aria-label="Zoeken" className="block min-h-12 w-full rounded-xl bg-white px-4 ring-1 ring-slate-300 dark:bg-slate-900 dark:ring-slate-700" />
      <TagFilter tags={tags} value={tag} onChange={setTag} />
      {shown.length === 0 ? (
        <Empty icon="people" title={conns.length ? 'Niets gevonden' : 'Nog geen connecties'} text={conns.length ? '' : 'Bv. iemand die partijen opkoopt, een hersteller, een vaste koper.'} />
      ) : (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 dark:divide-slate-800 dark:bg-slate-900 dark:ring-slate-800">
          {shown.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => navigate(`/netwerk/${c.id}`)} className="block w-full px-3 py-3 text-left">
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold">{c.name}</span>
                  <ScoreView value={c.score} />
                </span>
                {c.offers && <span className="block truncate text-sm text-slate-600 dark:text-slate-400">{c.offers}</span>}
                <span className="mt-1 flex flex-wrap items-center gap-2">
                  {c.followUpDate && (
                    <span className={cx('rounded-full px-2 py-0.5 text-xs font-semibold', due.has(c.id) ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400')}>
                      opvolgen {formatDate(c.followUpDate)}
                    </span>
                  )}
                  <TagChips tags={c.tags} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}

export function ConnectionDetail({ id }: { id: string }) {
  const conns = useConnections()
  if (!conns) return null
  const c = conns.find((x) => x.id === id)
  if (!c)
    return (
      <Page title="Connectie" back="/netwerk">
        <Empty icon="people" title="Niet gevonden" text="" />
      </Page>
    )
  const today = todayIso()
  const overdue = c.followUpDate != null && c.followUpDate <= today
  return (
    <Page title={c.name} back="/netwerk">
      <Card>
        <ScoreView value={c.score} />
        {c.offers && (
          <>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Biedt aan</p>
            <p className="text-[15px] whitespace-pre-wrap">{c.offers}</p>
          </>
        )}
        {c.contact && (
          <>
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Contact</p>
            <p className="text-[15px] break-words whitespace-pre-wrap">{c.contact}</p>
          </>
        )}
        {c.notes && (
          <>
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Notities</p>
            <p className="text-[15px] whitespace-pre-wrap">{c.notes}</p>
          </>
        )}
        <div className="mt-3">
          <TagChips tags={c.tags} />
        </div>
      </Card>

      <Card>
        <p className="font-semibold">Opvolgen</p>
        <p className={cx('text-[15px]', overdue ? 'text-amber-700 dark:text-amber-400' : 'text-slate-600 dark:text-slate-400')}>
          {c.followUpDate ? `${overdue ? 'Gepland op ' : 'Op '}${formatDate(c.followUpDate)}` : 'Geen opvolging gepland.'}
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {[
            ['+1 week', 7],
            ['+2 weken', 14],
            ['+1 maand', 30],
          ].map(([l, n]) => (
            <Button key={l} variant="secondary" onClick={() => void setFollowUp(c.id, addDays(today, n as number))}>
              {l}
            </Button>
          ))}
        </div>
        {c.followUpDate && (
          <div className="mt-2">
            <Button variant="ghost" onClick={() => void setFollowUp(c.id, null)}>
              Opgevolgd (wissen)
            </Button>
          </div>
        )}
      </Card>

      <LinkedTargets fromType="connection" fromId={c.id} />

      <Button variant="secondary" onClick={() => navigate(`/netwerk/${c.id}/bewerk`)}>
        Bewerken
      </Button>
    </Page>
  )
}

export function ConnectionForm({ id }: { id: string | null }) {
  const conns = useConnections()
  const know = useKnowledge()
  const [f, setF] = useState<ConnectionInput | null>(id ? null : { name: '', offers: '', contact: '', followUpDate: null, tags: [], score: null, notes: '' })
  useEffect(() => {
    if (!id || f) return
    void ntables().connections.get(id).then((c) => {
      if (c) {
        const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = c
        setF(rest)
      }
    })
  }, [id, f])
  if (!f || !conns || !know) return null
  const set = <K extends keyof ConnectionInput>(k: K, v: ConnectionInput[K]) => setF({ ...f, [k]: v })
  return (
    <Page title={id ? 'Connectie bewerken' : 'Nieuwe connectie'} back={id ? `/netwerk/${id}` : '/netwerk'}>
      {!id && (
        <button type="button" className="text-sm font-semibold text-brand-800 underline dark:text-brand-100" onClick={() => navigate('/kennis/nieuw', { replace: true })}>
          Liever een kennisitem (leverancier, inkoopplek, skill, idee)?
        </button>
      )}
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!f.name.trim()) return
          const cid = await saveConnection(f, id)
          if (id) goBack(`/netwerk/${cid}`)
          else navigate(`/netwerk/${cid}`, { replace: true })
        }}
      >
        <Field label="Naam" value={f.name} onChange={(e) => set('name', e.target.value)} autoComplete="off" />
        <TextAreaField label="Wat biedt deze persoon aan?" value={f.offers} onChange={(e) => set('offers', e.target.value)} rows={2} />
        <TextAreaField label="Contact" value={f.contact} onChange={(e) => set('contact', e.target.value)} rows={2} placeholder="Telefoon, e-mail, waar je elkaar kent…" />
        <DateField label="Opvolgen op (optioneel)" value={f.followUpDate ?? ''} onValue={(v) => set('followUpDate', v || null)} />
        <TagsInput value={f.tags} onChange={(t) => set('tags', t)} suggestions={allTags([...conns, ...know])} />
        <ScoreInput value={f.score} onChange={(s) => set('score', s)} />
        <TextAreaField label="Notities" value={f.notes} onChange={(e) => set('notes', e.target.value)} />
        <Button type="submit" disabled={!f.name.trim()}>
          Bewaren
        </Button>
      </form>
      {id && (
        <Button
          variant="ghost"
          className="!text-red-700 dark:!text-red-400"
          onClick={async () => {
            if (!window.confirm(`"${f.name}" verwijderen?`)) return
            await deleteNetworkEntry('connection', id)
            navigate('/netwerk', { replace: true })
          }}
        >
          Verwijderen
        </Button>
      )}
    </Page>
  )
}
