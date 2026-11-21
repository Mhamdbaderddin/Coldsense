import { addDoc, collection, deleteDoc, getDocs, query, serverTimestamp, updateDoc, doc, where, type QueryDocumentSnapshot } from 'firebase/firestore'
import { seesEveryPlace, type Viewer } from '../auth/viewer'
import { db } from '../lib/firebase'
import type { Range } from './catalog'

export type StorageRecord = {
  id: string
  locationId: string
  foodKey: string
  quantity: number
  confirmedRange: Range
  savedAt: number
}

function friendlyError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : ''
  if (code === 'permission-denied') {
    return 'You are not allowed to save this food.'
  }
  if (code === 'unavailable' || code === 'auth/network-request-failed') {
    return 'Cannot reach the practice database. Start it, then try again.'
  }
  return 'Something went wrong. Please try again.'
}

function readRange(value: unknown): Range {
  const data = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  return {
    tempMin: Number(data.tempMin),
    tempMax: Number(data.tempMax),
    humidityMin: Number(data.humidityMin),
    humidityMax: Number(data.humidityMax),
  }
}

function savedAt(value: unknown): number {
  if (value && typeof value === 'object' && 'toMillis' in value) {
    const millis = (value as { toMillis: () => number }).toMillis()
    return typeof millis === 'number' ? millis : 0
  }
  return 0
}

async function storageDocs(companyId: string, viewer?: Viewer): Promise<QueryDocumentSnapshot[]> {
  if (!seesEveryPlace(viewer)) {
    const ids = viewer?.locationIds ?? []
    if (ids.length === 0) {
      return []
    }
    const groups = await Promise.all(
      ids.map((locationId) =>
        getDocs(
          query(
            collection(db, 'storageRecords'),
            where('companyId', '==', companyId),
            where('locationId', '==', locationId),
          ),
        ),
      ),
    )
    return groups.flatMap((snap) => snap.docs)
  }
  const snap = await getDocs(
    query(collection(db, 'storageRecords'), where('companyId', '==', companyId)),
  )
  return snap.docs
}

export async function listStorage(companyId: string, viewer?: Viewer): Promise<StorageRecord[]> {
  const docs = await storageDocs(companyId, viewer)
  return docs
    .map((item) => {
      const data = item.data()
      return {
        id: item.id,
        locationId: String(data.locationId ?? ''),
        foodKey: String(data.foodKey ?? ''),
        quantity: Number(data.quantity),
        confirmedRange: readRange(data.confirmedRange),
        savedAt: savedAt(data.createdAt),
      }
    })
    .sort((a, b) => b.savedAt - a.savedAt)
}

export function rememberedRange(records: StorageRecord[], foodKey: string): Range | null {
  const match = records.find((record) => record.foodKey === foodKey)
  return match ? { ...match.confirmedRange } : null
}

export async function saveStorage(input: {
  companyId: string
  id?: string
  locationId: string
  foodKey: string
  quantity: number
  confirmedRange: Range
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!input.locationId) {
    return { ok: false, error: 'Choose a location.' }
  }
  if (!input.foodKey.trim()) {
    return { ok: false, error: 'Choose a food.' }
  }
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    return { ok: false, error: 'Enter a quantity greater than zero.' }
  }

  const payload = {
    foodKey: input.foodKey,
    quantity: input.quantity,
    confirmedRange: input.confirmedRange,
  }

  try {
    if (input.id) {
      await updateDoc(doc(db, 'storageRecords', input.id), payload)
    } else {
      await addDoc(collection(db, 'storageRecords'), {
        companyId: input.companyId,
        locationId: input.locationId,
        ...payload,
        createdAt: serverTimestamp(),
      })
    }
    return { ok: true }
  } catch (error) {
    return { ok: false, error: friendlyError(error) }
  }
}

export async function removeStorage(
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await deleteDoc(doc(db, 'storageRecords', id))
    return { ok: true }
  } catch (error) {
    const message = friendlyError(error)
    return {
      ok: false,
      error: message === 'You are not allowed to save this food.'
        ? 'You are not allowed to remove this food.'
        : message,
    }
  }
}
