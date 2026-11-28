import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { db } from './db/db'
import { getSetting, setSetting } from './db/settings'
import { requestPersistence } from './lib/storage'
import { match, navigate, useRoute, type Match } from './router'
import { Backup } from './screens/Backup'
import { Dashboard } from './screens/Dashboard'
import { Export } from './screens/Export'
import { Meer } from './screens/Meer'
import { Opslag } from './screens/Opslag'
import { NotFound } from './screens/Placeholders'
import { BulkSplit } from './screens/voorraad/Bulk'
import { ItemDetail } from './screens/voorraad/Detail'
import { ItemEdit } from './screens/voorraad/Edit'
import { VoorraadList } from './screens/voorraad/List'
import { QuickAdd } from './screens/voorraad/QuickAdd'
import { ListingForm } from './screens/verkoop/ListingForm'
import { VerkoopOverview } from './screens/verkoop/Overview'
import { SaleDetail } from './screens/verkoop/SaleDetail'
import { SaleForm } from './screens/verkoop/SaleForm'
import { AccountDetail } from './screens/bank/AccountDetail'
import { AccountForm } from './screens/bank/AccountForm'
import { BankOverview } from './screens/bank/BankOverview'
import { BankImport } from './screens/bank/Import'
import { Indelen, TxDetail } from './screens/bank/TxDetail'
import { IncomeForm } from './screens/inkomsten/IncomeForm'
import { AssetDetail } from './screens/crypto/AssetDetail'
import { CoinsList, WalletsList } from './screens/crypto/CoinsWallets'
import { CryptoImport } from './screens/crypto/CryptoImport'
import { CryptoOverview } from './screens/crypto/CryptoOverview'
import { CryptoTxForm } from './screens/crypto/CryptoTxForm'
import { AllCryptoTx } from './screens/crypto/TxList'
import { ConnectionDetail, ConnectionForm, NetwerkList } from './screens/network/Netwerk'
import { KennisList, KnowledgeDetail, KnowledgeForm } from './screens/network/Kennis'
import type { KnowledgeKind } from './db/types'
import { Inkomsten } from './screens/inkomsten/Inkomsten'
import { SourceForm, SourcesList } from './screens/inkomsten/Sources'
import { Icon, type IconName } from './ui/icons'
import { Banner, Button, cx } from './ui/kit'

type DbState = { status: 'loading' } | { status: 'ready' } | { status: 'error'; message: string }

export function App() {
  const [dbState, setDbState] = useState<DbState>({ status: 'loading' })

  useEffect(() => {
    db.open()
      .then(async () => {
        setDbState({ status: 'ready' })
        // Persistente opslag aanvragen bij elke start zolang ze niet actief is.
        if (navigator.storage?.persisted && !(await navigator.storage.persisted())) {
          await requestPersistence()
          if (!(await getSetting('persistRequestedAt'))) await setSetting('persistRequestedAt', new Date().toISOString())
        }
      })
      .catch((e: unknown) => {
        const name = e instanceof Error ? e.name : ''
        setDbState({
          status: 'error',
          message:
            name === 'VersionError'
              ? 'De opgeslagen data hoort bij een nieuwere versie van de app. Vernieuw de pagina. Er werd niets gewist.'
              : `De lokale database kon niet geopend worden (${e instanceof Error ? e.message : String(e)}). Er werd niets gewist.`,
        })
      })
  }, [])

  if (dbState.status === 'error') {
    return (
      <div className="mx-auto max-w-md p-4 pt-10">
        <Banner level="error">{dbState.message}</Banner>
      </div>
    )
  }
  if (dbState.status === 'loading') return null

  return <Shell />
}

function Shell() {
  const route = useRoute()
  const [sheet, setSheet] = useState(false)

  const screen = renderRoute(route)

  return (
    <>
      <UpdateBanner />
      <main>{screen}</main>
      <BottomNav route={route} onAdd={() => setSheet(true)} />
      {sheet && <AddSheet onClose={() => setSheet(false)} />}
    </>
  )
}

