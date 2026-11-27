import { useCallback, useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, countRows, hasUserData } from './db/db'
import { getAllSettings, type Settings } from './db/settings'
import { getStorageStatus, type StorageStatus } from './lib/storage'

export function useSettings(): Settings | undefined {
  return useLiveQuery(() => getAllSettings(db), [])
}

export function useCounts(): { counts: Record<string, number>; hasData: boolean } | undefined {
  return useLiveQuery(async () => {
    const counts = await countRows(db)
    return { counts, hasData: hasUserData(counts) }
  }, [])
}

export function useStorageStatus(): [StorageStatus | undefined, () => void] {
  const [status, setStatus] = useState<StorageStatus>()
  const refresh = useCallback(() => {
    void getStorageStatus().then(setStatus)
  }, [])
  useEffect(refresh, [refresh])
  return [status, refresh]
}
