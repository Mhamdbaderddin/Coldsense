import type { UserRole } from '../auth/session'
import { dbMessage, supabase } from '../lib/supabase'

export type TeamMember = {
  id: string
  name: string
  email: string
  role: UserRole
  locationIds: string[]
}

function screenRole(role: unknown): UserRole {
  if (role === 'driver') {
    return 'driver'
  }
  if (role === 'warehouse_staff' || role === 'warehouseStaff') {
    return 'warehouseStaff'
  }
  return 'owner'
}

function storedRole(role: 'warehouseStaff' | 'driver'): 'warehouse_staff' | 'driver' {
  return role === 'driver' ? 'driver' : 'warehouse_staff'
}

async function accountCall(body: Record<string, unknown>): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string }> {
  const { data, error } = await supabase.functions.invoke('manage-account', { body })
  if (error) {
    let detail = dbMessage(error, 'Could not update the team.')
    const context = (error as { context?: unknown }).context
    if (context instanceof Response) {
      const text = await context.text().catch(() => '')
      if (text) {
        try {
          const parsed = JSON.parse(text) as { error?: string }
          detail = parsed.error || text
        } catch {
          detail = text
        }
      }
    }
    return { ok: false, error: detail }
  }
  const payload = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  if (typeof payload.error === 'string' && payload.error) {
    return { ok: false, error: payload.error }
  }
  return { ok: true, data: payload }
}

export async function listTeam(companyId: string): Promise<TeamMember[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, role, fname, lname, owner_id')
    .or(`id.eq.${companyId},owner_id.eq.${companyId}`)
  if (error) {
    throw error
  }
  const ids = (data ?? []).map((row) => String(row.id))
  const assigned = ids.length
    ? await supabase.from('location_assignments').select('user_id, location_id').in('user_id', ids)
    : { data: [] }
  const places = new Map<string, string[]>()
  for (const row of assigned.data ?? []) {
    const userId = String(row.user_id)
    const list = places.get(userId) ?? []
    list.push(String(row.location_id))
    places.set(userId, list)
  }
  const people: TeamMember[] = (data ?? []).map((row) => {
    const name = [row.fname, row.lname].filter((part) => typeof part === 'string' && part).join(' ')
    return {
      id: String(row.id),
      name,
      email: '',
      role: screenRole(row.role),
      locationIds: places.get(String(row.id)) ?? [],
    }
  })
  people.sort((a, b) => a.name.localeCompare(b.name))
  return people
}

export async function removeTeamMember(uid: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const result = await accountCall({ action: 'delete_staff', user_id: uid })
  if (!result.ok) {
    return { ok: false, error: result.error || 'Could not remove this person.' }
  }
  return { ok: true }
}

export async function updateTeamMember(input: {
  uid: string
  locationIds: string[]
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (input.locationIds.length === 0) {
    return { ok: false, error: 'Choose at least one place.' }
  }
  const { error: removed } = await supabase.from('location_assignments').delete().eq('user_id', input.uid)
  if (removed) {
    return { ok: false, error: 'Could not save this place.' }
  }
  const { error } = await supabase.from('location_assignments').insert(
    input.locationIds.map((locationId) => ({ location_id: locationId, user_id: input.uid })),
  )
  if (error) {
    return { ok: false, error: 'Could not save this place.' }
  }
  return { ok: true }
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
  if (input.password.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters.' }
  }
  if (input.locationIds.length === 0) {
    return { ok: false, error: 'Choose at least one place.' }
  }
  if (input.role === 'driver' && input.locationIds.length !== 1) {
    return { ok: false, error: 'A driver is assigned to one truck.' }
  }

  const parts = name.split(/\s+/)
  const result = await accountCall({
    action: 'create_staff',
    email,
    password: input.password,
    role: storedRole(input.role),
    fname: parts[0],
    lname: parts.slice(1).join(' '),
    company: input.companyName,
    location_ids: input.locationIds,
  })
  if (!result.ok) {
    const lower = result.error.toLowerCase()
    if (lower.includes('already') || lower.includes('registered') || lower.includes('exists')) {
      return { ok: false, error: 'An account with this email already exists.' }
    }
    return { ok: false, error: result.error }
  }
  return { ok: true }
}
