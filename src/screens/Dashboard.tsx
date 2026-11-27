import { backupReminder } from '../lib/attention'
import { useCounts, useSettings, useStorageStatus } from '../hooks'
import { navigate } from '../router'
import { Banner, Button, Card, Page, SectionTitle } from '../ui/kit'

export function Dashboard() {
  const settings = useSettings()
  const data = useCounts()
  const [storage] = useStorageStatus()
  const reminder = settings && data ? backupReminder(settings.lastBackupAt, data.hasData) : undefined

  return (
    <Page title="Dashboard">
      <Card>
        <p className="text-sm text-slate-500 dark:text-slate-400">Totaal vermogen</p>
        <p className="mt-1 text-3xl font-bold tabular-nums">€ 0,00</p>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Bank, crypto en voorraad verschijnen hier zodra die modules klaar zijn.
        </p>
      </Card>

      <section>
        <SectionTitle>Aandachtspunten</SectionTitle>
        <div className="space-y-3">
          {reminder && reminder.level !== 'ok' && (
            <Banner
              level={reminder.level}
              action={
                <Button icon="disk" onClick={() => navigate('/meer/backup')}>
                  Naar backup
                </Button>
              }
            >
              {reminder.message}
            </Banner>
          )}
          {storage && storage.persisted === false && (
            <Banner
              level="warn"
              action={
                <Button variant="secondary" onClick={() => navigate('/meer/opslag')}>
                  Meer uitleg
                </Button>
              }
            >
              De opslag is nog niet persistent: de browser mag je data wissen als het toestel vol raakt. Installeer de app
              op je beginscherm.
            </Banner>
          )}
          {reminder?.level === 'ok' && storage?.persisted !== false && (
            <Banner level="ok">Alles in orde. {reminder.message}</Banner>
          )}
        </div>
      </section>
    </Page>
  )
}
