import { useEffect, useState } from 'react'
import { ctables, deleteCryptoTx, ensureWallet, saveCryptoTx, saveWallet } from '../../db/cryptoRepo'
import { CRYPTO_TX_LABEL, type CryptoAsset, type CryptoTx, type CryptoTxType } from '../../db/types'
import { useCryptoAssets, usePriceCache, useSources, useWallets } from '../../data'
import { todayIso } from '../../lib/dates'
import { decFromString, formatPriceEur, unitPrice, valueCents } from '../../lib/decimal'
import { formatEuro } from '../../lib/money'
import { priceFor } from '../../lib/prices'
import { goBack, navigate } from '../../router'
import { Banner, Button, Field, Page, Sheet, cx } from '../../ui/kit'
import { DateField, DecField, MoneyField, SelectField } from '../../ui/fields'
import { AssetPickerSheet } from './AssetPicker'

const TYPES: CryptoTxType[] = ['koop', 'verkoop', 'swap', 'transfer', 'reward', 'fee']
const HELP: Record<CryptoTxType, string> = {
  koop: 'Gekocht met euro.',
  verkoop: 'Verkocht voor euro.',
  swap: 'De ene munt ingeruild voor een andere.',
  transfer: 'Tussen je eigen wallets. Geen winst of verlies, behalve de netwerkfee.',
  reward: 'Crypto ontvangen: als betaling (kies de inkomstenbron) of als reward (staking, interest, airdrop). Telt als inkomst aan de waarde bij ontvangst.',
  fee: 'Losse fee betaald in munten.',
}

