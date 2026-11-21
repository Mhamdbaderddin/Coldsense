import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore'
import { seesEveryPlace, type Viewer } from '../auth/viewer'
import type { LocationRecord } from '../locations/locations'
import { judgeFoods, type FoodCheck, type Severity } from '../alerts/severity'
import { db } from '../lib/firebase'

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

function friendlyError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : ''
  if (code === 'permission-denied') {
    return 'You are not allowed to save this reading.'
  }
  if (code === 'unavailable' || code === 'auth/network-request-failed') {
    return 'Cannot reach the practice database. Start it, then try again.'
  }
  return 'Something went wrong. Please try again.'
}

function savedAt(value: unknown): number {
  if (value && typeof value === 'object' && 'toMillis' in value) {
    const millis = (value as { toMillis: () => number }).toMillis()
    return typeof millis === 'number' ? millis : 0
  }
  return 0
}

function isOutcome(value: unknown): value is ReadingOutcome {
  return value === 'ok' || value === 'minor' || value === 'critical' || value === 'no-food'
}

async function companyDocs(
  collectionName: string,
  companyId: string,
  viewer?: Viewer,
): Promise<QueryDocumentSnapshot[]> {
  if (!seesEveryPlace(viewer)) {
    const ids = viewer?.locationIds ?? []
    if (ids.length === 0) {
      return []
    }
    const groups = await Promise.all(
      ids.map((locationId) =>
        getDocs(
          query(
            collection(db, collectionName),
            where('companyId', '==', companyId),
            where('locationId', '==', locationId),
          ),
        ),
      ),
    )
    return groups.flatMap((snap) => snap.docs)
  }
  const snap = await getDocs(
    query(collection(db, collectionName), where('companyId', '==', companyId)),
  )
  return snap.docs
}

async function readingDocs(companyId: string, viewer?: Viewer): Promise<QueryDocumentSnapshot[]> {
  if (!seesEveryPlace(viewer)) {
    const ids = viewer?.locationIds ?? []
    if (ids.length === 0) {
      return []
    }
    const groups = await Promise.all(
      ids.map((locationId) =>
        getDocs(
          query(
            collection(db, 'readings'),
            where('companyId', '==', companyId),
            where('locationId', '==', locationId),
            orderBy('createdAt', 'desc'),
            limit(300),
          ),
        ),
      ),
    )
    return groups.flatMap((snap) => snap.docs)
  }
  const snap = await getDocs(
    query(
      collection(db, 'readings'),
      where('companyId', '==', companyId),
      orderBy('createdAt', 'desc'),
      limit(300),
    ),
  )
  return snap.docs
}

function readReading(item: QueryDocumentSnapshot): ReadingRecord {
  const data = item.data()
  const outcome = data.outcome
  const source: ReadingSource = data.source === 'device' ? 'device' : 'practice'
  return {
    id: item.id,
    locationId: String(data.locationId ?? ''),
    temperature: Number(data.temperature),
    humidity: Number(data.humidity),
    light: Number(data.light),
    outcome: isOutcome(outcome) ? outcome : 'ok',
    source,
    savedAt: savedAt(data.createdAt),
  }
}

function byNewest(rows: ReadingRecord[]): ReadingRecord[] {
  return [...rows].sort((a, b) => b.savedAt - a.savedAt)
}

export async function listReadings(companyId: string, viewer?: Viewer): Promise<ReadingRecord[]> {
  const docs = await readingDocs(companyId, viewer)
  return byNewest(docs.map(readReading))
}

export function watchReadings(
  companyId: string,
  viewer: Viewer | undefined,
  onData: (rows: ReadingRecord[]) => void,
  onError: () => void,
): Unsubscribe {
  if (!seesEveryPlace(viewer)) {
    const ids = viewer?.locationIds ?? []
    if (ids.length === 0) {
      onData([])
      return () => undefined
    }
    const buckets = new Map<string, ReadingRecord[]>()
    const stops = ids.map((locationId) =>
      onSnapshot(
        query(
          collection(db, 'readings'),
          where('companyId', '==', companyId),
          where('locationId', '==', locationId),
          orderBy('createdAt', 'desc'),
          limit(300),
        ),
        (snap) => {
          buckets.set(locationId, snap.docs.map(readReading))
          onData(byNewest([...buckets.values()].flat()).slice(0, 300))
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
    query(
      collection(db, 'readings'),
      where('companyId', '==', companyId),
      orderBy('createdAt', 'desc'),
      limit(300),
    ),
    (snap) => onData(byNewest(snap.docs.map(readReading))),
    () => onError(),
  )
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
  const docs = await companyDocs('alerts', companyId, viewer)
  return docs
    .map((item) => {
      const data = item.data()
      const severity: 'minor' | 'critical' = data.severity === 'critical' ? 'critical' : 'minor'
      return {
        id: item.id,
        locationId: String(data.locationId ?? ''),
        foodKey: String(data.foodKey ?? ''),
        severity,
        message: String(data.message ?? ''),
        action: String(data.action ?? ''),
        shelfLife: String(data.shelfLife ?? ''),
        status: data.status === 'closed' ? ('closed' as const) : ('new' as const),
        temperature: Number(data.temperature),
        humidity: Number(data.humidity),
        savedAt: savedAt(data.createdAt),
      }
    })
    .sort((a, b) => b.savedAt - a.savedAt)
}

export async function closeAlert(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await updateDoc(doc(db, 'alerts', id), { status: 'closed' })
    return { ok: true }
  } catch {
    return { ok: false, error: 'Could not close this alert.' }
  }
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

  const reading = { temperature: input.temperature, humidity: input.humidity }
  const chosen = input.foods.length === 0 ? null : judgeFoods(reading, input.foods)
  const outcome: ReadingOutcome = chosen ? chosen.severity : 'no-food'

  try {
    await addDoc(collection(db, 'readings'), {
      companyId: input.companyId,
      locationId: input.locationId,
      temperature: input.temperature,
      humidity: input.humidity,
      light: input.light,
      outcome,
      source: 'practice',
      ...(Number.isFinite(input.latitude) && Number.isFinite(input.longitude)
        ? { latitude: input.latitude, longitude: input.longitude }
        : {}),
      createdAt: serverTimestamp(),
    })
    return { ok: true, outcome }
  } catch (error) {
    return { ok: false, error: friendlyError(error) }
  }
}
