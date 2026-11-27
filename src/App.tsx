import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { db } from './db/db'
import { getSetting, setSetting } from './db/settings'
import { requestPersistence } from './lib/storage'
import { navigate, useRoute } from './router'
import { Backup } from './screens/Backup'
import { Dashboard } from './screens/Dashboard'
import { Meer } from './screens/Meer'
import { Opslag } from './screens/Opslag'
import { NotFound, Verkoop, Voorraad } from './screens/Placeholders'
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

  let screen
  switch (route) {
    case '/dashboard':
      screen = <Dashboard />
      break
    case '/voorraad':
      screen = <Voorraad />
      break
    case '/verkoop':
      screen = <Verkoop />
      break
    case '/meer':
      screen = <Meer />
      break
    case '/meer/backup':
      screen = <Backup />
      break
    case '/meer/opslag':
      screen = <Opslag />
      break
    default:
      screen = <NotFound />
  }

  return (
    <>
      <UpdateBanner />
      <main>{screen}</main>
      <BottomNav route={route} onAdd={() => setSheet(true)} />
      {sheet && <AddSheet onClose={() => setSheet(false)} />}
    </>
  )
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

const ADD_ACTIONS: { label: string; icon: IconName; phase: string }[] = [
  { label: 'Nieuw item (snel)', icon: 'camera', phase: 'b' },
  { label: 'Verkoop registreren', icon: 'tag', phase: 'b' },
  { label: 'Saldo aanpassen', icon: 'bank', phase: 'c' },
  { label: 'Inkomst', icon: 'cash', phase: 'c' },
  { label: 'Crypto-transactie', icon: 'coin', phase: 'd' },
  { label: 'Connectie of kennis', icon: 'people', phase: 'f' },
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
              disabled
              className="flex min-h-24 flex-col items-start justify-between rounded-2xl bg-slate-100 p-3 text-left disabled:opacity-60 dark:bg-slate-800"
            >
              <Icon name={a.icon} />
              <span>
                <span className="block font-semibold leading-tight">{a.label}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">fase {a.phase}</span>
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
