import { useRef, useState } from 'react'
import type { NewPhoto } from '../db/repo'
import { processPhoto } from '../lib/image'
import { Icon } from './icons'
import { cx } from './kit'
import { Thumb } from './items'

/** Knoppen "Camera" en "Galerij"; foto's worden meteen verkleind. */
export function PhotoButtons({
  onPhotos,
  big,
}: {
  onPhotos: (p: NewPhoto[]) => void | Promise<void>
  big?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cam = useRef<HTMLInputElement>(null)
  const gal = useRef<HTMLInputElement>(null)

  async function handle(files: FileList | null) {
    if (!files?.length) return
    setBusy(true)
    setError(null)
    try {
      const out: NewPhoto[] = []
      for (const f of Array.from(files)) out.push(await processPhoto(f))
      await onPhotos(out)
    } catch {
      setError('Deze foto kon niet gelezen worden.')
    } finally {
      setBusy(false)
      if (cam.current) cam.current.value = ''
      if (gal.current) gal.current.value = ''
    }
  }

  const btn = cx(
    'flex flex-1 items-center justify-center gap-2 rounded-xl font-semibold active:scale-[.98]',
    big ? 'min-h-20 bg-brand-800 text-lg text-white' : 'min-h-13 bg-slate-100 ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-700',
  )
  return (
    <div>
      <div className="flex gap-2">
        <button type="button" className={btn} onClick={() => cam.current?.click()} disabled={busy}>
          <Icon name="camera" /> {busy ? 'Verwerken…' : 'Foto nemen'}
        </button>
        <button
          type="button"
          className={cx(btn, big && 'max-w-28 flex-none bg-slate-100 px-4 text-base text-slate-900 ring-1 ring-slate-300 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700')}
          onClick={() => gal.current?.click()}
          disabled={busy}
        >
          Galerij
        </button>
      </div>
      <input ref={cam} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-label="Foto nemen" onChange={(e) => void handle(e.target.files)} />
      <input ref={gal} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-label="Foto uit galerij" onChange={(e) => void handle(e.target.files)} />
      {error && <p className="mt-2 text-sm text-red-700 dark:text-red-400">{error}</p>}
    </div>
  )
}

export function PhotoStrip({ photos, onRemove }: { photos: { key: string; thumb: Blob }[]; onRemove?: (key: string) => void }) {
  if (!photos.length) return null
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {photos.map((p) => (
        <div key={p.key} className="relative">
          <Thumb blob={p.thumb} size={80} />
          {onRemove && (
            <button
              type="button"
              aria-label="Foto verwijderen"
              onClick={() => onRemove(p.key)}
              className="absolute -top-1 -right-1 grid h-7 w-7 place-items-center rounded-full bg-slate-900/80 text-sm text-white"
            >
              ✕
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
