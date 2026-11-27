import { daysBetween, formatDateTime, relativeDays } from './dates'

export const BACKUP_MAX_AGE_DAYS = 7

export type Level = 'ok' | 'info' | 'warn'

export interface BackupReminder {
  level: Level
  days: number | null
  message: string
}

/** Melding over de laatste backup. "Ouder dan 7 dagen" = meer dan 7×24 uur. */
export function backupReminder(
  lastBackupAt: string | undefined,
  hasData: boolean,
  now: Date = new Date(),
): BackupReminder {
  if (!lastBackupAt) {
    return hasData
      ? { level: 'warn', days: null, message: 'Je hebt nog nooit een backup gemaakt.' }
      : { level: 'info', days: null, message: 'Nog geen backup. Maak er een zodra je data invoert.' }
  }
  const ageMs = now.getTime() - new Date(lastBackupAt).getTime()
  const days = daysBetween(lastBackupAt, now)
  const when = `${formatDateTime(lastBackupAt)} (${relativeDays(days)})`
  if (ageMs > BACKUP_MAX_AGE_DAYS * 86_400_000) {
    return { level: 'warn', days, message: `Laatste backup is ouder dan ${BACKUP_MAX_AGE_DAYS} dagen: ${when}.` }
  }
  return { level: 'ok', days, message: `Laatste backup: ${when}.` }
}
