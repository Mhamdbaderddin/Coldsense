import { judgeFoods, type FoodCheck, type Severity } from '../alerts/severity'
import { seesEveryPlace, type Viewer } from '../auth/viewer'
import { listStorage } from '../food/storage'
import type { LocationRecord } from '../locations/locations'
import { dbMessage, deviceClient, schemaMode, supabase } from '../lib/supabase'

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
  status: 'new' | 'closed'
  temperature: number
  humidity: number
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
  latitude: number | null
  longitude: number | null
}

const DEVICE_PASSWORDS = 'coldsense-device-passwords'

function friendlyError(error: unknown): string {
  const message = dbMessage(error, '')
  const lower = message.toLowerCase()
  if (lower.includes('not a device') || lower.includes('row-level') || lower.includes('permission')) {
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

async function visibleDevices(companyId: string, viewer?: Viewer): Promise<DeviceRow[]> {
  let locationIds = viewer?.locationIds ?? []
  if (seesEveryPlace(viewer)) {
    const places = await supabase.from('locations').select('id').eq('owner_id', companyId)
    locationIds = (places.data ?? []).map((row) => String(row.id))
  }
  if (locationIds.length === 0) {
    return []
  }
  const { data, error } = await supabase.from('devices').select('id, location_id').in('location_id', locationIds)
  if (error) {
    throw error
  }
  return (data ?? []) as DeviceRow[]
}

async function checksFor(companyId: string, viewer?: Viewer): Promise<Map<string, FoodCheck[]>> {
  const records = await listStorage(companyId, viewer)
  const mode = await schemaMode()
  const table = mode === 'items' ? 'item_types' : 'food_types'
  const ids = [...new Set(records.map((record) => record.foodKey).filter(Boolean))]
  const limits = new Map<string, { tempMin: number; tempMax: number; humidityMin: number; humidityMax: number }>()
  if (ids.length > 0) {
    const { data } = await supabase
      .from(table)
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
  const devices = await visibleDevices(companyId, viewer)
  if (devices.length === 0) {
    return []
  }
  const placeByDevice = new Map(devices.map((device) => [device.id, device.location_id ?? '']))
  const foods = await checksFor(companyId, viewer)
  const { data, error } = await supabase
    .from('sensor_readings')
    .select('id, device_id, recorded_at, temperature, humidity, light_lux, battery_pct')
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
      source: row.battery_pct === null || row.battery_pct === undefined ? 'practice' : 'device',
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
  const devices = await visibleDevices(companyId, viewer)
  if (devices.length === 0) {
    return []
  }
  const placeByDevice = new Map(devices.map((device) => [device.id, device.location_id ?? '']))
  const records = await listStorage(companyId, viewer)
  const foodByPlace = new Map<string, string>()
  for (const record of records) {
    if (!foodByPlace.has(record.locationId)) {
      foodByPlace.set(record.locationId, record.foodKey)
    }
  }
  const { data, error } = await supabase
    .from('alerts')
    .select(
      'id, device_id, location_id, severity, message, corrective_suggestion, shelf_life_estimate, status, created_at, reading_id, sensor_readings(temperature, humidity)',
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
      message: String(row.message ?? ''),
      action: String(row.corrective_suggestion ?? ''),
      shelfLife: String(row.shelf_life_estimate ?? ''),
      status: row.status === 'resolved' ? ('closed' as const) : ('new' as const),
      temperature: Number(readingRow?.temperature ?? 0),
      humidity: Number(readingRow?.humidity ?? 0),
      savedAt: Date.parse(String(row.created_at)) || 0,
    }]
  })
}

type SavedDevice = { deviceId: string; password: string }

function readSaved(locationId: string): SavedDevice | null {
  try {
    const all = JSON.parse(sessionStorage.getItem(DEVICE_PASSWORDS) ?? '{}') as Record<string, SavedDevice>
    const saved = all[locationId]
    if (saved?.deviceId && saved.password) {
      return saved
    }
  } catch {
    return null
  }
  return null
}

