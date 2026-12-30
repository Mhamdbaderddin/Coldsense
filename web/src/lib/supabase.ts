import { createClient } from '@supabase/supabase-js'
import { readEmailLink } from '../auth/emailLink'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  throw new Error('Missing Supabase settings.')
}

// Read this first: Supabase removes the tokens from the address once it has used them.
export const emailLink = readEmailLink(window.location.search, window.location.hash)

export const supabase = createClient(url, key)

export function dbMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = String((error as { message: unknown }).message).trim()
    if (message && message !== 'null') {
      return message
    }
  }
  return fallback
}
