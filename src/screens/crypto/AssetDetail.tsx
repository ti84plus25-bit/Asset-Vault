import { useState } from 'react'
import { deleteAsset, saveAsset } from '../../db/cryptoRepo'
import { useCrypto, useCryptoTx, usePriceCache, useWallets } from '../../data'
import { formatPercent } from '../../lib/calc'
import { formatDateTime } from '../../lib/dates'
import { formatDec, formatPriceEur, ZERO } from '../../lib/decimal'
import { formatEuro } from '../../lib/money'
import { priceFor } from '../../lib/prices'
import { navigate } from '../../router'
import { Banner, Button, Card, Empty, Field, Page, SectionTitle } from '../../ui/kit'
import { DecField } from '../../ui/fields'
import { Stat } from '../../ui/items'
import { CryptoTxRows } from './TxList'

export function AssetDetail({ id }: { id: string }) {
  const c = useCrypto()
  const txs = useCryptoTx()
  const wallets = useWallets()
  const cache = usePriceCache()
  const [edit, setEdit] = useState(false)
  if (!c || !txs || !wallets || !cache) return null
  const asset = c.assets.get(id)
  if (!asset)
    return (
      <Page title="Munt" back="/crypto">
        <Empty icon="coin" title="Munt niet gevonden" text="" />
      </Page>
    )
  const v = c.views.find((x) => x.assetId === id)
  const pr = priceFor(asset, cache)
  const mine = txs.filter((t) => t.assetId === id || t.toAssetId === id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const walletMap = new Map(wallets.map((w) => [w.id, w]))
  const perWallet = [...c.portfolio.wallets].map(([wid, m]) => [wid, m.get(id) ?? ZERO] as const).filter(([, q]) => q !== ZERO)

  return (
    <Page title={asset.name || asset.symbol} back="/crypto">
      <Card>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {formatDec(v?.qty ?? ZERO, 18)} {asset.symbol}
        </p>
        <p className="mt-1 text-3xl font-bold tabular-nums">{v?.valueCents != null ? formatEuro(v.valueCents) : '–'}</p>
        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 dark:border-slate-800">
          <Stat label="Koers" value={pr.price != null ? formatPriceEur(pr.price) : 'geen'} sub={pr.manual ? 'manueel' : pr.fetchedAt ? formatDateTime(pr.fetchedAt) : undefined} />
          <Stat label="Gem. aankoopprijs" value={v?.avgPrice != null ? formatPriceEur(v.avgPrice) : '–'} sub={`kostprijs ${formatEuro(v?.costCents ?? 0)}`} />
          <Stat
            label="Ongerealiseerd"
            value={v?.unrealizedCents != null ? formatEuro(v.unrealizedCents) : '–'}
            sub={v?.unrealizedCents != null && v.costCents > 0 ? formatPercent(v.unrealizedCents / v.costCents) : undefined}
            tone={(v?.unrealizedCents ?? 0) > 0 ? 'pos' : (v?.unrealizedCents ?? 0) < 0 ? 'neg' : undefined}
          />
          <Stat label="Gerealiseerd (totaal)" value={formatEuro(v?.realizedCents ?? 0)} sub={`ontvangen ${formatEuro(v?.rewardsCents ?? 0)}`} />
        </div>
      </Card>

      {perWallet.length > 1 && (
        <Card className="!p-3">
          <ul className="space-y-1 text-[15px]">
            {perWallet.map(([wid, q]) => (
              <li key={wid} className="flex justify-between gap-2">
                <span className="truncate text-slate-500 dark:text-slate-400">{walletMap.get(wid)?.name ?? '?'}</span>
                <span className="tabular-nums">{formatDec(q)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Button onClick={() => navigate(`/crypto/tx/nieuw?munt=${id}`)}>Transactie toevoegen</Button>

      <section>
        <SectionTitle>Transacties</SectionTitle>
        {mine.length ? <CryptoTxRows txs={mine} assets={c.assets} wallets={walletMap} warn={new Set(c.portfolio.warnings.map((w) => w.txId))} /> : <p className="text-slate-500">Geen.</p>}
      </section>

      {edit ? <AssetEdit id={id} onDone={() => setEdit(false)} /> : (
        <Button variant="secondary" onClick={() => setEdit(true)}>
          Munt bewerken (koers, CoinGecko-id)
        </Button>
      )}
    </Page>
  )
}

function AssetEdit({ id, onDone }: { id: string; onDone: () => void }) {
  const c = useCrypto()!
  const a = c.assets.get(id)!
  const [symbol, setSymbol] = useState(a.symbol)
  const [name, setName] = useState(a.name)
  const [cg, setCg] = useState(a.coingeckoId)
  const [manual, setManual] = useState<string | null | undefined>(a.manualPriceEur)
  const [error, setError] = useState<string | null>(null)
  return (
    <Card>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          if (manual === undefined || !symbol.trim()) return
          await saveAsset({ symbol, name, coingeckoId: cg, manualPriceEur: manual ?? null }, id)
          onDone()
        }}
      >
        <Field label="Symbool" value={symbol} onChange={(e) => setSymbol(e.target.value)} autoCapitalize="characters" />
        <Field label="Naam" value={name} onChange={(e) => setName(e.target.value)} />
        <Field label="CoinGecko-id" value={cg} onChange={(e) => setCg(e.target.value)} hint='Bv. "bitcoin". Leeg = geen automatische koers.' autoCapitalize="none" />
        <DecField label="Manuele koers in EUR (optioneel)" value={manual ?? ''} onValue={setManual} unit="EUR" hint="Gaat voor op CoinGecko. Leeg laten voor automatische koers." />
        <Button type="submit">Bewaren</Button>
        {error && <Banner level="error">{error}</Banner>}
        <Button
          variant="ghost"
          className="!text-red-700 dark:!text-red-400"
          onClick={async () => {
            try {
              await deleteAsset(id)
              navigate('/crypto/munten', { replace: true })
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Mislukt')
            }
          }}
        >
          Munt verwijderen
        </Button>
      </form>
    </Card>
  )
}
