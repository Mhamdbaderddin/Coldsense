import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore'
import { onDocumentCreated, onDocumentDeleted } from 'firebase-functions/v2/firestore'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import {
  builtinFood,
  correctiveAction,
  describeProblem,
  judgeFoods,
  shelfLifeText,
  shelfMinutesLeft,
  shouldWriteAlert,
  type Range,
} from './severity'

initializeApp()

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export const onTeamMemberDeleted = onDocumentDeleted('users/{userId}', async (event) => {
  const role = text(event.data?.data()?.role)
  if (role !== 'warehouseStaff' && role !== 'driver') {
    return
  }
  try {
    await getAuth().deleteUser(event.params.userId)
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code: unknown }).code)
        : ''
    if (code !== 'auth/user-not-found') {
      throw error
    }
  }
})

function millis(value: unknown): number {
  if (value instanceof Timestamp) {
    return value.toMillis()
  }
  return 0
}

function readRange(value: unknown): Range | null {
  if (!value || typeof value !== 'object') {
    return null
  }
  const data = value as Record<string, unknown>
  const range = {
    tempMin: Number(data.tempMin),
    tempMax: Number(data.tempMax),
    humidityMin: Number(data.humidityMin),
    humidityMax: Number(data.humidityMax),
  }
  if (Object.values(range).some((item) => !Number.isFinite(item))) {
    return null
  }
  return range
}

function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export const onReadingCreated = onDocumentCreated('readings/{readingId}', async (event) => {
  const snap = event.data
  if (!snap) {
    return
  }
  const reading = snap.data()
  const companyId = text(reading.companyId)
  const locationId = text(reading.locationId)
  const temperature = finite(reading.temperature)
  const humidity = finite(reading.humidity)
  if (!companyId || !locationId || temperature === null || humidity === null) {
    return
  }

  const db = getFirestore()
  const latitude = finite(reading.latitude)
  const longitude = finite(reading.longitude)
  if (
    latitude !== null &&
    longitude !== null &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  ) {
    await db.doc(`locations/${locationId}`).update({
      latitude: Math.round(latitude * 1e5) / 1e5,
      longitude: Math.round(longitude * 1e5) / 1e5,
    })
  }

  const [placeSnap, storageSnap, alertSnap, readingSnap, typeSnap] = await Promise.all([
    db.doc(`locations/${locationId}`).get(),
    db.collection('storageRecords').where('companyId', '==', companyId).where('locationId', '==', locationId).get(),
    db.collection('alerts').where('companyId', '==', companyId).where('locationId', '==', locationId).get(),
    db.collection('readings').where('companyId', '==', companyId).where('locationId', '==', locationId).get(),
    db.collection('foodTypes').where('companyId', '==', companyId).get(),
  ])
  const placeName = text(placeSnap.data()?.name) || 'This place'
  const savedTypes = new Map(
    typeSnap.docs.map((item) => {
      const data = item.data()
      return [text(data.key), { name: text(data.name), safe: readRange(data.safe) }] as const
    }),
  )
  const foods = storageSnap.docs.flatMap((item) => {
    const data = item.data()
    const foodKey = text(data.foodKey)
    const confirmed = readRange(data.confirmedRange)
    const saved = savedTypes.get(foodKey)
    const builtin = builtinFood(foodKey)
    const safe = saved?.safe ?? builtin?.safe
    if (!foodKey || !confirmed || !safe) {
      return []
    }
    return [
      {
        foodKey,
        foodName: saved?.name || builtin?.name || foodKey,
        confirmed,
        safe,
      },
    ]
  })
  const chosen = judgeFoods({ temperature, humidity }, foods)
  const judged = foods.length === 0 ? 'no-food' : chosen.severity
  if (text(reading.outcome) !== judged) {
    await snap.ref.update({ outcome: judged })
  }
  await db.doc(`locations/${locationId}`).update({
    latestTemperature: temperature,
    latestHumidity: humidity,
    latestLight: finite(reading.light) ?? 0,
    latestOutcome: judged,
    latestSource: text(reading.source) === 'device' ? 'device' : 'practice',
    latestAt: FieldValue.serverTimestamp(),
  })
  if (!chosen.food || chosen.severity === 'ok') {
    return
  }

  const history = readingSnap.docs.map((item) => {
    const data = item.data()
    return {
      temperature: Number(data.temperature),
      humidity: Number(data.humidity),
      outcome: item.id === snap.id ? judged : text(data.outcome),
      savedAt: millis(data.createdAt) || (item.id === snap.id ? Date.now() : 0),
    }
  })
  const priorAlerts = alertSnap.docs.map((item) => {
    const data = item.data()
    return {
      foodKey: text(data.foodKey),
      severity: text(data.severity),
      status: text(data.status),
      savedAt: millis(data.createdAt),
    }
  })
  if (
    !shouldWriteAlert({
      alerts: priorAlerts,
      readings: history,
      foodKey: chosen.food.foodKey,
      severity: chosen.severity,
    })
  ) {
    return
  }

  const now = millis(reading.createdAt) || Date.now()
  await db.collection('alerts').add({
    companyId,
    locationId,
    foodKey: chosen.food.foodKey,
    severity: chosen.severity,
    status: 'new',
    message: describeProblem(placeName, chosen.food.foodName, { temperature, humidity }, chosen.food.confirmed),
    action: correctiveAction({ temperature, humidity }, chosen.food.confirmed),
    shelfLife: shelfLifeText(
      shelfMinutesLeft({
        foodKey: chosen.food.foodKey,
        alertAt: now,
        now,
      }),
    ),
    temperature,
    humidity,
    createdAt: FieldValue.serverTimestamp(),
  })
})

export const ingestDeviceReading = onCall(async (request) => {
  const emulator = process.env.FUNCTIONS_EMULATOR === 'true'
  const expected = process.env.COLDSENSE_DEVICE_SECRET || (emulator ? 'practice-device' : '')
  if (!expected || text(request.data?.secret) !== expected) {
    throw new HttpsError('permission-denied', 'The device secret is wrong.')
  }
  const companyId = text(request.data?.companyId)
  const locationId = text(request.data?.locationId)
  const temperature = finite(request.data?.temperature)
  const humidity = finite(request.data?.humidity)
  const light = finite(request.data?.light)
  if (!companyId || !locationId || temperature === null || humidity === null || light === null || light < 0) {
    throw new HttpsError('invalid-argument', 'Send a place, temperature, humidity, and light.')
  }
  const db = getFirestore()
  const place = await db.doc(`locations/${locationId}`).get()
  if (!place.exists || place.data()?.companyId !== companyId) {
    throw new HttpsError('invalid-argument', 'Choose a place from your company.')
  }
  const latitude = finite(request.data?.latitude)
  const longitude = finite(request.data?.longitude)
  await db.collection('readings').add({
    companyId,
    locationId,
    temperature,
    humidity,
    light,
    outcome: 'ok',
    source: 'device',
    ...(latitude !== null && longitude !== null ? { latitude, longitude } : {}),
    createdAt: FieldValue.serverTimestamp(),
  })
  return { ok: true }
})
