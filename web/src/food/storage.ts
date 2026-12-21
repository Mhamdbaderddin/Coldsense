import { seesEveryPlace, type Viewer } from '../auth/viewer'
import { dbMessage, schemaMode, supabase } from '../lib/supabase'
import type { Range } from './catalog'

export type StorageRecord = {
  id: string
  locationId: string
  foodKey: string
  quantity: number
  confirmedRange: Range
  savedAt: number
}

type StorageRow = {
  id: string
  location_id: string
  food_type_id?: string | null
  item_type_id?: string | null
  quantity: number
  temp_min: number
  temp_max: number
  humidity_min: number
  humidity_max: number
  date_added: string
  status: string
}

function friendlyError(error: unknown): string {
  const message = dbMessage(error, '')
  const lower = message.toLowerCase()
  if (lower.includes('row-level') || lower.includes('only an owner') || lower.includes('not allowed')) {
    return 'You are not allowed to save this food.'
  }
  if (lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Cannot reach the database. Check the connection, then try again.'
  }
  return message || 'Something went wrong. Please try again.'
}

function readRow(row: StorageRow): StorageRecord {
  return {
    id: row.id,
    locationId: row.location_id,
    foodKey: String(row.item_type_id ?? row.food_type_id ?? ''),
    quantity: Number(row.quantity),
    confirmedRange: {
      tempMin: Number(row.temp_min),
      tempMax: Number(row.temp_max),
      humidityMin: Number(row.humidity_min),
      humidityMax: Number(row.humidity_max),
    },
    savedAt: Date.parse(row.date_added) || 0,
  }
}

export async function listStorage(companyId: string, viewer?: Viewer): Promise<StorageRecord[]> {
  const mode = await schemaMode()
  const typeColumn = mode === 'items' ? 'item_type_id' : 'food_type_id'
  let locationIds = viewer?.locationIds ?? []
  if (seesEveryPlace(viewer)) {
    const places = await supabase.from('locations').select('id').eq('owner_id', companyId)
    locationIds = (places.data ?? []).map((row) => String(row.id))
  }
  if (locationIds.length === 0) {
    return []
  }
  const { data, error } = await supabase
    .from('storage_records')
    .select(`id, location_id, ${typeColumn}, quantity, temp_min, temp_max, humidity_min, humidity_max, date_added, status`)
    .in('location_id', locationIds)
    .eq('status', 'active')
  if (error) {
    throw error
  }
  return (data ?? [])
    .map((row) => readRow(row as unknown as StorageRow))
    .sort((a, b) => b.savedAt - a.savedAt)
}

export function rememberedRange(records: StorageRecord[], foodKey: string): Range | null {
  const match = records.find((record) => record.foodKey === foodKey)
  return match ? { ...match.confirmedRange } : null
}

async function enableCategory(itemTypeId: string): Promise<void> {
  const item = await supabase.from('item_types').select('category_id').eq('id', itemTypeId).maybeSingle()
  const category = item.data?.category_id
  if (!category) {
    return
  }
  const current = await supabase.from('owner_categories').select('category_id')
  const ids = new Set((current.data ?? []).map((row) => String(row.category_id)))
  ids.add(String(category))
  await supabase.rpc('set_my_categories', { p_categories: [...ids] })
}

export async function saveStorage(input: {
  companyId: string
  id?: string
  locationId: string
  foodKey: string
  quantity: number
  confirmedRange: Range
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!input.locationId) {
    return { ok: false, error: 'Choose a location.' }
  }
  if (!input.foodKey.trim()) {
    return { ok: false, error: 'Choose a food.' }
  }
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    return { ok: false, error: 'Enter a quantity greater than zero.' }
  }

  const mode = await schemaMode()
  if (mode === 'items') {
    await enableCategory(input.foodKey)
  }
  const { error } = await supabase.rpc('confirm_storage_range', {
    p_location: input.locationId,
    ...(mode === 'items' ? { p_item_type: input.foodKey } : { p_food_type: input.foodKey }),
    p_quantity: input.quantity,
    p_unit: 'kg',
    p_temp_min: input.confirmedRange.tempMin,
    p_temp_max: input.confirmedRange.tempMax,
    p_hum_min: input.confirmedRange.humidityMin,
    p_hum_max: input.confirmedRange.humidityMax,
  })
  if (error) {
    return { ok: false, error: friendlyError(error) }
  }
  return { ok: true }
}

export async function removeStorage(
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const mode = await schemaMode()
  let argument = id
  if (mode === 'foods') {
    const row = await supabase.from('storage_records').select('location_id').eq('id', id).maybeSingle()
    argument = String(row.data?.location_id ?? '')
    if (!argument) {
      return { ok: false, error: 'You are not allowed to remove this food.' }
    }
  }
  const { error } = await supabase.rpc('close_storage_record', mode === 'items' ? { p_record: argument } : { p_location: argument })
  if (error) {
    const message = friendlyError(error)
    return {
      ok: false,
      error: message === 'You are not allowed to save this food.'
        ? 'You are not allowed to remove this food.'
        : message,
    }
  }
  return { ok: true }
}