export function CryptoTxForm({
  id,
  assetId: presetAsset,
  type: presetType = null,
  sourceId: presetSource = null,
}: {
  id: string | null
  assetId: string | null
  type?: CryptoTxType | null
  sourceId?: string | null
}) {
  const assets = useCryptoAssets()
  const wallets = useWallets()
  const sources = useSources()
  const cache = usePriceCache()
  const [loaded, setLoaded] = useState(!id)
  const [type, setType] = useState<CryptoTxType>(presetType ?? 'koop')
  const [incomeSourceId, setIncomeSourceId] = useState(presetSource ?? '')
  const [date, setDate] = useState(todayIso())
  const [walletId, setWalletId] = useState('')
  const [toWalletId, setToWalletId] = useState('')
  const [assetId, setAssetId] = useState(presetAsset ?? '')
  const [qty, setQty] = useState<string | null | undefined>(null)
  const [toAssetId, setToAssetId] = useState('')
  const [toQty, setToQty] = useState<string | null | undefined>(null)
  const [eur, setEur] = useState<number | null | undefined>(null)
  const [fee, setFee] = useState<number | null | undefined>(null)
  const [feeQty, setFeeQty] = useState<string | null | undefined>(null)
  const [note, setNote] = useState('')
  const [importHash, setImportHash] = useState('')
  const [picker, setPicker] = useState<'from' | 'to' | null>(null)
  const [walletSheet, setWalletSheet] = useState<'from' | 'to' | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    void ctables().tx.get(id).then((t) => {
      if (t) {
        setType(t.type)
        setDate(t.date)
        setWalletId(t.walletId)
        setToWalletId(t.toWalletId ?? '')
        setAssetId(t.assetId)
        setQty(t.quantity)
        setToAssetId(t.toAssetId ?? '')
        setToQty(t.toQuantity)
        setEur(t.eurCents)
        setFee(t.feeEurCents)
        setFeeQty(t.feeQuantity)
        setNote(t.note)
        setImportHash(t.importHash)
        setIncomeSourceId(t.incomeSourceId ?? '')
      }
      setLoaded(true)
    })
  }, [id])

  useEffect(() => {
    if (!walletId && wallets?.length) setWalletId(wallets[0].id)
  }, [wallets, walletId])

  if (!assets || !wallets || !sources || !cache || !loaded) return null
  const sym = (aid: string) => assets.find((a) => a.id === aid)?.symbol ?? ''
  // Voorstel: waarde aan de huidige koers (alleen zinvol als de transactie van vandaag is).
  const current = priceFor(assets.find((a) => a.id === assetId), cache)
  const suggestCents =
    (type === 'reward' || type === 'swap') && date === todayIso() && current.price != null && qty && decFromString(qty) > 0n ? valueCents(decFromString(qty), current.price) : null
  const activeSources = sources.filter((s) => !s.archived || s.id === incomeSourceId)
  const needEur = type === 'koop' || type === 'verkoop' || type === 'swap' || type === 'reward'
  const valid =
    assetId !== '' &&
    qty != null &&
    decFromString(qty) > 0n &&
    (!needEur || (eur != null && eur >= 0)) &&
    fee !== undefined &&
    feeQty !== undefined &&
    (type !== 'swap' || (toAssetId !== '' && toQty != null && decFromString(toQty) > 0n && toAssetId !== assetId)) &&
    (type !== 'transfer' || (toWalletId !== '' && toWalletId !== walletId)) &&
    date !== ''

  const perUnit = needEur && eur != null && qty ? unitPrice(eur, decFromString(qty)) : null

  async function save() {
    if (!valid || qty == null) return
    try {
      const wid = walletId || (await ensureWallet())
      const input: Omit<CryptoTx, 'id' | 'createdAt' | 'updatedAt'> = {
        date,
        type,
        walletId: wid,
        toWalletId: type === 'transfer' ? toWalletId : null,
        assetId,
        quantity: qty,
        toAssetId: type === 'swap' ? toAssetId : null,
        toQuantity: type === 'swap' ? (toQty ?? null) : null,
        eurCents: needEur ? (eur ?? 0) : 0,
        feeEurCents: type === 'koop' || type === 'verkoop' || type === 'swap' ? (fee ?? 0) : 0,
        feeQuantity: type === 'transfer' ? (feeQty ?? null) : null,
        incomeSourceId: type === 'reward' && incomeSourceId ? incomeSourceId : null,
        note: note.trim(),
        importHash,
      }
      await saveCryptoTx(input, id)
      goBack('/crypto')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bewaren mislukt')
    }
  }

  const assetButton = (aid: string, which: 'from' | 'to', label: string) => (
    <div>
      <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</span>
      <button type="button" onClick={() => setPicker(which)} className="flex min-h-13 w-full items-center justify-between rounded-xl bg-white px-4 text-left ring-1 ring-slate-300 dark:bg-slate-900 dark:ring-slate-700">
        <span className={cx(!aid && 'text-slate-400')}>{aid ? `${sym(aid)} · ${assets.find((a) => a.id === aid)?.name ?? ''}` : 'Kies munt…'}</span>
        <span aria-hidden="true">›</span>
      </button>
    </div>
  )

  const walletSelect = (value: string, set: (v: string) => void, which: 'from' | 'to', label: string) => (
    <SelectField
      label={label}
      value={value}
      onChange={(e) => {
        if (e.target.value === '__new') setWalletSheet(which)
        else set(e.target.value)
      }}
    >
      {wallets.length === 0 && <option value="">Mijn wallet (nieuw)</option>}
      {which === 'to' && <option value="">Kies…</option>}
      {wallets.map((w) => (
        <option key={w.id} value={w.id}>
          {w.name}
        </option>
      ))}
      <option value="__new">+ Nieuwe wallet…</option>
    </SelectField>
  )

  return (
    <Page title={id ? 'Transactie bewerken' : 'Crypto-transactie'} back="/crypto">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Soort">
          {TYPES.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={type === t}
              onClick={() => setType(t)}
              className={cx('min-h-12 rounded-xl text-[15px] font-semibold ring-1', type === t ? 'bg-brand-800 text-white ring-brand-800' : 'bg-white ring-slate-300 dark:bg-slate-900 dark:ring-slate-700')}
            >
              {CRYPTO_TX_LABEL[t]}
            </button>
          ))}
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400">{HELP[type]}</p>

        {type === 'reward' && (
          <SelectField
            label="Ontvangen als"
            value={incomeSourceId}
            onChange={(e) => {
              if (e.target.value === '__new') navigate('/inkomsten/bron/nieuw')
              else setIncomeSourceId(e.target.value)
            }}
            hint={incomeSourceId ? 'Telt als inkomst onder deze bron (niet onder "Crypto").' : 'Telt als inkomst onder "Crypto".'}
          >
            <option value="">Crypto-reward (staking, interest, airdrop)</option>
            {activeSources.length > 0 && (
              <optgroup label="Betaling van inkomstenbron">
                {activeSources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </optgroup>
            )}
            <option value="__new">+ Nieuwe inkomstenbron…</option>
          </SelectField>
        )}

        {assetButton(assetId, 'from', type === 'swap' ? 'Gegeven munt' : 'Munt')}
        <DecField label={type === 'swap' ? 'Aantal gegeven' : 'Aantal'} value={qty ?? ''} onValue={setQty} unit={sym(assetId)} />
        {type === 'swap' && (
          <>
            {assetButton(toAssetId, 'to', 'Ontvangen munt')}
            <DecField label="Aantal ontvangen" value={toQty ?? ''} onValue={setToQty} unit={sym(toAssetId)} />
          </>
        )}
        {needEur && (
          <MoneyField
            label={type === 'koop' ? 'Betaald (zonder fee)' : type === 'verkoop' ? 'Ontvangen (vóór fee)' : type === 'swap' ? 'Waarde in euro' : 'Waarde bij ontvangst'}
            cents={eur ?? null}
            onCents={setEur}
            hint={perUnit != null ? `= ${formatPriceEur(perUnit)} per ${sym(assetId) || 'stuk'}` : undefined}
          />
        )}
        {suggestCents != null && suggestCents !== eur && (
          <Button variant="secondary" onClick={() => setEur(suggestCents)}>
            Gebruik huidige koers: {formatEuro(suggestCents)}
          </Button>
        )}
        {type === 'reward' && date !== todayIso() && (
          <p className="text-sm text-slate-500 dark:text-slate-400">Vul de waarde in euro in op de dag van ontvangst (bv. uit je factuur of de exchange).</p>
        )}
        {(type === 'koop' || type === 'verkoop' || type === 'swap') && <MoneyField label="Fee in euro" cents={fee ?? null} onCents={setFee} />}
        {walletSelect(walletId, setWalletId, 'from', type === 'transfer' ? 'Van wallet' : 'Wallet')}
        {type === 'transfer' && (
          <>
            {walletSelect(toWalletId, setToWalletId, 'to', 'Naar wallet')}
            <DecField label="Netwerkfee (in munten)" value={feeQty ?? ''} onValue={setFeeQty} unit={sym(assetId)} />
          </>
        )}
        <DateField label="Datum" value={date} onValue={setDate} />
        <Field label="Notitie" value={note} onChange={(e) => setNote(e.target.value)} />
        {error && <Banner level="error">{error}</Banner>}
        <Button type="submit" disabled={!valid}>
          Bewaren
        </Button>
      </form>
      {id && (
        <Button
          variant="ghost"
          className="!text-red-700 dark:!text-red-400"
          onClick={async () => {
            if (!window.confirm('Deze transactie verwijderen?')) return
            await deleteCryptoTx(id)
            goBack('/crypto')
          }}
        >
          Verwijderen
        </Button>
      )}

      {picker && (
        <AssetPickerSheet
          title={picker === 'from' ? 'Munt kiezen' : 'Ontvangen munt'}
          onClose={() => setPicker(null)}
          onPick={(a: CryptoAsset) => {
            if (picker === 'from') setAssetId(a.id)
            else setToAssetId(a.id)
            setPicker(null)
          }}
        />
      )}
      {walletSheet && (
        <NewWalletSheet
          onClose={() => setWalletSheet(null)}
          onCreated={(wid) => {
            if (walletSheet === 'from') setWalletId(wid)
            else setToWalletId(wid)
            setWalletSheet(null)
          }}
        />
      )}
    </Page>
  )
}

export function NewWalletSheet({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState('')
  return (
    <Sheet title="Nieuwe wallet" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!name.trim()) return
          onCreated(await saveWallet(name, null))
        }}
      >
        <Field label="Naam" value={name} onChange={(e) => setName(e.target.value)} placeholder="Bv. Bitvavo, Ledger, MetaMask" autoFocus />
        <Banner level="warn">Enkel een naam. Vul hier nooit een seed phrase, private key of wachtwoord in.</Banner>
        <Button type="submit" disabled={!name.trim()}>
          Toevoegen
        </Button>
      </form>
    </Sheet>
  )
}
