import { armor } from '../backup/crypto'

export type DeliverResult = 'shared' | 'downloaded' | 'cancelled'

function fileOf(bytes: Uint8Array<ArrayBuffer>, name: string, type: string): File {
  return new File([bytes], name, { type })
}

export function canShareFiles(): boolean {
  if (typeof navigator === 'undefined' || !navigator.canShare) return false
  try {
    const probeBin = fileOf(new Uint8Array(new ArrayBuffer(1)), 'x.avault', 'application/octet-stream')
    const probeTxt = new File(['x'], 'x.txt', { type: 'text/plain' })
    return navigator.canShare({ files: [probeBin] }) || navigator.canShare({ files: [probeTxt] })
  } catch {
    return false
  }
}

/**
 * Open het deelmenu (Drive, OneDrive, …). Kan het toestel geen binair bestand
 * delen, dan delen we de tekstversie (.avault.txt) — die kan ook hersteld
 * worden. Moet rechtstreeks vanuit een tik worden aangeroepen.
 */
export async function shareBackup(bytes: Uint8Array<ArrayBuffer>, filename: string): Promise<DeliverResult> {
  const bin = fileOf(bytes, filename, 'application/octet-stream')
  let file: File = bin
  if (!navigator.canShare?.({ files: [bin] })) {
    file = new File([armor(bytes)], `${filename}.txt`, { type: 'text/plain' })
    if (!navigator.canShare?.({ files: [file] })) throw new Error('Delen van bestanden wordt niet ondersteund.')
  }
  try {
    await navigator.share({ files: [file], title: 'Asset Vault backup' })
    return 'shared'
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
    throw e
  }
}

export function downloadBytes(bytes: Uint8Array<ArrayBuffer>, filename: string, type = 'application/octet-stream'): DeliverResult {
  const url = URL.createObjectURL(new Blob([bytes], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return 'downloaded'
}
