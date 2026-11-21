import { deleteApp, initializeApp } from 'firebase/app'
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  inMemoryPersistence,
  setPersistence,
  signOut,
} from 'firebase/auth'
import { collection, deleteDoc, doc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore'
import { db, firebaseConfig } from '../lib/firebase'
import type { UserRole } from '../auth/session'

export type TeamMember = {
  id: string
  name: string
  email: string
  role: UserRole
  locationIds: string[]
}

export async function listTeam(companyId: string): Promise<TeamMember[]> {
  const snap = await getDocs(query(collection(db, 'users'), where('companyId', '==', companyId)))
  const people: TeamMember[] = snap.docs.map((item) => {
    const data = item.data()
    const role = data.role
    const safeRole: UserRole =
      role === 'warehouseStaff' || role === 'driver' || role === 'owner' ? role : 'owner'
    return {
      id: item.id,
      name: String(data.name ?? ''),
      email: String(data.email ?? ''),
      role: safeRole,
      locationIds: Array.isArray(data.locationIds)
        ? data.locationIds.filter((id): id is string => typeof id === 'string')
        : [],
    }
  })
  people.sort((a, b) => a.name.localeCompare(b.name))
  return people
}

export async function removeTeamMember(uid: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await deleteDoc(doc(db, 'users', uid))
    return { ok: true }
  } catch {
    return { ok: false, error: 'Could not remove this person.' }
  }
}

export async function updateTeamMember(input: {
  uid: string
  locationIds: string[]
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await updateDoc(doc(db, 'users', input.uid), { locationIds: input.locationIds })
    return { ok: true }
  } catch {
    return { ok: false, error: 'Could not save this place.' }
  }
}

export async function createTeamMember(input: {
  companyId: string
  companyName: string
  name: string
  email: string
  password: string
  role: 'warehouseStaff' | 'driver'
  locationIds: string[]
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const name = input.name.trim()
  const email = input.email.trim().toLowerCase()
  if (!name || !email || !input.password) {
    return { ok: false, error: 'Enter a name, email, and password.' }
  }
  if (!email.includes('@') || !email.includes('.')) {
    return { ok: false, error: 'Enter a valid email address.' }
  }
  if (input.password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' }
  }
  if (input.locationIds.length === 0) {
    return { ok: false, error: 'Choose at least one place.' }
  }
  if (input.role === 'driver' && input.locationIds.length !== 1) {
    return { ok: false, error: 'A driver is assigned to one truck.' }
  }

  const signup = initializeApp(firebaseConfig, `team-signup-${Date.now()}`)
  const signupAuth = getAuth(signup)
  connectAuthEmulator(signupAuth, 'http://127.0.0.1:9099', { disableWarnings: true })
  try {
    await setPersistence(signupAuth, inMemoryPersistence)
    const created = await createUserWithEmailAndPassword(signupAuth, email, input.password)
    try {
      await setDoc(doc(db, 'users', created.user.uid), {
        companyId: input.companyId,
        companyName: input.companyName,
        role: input.role,
        name,
        email,
        locationIds: input.locationIds,
      })
    } catch {
      await deleteUser(created.user).catch(() => undefined)
      return { ok: false, error: 'Could not create this account.' }
    }
    await signOut(signupAuth)
    return { ok: true }
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code: unknown }).code)
        : ''
    if (code === 'auth/email-already-in-use') {
      return { ok: false, error: 'An account with this email already exists.' }
    }
    return { ok: false, error: 'Could not create this account.' }
  } finally {
    await deleteApp(signup).catch(() => undefined)
  }
}
