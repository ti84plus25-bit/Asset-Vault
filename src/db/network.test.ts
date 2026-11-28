import { afterEach, describe, expect, it } from 'vitest'
import { createDb, type VaultDB } from './db'
import { addDays, allTags, deleteNetworkEntry, dueFollowUps, hasTag, matchesSearch, normalizeTags, ntables, saveConnection, saveKnowledge, toggleLink } from './network'
import { createItem, deleteItem, emptyItem } from './repo'
import type { Connection } from './types'

const opened: VaultDB[] = []
function fresh() {
  const d = createDb(`net-${crypto.randomUUID()}`)
  opened.push(d)
  return d
}
afterEach(async () => {
  for (const d of opened.splice(0)) await d.delete()
})

const conn = (p: Partial<Connection> = {}) => ({ name: 'Jan', offers: '', contact: '', followUpDate: null, tags: [], score: null, notes: '', ...p })

describe('netwerk en kennis', () => {
  it('tags worden opgeschoond en uniek (hoofdletterongevoelig)', () => {
    expect(normalizeTags([' #Lego ', 'lego', 'Rommel  markt', ''])).toEqual(['Lego', 'Rommel markt'])
    expect(allTags([{ tags: ['b', 'A'] }, { tags: ['a', 'C'] }])).toEqual(['A', 'b', 'C'])
    expect(hasTag({ tags: ['Lego'] }, 'lego')).toBe(true)
    expect(hasTag({ tags: [] }, null)).toBe(true)
  })

  it('score 1-5, opvolgingen, zoeken', async () => {
    const d = fresh()
    const a = await saveConnection(conn({ name: 'Anna', score: 9, followUpDate: '2026-11-01', tags: ['lego'] }), null, d)
    await saveConnection(conn({ name: 'Bert', followUpDate: '2026-12-01' }), null, d)
    await saveConnection(conn({ name: 'Cas', followUpDate: '2026-11-28' }), null, d)
    const all = await ntables(d).connections.toArray()
    expect(all.find((c) => c.id === a)!.score).toBe(5)
    expect(dueFollowUps(all, '2026-11-28').map((c) => c.name)).toEqual(['Anna', 'Cas'])
    expect(matchesSearch('LEGO', 'Anna', ['lego'])).toBe(true)
    expect(addDays('2026-11-28', 7)).toBe('2026-12-05')
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04')
  })

  it('koppelen, ontkoppelen, en opruimen bij verwijderen', async () => {
    const d = fresh()
    const item = await createItem({ ...emptyItem(), name: 'Lego doos' }, [], d)
    const c = await saveConnection(conn(), null, d)
    const k = await saveKnowledge({ kind: 'inkoopplek', title: 'Rommelmarkt Gent', body: '', tags: [], score: 4 }, null, d)
    expect(await toggleLink('connection', c, 'item', item, d)).toBe(true)
    expect(await toggleLink('knowledge', k, 'item', item, d)).toBe(true)
    expect(await toggleLink('connection', c, 'source', 'src1', d)).toBe(true)
    expect(await ntables(d).links.count()).toBe(3)
    expect(await toggleLink('connection', c, 'source', 'src1', d)).toBe(false)
    await deleteNetworkEntry('knowledge', k, d)
    expect(await ntables(d).links.count()).toBe(1)
    await deleteItem(item, d)
    expect(await ntables(d).links.count()).toBe(0)
    expect(await ntables(d).connections.count()).toBe(1)
  })
})
