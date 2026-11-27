import { useState } from 'react'
import { applyBackup, createBackupFile, markBackupDone, MIN_PASSWORD_LENGTH, readBackupFile, type BackupFile, type BackupPreview } from '../backup/backup'
import { BackupError } from '../backup/crypto'
import { backupReminder } from '../lib/attention'
import { formatDateTime } from '../lib/dates'
import { formatBytes } from '../lib/money'
import { canShareFiles, downloadBytes, shareBackup } from '../lib/share'
import { useCounts, useSettings } from '../hooks'
import { Icon } from '../ui/icons'
import { Banner, Button, Card, Field, Page, SectionTitle } from '../ui/kit'

const LABELS: Record<string, [string, string]> = {
  items: ['item', 'items'],
  photos: ["foto", "foto's"],
  listings: ['listing', 'listings'],
  sales: ['verkoop', 'verkopen'],
  accounts: ['rekening', 'rekeningen'],
  bankTransactions: ['banktransactie', 'banktransacties'],
  incomes: ['inkomst', 'inkomsten'],
  cryptoTx: ['cryptotransactie', 'cryptotransacties'],
  connections: ['connectie', 'connecties'],
  knowledge: ['kennisitem', 'kennisitems'],
}

function summary(counts: Record<string, number>): string {
  const parts = Object.entries(LABELS)
    .filter(([k]) => (counts[k] ?? 0) > 0)
    .map(([k, [one, many]]) => `${counts[k]} ${counts[k] === 1 ? one : many}`)
  return parts.length ? parts.join(', ') : 'geen gegevens'
}

function errorText(e: unknown): string {
  if (e instanceof BackupError) return e.message
  if (e instanceof Error) return e.message
  return 'Onbekende fout.'
}

function passwordHint(pw: string): string {
  if (!pw) return `Minstens ${MIN_PASSWORD_LENGTH} tekens. Tip: een zin van 4 of meer woorden.`
  if (pw.length < MIN_PASSWORD_LENGTH) return `Nog ${MIN_PASSWORD_LENGTH - pw.length} tekens.`
  if (pw.length < 16) return 'Oké. Langer is sterker.'
  return 'Sterk.'
}

export function Backup() {
  const settings = useSettings()
  const data = useCounts()
  const reminder = settings && data ? backupReminder(settings.lastBackupAt, data.hasData) : undefined

  return (
    <Page title="Backup en herstel" back="/meer">
      {reminder && <Banner level={reminder.level}>{reminder.message}</Banner>}
      <CreateBackup />
      <RestoreBackup hasData={data?.hasData ?? false} />
    </Page>
  )
}

function CreateBackup() {
  const [pw1, setPw1] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [file, setFile] = useState<BackupFile | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const shareable = canShareFiles()

  const valid = pw1.length >= MIN_PASSWORD_LENGTH && pw1 === pw2

  async function create() {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      setFile(await createBackupFile(pw1))
      setPw1('')
      setPw2('')
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  async function deliver(how: 'share' | 'download') {
    if (!file) return
    setError(null)
    try {
      const r = how === 'share' ? await shareBackup(file.bytes, file.filename) : downloadBytes(file.bytes, file.filename)
      if (r === 'cancelled') return
      await markBackupDone(file.createdAt)
      setDone(
        r === 'shared'
          ? 'Gedeeld. Controleer in je cloudapp dat het bestand er staat.'
          : 'Gedownload naar je map Downloads. Zet het bestand ook in je cloudopslag.',
      )
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <Card>
      <SectionTitle>Backup maken</SectionTitle>
      {!file ? (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (valid && !busy) void create()
          }}
        >
          <p className="text-[15px] leading-snug text-slate-600 dark:text-slate-400">
            Alles, inclusief foto's, in één bestand dat versleuteld is met een wachtwoord. Zonder dat wachtwoord kan
            niemand het openen, ook jij niet: bewaar het goed (bijvoorbeeld in je wachtwoordmanager).
          </p>
          <Field
            label="Backupwachtwoord"
            type="password"
            autoComplete="new-password"
            value={pw1}
            onChange={(e) => setPw1(e.target.value)}
            hint={passwordHint(pw1)}
          />
          <Field
            label="Herhaal wachtwoord"
            type="password"
            autoComplete="new-password"
            value={pw2}
            onChange={(e) => setPw2(e.target.value)}
            hint={pw2 && pw1 !== pw2 ? 'De wachtwoorden zijn niet gelijk.' : undefined}
          />
          <Button type="submit" icon="disk" disabled={!valid || busy}>
            {busy ? 'Bezig met versleutelen…' : 'Maak backup'}
          </Button>
        </form>
      ) : (
        <div className="space-y-3">
          <Banner level="ok">
            <strong>Backup klaar</strong> ({formatBytes(file.bytes.length)}): {summary(file.counts)}.
            <br />
            Bewaar het bestand nu in je cloudopslag.
          </Banner>
          {shareable && (
            <Button icon="file" onClick={() => void deliver('share')}>
              Delen naar cloud…
            </Button>
          )}
          <Button variant={shareable ? 'secondary' : 'primary'} onClick={() => void deliver('download')}>
            Download
          </Button>
          {done && <Banner level="ok">{done}</Banner>}
          <Button variant="ghost" onClick={() => { setFile(null); setDone(null) }}>
            Nieuwe backup maken
          </Button>
        </div>
      )}
      {error && <div className="mt-3"><Banner level="error">{error}</Banner></div>}
    </Card>
  )
}

