import type { UserRole } from '../auth/session'
import type { LocationType } from '../locations/locations'
import type { ReadingOutcome } from '../readings/readings'

export type Tone = ReadingOutcome | 'waiting'

export const TONE_LABEL: Record<Tone, string> = {
  ok: 'OK',
  minor: 'Minor',
  critical: 'Critical',
  'no-food': 'No food',
  waiting: 'Waiting',
}

// Leaflet draws outside our stylesheet, so the map needs the colours as values.
export const TONE_COLOR: Record<Tone, string> = {
  ok: '#12805c',
  minor: '#c27803',
  critical: '#c8102e',
  'no-food': '#56617a',
  waiting: '#1d3fa8',
}

export const ROLE_LABEL: Record<UserRole, string> = {
  owner: 'Owner',
  warehouseStaff: 'Warehouse staff',
  driver: 'Driver',
}

export const TYPE_LABEL: Record<LocationType, string> = {
  warehouse: 'Warehouse',
  booth: 'Store',
  truck: 'Truck',
}

export function when(ms: number): string {
  if (!ms) {
    return 'Just now'
  }
  return new Date(ms).toLocaleString([], {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function ago(ms: number, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - ms) / 60000))
  if (!ms || minutes < 1) {
    return 'just now'
  }
  if (minutes < 60) {
    return `${minutes} min ago`
  }
  const hours = Math.round(minutes / 60)
  if (hours < 48) {
    return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`
  }
  return `${Math.round(hours / 24)} days ago`
}
