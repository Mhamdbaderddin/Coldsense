import { initializeApp, type FirebaseApp } from 'firebase/app'
import { browserLocalPersistence, connectAuthEmulator, getAuth, setPersistence } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'

// Practice mode. These names are not a real online Firebase project.
// The website talks to a database running on this computer.
export const firebaseConfig = {
  apiKey: 'demo-api-key',
  authDomain: 'localhost',
  projectId: 'demo-coldsense',
  appId: 'demo-coldsense',
}

type Services = {
  app: FirebaseApp
  auth: ReturnType<typeof getAuth>
  db: ReturnType<typeof getFirestore>
}

const scope = globalThis as typeof globalThis & {
  __coldsenseFirebase?: Services
}

function createServices(): Services {
  const app = initializeApp(firebaseConfig)
  const auth = getAuth(app)
  const db = getFirestore(app)
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  void setPersistence(auth, browserLocalPersistence)
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  return { app, auth, db }
}

const services = scope.__coldsenseFirebase ?? (scope.__coldsenseFirebase = createServices())

export const { auth, db } = services
