import { useState } from 'react'
import { buildExport, type ExportKind } from '../lib/exports'
import { downloadBytes } from '../lib/share'
import { Banner, Button, Card, Page } from '../ui/kit'

const KINDS: { kind: ExportKind; label: string }[] = [
  { kind: 'items', label: 'Voorraad (items)' },
  { kind: 'sales', label: 'Verkopen met winst' },
  { kind: 'listings', label: 'Listings' },
  { kind: 'incomes', label: 'Inkomsten (alle bronnen)' },
  { kind: 'bank', label: 'Banktransacties' },
  { kind: 'crypto', label: 'Crypto-transacties' },
  { kind: 'network', label: 'Netwerk en kennis' },
]

export function Export() {
  const [msg, setMsg] = useState<string | null>(null)
  async function run(kind: ExportKind) {
    const r = await buildExport(kind)
    const bytes = new TextEncoder().encode(r.csv)
    const file = new File([bytes], r.filename, { type: 'text/csv' })
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: r.filename })
        setMsg(`${r.rows} rijen gedeeld.`)
        return
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
      }
    }
    downloadBytes(new Uint8Array(bytes), r.filename, 'text/csv')
    setMsg(`${r.rows} rijen gedownload als ${r.filename}.`)
  }
  return (
    <Page title="CSV-export" back="/meer">
      <Card>
        <p className="mb-4 text-[15px] text-slate-600 dark:text-slate-400">
          Voor Excel of Google Sheets: puntkomma als scheidingsteken, bedragen met decimale komma, datums als dd/mm/jjjj. Een CSV is
          <strong> niet versleuteld</strong>. Gebruik voor bewaren de backup.
        </p>
        <div className="space-y-2">
          {KINDS.map((k) => (
            <Button key={k.kind} variant="secondary" icon="file" onClick={() => void run(k.kind)}>
              {k.label}
            </Button>
          ))}
        </div>
      </Card>
      {msg && <Banner level="ok">{msg}</Banner>}
    </Page>
  )
}
