import { db as defaultDb, newId, type VaultDB } from './db'
import type { Connection, Knowledge, Link, LinkFrom, LinkTo } from './types'

export const ntables = (d: VaultDB = defaultDb) => ({
  connections: d.table<Connection, string>('connections'),
  knowledge: d.table<Knowledge, string>('knowledge'),
  links: d.table<Link, string>('links'),
})

const now = () => new Date().toISOString()

export function normalizeTags(tags: string[]): string[] {
  const seen = new Map<string, string>()
  for (const t of tags) {
    const clean = t.trim().replace(/^#/, '').replace(/\s+/g, ' ')
    if (clean && !seen.has(clean.toLowerCase())) seen.set(clean.toLowerCase(), clean)
  }
  return [...seen.values()]
}

function cleanScore(s: number | null): number | null {
  return s == null ? null : Math.min(5, Math.max(1, Math.round(s)))
}

export type ConnectionInput = Omit<Connection, 'id' | 'createdAt' | 'updatedAt'>

export async function saveConnection(input: ConnectionInput, id: string | null, d: VaultDB = defaultDb): Promise<string> {
  const t = ntables(d)
  const ts = now()
  const clean = { ...input, name: input.name.trim(), tags: normalizeTags(input.tags), score: cleanScore(input.score) }
  if (id) {
    await t.connections.update(id, { ...clean, updatedAt: ts })
    return id
  }
  const cid = newId()
  await t.connections.add({ ...clean, id: cid, createdAt: ts, updatedAt: ts })
  return cid
}

export async function setFollowUp(id: string, date: string | null, d: VaultDB = defaultDb): Promise<void> {
  await ntables(d).connections.update(id, { followUpDate: date, updatedAt: now() })
}

export type KnowledgeInput = Omit<Knowledge, 'id' | 'createdAt' | 'updatedAt'>

export async function saveKnowledge(input: KnowledgeInput, id: string | null, d: VaultDB = defaultDb): Promise<string> {
  const t = ntables(d)
  const ts = now()
  const clean = { ...input, title: input.title.trim(), tags: normalizeTags(input.tags), score: cleanScore(input.score) }
  if (id) {
    await t.knowledge.update(id, { ...clean, updatedAt: ts })
    return id
  }
  const kid = newId()
  await t.knowledge.add({ ...clean, id: kid, createdAt: ts, updatedAt: ts })
  return kid
}

/** Verwijdert een connectie of kennisitem samen met zijn koppelingen. */
export async function deleteNetworkEntry(type: LinkFrom, id: string, d: VaultDB = defaultDb): Promise<void> {
  const t = ntables(d)
  await d.transaction('rw', [t.connections, t.knowledge, t.links], async () => {
    await t.links.where('fromId').equals(id).delete()
    if (type === 'connection') await t.connections.delete(id)
    else await t.knowledge.delete(id)
  })
}

export async function toggleLink(fromType: LinkFrom, fromId: string, toType: LinkTo, toId: string, d: VaultDB = defaultDb): Promise<boolean> {
  const t = ntables(d)
  const existing = (await t.links.where('fromId').equals(fromId).toArray()).find((l) => l.toType === toType && l.toId === toId)
  if (existing) {
    await t.links.delete(existing.id)
    return false
  }
  await t.links.add({ id: newId(), fromType, fromId, toType, toId, createdAt: now() })
  return true
}

/** Koppelingen naar een item of bron opruimen wanneer dat verwijderd wordt. */
export async function removeLinksTo(toId: string, d: VaultDB = defaultDb): Promise<void> {
  await ntables(d).links.where('toId').equals(toId).delete()
}

/** Opvolgingen die vandaag of eerder gepland staan. */
export function dueFollowUps(connections: Connection[], today: string): Connection[] {
  return connections.filter((c) => c.followUpDate != null && c.followUpDate <= today).sort((a, b) => a.followUpDate!.localeCompare(b.followUpDate!))
}

export function allTags(entries: { tags: string[] }[]): string[] {
  const m = new Map<string, string>()
  for (const e of entries) for (const t of e.tags) if (!m.has(t.toLowerCase())) m.set(t.toLowerCase(), t)
  return [...m.values()].sort((a, b) => a.localeCompare(b, 'nl'))
}

export function matchesSearch(needle: string, ...fields: (string | string[])[]): boolean {
  const n = needle.trim().toLowerCase()
  if (!n) return true
  return fields.some((f) => (Array.isArray(f) ? f.join(' ') : f).toLowerCase().includes(n))
}

export function hasTag(entry: { tags: string[] }, tag: string | null): boolean {
  return !tag || entry.tags.some((t) => t.toLowerCase() === tag.toLowerCase())
}

/** Datum + n dagen (jjjj-mm-dd). */
export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
