import { useMemo, useState } from 'react'
import { ensureWallet, importCryptoTx, saveAsset, type CryptoTxInput } from '../../db/cryptoRepo'
import { CRYPTO_TX_LABEL, type CryptoTxType, type DateFormat } from '../../db/types'
import { useCryptoAssets, useWallets } from '../../data'
import { DATE_FORMATS, decodeText, detectDateFormat, detectDelimiter, parseCsv, sha256Hex } from '../../lib/bankcsv'
import { CRYPTO_TEMPLATE, buildCryptoRows, cryptoRowKeys, guessCryptoMapping, type CryptoMapping } from '../../lib/cryptocsv'
import { formatDate } from '../../lib/dates'
import { decFromString, formatDec } from '../../lib/decimal'
import { formatEuro } from '../../lib/money'
import { downloadBytes } from '../../lib/share'
import { navigate } from '../../router'
import { Banner, Button, Card, Page, SectionTitle } from '../../ui/kit'
import { SelectField } from '../../ui/fields'
import { Icon } from '../../ui/icons'

const FIELDS: { key: keyof CryptoMapping; label: string; required?: boolean }[] = [
  { key: 'date', label: 'Datum', required: true },
  { key: 'type', label: 'Type (koop, verkoop, …)' },
  { key: 'asset', label: 'Munt (symbool)', required: true },
  { key: 'quantity', label: 'Aantal', required: true },
  { key: 'eur', label: 'Bedrag / waarde in EUR' },
  { key: 'fee', label: 'Fee in EUR' },
  { key: 'toAsset', label: 'Ontvangen munt (swap)' },
  { key: 'toQuantity', label: 'Ontvangen aantal (swap)' },
  { key: 'note', label: 'Notitie' },
]

