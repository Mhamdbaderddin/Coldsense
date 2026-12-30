const OFFLINE_AFTER_MS = 30 * 60 * 1000

export function isOffline(savedAt: number, now = Date.now()): boolean {
  if (!savedAt) {
    return false
  }
  return now - savedAt > OFFLINE_AFTER_MS
}