function writeSaved(locationId: string, saved: SavedDevice) {
  const all = JSON.parse(sessionStorage.getItem(DEVICE_PASSWORDS) ?? '{}') as Record<string, SavedDevice>
  all[locationId] = saved
  sessionStorage.setItem(DEVICE_PASSWORDS, JSON.stringify(all))
}

async function accountCall(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.functions.invoke('manage-account', { body })
  if (error) {
    let detail = dbMessage(error, 'Could not prepare the place device.')
    const context = (error as { context?: unknown }).context
    if (context instanceof Response) {
      const text = await context.text().catch(() => '')
      if (text) {
        try {
          const parsed = JSON.parse(text) as { error?: string }
          detail = parsed.error || text
        } catch {
          detail = text
        }
      }
    }
    throw new Error(detail)
  }
  const payload = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  if (typeof payload.error === 'string' && payload.error) {
    throw new Error(payload.error)
  }
  return payload
}

async function deviceFor(locationId: string, placeName: string): Promise<SavedDevice> {
  const listed = await supabase.from('devices').select('id').eq('location_id', locationId).order('id')
  if (listed.error) {
    throw listed.error
  }
  const rows = listed.data ?? []
  const preferred = rows.find((row) => String(row.id).startsWith('cs')) ?? rows[0] ?? null
  const saved = readSaved(locationId)
  if (saved && preferred && saved.deviceId === preferred.id) {
    return saved
  }
  if (preferred) {
    const reset = await accountCall({ action: 'reset_device_password', device_id: preferred.id })
    const next = { deviceId: String(preferred.id), password: String(reset.password ?? '') }
    if (!next.password) {
      throw new Error('Could not prepare the place device.')
    }
    writeSaved(locationId, next)
    return next
  }
  const deviceId = `cs${locationId.replace(/-/g, '').slice(0, 12)}`
  const created = await accountCall({
    action: 'register_device',
    device_id: deviceId,
    name: placeName || deviceId,
    location_id: locationId,
  })
  const next = { deviceId: String(created.device_id ?? deviceId), password: String(created.password ?? '') }
  if (!next.password) {
    throw new Error('Could not prepare the place device.')
  }
  writeSaved(locationId, next)
  return next
}

export async function sendPracticeReading(input: {
  companyId: string
  locationId: string
  placeName: string
  temperature: number
  humidity: number
  light: number
  foods: FoodCheck[]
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

  const outcome: ReadingOutcome = input.foods.length === 0 ? 'no-food' : judgeFoods(
    { temperature: input.temperature, humidity: input.humidity },
    input.foods,
  ).severity

  try {
    const device = await deviceFor(input.locationId, input.placeName)
    const client = deviceClient()
    const signed = await client.auth.signInWithPassword({
      email: `${device.deviceId}@devices.coldsense.app`,
      password: device.password,
    })
    if (signed.error) {
      return { ok: false, error: 'Could not use the place device.' }
    }
    const alarmLevel = outcome === 'critical' ? 2 : outcome === 'minor' ? 1 : 0
    const row: Record<string, unknown> = {
      temperature: input.temperature,
      humidity: input.humidity,
      light_lux: input.light,
      alarm_level: alarmLevel,
      recorded_at: new Date().toISOString(),
    }
    if (Number.isFinite(input.latitude) && Number.isFinite(input.longitude)) {
      row.lat = input.latitude
      row.lng = input.longitude
    }
    const saved = await client.rpc('device_ingest', { rows: [row] })
    if (
      !saved.error &&
      Number.isFinite(input.latitude) &&
      Number.isFinite(input.longitude)
    ) {
      await client.rpc('device_push_location', {
        p_lat: input.latitude,
        p_lng: input.longitude,
      })
    }
    await client.auth.signOut()
    if (saved.error) {
      return { ok: false, error: friendlyError(saved.error) }
    }
    return { ok: true, outcome }
  } catch (error) {
    return { ok: false, error: friendlyError(error) }
  }
}
