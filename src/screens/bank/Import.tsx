import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { commitImport, ftables, previewImport, saveProfile, undoImport, type ImportPreviewRow, type ImportResult } from '../../db/finance'
import type { ColumnMapping, DateFormat } from '../../db/types'
import { useAccounts } from '../../data'
import {
  DATE_FORMATS,
  buildTransactions,
  decodeText,
  detectDateFormat,
  detectDecimal,
  detectDelimiter,
  guessMapping,
  headerSignature,
  parseCsv,
  type ParseResult,
} from '../../lib/bankcsv'
import { formatDate } from '../../lib/dates'
import { formatEuro } from '../../lib/money'
import { navigate } from '../../router'
import { Banner, Button, Card, Page, SectionTitle, cx } from '../../ui/kit'
import { SelectField } from '../../ui/fields'
import { Icon } from '../../ui/icons'

const FIELDS: { key: keyof ColumnMapping; label: string; required?: boolean }[] = [
  { key: 'date', label: 'Datum', required: true },
  { key: 'amount', label: 'Bedrag (+/-)' },
  { key: 'debit', label: 'Debet (uit)' },
  { key: 'credit', label: 'Credit (in)' },
  { key: 'counterparty', label: 'Naam tegenpartij' },
  { key: 'counterpartyIban', label: 'Rekening tegenpartij' },
  { key: 'description', label: 'Omschrijving' },
  { key: 'balance', label: 'Saldo na transactie' },
]

interface Loaded {
  fileName: string
  table: string[][]
  delimiter: string
}