function RestoreBackup({ hasData }: { hasData: boolean }) {
  const [bytes, setBytes] = useState<Uint8Array | null>(null)
  const [fileName, setFileName] = useState('')
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<BackupPreview | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [restored, setRestored] = useState(false)

  async function pick(f: File | undefined) {
    setPreview(null)
    setError(null)
    setRestored(false)
    setConfirm(false)
    if (!f) return
    setFileName(f.name)
    setBytes(new Uint8Array(await f.arrayBuffer()))
  }

  async function check() {
    if (!bytes) return
    setBusy(true)
    setError(null)
    try {
      setPreview(await readBackupFile(bytes, pw))
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  async function restore() {
    if (!preview) return
    setBusy(true)
    setError(null)
    try {
      await applyBackup(preview)
      setRestored(true)
      setPreview(null)
      setBytes(null)
      setPw('')
    } catch (e) {
      setError(`Herstellen mislukt, je huidige data is niet gewijzigd. (${errorText(e)})`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <SectionTitle>Herstellen uit backup</SectionTitle>
      <div className="space-y-4">
        <label className="flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-100 px-4 font-semibold ring-1 ring-slate-300 active:scale-[.98] dark:bg-slate-800 dark:ring-slate-700">
          <Icon name="file" />
          <span className="truncate">{fileName ? `Gekozen: ${fileName}` : 'Kies backupbestand'}</span>
          <input
            type="file"
            accept=".avault,.txt,application/octet-stream,text/plain"
            onChange={(e) => void pick(e.target.files?.[0])}
            className="sr-only"
          />
        </label>
        {bytes && !preview && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (pw && !busy) void check()
            }}
          >
            <Field
              label={`Wachtwoord voor ${fileName}`}
              type="password"
              autoComplete="current-password"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
            />
            <Button type="submit" variant="secondary" disabled={!pw || busy}>
              {busy ? 'Bezig met ontsleutelen…' : 'Controleer backup'}
            </Button>
          </form>
        )}
        {preview && (
          <div className="space-y-4">
            <Banner level="info">
              Backup van <strong>{formatDateTime(preview.header.createdAt)}</strong> is in orde: {summary(preview.counts)}.
            </Banner>
            <Banner level="warn">
              Herstellen <strong>vervangt alle huidige data</strong> op dit toestel.
              {hasData && ' Maak hierboven eerst een backup van je huidige data als je twijfelt.'}
            </Banner>
            <label className="flex min-h-12 items-center gap-3">
              <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="h-6 w-6 accent-red-700" />
              <span>Ja, vervang alle huidige data</span>
            </label>
            <Button variant="danger" disabled={!confirm || busy} onClick={() => void restore()}>
              {busy ? 'Bezig…' : 'Vervang data door backup'}
            </Button>
          </div>
        )}
        {restored && <Banner level="ok">Hersteld. Alle data uit de backup staat terug op dit toestel.</Banner>}
        {error && <Banner level="error">{error}</Banner>}
      </div>
    </Card>
  )
}
