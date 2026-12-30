export type EmailLink = { kind: 'reset' | 'confirm'; failed: boolean }

/**
 * Reads what an email link brought back. Supabase adds the login tokens, or an
 * error, after the #. Returns null when the page was opened normally.
 */
export function readEmailLink(search: string, hash: string): EmailLink | null {
  const query = new URLSearchParams(search)
  const result = new URLSearchParams(hash.replace(/^#/, ''))
  const failed = result.has('error') || result.has('error_code')
  if (!failed && !result.has('access_token')) {
    return null
  }
  const reset = result.get('type') === 'recovery' || query.has('reset')
  return { kind: reset ? 'reset' : 'confirm', failed }
}
