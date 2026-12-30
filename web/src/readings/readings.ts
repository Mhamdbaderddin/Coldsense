import { judgeFoods, type FoodCheck, type Severity } from '../alerts/severity'
import { seesEveryPlace, type Viewer } from '../auth/viewer'
import { listStorage } from '../food/storage'
import type { LocationRecord } from '../locations/locations'
import { dbMessage, supabase } from '../lib/supabase'

export type ReadingOutcome = Severity | 'no-food'

export type ReadingSource = 'practice' | 'device'

export function sourceLabel(source: ReadingSource): string {
  return source === 'device' ? 'Real sensor' : 'Practice sensor'
}

export function sourceLine(sources: ReadingSource[]): string {
  const kinds = new Set(sources)
  if (kinds.size === 0) {
    return ''
  }
  if (kinds.size === 1) {
    return kinds.has('device')
      ? 'These readings came from the real sensor.'
      : 'These readings came from Practice sensor.'
  }
  return 'Some readings came from Practice sensor and some from the real sensor.'
}

export type ReadingRecord = {
  id: string
  locationId: string
  temperature: number
  humidity: number
  light: number
  outcome: ReadingOutcome
  source: ReadingSource
  savedAt: number
}

export type AlertRecord = {
  id: string
  locationId: string
  foodKey: string
  severity: 'minor' | 'critical'
  message: string
  action: string
  shelfLife: string
  aiExplanation: string
  offline: boolean
  status: 'new' | 'closed'
  // Null when the alert is not about a reading, such as a device that went offline.
  temperature: number | null
  humidity: number | null
  savedAt: number
}

type DeviceRow = { id: string; location_id: string | null }
type ReadingRow = {
  id: number | string
  device_id: string
  recorded_at: string
  temperature: number | null
  humidity: number | null
  light_lux: number | null
  battery_pct: number | null
  is_simulated: boolean | null
  latitude: number | null
  longitude: number | null
}

function friendlyError(error: unknown): string {
  const message = dbMessage(error, '')
  const lower = message.toLowerCase()
  if (lower.includes('not found') || lower.includes('row-level') || lower.includes('permission')) {
    return 'You are not allowed to save this reading.'
  }
  if (lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Cannot reach the database. Check the connection, then try again.'
  }
  return message || 'Something went wrong. Please try again.'
}

function isOutcome(value: unknown): value is ReadingOutcome {
  return value === 'ok' || value === 'minor' || value === 'critical' || value === 'no-food'
}

async function visibleDevices(viewer?: Viewer): Promise<DeviceRow[]> {
  // The access rules already limit the owner to their own company.
  let query = supabase.from('devices').select('id, location_id').not('location_id', 'is', null)
  if (!seesEveryPlace(viewer)) {
    query = query.in('location_id', viewer?.locationIds ?? [])
  }
  const { data, error } = await query
  if (error) {
    throw error
  }
  return (data ?? []) as DeviceRow[]
}

async function checksFor(companyId: string, viewer?: Viewer): Promise<Map<string, FoodCheck[]>> {
  const records = await listStorage(companyId, viewer)
  const ids = [...new Set(records.map((record) => record.foodKey).filter(Boolean))]
  const limits = new Map<string, { tempMin: number; tempMax: number; humidityMin: number; humidityMax: number }>()
  if (ids.length > 0) {
    const { data } = await supabase
      .from('item_types')
      .select('id, name, limit_temp_min, limit_temp_max, limit_humidity_min, limit_humidity_max')
      .in('id', ids)
    for (const row of data ?? []) {
      limits.set(String(row.id), {
        tempMin: Number(row.limit_temp_min),
        tempMax: Number(row.limit_temp_max),
        humidityMin: Number(row.limit_humidity_min),
        humidityMax: Number(row.limit_humidity_max),
      })
    }
  }
  const byPlace = new Map<string, FoodCheck[]>()
  for (const record of records) {
    const safe = limits.get(record.foodKey) ?? record.confirmedRange
    const list = byPlace.get(record.locationId) ?? []
    list.push({
      foodKey: record.foodKey,
      foodName: record.foodKey,
      confirmed: record.confirmedRange,
      safe,
    })
    byPlace.set(record.locationId, list)
  }
  return byPlace
}

function outcomeFor(locationId: string, temperature: number, humidity: number, foods: Map<string, FoodCheck[]>): ReadingOutcome {
  const list = foods.get(locationId) ?? []
  if (list.length === 0) {
    return 'no-food'
  }
  return judgeFoods({ temperature, humidity }, list).severity
}

export async function listReadings(companyId: string, viewer?: Viewer): Promise<ReadingRecord[]> {
  const [devices, foods] = await Promise.all([visibleDevices(viewer), checksFor(companyId, viewer)])
  if (devices.length === 0) {
    return []
  }
  const placeByDevice = new Map(devices.map((device) => [device.id, device.location_id ?? '']))
  const { data, error } = await supabase
    .from('sensor_readings')
    .select('id, device_id, recorded_at, temperature, humidity, light_lux, battery_pct, is_simulated')
    .in('device_id', devices.map((device) => device.id))
    .order('recorded_at', { ascending: false })
    .limit(300)
  if (error) {
    throw error
  }
  return ((data ?? []) as ReadingRow[]).flatMap((row) => {
    const locationId = placeByDevice.get(row.device_id) ?? ''
    if (!locationId || row.temperature === null || row.humidity === null) {
      return []
    }
    const savedAt = Date.parse(row.recorded_at) || 0
    return [{
      id: String(row.id),
      locationId,
      temperature: Number(row.temperature),
      humidity: Number(row.humidity),
      light: Number(row.light_lux ?? 0),
      outcome: outcomeFor(locationId, Number(row.temperature), Number(row.humidity), foods),
      source: row.is_simulated || row.battery_pct === null ? 'practice' : 'device',
      savedAt,
    }]
  })
}

