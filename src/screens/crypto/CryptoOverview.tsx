import { useEffect, useRef, useState } from 'react'
import { useCrypto, useCryptoAssets } from '../../data'
import { formatPercent } from '../../lib/calc'
import { formatDateTime } from '../../lib/dates'
import { formatDec } from '../../lib/decimal'
import { formatEuro } from '../../lib/money'
import { PRICE_MAX_AGE_MS, PriceError, refreshPrices } from '../../lib/prices'
import { navigate } from '../../router'
import { Banner, Button, Card, Empty, Page, cx } from '../../ui/kit'
import { Stat } from '../../ui/items'
import { useLiveQuery } from 'dexie-react-hooks'
import { ctables } from '../../db/cryptoRepo'

export function usePriceRefresh() {
  const assets = useCryptoAssets()
  const latest = useLiveQuery(async () => {
    const all = await ctables().prices.toArray()
    return all.reduce<string | null>((m, p) => (!m || p.fetchedAt > m ? p.fetchedAt : m), null) ?? ''
  }, [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const auto = useRef(false)

  async function refresh() {
    if (!assets || busy) return
    setBusy(true)
    setError(null)
    try {
      await refreshPrices(assets)
    } catch (e) {
      setError(e instanceof PriceError ? e.message : 'Koersen ophalen mislukt.')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (auto.current || !assets || latest === undefined) return
    if (!assets.some((a) => a.coingeckoId)) return
    auto.current = true
    const stale = !latest || Date.now() - Date.parse(latest) > PRICE_MAX_AGE_MS
    if (stale && navigator.onLine) void refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assets, latest])

  return { busy, error, refresh, latest: latest || null }
}

export function CryptoOverview() {
  const c = useCrypto()
  const pr = usePriceRefresh()
  if (!c) return null
  const year = new Date().getFullYear().toString()
  const realizedYear = c.portfolio.realized.filter((r) => r.date.startsWith(year)).reduce((s, r) => s + r.gainCents, 0)
  const rewardsYear = c.portfolio.rewards.filter((r) => r.date.startsWith(year)).reduce((s, r) => s + r.eurCents, 0)
  const held = c.views.filter((v) => v.qty !== 0n)
  const t = c.totals

  return (
    <Page title="Crypto" back="/meer">
      <Card>
        <p className="text-sm text-slate-500 dark:text-slate-400">Waarde</p>
        <p className="mt-1 text-3xl font-bold tabular-nums">{formatEuro(t.valueCents)}</p>
        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 dark:border-slate-800">
          <Stat
            label="Ongerealiseerd"
            value={formatEuro(t.unrealizedCents)}
            sub={`kostprijs ${formatEuro(t.costCents)}`}
            tone={t.unrealizedCents > 0 ? 'pos' : t.unrealizedCents < 0 ? 'neg' : undefined}
          />
          <Stat
            label={`Gerealiseerd ${year}`}
            value={formatEuro(realizedYear)}
            sub={`ontvangen ${formatEuro(rewardsYear)}`}
            tone={realizedYear > 0 ? 'pos' : realizedYear < 0 ? 'neg' : undefined}
          />
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200 pt-3 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span>{pr.latest ? `Koersen van ${formatDateTime(pr.latest)}` : 'Nog geen koersen opgehaald'}</span>
          <button type="button" onClick={() => void pr.refresh()} disabled={pr.busy} className="min-h-11 shrink-0 rounded-lg px-3 font-semibold text-brand-800 ring-1 ring-slate-300 disabled:opacity-50 dark:text-brand-100 dark:ring-slate-700">
            {pr.busy ? 'Bezig…' : 'Vernieuwen'}
          </button>
        </div>
      </Card>
      {pr.error && <Banner level="warn">{pr.error}</Banner>}
      {t.withoutPrice > 0 && (
        <Banner level="info">
          {t.withoutPrice === 1 ? '1 munt heeft' : `${t.withoutPrice} munten hebben`} geen koers; die tellen aan kostprijs mee. Koppel een CoinGecko-id of vul een manuele koers in.
        </Banner>
      )}
      {c.portfolio.warnings.length > 0 && (
        <Banner level="warn">
          {c.portfolio.warnings.length} {c.portfolio.warnings.length === 1 ? 'transactie verkoopt' : 'transacties verkopen'} meer dan je had. Controleer of er een
          aankoop of transfer ontbreekt.
        </Banner>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => navigate('/crypto/tx/nieuw')}>Transactie</Button>
        <Button variant="secondary" icon="file" onClick={() => navigate('/crypto/import')}>
          CSV
        </Button>
      </div>

      {held.length === 0 ? (
        <Empty icon="coin" title="Nog geen crypto" text="Voeg een aankoop toe of importeer een CSV." />
      ) : (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 dark:divide-slate-800 dark:bg-slate-900 dark:ring-slate-800">
          {held.map((v) => {
            const a = c.assets.get(v.assetId)
            const pct = v.unrealizedCents != null && v.costCents > 0 ? v.unrealizedCents / v.costCents : null
            return (
              <li key={v.assetId}>
                <button type="button" onClick={() => navigate(`/crypto/munt/${v.assetId}`)} className="flex w-full items-center gap-3 px-3 py-3 text-left">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-amber-100 text-xs font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                    {(a?.symbol ?? '?').slice(0, 4)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{a?.name || a?.symbol || 'Onbekend'}</span>
                    <span className="block truncate text-sm text-slate-500 dark:text-slate-400">
                      {formatDec(v.qty)} {a?.symbol}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold tabular-nums">{v.valueCents != null ? formatEuro(v.valueCents) : '–'}</span>
                    <span className={cx('block text-xs tabular-nums', pct == null ? 'text-slate-500' : pct >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400')}>
                      {pct == null ? 'geen koers' : formatPercent(pct)}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => navigate('/crypto/munten')}>
          Munten
        </Button>
        <Button variant="secondary" onClick={() => navigate('/crypto/wallets')}>
          Wallets
        </Button>
      </div>
      <Button variant="ghost" onClick={() => navigate('/crypto/transacties')}>
        Alle transacties
      </Button>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Methode: gemiddelde aankoopprijs per munt over alle wallets. Koersen via CoinGecko (enkel de munt-namen worden verstuurd). Dit is geen
        fiscaal advies.
      </p>
    </Page>
  )
}
