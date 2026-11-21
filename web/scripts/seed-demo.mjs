import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const admin = require('../../functions/node_modules/firebase-admin')

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'

const projectId = 'demo-coldsense'
const companyId = 'demo-cold-store'
const ownerId = 'demo-owner'
const places = [
  { id: 'demo-shop', name: 'Demo Shop', type: 'market', latitude: 33.8938, longitude: 35.5018 },
  { id: 'demo-store', name: 'Demo Store', type: 'warehouse', latitude: 33.9, longitude: 35.51 },
  { id: 'demo-van', name: 'Demo Van', type: 'truck', latitude: 34.12, longitude: 35.65 },
]

admin.initializeApp({ projectId })
const db = admin.firestore()
const auth = admin.auth()

const dairyRange = { tempMin: 0, tempMax: 5, humidityMin: 80, humidityMax: 95 }
const chickenRange = { tempMin: 2, tempMax: 4, humidityMin: 75, humidityMax: 90 }

await db.doc(`companies/${companyId}`).set({
  name: 'Demo Cold Store',
  ownerUid: ownerId,
  createdAt: admin.firestore.FieldValue.serverTimestamp(),
})

try {
  await auth.getUser(ownerId)
} catch {
  await auth.createUser({
    uid: ownerId,
    email: 'demo-owner@coldsense.test',
    password: 'secret1',
    displayName: 'Demo Owner',
  })
}

await db.doc(`users/${ownerId}`).set({
  companyId,
  companyName: 'Demo Cold Store',
  role: 'owner',
  name: 'Demo Owner',
  email: 'demo-owner@coldsense.test',
  locationIds: [],
})

for (const place of places) {
  await db.doc(`locations/${place.id}`).set({
    companyId,
    name: place.name,
    type: place.type,
    latitude: place.latitude,
    longitude: place.longitude,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  })
}

await db.doc('storageRecords/demo-dairy').set({
  companyId,
  locationId: 'demo-shop',
  foodKey: 'dairy',
  quantity: 12,
  confirmedRange: dairyRange,
  createdAt: admin.firestore.FieldValue.serverTimestamp(),
})
await db.doc('storageRecords/demo-chicken').set({
  companyId,
  locationId: 'demo-van',
  foodKey: 'chicken',
  quantity: 8,
  confirmedRange: chickenRange,
  createdAt: admin.firestore.FieldValue.serverTimestamp(),
})

const start = Date.now() - 24 * 60 * 60 * 1000
for (let hour = 0; hour < 24; hour += 1) {
  const hot = hour === 15
  await db.collection('readings').add({
    companyId,
    locationId: 'demo-shop',
    temperature: hot ? 12 : 3,
    humidity: 88,
    light: 20,
    outcome: hot ? 'critical' : 'ok',
    source: 'practice',
    createdAt: new Date(start + hour * 60 * 60 * 1000),
  })
}

console.log('Demo Cold Store is ready. Sign in as demo-owner@coldsense.test with the practice password.')
process.exit(0)
