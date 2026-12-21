import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { dbMessage, supabase } from '../lib/supabase'

export type UserRole = 'owner' | 'warehouseStaff' | 'driver'

export type SessionUser = {
  email: string
  name: string
  companyName: string
  companyId: string
  role: UserRole
  locationIds: string[]
}

export type AuthResult =
  | { ok: true }
  | { ok: true; needsConfirm: true }
  | { ok: false; error: string }

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim())
}

export const REMOVED_ACCOUNT = 'This account has been removed. Contact your manager.'

function screenRole(role: unknown): UserRole {
  if (role === 'driver') {
    return 'driver'
  }
  if (role === 'warehouse_staff' || role === 'warehouseStaff') {
    return 'warehouseStaff'
  }
  return 'owner'
}

function authMessage(error: unknown): string {
  const message = dbMessage(error, '').toLowerCase()
  if (message.includes('email not confirmed') || message.includes('email_not_confirmed')) {
    return 'Confirm your email, then try again.'
  }
  if (message.includes('invalid login') || message.includes('invalid credentials')) {
    return 'Email or password is incorrect.'
  }
  if (message.includes('already registered') || message.includes('already been registered')) {
    return 'An account with this email already exists.'
  }
  if (message.includes('password') && message.includes('6')) {
    return 'Password must be at least 6 characters.'
  }
  if (message.includes('unable to validate email') || message.includes('invalid email')) {
    return 'Enter a valid email address.'
  }
  if (message.includes('network') || message.includes('failed to fetch')) {
    return 'Cannot reach the database. Check the connection, then try again.'
  }
  const raw = dbMessage(error, '')
  return raw || 'Something went wrong. Please try again.'
}

function splitName(name: string): { fname: string; lname: string } {
  const parts = name.trim().split(/\s+/)
  return { fname: parts[0] ?? '', lname: parts.slice(1).join(' ') }
}

async function loadUser(userId: string, email: string): Promise<SessionUser | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, owner_id, role, fname, lname, company')
    .eq('id', userId)
    .maybeSingle()
  if (error || !data) {
    return null
  }
  const role = screenRole(data.role)
  let locationIds: string[] = []
  if (role !== 'owner') {
    const assigned = await supabase
      .from('location_assignments')
      .select('location_id')
      .eq('user_id', userId)
    locationIds = (assigned.data ?? []).map((row) => String(row.location_id))
  }
  const name = [data.fname, data.lname].filter((part) => typeof part === 'string' && part).join(' ')
  return {
    email,
    name,
    companyName: String(data.company ?? ''),
    companyId: String(data.owner_id ?? data.id),
    role,
    locationIds,
  }
}

async function userFromSession(session: Session | null): Promise<{
  user: SessionUser | null
  removed: boolean
}> {
  if (!session?.user) {
    return { user: null, removed: false }
  }
  const user = await loadUser(session.user.id, session.user.email ?? '')
  if (!user) {
    return { user: null, removed: true }
  }
  return { user, removed: false }
}

export function useSession(): { user: SessionUser | null; ready: boolean; removed: boolean } {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [ready, setReady] = useState(false)
  const [removed, setRemoved] = useState(false)

  useEffect(() => {
    let cancel = false
    const apply = (session: Session | null) => {
      void userFromSession(session).then((next) => {
        if (cancel) {
          return
        }
        setUser(next.user)
        setRemoved(next.removed)
        setReady(true)
      })
    }
    void supabase.auth.getSession().then(({ data }) => apply(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, session) => apply(session))
    return () => {
      cancel = true
      data.subscription.unsubscribe()
    }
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

  const { fname, lname } = splitName(name)
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { company: companyName, fname, lname } },
  })
  if (error) {
    return { ok: false, error: authMessage(error) }
  }
  if (!data.session) {
    return { ok: true, needsConfirm: true }
  }
  const profile = await loadUser(data.session.user.id, email)
  if (!profile) {
    await supabase.auth.signOut()
    return { ok: false, error: 'The database did not save this account.' }
  }
  return { ok: true }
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

  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    return { ok: false, error: authMessage(error) }
  }
  const profile = await loadUser(data.user.id, email)
  if (!profile) {
    await supabase.auth.signOut()
    return { ok: false, error: REMOVED_ACCOUNT }
  }
  return { ok: true }
}

export async function logout() {
  await supabase.auth.signOut()
}

export async function requestPasswordReset(emailInput: string): Promise<AuthResult> {
  const email = emailInput.trim().toLowerCase()

  if (!email) {
    return { ok: false, error: 'Please fill in every field.' }
  }
  if (!isValidEmail(email)) {
    return { ok: false, error: 'Enter a valid email address.' }
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    // Point at the site root, which may sit under a sub-path such as /Coldsense/.
    // In production the routes live in the hash, so the path is already the root.
    // main.tsx sees ?reset=1 and opens the reset page once Supabase has read the link.
    redirectTo: `${window.location.origin}${import.meta.env.PROD ? window.location.pathname : '/'}?reset=1`,
  })
  if (error) {
    const message = dbMessage(error, '').toLowerCase()
    if (message.includes('not found') || message.includes('user')) {
      return { ok: false, error: 'No account uses that email.' }
    }
    return { ok: false, error: authMessage(error) }
  }
  return { ok: true }
}

export async function updatePassword(
  password: string,
  confirmPassword: string,
): Promise<AuthResult> {
  if (!password || !confirmPassword) {
    return { ok: false, error: 'Please fill in every field.' }
  }
  if (password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' }
  }
  if (password !== confirmPassword) {
    return { ok: false, error: 'Passwords do not match.' }
  }
  const { error } = await supabase.auth.updateUser({ password })
  if (error) {
    return { ok: false, error: authMessage(error) }
  }
  return { ok: true }
}