function renderRoute(route: string) {
  const path = route.split('?')[0]
  switch (path) {
    case '/dashboard':
      return <Dashboard />
    case '/voorraad':
      return <VoorraadList />
    case '/voorraad/nieuw':
      return <QuickAdd key={route} />
    case '/voorraad/bulk':
      return <BulkSplit />
    case '/verkoop':
      return <VerkoopOverview />
    case '/verkoop/verkocht':
      return <SaleForm key={route} itemId={match(route, '/verkoop/verkocht')!.query.get('item')} />
    case '/verkoop/listing/nieuw':
      return <ListingForm key={route} listingId={null} itemId={match(route, '/verkoop/listing/nieuw')!.query.get('item')} />
    case '/meer':
      return <Meer />
    case '/meer/backup':
      return <Backup />
    case '/meer/opslag':
      return <Opslag />
    case '/meer/export':
      return <Export />
    case '/bank':
      return <BankOverview />
    case '/bank/nieuw':
      return <AccountForm id={null} />
    case '/bank/indelen':
      return <Indelen />
    case '/bank/import':
      return <BankImport key={route} accountId={match(route, '/bank/import')!.query.get('account')} />
    case '/inkomsten':
      return <Inkomsten />
    case '/inkomsten/nieuw':
      return <IncomeForm key={route} id={null} sourceId={match(route, '/inkomsten/nieuw')!.query.get('bron')} />
    case '/inkomsten/bronnen':
      return <SourcesList />
    case '/crypto':
      return <CryptoOverview />
    case '/crypto/tx/nieuw': {
      const q = match(route, '/crypto/tx/nieuw')!.query
      return <CryptoTxForm key={route} id={null} assetId={q.get('munt')} type={q.get('type') === 'reward' ? 'reward' : null} sourceId={q.get('bron')} />
    }
    case '/crypto/transacties':
      return <AllCryptoTx />
    case '/crypto/munten':
      return <CoinsList />
    case '/crypto/wallets':
      return <WalletsList />
    case '/crypto/import':
      return <CryptoImport />
    case '/netwerk':
      return <NetwerkList />
    case '/netwerk/nieuw':
      return <ConnectionForm key={route} id={null} />
    case '/kennis':
      return <KennisList />
    case '/kennis/nieuw':
      return <KnowledgeForm key={route} id={null} kind={(match(route, '/kennis/nieuw')!.query.get('soort') as KnowledgeKind | null) ?? null} />
    case '/inkomsten/bron/nieuw':
      return <SourceForm key={route} id={null} fromTx={match(route, '/inkomsten/bron/nieuw')!.query.get('tx')} />
  }
  let m: Match | null
  if ((m = match(route, '/netwerk/:id/bewerk'))) return <ConnectionForm key={m.params.id} id={m.params.id} />
  if ((m = match(route, '/netwerk/:id'))) return <ConnectionDetail key={m.params.id} id={m.params.id} />
  if ((m = match(route, '/kennis/:id/bewerk'))) return <KnowledgeForm key={m.params.id} id={m.params.id} kind={null} />
  if ((m = match(route, '/kennis/:id'))) return <KnowledgeDetail key={m.params.id} id={m.params.id} />
  if ((m = match(route, '/crypto/tx/:id'))) return <CryptoTxForm key={m.params.id} id={m.params.id} assetId={null} />
  if ((m = match(route, '/crypto/munt/:id'))) return <AssetDetail key={m.params.id} id={m.params.id} />
  if ((m = match(route, '/bank/tx/:id'))) return <TxDetail key={m.params.id} id={m.params.id} />
  if ((m = match(route, '/bank/:id/bewerk'))) return <AccountForm key={m.params.id} id={m.params.id} />
  if ((m = match(route, '/bank/:id'))) return <AccountDetail key={m.params.id} id={m.params.id} />
  if ((m = match(route, '/inkomsten/bron/:id'))) return <SourceForm key={m.params.id} id={m.params.id} fromTx={null} />
  if ((m = match(route, '/inkomsten/:id'))) return <IncomeForm key={m.params.id} id={m.params.id} sourceId={null} />
  if ((m = match(route, '/voorraad/:id/bewerk'))) return <ItemEdit key={m.params.id} id={m.params.id} />
  if ((m = match(route, '/voorraad/:id'))) return <ItemDetail key={m.params.id} id={m.params.id} />
  if ((m = match(route, '/verkoop/listing/:id'))) return <ListingForm key={m.params.id} listingId={m.params.id} itemId={null} />
  if ((m = match(route, '/verkoop/:id'))) return <SaleDetail key={m.params.id} id={m.params.id} />
  return <NotFound />
}

