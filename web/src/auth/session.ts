import { useSyncExternalStore } from 'react'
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
  if (message.includes('email rate limit')) {
    return 'Too many emails were sent from ColdSense. Wait an hour, then try again.'
  }
  if (message.includes('for security purposes')) {
    return 'An email was just sent. Wait a minute, then try again.'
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
  if (error) {
    throw error
  }
  if (!data) {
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

type SessionState = { user: SessionUser | null; ready: boolean; removed: boolean }

// One copy of the session for the whole site, so each page does not load the profile again.
let state: SessionState = { user: null, ready: false, removed: false }
const listeners = new Set<() => void>()
let started = false

function publish(next: SessionState) {
  const same = JSON.stringify(next) === JSON.stringify(state)
  if (same) {
    return
  }
  // Keep the same user object when nothing changed, so pages do not reload their data.
  const user = JSON.stringify(next.user) === JSON.stringify(state.user) ? state.user : next.user
  state = { ...next, user }
  listeners.forEach((listener) => listener())
}

async function apply(session: Session | null) {
  if (!session?.user) {
    publish({ user: null, ready: true, removed: false })
    return
  }
  try {
    const user = await loadUser(session.user.id, session.user.email ?? '')
    publish({ user, ready: true, removed: !user })
  } catch {
    // A dropped connection is not a removed account: keep what we had.
    publish({ ...state, ready: true })
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (!started) {
    started = true
    // Supabase sends the current session first, then every change.
    supabase.auth.onAuthStateChange((_event, session) => {
      // Wait a tick: Supabase must finish this callback before it can answer a query.
      setTimeout(() => void apply(session), 0)
    })
  }
  return () => listeners.delete(listener)
}

export function useSession(): SessionState {
  return useSyncExternalStore(subscribe, () => state)
}

/**
 * Where email links come back to: the site root, which may sit under a sub-path such
 * as /Coldsense/. Supabase must list this address, or it sends people somewhere else.
 */
function siteAddress(): string {
  return `${window.location.origin}${import.meta.env.PROD ? window.location.pathname : '/'}`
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
    options: {
      data: { company: companyName, fname, lname },
      emailRedirectTo: siteAddress(),
    },
  })
  if (error) {
    return { ok: false, error: authMessage(error) }
  }
  if (!data.session) {
    return { ok: true, needsConfirm: true }
  }
  const profile = await loadUser(data.session.user.id, email).catch(() => null)
  if (!profile) {
    await supabase.auth.signOut()
    return { ok: false, error: 'The database did not save this account.' }
  }
  publish({ user: profile, ready: true, removed: false })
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
  let profile: SessionUser | null
  try {
    profile = await loadUser(data.user.id, email)
  } catch (caught) {
    return { ok: false, error: authMessage(caught) }
  }
  if (!profile) {
    await supabase.auth.signOut()
    return { ok: false, error: REMOVED_ACCOUNT }
  }
  publish({ user: profile, ready: true, removed: false })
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
    redirectTo: `${siteAddress()}?reset=1`,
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
