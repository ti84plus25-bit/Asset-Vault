import { useState } from 'react'
import { db } from '../db/db'
import { setSetting } from '../db/settings'
import { formatBytes } from '../lib/money'
import { requestPersistence } from '../lib/storage'
import { useCounts, useStorageStatus } from '../hooks'
import { loadDemoData } from '../db/demo'
import { Banner, Button, Card, Page, SectionTitle } from '../ui/kit'

function DemoCard() {
  const data = useCounts()
  const [msg, setMsg] = useState<{ level: 'ok' | 'error'; text: string } | null>(null)
  if (!data || ((data.counts.items ?? 0) > 0 && !msg)) return null
  return (
    <Card>
      <SectionTitle>Demodata</SectionTitle>
      <p className="mb-3 text-[15px] text-slate-600 dark:text-slate-400">
        Probeer de app met een paar verzonnen items, listings en verkopen. Wis ze daarna door de items te verwijderen, of herstel een
        lege backup.
      </p>
      <Button
        variant="secondary"
        disabled={msg?.level === 'ok'}
        onClick={async () => {
          try {
            await loadDemoData()
            setMsg({ level: 'ok', text: 'Demodata geladen. Kijk bij Voorraad en Verkoop.' })
          } catch (e) {
            setMsg({ level: 'error', text: e instanceof Error ? e.message : 'Mislukt' })
          }
        }}
      >
        Demodata laden
      </Button>
      {msg && (
        <div className="mt-3">
          <Banner level={msg.level}>{msg.text}</Banner>
        </div>
      )}
    </Card>
  )
}

export function Opslag() {
  const [status, refresh] = useStorageStatus()
  const [asked, setAsked] = useState<boolean | null>(null)

  async function ask() {
    const r = await requestPersistence()
    await setSetting('persistRequestedAt', new Date().toISOString())
    setAsked(r)
    refresh()
  }

  return (
    <Page title="Opslag en privacy" back="/meer">
      <Card>
        <SectionTitle>Persistente opslag</SectionTitle>
        {!status ? (
          <p>Even kijken…</p>
        ) : !status.supported ? (
          <Banner level="error">Deze browser ondersteunt geen opslagbeheer. Gebruik Chrome op Android.</Banner>
        ) : status.persisted ? (
          <Banner level="ok">
            <strong>Actief.</strong> De browser wist je data niet automatisch, ook niet als het toestel vol raakt.
          </Banner>
        ) : (
          <div className="space-y-3">
            <Banner level="warn">
              <strong>Niet actief.</strong> Chrome mag de data wissen bij plaatsgebrek. Installeer de app op je beginscherm
              (menu ⋮ → <em>App installeren</em>) en vraag het daarna opnieuw aan.
            </Banner>
            <Button onClick={ask}>Persistente opslag aanvragen</Button>
            {asked === false && (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Chrome heeft het (nog) niet toegestaan. Dat beslist Chrome zelf, meestal lukt het na installatie.
              </p>
            )}
          </div>
        )}
        {status?.usage != null && status.quota != null && (
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
            In gebruik: {formatBytes(status.usage)} van {formatBytes(status.quota)} beschikbaar.
          </p>
        )}
      </Card>

      <Card>
        <SectionTitle>Privacy</SectionTitle>
        <ul className="list-disc space-y-2 pl-5 text-[15px] leading-snug">
          <li>Alle data en foto's blijven op dit toestel. Er is geen server, geen account en geen analytics.</li>
          <li>Enkel crypto-koersen worden later opgehaald bij CoinGecko (alleen de namen van de munten, geen bedragen).</li>
          <li>Bewaar hier nooit bankwachtwoorden, seed phrases of private keys.</li>
          <li>
            Wis je de sitegegevens van Chrome, dan is alles weg. Je enige vangnet is een recente backup.
          </li>
        </ul>
      </Card>

      <DemoCard />

      <Card>
        <SectionTitle>Versie</SectionTitle>
        <dl className="grid grid-cols-2 gap-y-1 text-[15px]">
          <dt className="text-slate-500 dark:text-slate-400">App</dt>
          <dd>{__APP_VERSION__}</dd>
          <dt className="text-slate-500 dark:text-slate-400">Build</dt>
          <dd>{__BUILD_DATE__}</dd>
          <dt className="text-slate-500 dark:text-slate-400">Dataschema</dt>
          <dd>v{db.verno}</dd>
        </dl>
      </Card>
    </Page>
  )
}
