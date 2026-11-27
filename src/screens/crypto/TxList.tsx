import { CRYPTO_TX_LABEL, type CryptoAsset, type CryptoTx, type Wallet } from '../../db/types'
import { useCrypto, useCryptoTx, useWallets } from '../../data'
import { formatDate } from '../../lib/dates'
import { decFromString, formatDec } from '../../lib/decimal'
import { formatEuro } from '../../lib/money'
import { navigate } from '../../router'
import { Empty, Page, cx } from '../../ui/kit'

export function CryptoTxRows({ txs, assets, wallets, warn }: { txs: CryptoTx[]; assets: Map<string, CryptoAsset>; wallets: Map<string, Wallet>; warn?: Set<string> }) {
  const sym = (id: string | null) => (id ? (assets.get(id)?.symbol ?? '?') : '')
  return (
    <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 dark:divide-slate-800 dark:bg-slate-900 dark:ring-slate-800">
      {txs.map((t) => {
        const q = formatDec(decFromString(t.quantity))
        let main = `${q} ${sym(t.assetId)}`
        if (t.type === 'swap') main = `${q} ${sym(t.assetId)} → ${formatDec(decFromString(t.toQuantity))} ${sym(t.toAssetId)}`
        const sub =
          t.type === 'transfer'
            ? `${wallets.get(t.walletId)?.name ?? '?'} → ${t.toWalletId ? (wallets.get(t.toWalletId)?.name ?? '?') : 'extern'}`
            : (wallets.get(t.walletId)?.name ?? '')
        return (
          <li key={t.id}>
            <button type="button" onClick={() => navigate(`/crypto/tx/${t.id}`)} className="flex w-full items-center gap-3 px-3 py-3 text-left">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">
                  {CRYPTO_TX_LABEL[t.type]} · {main}
                </span>
                <span className="mt-0.5 flex flex-wrap gap-x-2 text-sm text-slate-500 dark:text-slate-400">
                  <span>{formatDate(t.date)}</span>
                  <span className="truncate">{sub}</span>
                  {warn?.has(t.id) && <span className="rounded-full bg-amber-100 px-2 text-xs font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">controleren</span>}
                </span>
              </span>
              {t.eurCents !== 0 && (
                <span className={cx('shrink-0 font-semibold tabular-nums', (t.type === 'verkoop' || t.type === 'reward') && 'text-emerald-700 dark:text-emerald-400')}>
                  {formatEuro(t.eurCents)}
                </span>
              )}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

export function AllCryptoTx() {
  const txs = useCryptoTx()
  const c = useCrypto()
  const wallets = useWallets()
  if (!txs || !c || !wallets) return null
  const sorted = [...txs].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  return (
    <Page title="Crypto-transacties" back="/crypto">
      {sorted.length === 0 ? (
        <Empty icon="coin" title="Geen transacties" text="" />
      ) : (
        <CryptoTxRows txs={sorted} assets={c.assets} wallets={new Map(wallets.map((w) => [w.id, w]))} warn={new Set(c.portfolio.warnings.map((w) => w.txId))} />
      )}
    </Page>
  )
}
