import { db as defaultDb, newId, type VaultDB } from './db'
import type { Account, BalanceEntry, BankTransaction, ImportProfile, Income, IncomeSource, TxCategory } from './types'
import { dedupeKeys, normalizeIban, sha256Hex, textMatches, type ParsedTx } from '../lib/bankcsv'
import { detectInternal } from '../lib/income'
import { todayIso } from '../lib/dates'

export const ftables = (d: VaultDB = defaultDb) => ({
  accounts: d.table<Account, string>('accounts'),
  balanceHistory: d.table<BalanceEntry, string>('balanceHistory'),
  bankTransactions: d.table<BankTransaction, string>('bankTransactions'),
  importProfiles: d.table<ImportProfile, string>('importProfiles'),
  incomeSources: d.table<IncomeSource, string>('incomeSources'),
  incomes: d.table<Income, string>('incomes'),
})

const now = () => new Date().toISOString()

// ---- Rekeningen ----

export type AccountInput = Pick<Account, 'name' | 'kind' | 'iban' | 'balanceCents' | 'balanceDate'>

export async function saveAccount(input: AccountInput, id: string | null, d: VaultDB = defaultDb): Promise<string> {
  const t = ftables(d)
  const ts = now()
  const iban = normalizeIban(input.iban)
  if (id) {
    const cur = await t.accounts.get(id)
    await d.transaction('rw', [t.accounts, t.balanceHistory], async () => {
      await t.accounts.update(id, { name: input.name.trim(), kind: input.kind, iban, updatedAt: ts })
      if (cur && (cur.balanceCents !== input.balanceCents || cur.balanceDate !== input.balanceDate)) {
        await setBalanceInTx(d, id, input.balanceCents, input.balanceDate, 'manueel')
      }
    })
    return id
  }
  const aid = newId()
  const order = await t.accounts.count()
  await d.transaction('rw', [t.accounts, t.balanceHistory], async () => {
    await t.accounts.add({ id: aid, name: input.name.trim(), kind: input.kind, iban, balanceCents: input.balanceCents, balanceDate: input.balanceDate, archived: false, order, createdAt: ts, updatedAt: ts })
    await t.balanceHistory.add({ id: newId(), accountId: aid, date: input.balanceDate, balanceCents: input.balanceCents, source: 'manueel', createdAt: ts })
  })
  return aid
}

async function setBalanceInTx(d: VaultDB, accountId: string, cents: number, date: string, source: BalanceEntry['source']) {
  const t = ftables(d)
  const acc = await t.accounts.get(accountId)
  if (!acc) throw new Error('Rekening niet gevonden')
  // Enkel het "huidige" saldo overschrijven als de nieuwe datum niet ouder is.
  if (date >= acc.balanceDate) await t.accounts.update(accountId, { balanceCents: cents, balanceDate: date, updatedAt: now() })
  // Eén historiekpunt per rekening per dag (het laatste wint).
  const sameDay = await t.balanceHistory.where('accountId').equals(accountId).filter((h) => h.date === date).toArray()
  await t.balanceHistory.bulkDelete(sameDay.map((h) => h.id))
  await t.balanceHistory.add({ id: newId(), accountId, date, balanceCents: cents, source, createdAt: now() })
}

/** Snel saldo aanpassen (standaard vandaag). */
export async function setBalance(accountId: string, cents: number, date: string = todayIso(), d: VaultDB = defaultDb): Promise<void> {
  const t = ftables(d)
  await d.transaction('rw', [t.accounts, t.balanceHistory], () => setBalanceInTx(d, accountId, cents, date, 'manueel'))
}

export async function setAccountArchived(id: string, archived: boolean, d: VaultDB = defaultDb): Promise<void> {
  await ftables(d).accounts.update(id, { archived, updatedAt: now() })
}

