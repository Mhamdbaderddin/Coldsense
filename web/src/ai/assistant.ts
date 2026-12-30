import { supabase } from '../lib/supabase'

export type ChatTurn = { role: 'user' | 'assistant'; content: string }

export type AiRequest =
  | { mode: 'ask'; messages: ChatTurn[] }
  | { mode: 'explain'; alertId: string }
  | { mode: 'brief' }

export type AiResult = { ok: true; text: string } | { ok: false; error: string }

const NOT_READY =
  'The assistant is not switched on yet. The team still has to deploy it and add its key in Supabase.'

/** Asks the server function. The AI key stays on the server and never reaches this website. */
export async function askAi(request: AiRequest): Promise<AiResult> {
  const { data, error } = await supabase.functions.invoke('coldsense-ai', { body: request })
  if (error) {
    const response = (error as { context?: unknown }).context
    if (!(response instanceof Response) || response.status === 404) {
      return { ok: false, error: navigator.onLine ? NOT_READY : 'You are offline. Connect, then ask again.' }
    }
    const body = (await response.json().catch(() => null)) as { error?: string; code?: string } | null
    if (body?.code === 'not_configured') {
      return { ok: false, error: NOT_READY }
    }
    return { ok: false, error: body?.error || 'The assistant did not answer. Try again in a moment.' }
  }
  const text = (data as { text?: unknown } | null)?.text
  return typeof text === 'string' && text.trim()
    ? { ok: true, text: text.trim() }
    : { ok: false, error: 'The assistant sent an empty answer. Try again.' }
}
