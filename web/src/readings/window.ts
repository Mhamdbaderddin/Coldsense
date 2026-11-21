export type TimeWindow = 'all' | 'day' | 'week' | 'custom'

export function withinWindow(
  savedAt: number,
  choice: TimeWindow,
  from: string,
  to: string,
  now = Date.now(),
): boolean {
  if (choice === 'all') {
    return true
  }
  if (!savedAt) {
    return false
  }
  if (choice === 'day') {
    return savedAt >= now - 24 * 60 * 60 * 1000
  }
  if (choice === 'week') {
    return savedAt >= now - 7 * 24 * 60 * 60 * 1000
  }
  const start = from ? new Date(`${from}T00:00:00`).getTime() : Number.NEGATIVE_INFINITY
  const end = to ? new Date(`${to}T23:59:59`).getTime() : Number.POSITIVE_INFINITY
  if (Number.isNaN(start) || Number.isNaN(end)) {
    return true
  }
  return savedAt >= start && savedAt <= end
}