export async function deleteAccount(id: string, d: VaultDB = defaultDb): Promise<void> {
  const t = ftables(d)
  await d.transaction('rw', [t.accounts, t.balanceHistory, t.bankTransactions], async () => {
    await t.bankTransactions.where('accountId').equals(id).delete()
    await t.balanceHistory.where('accountId').equals(id).delete()
    await t.accounts.delete(id)
  })
}

// ---- Import ----

export interface ImportPreviewRow extends ParsedTx {
  hash: string
  duplicate: boolean
  category: TxCategory
  incomeSourceId: string | null
}

function autoCategory(r: ParsedTx, ownIbans: Set<string>, sources: IncomeSource[]): { category: TxCategory; incomeSourceId: string | null } {
  if (r.counterpartyIban && ownIbans.has(r.counterpartyIban)) return { category: 'intern', incomeSourceId: null }
  if (r.amountCents > 0) {
    const s = sources.find((x) => !x.archived && x.matchText.trim() && textMatches(x.matchText, r.counterparty, r.description))
    if (s) return { category: 'inkomst', incomeSourceId: s.id }
    return { category: 'onbekend', incomeSourceId: null }
  }
  return { category: 'uitgave', incomeSourceId: null }
}

export async function previewImport(accountId: string, rows: ParsedTx[], d: VaultDB = defaultDb): Promise<ImportPreviewRow[]> {
  const t = ftables(d)
  const keys = dedupeKeys(accountId, rows)
  const hashes = await Promise.all(keys.map(sha256Hex))
  const existing = new Set(
    (await t.bankTransactions.where('dedupeHash').anyOf(hashes).toArray()).map((x) => x.dedupeHash),
  )
  const accounts = await t.accounts.toArray()
  const own = new Set(accounts.map((a) => a.iban).filter(Boolean))
  const sources = await t.incomeSources.toArray()
  return rows.map((r, i) => ({ ...r, hash: hashes[i], duplicate: existing.has(hashes[i]), ...autoCategory(r, own, sources) }))
}

export interface ImportResult {
  batchId: string
  added: number
  duplicates: number
  internal: number
  balanceUpdated: boolean
}

export async function commitImport(accountId: string, preview: ImportPreviewRow[], d: VaultDB = defaultDb): Promise<ImportResult> {
  const t = ftables(d)
  const batchId = newId()
  const ts = now()
  const fresh = preview.filter((r) => !r.duplicate)
  let internal = 0
  let balanceUpdated = false
  await d.transaction('rw', [t.accounts, t.balanceHistory, t.bankTransactions], async () => {
    await t.bankTransactions.bulkAdd(
      fresh.map((r) => ({
        id: newId(),
        accountId,
        date: r.date,
        amountCents: r.amountCents,
        counterparty: r.counterparty,
        counterpartyIban: r.counterpartyIban,
        description: r.description,
        dedupeHash: r.hash,
        importBatchId: batchId,
        category: r.category,
        incomeSourceId: r.incomeSourceId,
        saleId: null,
        manual: false,
        createdAt: ts,
      })),
    )
    // Interne overschrijvingen tussen eigen rekeningen herkennen (ook met oudere transacties).
    const all = await t.bankTransactions.toArray()
    const accounts = await t.accounts.toArray()
    const ids = detectInternal(all, accounts.map((a) => a.iban))
    // Nooit een categorie overschrijven die de gebruiker zelf koos.
    const flip = all.filter((x) => ids.has(x.id) && !x.manual && (x.category === 'onbekend' || x.category === 'uitgave'))
    for (const x of flip) await t.bankTransactions.update(x.id, { category: 'intern', incomeSourceId: null })
    const flipped = new Set(flip.map((x) => x.id))
    internal = all.filter((x) => x.importBatchId === batchId && (x.category === 'intern' || flipped.has(x.id))).length

    // Saldo uit de kolom "saldo" van de recentste rij.
    const withBal = preview.filter((r) => r.balanceCents != null).sort((a, b) => a.date.localeCompare(b.date) || a.line - b.line)
    const last = withBal[withBal.length - 1]
    if (last && last.balanceCents != null) {
      const acc = await t.accounts.get(accountId)
      if (acc && last.date >= acc.balanceDate) {
        await setBalanceInTx(d, accountId, last.balanceCents, last.date, 'import')
        balanceUpdated = true
      }
    }
  })
  return { batchId, added: fresh.length, duplicates: preview.length - fresh.length, internal, balanceUpdated }
}

