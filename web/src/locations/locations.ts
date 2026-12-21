import { seesEveryPlace, type Viewer } from '../auth/viewer'
import { dbMessage, supabase } from '../lib/supabase'

export type LocationType = 'warehouse' | 'booth' | 'truck'

export type LocationRecord = {
  id: string
  name: string
  type: LocationType
  latitude: number | null
  longitude: number | null
  area: string
  latestTemperature: number | null
  latestHumidity: number | null
  latestLight: number | null
  latestOutcome: string | null
  latestSource: string | null
  latestAt: number | null
}

const TYPES: LocationType[] = ['warehouse', 'booth', 'truck']

export function isLocationType(value: string): value is LocationType {
  return TYPES.includes(value as LocationType)
}

function coordinate(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function readLocation(row: Record<string, unknown>): LocationRecord {
  const type = String(row.type ?? '')
  return {
    id: String(row.id ?? ''),
    name: String(row.name ?? ''),
    type: isLocationType(type) ? type : 'warehouse',
    latitude: coordinate(row.latitude),
    longitude: coordinate(row.longitude),
    area: '',
    latestTemperature: null,
    latestHumidity: null,
    latestLight: null,
    latestOutcome: null,
    latestSource: null,
    latestAt: null,
  }
}

function friendlyError(error: unknown): string {
  const message = dbMessage(error, '')
  const lower = message.toLowerCase()
  if (lower.includes('row-level') || lower.includes('permission') || lower.includes('not allowed')) {
    return 'You are not allowed to change this place.'
  }
  if (lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Cannot reach the database. Check the connection, then try again.'
  }
  return message || 'Something went wrong. Please try again.'
}

async function withLivePositions(places: LocationRecord[]): Promise<LocationRecord[]> {
  if (places.length === 0) {
    return places
  }
  try {
    const { data: devices, error: deviceError } = await supabase
      .from('devices')
      .select('id, location_id')
      .in(
        'location_id',
        places.map((place) => place.id),
      )
    if (deviceError) {
      return places
    }
    const deviceRows = devices ?? []
    if (deviceRows.length === 0) {
      return places
    }
    const { data: liveRows, error: liveError } = await supabase
      .from('device_live')
      .select('device_id, latitude, longitude, temperature, humidity, updated_at')
      .in(
        'device_id',
        deviceRows.map((row) => String(row.id)),
      )
    if (liveError) {
      return places
    }
    type LiveRow = {
      device_id: string
      latitude: number | null
      longitude: number | null
      temperature: number | null
      humidity: number | null
      updated_at: string
    }
    const liveByDevice = new Map(
      ((liveRows ?? []) as LiveRow[]).map((row) => [String(row.device_id), row] as const),
    )
    const liveByPlace = new Map<string, LiveRow>()
    for (const device of deviceRows) {
      const live = liveByDevice.get(String(device.id))
      if (!live) {
        continue
      }
      const placeId = String(device.location_id ?? '')
      const current = liveByPlace.get(placeId)
      if (!current || Date.parse(String(live.updated_at)) >= Date.parse(String(current.updated_at))) {
        liveByPlace.set(placeId, live)
      }
    }
    return places.map((place) => {
      const live = liveByPlace.get(place.id)
      if (!live) {
        return place
      }
      const latitude = coordinate(live.latitude)
      const longitude = coordinate(live.longitude)
      return {
        ...place,
        latitude: latitude ?? place.latitude,
        longitude: longitude ?? place.longitude,
        latestTemperature: Number.isFinite(Number(live.temperature))
          ? Number(live.temperature)
          : place.latestTemperature,
        latestHumidity: Number.isFinite(Number(live.humidity))
          ? Number(live.humidity)
          : place.latestHumidity,
        latestAt: Date.parse(String(live.updated_at)) || place.latestAt,
      }
    })
  } catch {
    return places
  }
}

export async function listLocations(companyId: string, viewer?: Viewer): Promise<LocationRecord[]> {
  if (!seesEveryPlace(viewer)) {
    const ids = viewer?.locationIds ?? []
    if (ids.length === 0) {
      return []
    }
    const { data, error } = await supabase.from('locations').select('id, name, type, latitude, longitude').in('id', ids)
    if (error) {
      throw error
    }
    const places = (data ?? [])
      .map((row) => readLocation(row))
      .filter((place) => place.id)
      .sort((a, b) => a.name.localeCompare(b.name))
    return withLivePositions(places)
  }

  const { data, error } = await supabase
    .from('locations')
    .select('id, name, type, latitude, longitude')
    .eq('owner_id', companyId)
  if (error) {
    throw error
  }
  const places = (data ?? []).map((row) => readLocation(row)).sort((a, b) => a.name.localeCompare(b.name))
  return withLivePositions(places)
}

export function watchLocations(
  companyId: string,
  viewer: Viewer | undefined,
  onData: (rows: LocationRecord[]) => void,
  onError: () => void,
): () => void {
  let stop = false
  const run = () => {
    void listLocations(companyId, viewer)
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

export async function saveLocation(input: {
  companyId: string
  id?: string
  name: string
  type: string
  latitude: number | null
  longitude: number | null
  area?: string
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const name = input.name.trim()
  if (!name) {
    return { ok: false, error: 'Enter a name.' }
  }
  if (name.length > 80) {
    return { ok: false, error: 'Name must be 80 characters or less.' }
  }
  if (!isLocationType(input.type)) {
    return { ok: false, error: 'Choose warehouse, store, or truck.' }
  }
  if (
    input.latitude === null ||
    input.longitude === null ||
    !Number.isFinite(input.latitude) ||
    !Number.isFinite(input.longitude)
  ) {
    return { ok: false, error: 'Pick the place on the map.' }
  }
  if (input.latitude < -90 || input.latitude > 90) {
    return { ok: false, error: 'Latitude must be between -90 and 90.' }
  }
  if (input.longitude < -180 || input.longitude > 180) {
    return { ok: false, error: 'Longitude must be between -180 and 180.' }
  }

  const payload = {
    name,
    type: input.type,
    latitude: input.latitude,
    longitude: input.longitude,
  }
  const result = input.id
    ? await supabase.from('locations').update(payload).eq('id', input.id)
    : await supabase.from('locations').insert({ ...payload, owner_id: input.companyId })
  if (result.error) {
    return { ok: false, error: friendlyError(result.error) }
  }
  return { ok: true }
}

export async function removeLocation(
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await supabase.from('locations').delete().eq('id', id)
  if (error) {
    return { ok: false, error: friendlyError(error) }
  }
  return { ok: true }
}
