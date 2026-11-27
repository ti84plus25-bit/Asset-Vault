import { useState } from 'react'
import { saveAsset } from '../../db/cryptoRepo'
import type { CryptoAsset } from '../../db/types'
import { useCryptoAssets } from '../../data'
import { PriceError, searchCoins, type CoinSearchResult } from '../../lib/prices'
import { Banner, Button, Field, Sheet, cx } from '../../ui/kit'

/** Kies een bestaande munt, zoek op CoinGecko of voeg manueel toe. */
export function AssetPickerSheet({ title, onPick, onClose }: { title: string; onPick: (a: CryptoAsset) => void; onClose: () => void }) {
  const assets = useCryptoAssets()
  const [q, setQ] = useState('')
  const [results, setResults] = useState<CoinSearchResult[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const needle = q.trim().toLowerCase()
  const local = (assets ?? []).filter((a) => !needle || a.symbol.toLowerCase().includes(needle) || a.name.toLowerCase().includes(needle))

  async function search() {
    setBusy(true)
    setError(null)
    try {
      setResults(await searchCoins(q))
    } catch (e) {
      setError(e instanceof PriceError ? e.message : 'Zoeken mislukt')
    } finally {
      setBusy(false)
    }
  }
  async function pickRemote(r: CoinSearchResult) {
    const id = await saveAsset({ coingeckoId: r.id, symbol: r.symbol, name: r.name, manualPriceEur: null }, null)
    onPick({ id, coingeckoId: r.id, symbol: r.symbol, name: r.name, manualPriceEur: null, createdAt: '' })
  }
  async function addManual() {
    const sym = q.trim().toUpperCase()
    const id = await saveAsset({ coingeckoId: '', symbol: sym, name: sym, manualPriceEur: null }, null)
    onPick({ id, coingeckoId: '', symbol: sym, name: sym, manualPriceEur: null, createdAt: '' })
  }

  return (
    <Sheet title={title} onClose={onClose}>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (q.trim().length >= 2) void search()
        }}
      >
        <div className="min-w-0 flex-1">
          <Field label="Munt zoeken" value={q} onChange={(e) => { setQ(e.target.value); setResults(null) }} placeholder="Bv. BTC, ethereum" autoComplete="off" autoCapitalize="none" />
        </div>
      </form>
      {local.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {local.map((a) => (
            <button key={a.id} type="button" onClick={() => onPick(a)} className="min-h-12 truncate rounded-xl bg-white px-2 text-[15px] font-semibold ring-1 ring-slate-300 dark:bg-slate-900 dark:ring-slate-700">
              {a.symbol} {a.name && a.name !== a.symbol ? <span className="font-normal text-slate-500">· {a.name}</span> : null}
            </button>
          ))}
        </div>
      )}
      {q.trim().length >= 2 && (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" disabled={busy} onClick={() => void search()}>
            {busy ? 'Zoeken…' : 'Zoek op CoinGecko'}
          </Button>
          <Button variant="secondary" onClick={() => void addManual()}>
            Manueel: {q.trim().toUpperCase().slice(0, 8)}
          </Button>
        </div>
      )}
      {error && <Banner level="warn">{error} Je kunt de munt ook manueel toevoegen.</Banner>}
      {results && (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl ring-1 ring-slate-200 dark:divide-slate-800 dark:ring-slate-800">
          {results.length === 0 && <li className="p-3 text-slate-500">Niets gevonden.</li>}
          {results.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => void pickRemote(r)} className={cx('flex min-h-12 w-full items-center justify-between gap-2 px-3 text-left')}>
                <span className="truncate">
                  <strong>{r.symbol}</strong> · {r.name}
                </span>
                <span className="shrink-0 text-xs text-slate-500">{r.id}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-slate-500 dark:text-slate-400">Bij zoeken wordt enkel je zoekterm naar CoinGecko gestuurd.</p>
    </Sheet>
  )
}
