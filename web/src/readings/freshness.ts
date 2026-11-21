const OFFLINE_AFTER_MS = 30 * 60 * 1000

export function lastReadingLine(savedAt: number, now = Date.now()): string {
  if (!savedAt) {
    return 'Last reading just now'
  }
  const minutes = Math.max(0, Math.round((now - savedAt) / 60000))
  if (minutes < 1) {
    return 'Last reading just now'
  }
  if (minutes < 60) {
    return `Last reading ${minutes} min ago`
  }
  const hours = Math.round(minutes / 60)
  if (hours < 48) {
    return `Last reading ${hours} ${hours === 1 ? 'hour' : 'hours'} ago`
  }
  const days = Math.round(hours / 24)
  return `Last reading ${days} days ago`
}

export function isOffline(savedAt: number, now = Date.now()): boolean {
  if (!savedAt) {
    return false
  }
  return now - savedAt > OFFLINE_AFTER_MS
}
