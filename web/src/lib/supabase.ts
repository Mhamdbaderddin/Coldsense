import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  throw new Error('Missing Supabase settings.')
}

export const supabase = createClient(url, key)

export function deviceClient(): SupabaseClient {
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      storageKey: 'coldsense-device-auth',
    },
  })
}

export type SchemaMode = 'items' | 'foods'

let mode: SchemaMode | null = null

export async function schemaMode(): Promise<SchemaMode> {
  if (mode) {
    return mode
  }
  const probe = await supabase.from('item_types').select('id').limit(1)
  if (!probe.error) {
    mode = 'items'
    return mode
  }
  const text = probe.error.message.toLowerCase()
  if (
    probe.error.code === 'PGRST205' ||
    probe.error.code === '42P01' ||
    text.includes('item_types')
  ) {
    mode = 'foods'
    return mode
  }
  throw probe.error
}

export function dbMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = String((error as { message: unknown }).message).trim()
    if (message && message !== 'null') {
      return message
    }
  }
  return fallback
}
