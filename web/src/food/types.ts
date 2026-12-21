import { useEffect, useState } from 'react'
import { dbMessage, schemaMode, supabase } from '../lib/supabase'
import { FOODS, type FoodItem, type Range } from './catalog'

type TypeRow = {
  id: string
  name: string
  category_id?: string | null
  ideal_temp_min: number
  ideal_temp_max: number
  ideal_humidity_min: number
  ideal_humidity_max: number
  limit_temp_min: number
  limit_temp_max: number
  limit_humidity_min: number
  limit_humidity_max: number
}

function range(min: number, max: number, humidityMin: number, humidityMax: number): Range | null {
  const next = {
    tempMin: Number(min),
    tempMax: Number(max),
    humidityMin: Number(humidityMin),
    humidityMax: Number(humidityMax),
  }
  if (Object.values(next).some((item) => !Number.isFinite(item))) {
    return null
  }
  return next
}

function readType(row: TypeRow): FoodItem | null {
  const ideal = range(row.ideal_temp_min, row.ideal_temp_max, row.ideal_humidity_min, row.ideal_humidity_max)
  const safe = range(row.limit_temp_min, row.limit_temp_max, row.limit_humidity_min, row.limit_humidity_max)
  if (!row.id || !row.name || !ideal || !safe) {
    return null
  }
  return { key: row.id, name: row.name, ideal, safe }
}

const TYPE_COLUMNS =
  'id, name, ideal_temp_min, ideal_temp_max, ideal_humidity_min, ideal_humidity_max, limit_temp_min, limit_temp_max, limit_humidity_min, limit_humidity_max'

export function mergeFoods(saved: FoodItem[]): FoodItem[] {
  const byKey = new Map(FOODS.map((food) => [food.key, food]))
  for (const food of saved) {
    byKey.set(food.key, food)
  }
  return [...byKey.values()]
}

export async function listFoodTypes(companyId: string): Promise<FoodItem[]> {
  const mode = await schemaMode()
  const filter = `owner_id.is.null,owner_id.eq.${companyId}`
  if (mode === 'items') {
    const { data, error } = await supabase
      .from('item_types')
      .select(`category_id, ${TYPE_COLUMNS}`)
      .or(filter)
    if (error) {
      throw error
    }
    return (data ?? []).flatMap((row) => {
      const food = readType(row as TypeRow)
      return food ? [food] : []
    })
  }
  const { data, error } = await supabase.from('food_types').select(TYPE_COLUMNS).or(filter)
  if (error) {
    throw error
  }
  return (data ?? []).flatMap((row) => {
    const food = readType(row as TypeRow)
    return food ? [food] : []
  })
}

export async function ensureFoodTypes(companyId: string): Promise<FoodItem[]> {
  const saved = await listFoodTypes(companyId)
  if (saved.length === 0) {
    throw new Error('No food types are in the database yet. Ask the team to run the seed.')
  }
  return saved
}

async function preferredCategory(): Promise<string | null> {
  const { data } = await supabase.from('categories').select('id, name').is('owner_id', null)
  const rows = data ?? []
  const food = rows.find((row) => String(row.name).toLowerCase() === 'food')
  const id = food?.id ?? rows[0]?.id
  return typeof id === 'string' ? id : null
}

async function mergeOwnerCategory(categoryId: string): Promise<void> {
  const current = await supabase.from('owner_categories').select('category_id')
  const ids = new Set((current.data ?? []).map((row) => String(row.category_id)))
  ids.add(categoryId)
  await supabase.rpc('set_my_categories', { p_categories: [...ids] })
}

export async function saveFoodType(input: {
  companyId: string
  key: string
  name: string
  safe: Range
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const mode = await schemaMode()
  if (mode === 'items') {
    const category = await preferredCategory()
    if (!category) {
      return { ok: false, error: 'The database has no food category yet.' }
    }
    await mergeOwnerCategory(category)
    const { data, error } = await supabase.rpc('save_custom_item_type', {
      p_category: category,
      p_name: input.name,
      p_temp_min: input.safe.tempMin,
      p_temp_max: input.safe.tempMax,
      p_hum_min: input.safe.humidityMin,
      p_hum_max: input.safe.humidityMax,
    })
    if (error) {
      return { ok: false, error: dbMessage(error, 'You are not allowed to add this food type.') }
    }
    const id = typeof data === 'string' ? data : ''
    if (!id) {
      return { ok: false, error: 'The database did not save this food type.' }
    }
    return { ok: true, id }
  }

  const { data, error } = await supabase.rpc('save_custom_food_type', {
    p_name: input.name,
    p_temp_min: input.safe.tempMin,
    p_temp_max: input.safe.tempMax,
    p_hum_min: input.safe.humidityMin,
    p_hum_max: input.safe.humidityMax,
  })
  if (error) {
    return { ok: false, error: dbMessage(error, 'You are not allowed to add this food type.') }
  }
  const id = typeof data === 'string' ? data : ''
  if (!id) {
    return { ok: false, error: 'The database did not save this food type.' }
  }
  return { ok: true, id }
}

export function useFoodTypes(companyId: string | undefined): FoodItem[] {
  const [foods, setFoods] = useState<FoodItem[]>([])
  useEffect(() => {
    if (!companyId) {
      return
    }
    let cancelled = false
    void listFoodTypes(companyId)
      .then((saved) => {
        if (!cancelled) {
          setFoods(saved)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFoods([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [companyId])
  return foods
}
