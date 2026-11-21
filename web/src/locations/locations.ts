import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore'
import { seesEveryPlace, type Viewer } from '../auth/viewer'
import { db } from '../lib/firebase'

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

function millis(value: unknown): number | null {
  if (value && typeof value === 'object' && 'toMillis' in value) {
    const next = (value as { toMillis: () => number }).toMillis()
    return typeof next === 'number' ? next : null
  }
  return null
}

function friendlyError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : ''
  if (code === 'permission-denied') {
    return 'You are not allowed to change this place.'
  }
  if (code === 'unavailable' || code === 'auth/network-request-failed') {
    return 'Cannot reach the practice database. Start it, then try again.'
  }
  return 'Something went wrong. Please try again.'
}

function readLocation(id: string, data: Record<string, unknown>): LocationRecord {
  const type = String(data.type ?? '')
  return {
    id,
    name: String(data.name ?? ''),
    type: isLocationType(type) ? type : 'warehouse',
    latitude: coordinate(data.latitude),
    longitude: coordinate(data.longitude),
    area: typeof data.area === 'string' ? data.area : '',
    latestTemperature: coordinate(data.latestTemperature),
    latestHumidity: coordinate(data.latestHumidity),
    latestLight: coordinate(data.latestLight),
    latestOutcome: typeof data.latestOutcome === 'string' ? data.latestOutcome : null,
    latestSource: typeof data.latestSource === 'string' ? data.latestSource : null,
    latestAt: millis(data.latestAt),
  }
}

export async function listLocations(companyId: string, viewer?: Viewer): Promise<LocationRecord[]> {
  if (!seesEveryPlace(viewer)) {
    const ids = viewer?.locationIds ?? []
    if (ids.length === 0) {
      return []
    }
    const snaps = await Promise.all(ids.map((id) => getDoc(doc(db, 'locations', id))))
    const rows = snaps.flatMap((item) => {
      if (!item.exists()) {
        return []
      }
      const data = item.data()
      if (data.companyId !== companyId) {
        return []
      }
      return [readLocation(item.id, data)]
    })
    rows.sort((a, b) => a.name.localeCompare(b.name))
    return rows
  }

  const snap = await getDocs(
    query(collection(db, 'locations'), where('companyId', '==', companyId)),
  )
  const rows = snap.docs.map((item) => readLocation(item.id, item.data()))
  rows.sort((a, b) => a.name.localeCompare(b.name))
  return rows
}

export function watchLocations(
  companyId: string,
  viewer: Viewer | undefined,
  onData: (rows: LocationRecord[]) => void,
  onError: () => void,
): Unsubscribe {
  const publish = (rows: LocationRecord[]) => {
    rows.sort((a, b) => a.name.localeCompare(b.name))
    onData(rows)
  }
  if (!seesEveryPlace(viewer)) {
    const ids = viewer?.locationIds ?? []
    if (ids.length === 0) {
      onData([])
      return () => undefined
    }
    const buckets = new Map<string, LocationRecord>()
    const stops = ids.map((id) =>
      onSnapshot(
        doc(db, 'locations', id),
        (item) => {
          if (!item.exists() || item.data().companyId !== companyId) {
            buckets.delete(id)
          } else {
            buckets.set(id, readLocation(item.id, item.data()))
          }
          publish([...buckets.values()])
        },
        () => onError(),
      ),
    )
    return () => {
      for (const stop of stops) {
        stop()
      }
    }
  }
  return onSnapshot(
    query(collection(db, 'locations'), where('companyId', '==', companyId)),
    (snap) => publish(snap.docs.map((item) => readLocation(item.id, item.data()))),
    () => onError(),
  )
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
  const area = (input.area ?? '').trim().slice(0, 80)

  try {
    if (input.id) {
      await updateDoc(doc(db, 'locations', input.id), {
        name,
        type: input.type,
        latitude: input.latitude,
        longitude: input.longitude,
        area,
      })
    } else {
      await addDoc(collection(db, 'locations'), {
        companyId: input.companyId,
        name,
        type: input.type,
        latitude: input.latitude,
        longitude: input.longitude,
        area,
        createdAt: serverTimestamp(),
      })
    }
    return { ok: true }
  } catch (error) {
    return { ok: false, error: friendlyError(error) }
  }
}

export async function removeLocation(
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await deleteDoc(doc(db, 'locations', id))
    return { ok: true }
  } catch (error) {
    return { ok: false, error: friendlyError(error) }
  }
}
