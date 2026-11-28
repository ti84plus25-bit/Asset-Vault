import { useEffect, useMemo, useState } from 'react'
import { allTags, deleteNetworkEntry, hasTag, matchesSearch, ntables, saveKnowledge, type KnowledgeInput } from '../../db/network'
import { KNOWLEDGE_KIND_LABEL, type KnowledgeKind } from '../../db/types'
import { useConnections, useKnowledge } from '../../data'
import { goBack, navigate } from '../../router'
import { Button, Card, Empty, Field, Page, cx } from '../../ui/kit'
import { TextAreaField } from '../../ui/fields'
import { LinkedTargets, ScoreInput, ScoreView, TagChips, TagsInput } from '../../ui/network'
import { TagFilter } from './Netwerk'

const KINDS = Object.keys(KNOWLEDGE_KIND_LABEL) as KnowledgeKind[]

export function KennisList() {
  const know = useKnowledge()
  const [kind, setKind] = useState<KnowledgeKind | null>(null)
  const [q, setQ] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const tags = useMemo(() => allTags(know ?? []), [know])
  if (!know) return null
  const shown = know
    .filter((k) => (!kind || k.kind === kind) && hasTag(k, tag) && matchesSearch(q, k.title, k.body, k.tags))
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || a.title.localeCompare(b.title, 'nl'))
  return (
    <Page title="Kennis" back="/meer">
      <p className="text-[15px] text-slate-600 dark:text-slate-400">Leveranciers, inkoopplekken, skills en ideeën. Telt niet mee in je vermogen.</p>
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => navigate(`/kennis/nieuw${kind ? `?soort=${kind}` : ''}`)}>Kennisitem</Button>
        <Button variant="secondary" onClick={() => navigate('/netwerk')}>
          Naar netwerk
        </Button>
      </div>
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-200 p-1 dark:bg-slate-800" role="tablist" aria-label="Soort">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            onClick={() => setKind(kind === k ? null : k)}
            className={cx('min-h-11 rounded-lg px-1 text-[13px] font-semibold', kind === k ? 'bg-white shadow-sm dark:bg-slate-950' : 'text-slate-600 dark:text-slate-400')}
          >
            {KNOWLEDGE_KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Zoeken" aria-label="Zoeken" className="block min-h-12 w-full rounded-xl bg-white px-4 ring-1 ring-slate-300 dark:bg-slate-900 dark:ring-slate-700" />
      <TagFilter tags={tags} value={tag} onChange={setTag} />
      {shown.length === 0 ? (
        <Empty icon="bulb" title={know.length ? 'Niets gevonden' : 'Nog geen kennis'} text={know.length ? '' : 'Bv. een goede groothandel, een rommelmarkt, een idee om uit te proberen.'} />
      ) : (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 dark:divide-slate-800 dark:bg-slate-900 dark:ring-slate-800">
          {shown.map((k) => (
            <li key={k.id}>
              <button type="button" onClick={() => navigate(`/kennis/${k.id}`)} className="block w-full px-3 py-3 text-left">
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold">{k.title}</span>
                  <ScoreView value={k.score} />
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800 dark:bg-violet-950 dark:text-violet-200">{KNOWLEDGE_KIND_LABEL[k.kind]}</span>
                  <TagChips tags={k.tags} />
                </span>
                {k.body && <span className="mt-1 block truncate text-sm text-slate-500 dark:text-slate-400">{k.body}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}

export function KnowledgeDetail({ id }: { id: string }) {
  const know = useKnowledge()
  if (!know) return null
  const k = know.find((x) => x.id === id)
  if (!k)
    return (
      <Page title="Kennis" back="/kennis">
        <Empty icon="bulb" title="Niet gevonden" text="" />
      </Page>
    )
  return (
    <Page title={k.title} back="/kennis">
      <Card>
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800 dark:bg-violet-950 dark:text-violet-200">{KNOWLEDGE_KIND_LABEL[k.kind]}</span>
          <ScoreView value={k.score} />
        </div>
        {k.body && <p className="mt-3 text-[15px] break-words whitespace-pre-wrap">{k.body}</p>}
        <div className="mt-3">
          <TagChips tags={k.tags} />
        </div>
      </Card>
      <LinkedTargets fromType="knowledge" fromId={k.id} />
      <Button variant="secondary" onClick={() => navigate(`/kennis/${k.id}/bewerk`)}>
        Bewerken
      </Button>
    </Page>
  )
}

export function KnowledgeForm({ id, kind: presetKind }: { id: string | null; kind: KnowledgeKind | null }) {
  const know = useKnowledge()
  const conns = useConnections()
  const [f, setF] = useState<KnowledgeInput | null>(id ? null : { kind: presetKind ?? 'leverancier', title: '', body: '', tags: [], score: null })
  useEffect(() => {
    if (!id || f) return
    void ntables().knowledge.get(id).then((k) => {
      if (k) {
        const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = k
        setF(rest)
      }
    })
  }, [id, f])
  if (!f || !know || !conns) return null
  const set = <K extends keyof KnowledgeInput>(k: K, v: KnowledgeInput[K]) => setF({ ...f, [k]: v })
  return (
    <Page title={id ? 'Kennis bewerken' : 'Nieuw kennisitem'} back={id ? `/kennis/${id}` : '/kennis'}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!f.title.trim()) return
          const kid = await saveKnowledge(f, id)
          if (id) goBack(`/kennis/${kid}`)
          else navigate(`/kennis/${kid}`, { replace: true })
        }}
      >
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Soort">
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={f.kind === k}
              onClick={() => set('kind', k)}
              className={cx('min-h-12 rounded-xl font-semibold ring-1', f.kind === k ? 'bg-brand-800 text-white ring-brand-800' : 'bg-white ring-slate-300 dark:bg-slate-900 dark:ring-slate-700')}
            >
              {KNOWLEDGE_KIND_LABEL[k]}
            </button>
          ))}
        </div>
        <Field label="Titel" value={f.title} onChange={(e) => set('title', e.target.value)} autoComplete="off" />
        <TextAreaField label="Details" value={f.body} onChange={(e) => set('body', e.target.value)} rows={5} placeholder="Adres, openingsuren, prijzen, wat werkt…" />
        <TagsInput value={f.tags} onChange={(t) => set('tags', t)} suggestions={allTags([...know, ...conns])} />
        <ScoreInput value={f.score} onChange={(s) => set('score', s)} />
        <Button type="submit" disabled={!f.title.trim()}>
          Bewaren
        </Button>
      </form>
      {id && (
        <Button
          variant="ghost"
          className="!text-red-700 dark:!text-red-400"
          onClick={async () => {
            if (!window.confirm(`"${f.title}" verwijderen?`)) return
            await deleteNetworkEntry('knowledge', id)
            navigate('/kennis', { replace: true })
          }}
        >
          Verwijderen
        </Button>
      )}
    </Page>
  )
}