const TABS: { path: string; label: string; icon: IconName }[] = [
  { path: '/dashboard', label: 'Dashboard', icon: 'home' },
  { path: '/voorraad', label: 'Voorraad', icon: 'box' },
  { path: '/verkoop', label: 'Verkoop', icon: 'tag' },
  { path: '/meer', label: 'Meer', icon: 'menu' },
]

function BottomNav({ route, onAdd }: { route: string; onAdd: () => void }) {
  const tab = (t: (typeof TABS)[number]) => {
    const active = route === t.path || route.startsWith(`${t.path}/`)
    return (
      <button
        key={t.path}
        type="button"
        onClick={() => navigate(t.path)}
        aria-current={active ? 'page' : undefined}
        className={cx(
          'flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium',
          active ? 'text-brand-800 dark:text-brand-100' : 'text-slate-500 dark:text-slate-400',
        )}
      >
        <Icon name={t.icon} strokeWidth={active ? 2.3 : 1.8} />
        {t.label}
      </button>
    )
  }
  return (
    <nav
      aria-label="Hoofdnavigatie"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 pb-safe backdrop-blur dark:border-slate-800 dark:bg-slate-900/95"
    >
      <div className="mx-auto flex max-w-md items-stretch">
        {TABS.slice(0, 2).map(tab)}
        <div className="flex flex-1 items-center justify-center">
          <button
            type="button"
            onClick={onAdd}
            aria-label="Toevoegen"
            className="-mt-6 grid h-16 w-16 place-items-center rounded-full bg-brand-800 text-white shadow-lg ring-4 ring-slate-50 active:scale-95 dark:ring-slate-950"
          >
            <Icon name="plus" width={32} height={32} strokeWidth={2.4} />
          </button>
        </div>
        {TABS.slice(2).map(tab)}
      </div>
    </nav>
  )
}

const ADD_ACTIONS: { label: string; icon: IconName; phase?: string; href?: string }[] = [
  { label: 'Nieuw item (snel)', icon: 'camera', href: '/voorraad/nieuw' },
  { label: 'Verkoop registreren', icon: 'tag', href: '/verkoop/verkocht' },
  { label: 'Saldo aanpassen', icon: 'bank', href: '/bank' },
  { label: 'Inkomst', icon: 'cash', href: '/inkomsten/nieuw' },
  { label: 'Crypto-transactie', icon: 'coin', href: '/crypto/tx/nieuw' },
  { label: 'Connectie of kennis', icon: 'people', href: '/netwerk/nieuw' },
]

function AddSheet({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-30" role="dialog" aria-modal="true" aria-label="Toevoegen">
      <button type="button" aria-label="Sluiten" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 mx-auto max-w-md rounded-t-3xl bg-white p-4 pb-safe dark:bg-slate-900">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
        <h2 className="mb-2 px-1 text-lg font-semibold">Toevoegen</h2>
        <div className="grid grid-cols-2 gap-3">
          {ADD_ACTIONS.map((a) => (
            <button
              key={a.label}
              type="button"
              disabled={!a.href}
              onClick={() => {
                if (!a.href) return
                onClose()
                navigate(a.href)
              }}
              className={cx(
                'flex min-h-24 flex-col items-start justify-between rounded-2xl p-3 text-left disabled:opacity-50 active:scale-[.98]',
                a.href ? 'bg-brand-50 text-brand-900 ring-1 ring-brand-100 dark:bg-brand-900 dark:text-brand-50 dark:ring-brand-800' : 'bg-slate-100 dark:bg-slate-800',
              )}
            >
              <Icon name={a.icon} />
              <span>
                <span className="block font-semibold leading-tight">{a.label}</span>
                {a.phase && <span className="text-xs text-slate-500 dark:text-slate-400">fase {a.phase}</span>}
              </span>
            </button>
          ))}
        </div>
        <div className="mt-4 mb-2">
          <Button variant="secondary" onClick={onClose}>
            Sluiten
          </Button>
        </div>
      </div>
    </div>
  )
}

function UpdateBanner() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW()
  if (!needRefresh) return null
  return (
    <div className="fixed inset-x-0 top-0 z-40 mx-auto max-w-md p-3 pt-safe">
      <Banner level="info" action={<Button onClick={() => void updateServiceWorker(true)}>Nu vernieuwen</Button>}>
        Er is een nieuwe versie van de app. Je data blijft behouden.
      </Banner>
    </div>
  )
}