export function CryptoImport() {
  const wallets = useWallets()
  const assets = useCryptoAssets()
  const [walletId, setWalletId] = useState('')
  const [table, setTable] = useState<string[][] | null>(null)
  const [fileName, setFileName] = useState('')
  const [mapping, setMapping] = useState<CryptoMapping | null>(null)
  const [decimal, setDecimal] = useState<',' | '.'>(',')
  const [dateFormat, setDateFormat] = useState<DateFormat>('dd/mm/jjjj')
  const [defaultType, setDefaultType] = useState<CryptoTxType>('koop')
  const [result, setResult] = useState<{ added: number; duplicates: number; newCoins: string[] } | null>(null)
  const [busy, setBusy] = useState(false)

  async function pick(f: File | undefined) {
    setResult(null)
    if (!f) return
    const text = decodeText(new Uint8Array(await f.arrayBuffer()))
    const delim = detectDelimiter(text)
    const t = parseCsv(text, delim)
    const m = guessCryptoMapping(t[0] ?? [])
    setFileName(f.name)
    setTable(t)
    setMapping(m)
    setDateFormat(detectDateFormat(t.slice(1, 30).map((r) => r[m.date] ?? '')))
    setDecimal(delim === ',' ? '.' : /\d,\d/.test(t.slice(1, 10).map((r) => r[m.quantity] ?? '').join(' ')) ? ',' : '.')
  }

  const parsed = useMemo(() => (table && mapping ? buildCryptoRows(table, { mapping, hasHeader: true, decimal, dateFormat, defaultType }) : null), [table, mapping, decimal, dateFormat, defaultType])

  async function commit() {
    if (!parsed || !assets) return
    setBusy(true)
    try {
      const wid = walletId || (await ensureWallet())
      const bySymbol = new Map(assets.map((a) => [a.symbol, a.id]))
      const newCoins: string[] = []
      const idFor = async (sym: string) => {
        let id = bySymbol.get(sym)
        if (!id) {
          id = await saveAsset({ coingeckoId: '', symbol: sym, name: sym, manualPriceEur: null }, null)
          bySymbol.set(sym, id)
          newCoins.push(sym)
        }
        return id
      }
      const keys = cryptoRowKeys(wid, parsed.rows)
      const rows: CryptoTxInput[] = []
      for (let i = 0; i < parsed.rows.length; i++) {
        const r = parsed.rows[i]
        rows.push({
          date: r.date,
          type: r.type,
          walletId: wid,
          toWalletId: null,
          assetId: await idFor(r.symbol),
          quantity: r.quantity,
          toAssetId: r.toSymbol ? await idFor(r.toSymbol) : null,
          toQuantity: r.toQuantity,
          eurCents: r.type === 'fee' ? 0 : r.eurCents,
          feeEurCents: r.type === 'koop' || r.type === 'verkoop' || r.type === 'swap' ? r.feeEurCents : 0,
          feeQuantity: null,
          note: r.note,
          importHash: await sha256Hex(keys[i]),
        })
      }
      const res = await importCryptoTx(rows)
      setResult({ ...res, newCoins })
    } finally {
      setBusy(false)
    }
  }

  if (!wallets || !assets) return null

  if (result) {
    return (
      <Page title="Geïmporteerd" back="/crypto">
        <Banner level="ok">
          {result.added} transacties toegevoegd{result.duplicates > 0 && `, ${result.duplicates} dubbels overgeslagen`}.
        </Banner>
        {result.newCoins.length > 0 && (
          <Banner level="info">
            Nieuwe munten: {result.newCoins.join(', ')}. Koppel ze aan CoinGecko via <em>Munten</em> om een koers te krijgen.
          </Banner>
        )}
        <Button onClick={() => navigate('/crypto', { replace: true })}>Naar crypto</Button>
        <Button variant="secondary" onClick={() => navigate('/crypto/munten')}>
          Munten koppelen
        </Button>
      </Page>
    )
  }

  const header = table?.[0] ?? []
  return (
    <Page title="Crypto-CSV importeren" back="/crypto">
      <p className="text-[15px] text-slate-600 dark:text-slate-400">
        Exporteer je transacties bij je exchange als CSV en kies hieronder de kolommen. Transfers tussen wallets voer je manueel in.
      </p>
      <Button
        variant="ghost"
        onClick={() => downloadBytes(new TextEncoder().encode(CRYPTO_TEMPLATE), 'asset-vault-crypto-sjabloon.csv', 'text/csv')}
      >
        Download leeg sjabloon
      </Button>
      <SelectField label="Wallet" value={walletId} onChange={(e) => setWalletId(e.target.value)}>
        <option value="">{wallets.length ? 'Kies…' : 'Mijn wallet (nieuw)'}</option>
        {wallets.map((w) => (
          <option key={w.id} value={w.id}>
            {w.name}
          </option>
        ))}
      </SelectField>
      <label className="flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-100 px-4 font-semibold ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-700">
        <Icon name="file" />
        <span className="truncate">{fileName || 'Kies CSV-bestand'}</span>
        <input type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
      </label>

      {table && mapping && (
        <>
          <SectionTitle>Kolommen</SectionTitle>
          <div className="space-y-3">
            {FIELDS.map((f) => (
              <SelectField
                key={f.key}
                label={f.label}
                value={mapping[f.key] == null ? '' : String(mapping[f.key])}
                onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value === '' ? (f.required ? -1 : null) : Number(e.target.value) })}
              >
                <option value="">{f.required ? 'Kies…' : '— niet gebruiken —'}</option>
                {header.map((h, i) => (
                  <option key={i} value={i}>
                    {i + 1}. {h || '(leeg)'}
                  </option>
                ))}
              </SelectField>
            ))}
            {mapping.type == null && (
              <SelectField label="Alle rijen zijn" value={defaultType} onChange={(e) => setDefaultType(e.target.value as CryptoTxType)}>
                {(['koop', 'verkoop', 'reward', 'fee'] as CryptoTxType[]).map((t) => (
                  <option key={t} value={t}>
                    {CRYPTO_TX_LABEL[t]}
                  </option>
                ))}
              </SelectField>
            )}
            <div className="grid grid-cols-2 gap-3">
              <SelectField label="Datumformaat" value={dateFormat} onChange={(e) => setDateFormat(e.target.value as DateFormat)}>
                {DATE_FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </SelectField>
              <SelectField label="Decimaalteken" value={decimal} onChange={(e) => setDecimal(e.target.value as ',' | '.')}>
                <option value=",">komma</option>
                <option value=".">punt</option>
              </SelectField>
            </div>
          </div>
          {parsed && (
            <Card>
              <p>
                <strong>{parsed.rows.length}</strong> transacties gelezen
                {parsed.errors.length > 0 && <span className="text-red-700 dark:text-red-400">, {parsed.errors.length} overgeslagen</span>}.
              </p>
              {parsed.rows.slice(0, 4).map((r) => (
                <p key={r.line} className="mt-1 truncate text-sm text-slate-600 dark:text-slate-400">
                  {formatDate(r.date)} · {CRYPTO_TX_LABEL[r.type]} · {formatDec(decFromString(r.quantity))} {r.symbol}
                  {r.eurCents ? ` · ${formatEuro(r.eurCents)}` : ''}
                </p>
              ))}
              {parsed.errors.slice(0, 4).map((e) => (
                <p key={e.line} className="mt-1 text-sm text-red-700 dark:text-red-400">
                  Regel {e.line}: {e.message}
                </p>
              ))}
            </Card>
          )}
          <Button disabled={!parsed || parsed.rows.length === 0 || busy} onClick={() => void commit()}>
            Importeer {parsed?.rows.length ?? 0} transacties
          </Button>
        </>
      )}
    </Page>
  )
}
