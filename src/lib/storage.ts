export interface StorageStatus {
  supported: boolean
  /** true = de browser verwijdert de data niet bij plaatsgebrek. */
  persisted: boolean | null
  usage: number | null
  quota: number | null
}

export async function getStorageStatus(): Promise<StorageStatus> {
  const sm = typeof navigator !== 'undefined' ? navigator.storage : undefined
  if (!sm) return { supported: false, persisted: null, usage: null, quota: null }
  const persisted = sm.persisted ? await sm.persisted().catch(() => null) : null
  const est = sm.estimate ? await sm.estimate().catch(() => undefined) : undefined
  return { supported: true, persisted, usage: est?.usage ?? null, quota: est?.quota ?? null }
}

/** Vraagt persistente opslag aan. Chrome beslist zelf (stil); een geïnstalleerde PWA krijgt het meestal. */
export async function requestPersistence(): Promise<boolean | null> {
  const sm = typeof navigator !== 'undefined' ? navigator.storage : undefined
  if (!sm?.persist) return null
  try {
    return await sm.persist()
  } catch {
    return null
  }
}