export function watchReadings(
  companyId: string,
  viewer: Viewer | undefined,
  onData: (rows: ReadingRecord[]) => void,
  onError: () => void,
): () => void {
  let stop = false
  const run = () => {
    void listReadings(companyId, viewer)
      .then((rows) => {
        if (!stop) {
          onData(rows)
        }
      })
      .catch(() => {
        if (!stop) {
          onError()
        }
      })
  }
  run()
  const timer = setInterval(run, 8000)
  return () => {
    stop = true
    clearInterval(timer)
  }
}

export function latestReading(readings: ReadingRecord[], locationId: string): ReadingRecord | null {
  return readings.find((reading) => reading.locationId === locationId) ?? null
}

export function shownReading(place: LocationRecord, readings: ReadingRecord[]): ReadingRecord | null {
  if (
    place.latestAt &&
    place.latestOutcome &&
    place.latestTemperature !== null &&
    place.latestHumidity !== null &&
    place.latestLight !== null
  ) {
    const outcome = place.latestOutcome
    return {
      id: `${place.id}-latest`,
      locationId: place.id,
      temperature: place.latestTemperature,
      humidity: place.latestHumidity,
      light: place.latestLight,
      outcome: isOutcome(outcome) ? outcome : 'ok',
      source: place.latestSource === 'device' ? 'device' : 'practice',
      savedAt: place.latestAt,
    }
  }
  return latestReading(readings, place.id)
}

export async function listAlerts(companyId: string, viewer?: Viewer): Promise<AlertRecord[]> {
  const [devices, records] = await Promise.all([visibleDevices(viewer), listStorage(companyId, viewer)])
  if (devices.length === 0) {
    return []
  }
  const placeByDevice = new Map(devices.map((device) => [device.id, device.location_id ?? '']))
  const foodByPlace = new Map<string, string>()
  for (const record of records) {
    if (!foodByPlace.has(record.locationId)) {
      foodByPlace.set(record.locationId, record.foodKey)
    }
  }
  const { data, error } = await supabase
    .from('alerts')
    .select(
      'id, device_id, location_id, kind, severity, message, corrective_suggestion, shelf_life_estimate, ai_explanation, status, created_at, reading_id, sensor_readings(temperature, humidity)',
    )
    .in('device_id', devices.map((device) => device.id))
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) {
    throw error
  }
  return (data ?? []).flatMap((row) => {
    const locationId = String(row.location_id ?? placeByDevice.get(String(row.device_id)) ?? '')
    if (!locationId) {
      return []
    }
    const severity: 'minor' | 'critical' =
      String(row.severity).toLowerCase() === 'critical' ? 'critical' : 'minor'
    const reading = Array.isArray(row.sensor_readings)
      ? row.sensor_readings[0]
      : row.sensor_readings
    const readingRow =
      reading && typeof reading === 'object'
        ? (reading as { temperature?: number | null; humidity?: number | null })
        : null
    return [{
      id: String(row.id),
      locationId,
      foodKey: foodByPlace.get(locationId) ?? '',
      severity,
      message: String(row.message ?? '').replace(/^SIMULATED · /, ''),
      action: String(row.corrective_suggestion ?? ''),
      shelfLife: String(row.shelf_life_estimate ?? ''),
      aiExplanation: String(row.ai_explanation ?? ''),
      offline: row.kind === 'device_offline',
      status: row.status === 'resolved' ? ('closed' as const) : ('new' as const),
      temperature: readingRow?.temperature ?? null,
      humidity: readingRow?.humidity ?? null,
      savedAt: Date.parse(String(row.created_at)) || 0,
    }]
  })
}

export async function closeAlert(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await supabase.rpc('close_alert', { p_alert: id })
  return error ? { ok: false, error: 'Could not close this alert. Only the owner can close one.' } : { ok: true }
}

// The database saves the reading on its own practice device, decides the level with the
// same rule as the real sensor, and raises the alert. A real sensor's login is never touched.
export async function sendPracticeReading(input: {
  locationId: string
  temperature: number
  humidity: number
  light: number
  latitude?: number
  longitude?: number
}): Promise<{ ok: true; outcome: ReadingOutcome } | { ok: false; error: string }> {
  if (!input.locationId) {
    return { ok: false, error: 'Choose a location.' }
  }
  if (!Number.isFinite(input.temperature) || !Number.isFinite(input.humidity)) {
    return { ok: false, error: 'Enter a temperature and a humidity.' }
  }
  if (!Number.isFinite(input.light) || input.light < 0) {
    return { ok: false, error: 'Light must be zero or more. It is saved, but it does not create an alert.' }
  }

  const hasPoint = Number.isFinite(input.latitude) && Number.isFinite(input.longitude)
  const { data, error } = await supabase.rpc('simulate_location_reading', {
    p_location: input.locationId,
    p_temperature: input.temperature,
    p_humidity: input.humidity,
    p_light_lux: input.light,
    p_latitude: hasPoint ? input.latitude : null,
    p_longitude: hasPoint ? input.longitude : null,
  })
  if (error) {
    return { ok: false, error: friendlyError(error) }
  }
  const saved = (data ?? {}) as { alarm_level?: number; items?: number }
  if (!saved.items) {
    return { ok: true, outcome: 'no-food' }
  }
  return { ok: true, outcome: saved.alarm_level === 2 ? 'critical' : saved.alarm_level === 1 ? 'minor' : 'ok' }
}
