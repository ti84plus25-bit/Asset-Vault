import { useState } from 'react'
import { deleteWallet, saveWallet } from '../../db/cryptoRepo'
import { useCrypto, useCryptoAssets, useWallets } from '../../data'
import { formatDec, ZERO } from '../../lib/decimal'
import { navigate } from '../../router'
import { Banner, Button, Empty, Field, List, ListLink, Page, Sheet } from '../../ui/kit'
import { AssetPickerSheet } from './AssetPicker'
import { NewWalletSheet } from './CryptoTxForm'

export function CoinsList() {
  const assets = useCryptoAssets()
  const c = useCrypto()
  const [picker, setPicker] = useState(false)
  if (!assets || !c) return null
  return (
    <Page title="Munten" back="/crypto">
      {assets.length === 0 ? (
        <Empty icon="coin" title="Nog geen munten" text="Voeg een munt toe via CoinGecko of manueel." />
      ) : (
        <List>
          {assets.map((a) => (
            <ListLink
              key={a.id}
              icon="coin"
              label={`${a.symbol}${a.name && a.name !== a.symbol ? ` · ${a.name}` : ''}`}
              sub={a.manualPriceEur ? 'manuele koers' : a.coingeckoId ? `CoinGecko: ${a.coingeckoId}` : 'geen koers gekoppeld'}
              href={`/crypto/munt/${a.id}`}
            />
          ))}
        </List>
      )}
      <Button onClick={() => setPicker(true)}>Munt toevoegen</Button>
      {picker && <AssetPickerSheet title="Munt toevoegen" onClose={() => setPicker(false)} onPick={(a) => navigate(`/crypto/munt/${a.id}`)} />}
    </Page>
  )
}

export function WalletsList() {
  const wallets = useWallets()
  const c = useCrypto()
  const [adding, setAdding] = useState(false)
  const [edit, setEdit] = useState<{ id: string; name: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (!wallets || !c) return null
  return (
    <Page title="Wallets" back="/crypto">
      <Banner level="info">Een wallet is hier alleen een naam om je munten te groeperen (bv. een exchange of hardware wallet). Bewaar nooit seeds of keys.</Banner>
      {wallets.length === 0 ? (
        <Empty icon="coin" title="Nog geen wallets" text="" />
      ) : (
        <List>
          {wallets.map((w) => {
            const held = [...(c.portfolio.wallets.get(w.id) ?? new Map())].filter(([, q]) => q !== ZERO)
            return (
              <button key={w.id} type="button" onClick={() => setEdit({ id: w.id, name: w.name })} className="block w-full px-4 py-3 text-left">
                <span className="block font-semibold">{w.name}</span>
                <span className="block truncate text-sm text-slate-500 dark:text-slate-400">
                  {held.length ? held.map(([aid, q]) => `${formatDec(q, 6)} ${c.assets.get(aid)?.symbol ?? '?'}`).join(' · ') : 'leeg'}
                </span>
              </button>
            )
          })}
        </List>
      )}
      <Button onClick={() => setAdding(true)}>Wallet toevoegen</Button>
      {adding && <NewWalletSheet onClose={() => setAdding(false)} onCreated={() => setAdding(false)} />}
      {edit && (
        <Sheet title="Wallet" onClose={() => { setEdit(null); setError(null) }}>
          <Field label="Naam" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
          <Button
            disabled={!edit.name.trim()}
            onClick={async () => {
              await saveWallet(edit.name, edit.id)
              setEdit(null)
            }}
          >
            Bewaren
          </Button>
          {error && <Banner level="error">{error}</Banner>}
          <Button
            variant="ghost"
            className="!text-red-700 dark:!text-red-400"
            onClick={async () => {
              try {
                await deleteWallet(edit.id)
                setEdit(null)
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Mislukt')
              }
            }}
          >
            Verwijderen
          </Button>
        </Sheet>
      )}
    </Page>
  )
}