export async function undoImport(batchId: string, d: VaultDB = defaultDb): Promise<number> {
  return ftables(d).bankTransactions.where('importBatchId').equals(batchId).delete()
}

export async function categorizeTx(
  id: string,
  patch: { category: TxCategory; incomeSourceId?: string | null; saleId?: string | null },
  d: VaultDB = defaultDb,
): Promise<void> {
  await ftables(d).bankTransactions.update(id, {
    manual: true,
    category: patch.category,
    incomeSourceId: patch.category === 'inkomst' ? (patch.incomeSourceId ?? null) : null,
    saleId: patch.category === 'verkoop' ? (patch.saleId ?? null) : null,
  })
}

export async function saveProfile(p: Omit<ImportProfile, 'id' | 'createdAt'>, d: VaultDB = defaultDb): Promise<void> {
  const t = ftables(d)
  const existing = (await t.importProfiles.toArray()).find((x) => x.signature === p.signature)
  if (existing) await t.importProfiles.update(existing.id, p)
  else await t.importProfiles.add({ ...p, id: newId(), createdAt: now() })
}

// ---- Inkomstenbronnen en manuele inkomsten ----

export type SourceInput = Omit<IncomeSource, 'id' | 'createdAt' | 'updatedAt' | 'archived'>

export async function saveSource(input: SourceInput, id: string | null, d: VaultDB = defaultDb): Promise<string> {
  const t = ftables(d)
  const ts = now()
  if (id) {
    await t.incomeSources.update(id, { ...input, name: input.name.trim(), updatedAt: ts })
    return id
  }
  const sid = newId()
  await t.incomeSources.add({ ...input, name: input.name.trim(), id: sid, archived: false, createdAt: ts, updatedAt: ts })
  return sid
}

export async function setSourceArchived(id: string, archived: boolean, d: VaultDB = defaultDb): Promise<void> {
  await ftables(d).incomeSources.update(id, { archived, updatedAt: now() })
}

/** Bron toepassen op bestaande, nog niet ingedeelde ontvangsten die de herkenningstekst bevatten. */
export async function applySourceToUnassigned(sourceId: string, d: VaultDB = defaultDb): Promise<number> {
  const t = ftables(d)
  const s = await t.incomeSources.get(sourceId)
  if (!s?.matchText.trim()) return 0
  const txs = await t.bankTransactions.where('category').equals('onbekend').toArray()
  const hits = txs.filter((x) => x.amountCents > 0 && textMatches(s.matchText, x.counterparty, x.description))
  for (const x of hits) await t.bankTransactions.update(x.id, { category: 'inkomst', incomeSourceId: s.id })
  return hits.length
}

export type IncomeInput = Pick<Income, 'sourceId' | 'date' | 'amountCents' | 'note'>

export async function saveIncome(input: IncomeInput, id: string | null, d: VaultDB = defaultDb): Promise<string> {
  const t = ftables(d)
  const ts = now()
  if (id) {
    await t.incomes.update(id, { ...input, note: input.note.trim(), updatedAt: ts })
    return id
  }
  const iid = newId()
  await t.incomes.add({ ...input, note: input.note.trim(), id: iid, origin: 'manueel', originId: iid, createdAt: ts, updatedAt: ts })
  return iid
}

export async function deleteIncome(id: string, d: VaultDB = defaultDb): Promise<void> {
  await ftables(d).incomes.delete(id)
}
