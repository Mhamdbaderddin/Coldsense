import { useEffect, useState } from 'react'
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth'
import { collection, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { auth, db } from '../lib/firebase'

export type UserRole = 'owner' | 'warehouseStaff' | 'driver'

export type SessionUser = {
  email: string
  name: string
  companyName: string
  companyId: string
  role: UserRole
  locationIds: string[]
}

export type AuthResult = { ok: true } | { ok: false; error: string }

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim())
}

function friendlyError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : ''

  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists.'
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    code === 'auth/invalid-login-credentials'
  ) {
    return 'Email or password is incorrect.'
  }
  if (code === 'auth/invalid-email') {
    return 'Enter a valid email address.'
  }
  if (code === 'auth/weak-password') {
    return 'Password must be at least 6 characters.'
  }
  if (code === 'auth/network-request-failed') {
    return 'Cannot reach the practice database. Start it, then try again.'
  }
  if (code === 'permission-denied') {
    return 'The practice database refused to save this account.'
  }
  return 'Something went wrong. Please try again.'
}

export const REMOVED_ACCOUNT = 'This account has been removed. Contact your manager.'

export function useSession(): { user: SessionUser | null; ready: boolean; removed: boolean } {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [ready, setReady] = useState(false)
  const [removed, setRemoved] = useState(false)

  useEffect(() => {
    return onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null)
        setRemoved(false)
        setReady(true)
        return
      }

      try {
        const snap = await getDoc(doc(db, 'users', firebaseUser.uid))
        if (!snap.exists()) {
          setUser(null)
          setRemoved(true)
          return
        }
        const data = snap.data()
        const role = data.role
        const safeRole: UserRole =
          role === 'warehouseStaff' || role === 'driver' || role === 'owner' ? role : 'owner'
        const locationIds = Array.isArray(data.locationIds)
          ? data.locationIds.filter((id): id is string => typeof id === 'string')
          : []
        setRemoved(false)
        setUser({
          email: String(data.email ?? firebaseUser.email ?? ''),
          name: String(data.name ?? ''),
          companyName: String(data.companyName ?? ''),
          companyId: String(data.companyId ?? ''),
          role: safeRole,
          locationIds,
        })
      } catch {
        setUser(null)
        setRemoved(false)
      } finally {
        setReady(true)
      }
    })
  }, [])

  return { user, ready, removed }
}

export async function register(input: {
  companyName: string
  name: string
  email: string
  password: string
  confirmPassword: string
}): Promise<AuthResult> {
  const companyName = input.companyName.trim()
  const name = input.name.trim()
  const email = input.email.trim().toLowerCase()
  const { password, confirmPassword } = input

  if (!companyName || !name || !email || !password || !confirmPassword) {
    return { ok: false, error: 'Please fill in every field.' }
  }
  if (!isValidEmail(email)) {
    return { ok: false, error: 'Enter a valid email address.' }
  }
  if (password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' }
  }
  if (password !== confirmPassword) {
    return { ok: false, error: 'Passwords do not match.' }
  }

  try {
    const credential = await createUserWithEmailAndPassword(auth, email, password)
    try {
      const companyRef = doc(collection(db, 'companies'))
      await setDoc(companyRef, {
        name: companyName,
        ownerUid: credential.user.uid,
        createdAt: serverTimestamp(),
      })
      await setDoc(doc(db, 'users', credential.user.uid), {
        companyId: companyRef.id,
        companyName,
        role: 'owner',
        name,
        email,
      })
    } catch (error) {
      await signOut(auth)
      return { ok: false, error: friendlyError(error) }
    }
    return { ok: true }
  } catch (error) {
    return { ok: false, error: friendlyError(error) }
  }
}

export async function login(emailInput: string, password: string): Promise<AuthResult> {
  const email = emailInput.trim().toLowerCase()

  if (!email || !password) {
    return { ok: false, error: 'Please fill in every field.' }
  }
  if (!isValidEmail(email)) {
    return { ok: false, error: 'Enter a valid email address.' }
  }
  if (password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' }
  }

  try {
    const credential = await signInWithEmailAndPassword(auth, email, password)
    const snap = await getDoc(doc(db, 'users', credential.user.uid))
    if (!snap.exists()) {
      return { ok: false, error: REMOVED_ACCOUNT }
    }
    return { ok: true }
  } catch (error) {
    return { ok: false, error: friendlyError(error) }
  }
}

export async function logout() {
  await signOut(auth)
}

export async function requestPasswordReset(emailInput: string): Promise<AuthResult> {
  const email = emailInput.trim().toLowerCase()

  if (!email) {
    return { ok: false, error: 'Please fill in every field.' }
  }
  if (!isValidEmail(email)) {
    return { ok: false, error: 'Enter a valid email address.' }
  }

  try {
    await sendPasswordResetEmail(auth, email)
    return { ok: true }
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code: unknown }).code)
        : ''
    if (code === 'auth/user-not-found') {
      return { ok: false, error: 'No account uses that email.' }
    }
    return { ok: false, error: friendlyError(error) }
  }
}