export function BankImport({ accountId: initialAccount }: { accountId: string | null }) {
  const accounts = useAccounts()
  const profiles = useLiveQuery(() => ftables().importProfiles.toArray(), [])
  const [accountId, setAccountId] = useState<string>(initialAccount ?? '')
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [hasHeader, setHasHeader] = useState(true)
  const [mapping, setMapping] = useState<ColumnMapping | null>(null)
  const [decimal, setDecimal] = useState<',' | '.'>(',')
  const [dateFormat, setDateFormat] = useState<DateFormat>('dd/mm/jjjj')
  const [profileNote, setProfileNote] = useState<string | null>(null)
  const [preview, setPreview] = useState<ImportPreviewRow[] | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const active = (accounts ?? []).filter((a) => !a.archived)
  const acct = accountId || (active.length === 1 ? active[0].id : '')

  async function pick(f: File | undefined) {
    setPreview(null)
    setResult(null)
    setError(null)
    if (!f) return
    const text = decodeText(new Uint8Array(await f.arrayBuffer()))
    const delimiter = detectDelimiter(text)
    const table = parseCsv(text, delimiter)
    if (table.length < 2) {
      setError('Dit bestand bevat geen leesbare rijen.')
      return
    }
    const sig = headerSignature(table[0])
    const prof = profiles?.find((p) => p.signature === sig && p.delimiter === delimiter)
    setLoaded({ fileName: f.name, table, delimiter })
    if (prof) {
      setHasHeader(prof.hasHeader)
      setMapping(prof.mapping)
      setDecimal(prof.decimal)
      setDateFormat(prof.dateFormat)
      setProfileNote('Kolommen van vorige keer herkend.')
    } else {
      const m = guessMapping(table[0])
      setHasHeader(true)
      setMapping(m)
      const body = table.slice(1, 30)
      setDateFormat(detectDateFormat(body.map((r) => r[m.date] ?? '')))
      const amountCol = m.amount ?? m.credit ?? m.debit
      setDecimal(detectDecimal(body.map((r) => (amountCol != null ? (r[amountCol] ?? '') : ''))))
      setProfileNote(null)
    }
  }

  const parsed: ParseResult | null = useMemo(() => {
    if (!loaded || !mapping) return null
    if (mapping.amount == null && mapping.debit == null && mapping.credit == null) return null
    return buildTransactions(loaded.table, { mapping, hasHeader, decimal, dateFormat })
  }, [loaded, mapping, hasHeader, decimal, dateFormat])

  async function check() {
    if (!parsed || !acct) return
    setBusy(true)
    try {
      setPreview(await previewImport(acct, parsed.rows))
    } finally {
      setBusy(false)
    }
  }

  async function commit() {
    if (!preview || !loaded || !mapping) return
    setBusy(true)
    try {
      const r = await commitImport(acct, preview)
      await saveProfile({ name: loaded.fileName, delimiter: loaded.delimiter, decimal, dateFormat, hasHeader, signature: headerSignature(loaded.table[0]), mapping })
      setResult(r)
      setPreview(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Importeren mislukt')
    } finally {
      setBusy(false)
    }
  }

  if (!accounts || !profiles) return null

  if (result) {
    return (
      <Page title="Geïmporteerd" back="/bank">
        <Banner level="ok">
          {result.added} {result.added === 1 ? 'transactie' : 'transacties'} toegevoegd
          {result.duplicates > 0 && `, ${result.duplicates} dubbels overgeslagen`}
          {result.internal > 0 && `, ${result.internal} als interne overschrijving herkend`}.
          {result.balanceUpdated && ' Het saldo werd bijgewerkt uit de kolom "saldo".'}
        </Banner>
        <Button onClick={() => navigate('/bank/indelen', { replace: true })}>Nu indelen</Button>
        <Button variant="secondary" onClick={() => navigate(`/bank/${acct}`, { replace: true })}>
          Naar rekening
        </Button>
        <Button
          variant="ghost"
          onClick={async () => {
            if (!window.confirm('Deze import ongedaan maken? De toegevoegde transacties worden verwijderd.')) return
            await undoImport(result.batchId)
            navigate(`/bank/${acct}`, { replace: true })
          }}
        >
          Import ongedaan maken
        </Button>
      </Page>
    )
  }

  const header = loaded?.table[0] ?? []
  const colOptions = header.map((h, i) => ({ i, label: hasHeader ? `${i + 1}. ${h || '(leeg)'}` : `Kolom ${i + 1} (${(loaded?.table[0][i] ?? '').slice(0, 20)})` }))
  const newRows = preview?.filter((r) => !r.duplicate) ?? []
  const dupRows = preview ? preview.length - newRows.length : 0

  return (
    <Page title="CSV importeren" back="/bank">
      <SelectField label="Rekening" value={acct} onChange={(e) => { setAccountId(e.target.value); setPreview(null) }}>
        <option value="">Kies…</option>
        {active.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </SelectField>

      <label className="flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-100 px-4 font-semibold ring-1 ring-slate-300 active:scale-[.98] dark:bg-slate-800 dark:ring-slate-700">
        <Icon name="file" />
        <span className="truncate">{loaded ? loaded.fileName : 'Kies CSV-bestand van je bank'}</span>
        <input type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
      </label>
      {!loaded && (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Exporteer in je bankapp of via de website de transacties als CSV. De app leest het bestand alleen op dit toestel.
        </p>
      )}

      {loaded && mapping && !preview && (
        <>
          {profileNote && <Banner level="info">{profileNote}</Banner>}
          <Card className="!p-0">
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-xs">
                <tbody>
                  {loaded.table.slice(0, 4).map((r, k) => (
                    <tr key={k} className={cx(k === 0 && hasHeader && 'bg-slate-100 font-semibold dark:bg-slate-800')}>
                      {r.map((c, i) => (
                        <td key={i} className="max-w-40 truncate border-b border-slate-200 px-2 py-1 whitespace-nowrap dark:border-slate-800">
                          {c}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <label className="flex min-h-12 items-center gap-3">
            <input type="checkbox" className="h-6 w-6 accent-emerald-800" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} />
            <span>Eerste rij bevat kolomnamen</span>
          </label>

          <SectionTitle>Kolommen</SectionTitle>
          <div className="space-y-3">
            {FIELDS.map((f) => (
              <SelectField
                key={f.key}
                label={f.label}
                value={mapping[f.key] == null || (mapping[f.key] as number) < 0 ? '' : String(mapping[f.key])}
                onChange={(e) => {
                  const v = e.target.value === '' ? null : Number(e.target.value)
                  const next = { ...mapping, [f.key]: f.key === 'date' ? (v ?? -1) : v }
                  if (f.key === 'amount' && v != null) {
                    next.debit = null
                    next.credit = null
                  }
                  if ((f.key === 'debit' || f.key === 'credit') && v != null) next.amount = null
                  setMapping(next)
                }}
              >
                <option value="">{f.required ? 'Kies…' : '— niet gebruiken —'}</option>
                {colOptions.map((o) => (
                  <option key={o.i} value={o.i}>
                    {o.label}
                  </option>
                ))}
              </SelectField>
            ))}
            <div className="grid grid-cols-2 gap-3">
              <SelectField label="Datumformaat" value={dateFormat} onChange={(e) => setDateFormat(e.target.value as DateFormat)}>
                {DATE_FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </SelectField>
              <SelectField label="Decimaalteken" value={decimal} onChange={(e) => setDecimal(e.target.value as ',' | '.')}>
                <option value=",">komma (1.234,56)</option>
                <option value=".">punt (1,234.56)</option>
              </SelectField>
            </div>
          </div>

          {parsed && (
            <Card>
              <p className="text-[15px]">
                <strong>{parsed.rows.length}</strong> transacties gelezen
                {parsed.errors.length > 0 && (
                  <>
                    , <span className="text-red-700 dark:text-red-400">{parsed.errors.length} rijen onleesbaar</span>
                  </>
                )}
                .
              </p>
              {parsed.rows.slice(0, 3).map((r) => (
                <p key={r.line} className="mt-1 truncate text-sm text-slate-600 dark:text-slate-400">
                  {formatDate(r.date)} · {formatEuro(r.amountCents)} · {r.counterparty || r.description}
                </p>
              ))}
              {parsed.errors.slice(0, 3).map((e) => (
                <p key={e.line} className="mt-1 text-sm text-red-700 dark:text-red-400">
                  Regel {e.line}: {e.message}
                </p>
              ))}
            </Card>
          )}
          {!acct && <Banner level="warn">Kies eerst een rekening.</Banner>}
          <Button disabled={!parsed || parsed.rows.length === 0 || !acct || busy} onClick={() => void check()}>
            Controleer op dubbels
          </Button>
        </>
      )}

      {preview && (
        <>
          <Card>
            <p className="text-[15px]">
              <strong>{newRows.length}</strong> nieuw
              {dupRows > 0 && (
                <>
                  , <strong>{dupRows}</strong> al eerder geïmporteerd (worden overgeslagen)
                </>
              )}
              .
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Automatisch ingedeeld: {newRows.filter((r) => r.category === 'inkomst').length} inkomst, {newRows.filter((r) => r.category === 'intern').length} intern,{' '}
              {newRows.filter((r) => r.category === 'onbekend').length} nog in te delen.
            </p>
          </Card>
          <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200 dark:divide-slate-800 dark:bg-slate-900 dark:ring-slate-800">
            {preview.slice(0, 30).map((r) => (
              <li key={r.hash} className={cx('flex items-center gap-2 px-3 py-2 text-sm', r.duplicate && 'text-slate-400 line-through')}>
                <span className="w-20 shrink-0">{formatDate(r.date)}</span>
                <span className="min-w-0 flex-1 truncate">{r.counterparty || r.description}</span>
                <span className="shrink-0 tabular-nums">{formatEuro(r.amountCents)}</span>
              </li>
            ))}
          </ul>
          {preview.length > 30 && <p className="text-sm text-slate-500">… en nog {preview.length - 30}.</p>}
          {error && <Banner level="error">{error}</Banner>}
          <Button disabled={newRows.length === 0 || busy} onClick={() => void commit()}>
            Importeer {newRows.length} {newRows.length === 1 ? 'transactie' : 'transacties'}
          </Button>
          <Button variant="secondary" onClick={() => setPreview(null)}>
            Terug naar kolommen
          </Button>
        </>
      )}
      {error && !preview && <Banner level="error">{error}</Banner>}
    </Page>
  )
}
