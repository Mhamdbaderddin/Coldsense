import { useEffect, useState } from 'react'
import { addDoc, collection, getDocs, query, serverTimestamp, where } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { FOODS, type FoodItem, type Range } from './catalog'

function readRange(value: unknown): Range | null {
  if (!value || typeof value !== 'object') {
    return null
  }
  const data = value as Record<string, unknown>
  const range = {
    tempMin: Number(data.tempMin),
    tempMax: Number(data.tempMax),
    humidityMin: Number(data.humidityMin),
    humidityMax: Number(data.humidityMax),
  }
  if (Object.values(range).some((item) => !Number.isFinite(item))) {
    return null
  }
  return range
}

function friendlyError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : ''
  if (code === 'permission-denied') {
    return 'You are not allowed to add this food type.'
  }
  if (code === 'unavailable' || code === 'auth/network-request-failed') {
    return 'Cannot reach the practice database. Start it, then try again.'
  }
  return 'Something went wrong. Please try again.'
}

export function mergeFoods(saved: FoodItem[]): FoodItem[] {
  const byKey = new Map(FOODS.map((food) => [food.key, food]))
  for (const food of saved) {
    byKey.set(food.key, food)
  }
  return [...byKey.values()]
}

export async function listFoodTypes(companyId: string): Promise<FoodItem[]> {
  const snap = await getDocs(query(collection(db, 'foodTypes'), where('companyId', '==', companyId)))
  return snap.docs.flatMap((item) => {
    const data = item.data()
    const ideal = readRange(data.ideal)
    const safe = readRange(data.safe)
    const key = String(data.key ?? '')
    const name = String(data.name ?? '')
    if (!key || !name || !ideal || !safe) {
      return []
    }
    return [{ key, name, ideal, safe }]
  })
}

export async function ensureFoodTypes(companyId: string): Promise<FoodItem[]> {
  const existing = await listFoodTypes(companyId)
  const have = new Set(existing.map((food) => food.key))
  const missing = FOODS.filter((food) => !have.has(food.key))
  if (missing.length === 0) {
    return mergeFoods(existing)
  }
  await Promise.all(
    missing.map((food) =>
      addDoc(collection(db, 'foodTypes'), {
        companyId,
        key: food.key,
        name: food.name,
        ideal: food.ideal,
        safe: food.safe,
        createdAt: serverTimestamp(),
      }),
    ),
  )
  return mergeFoods(await listFoodTypes(companyId))
}

export async function saveFoodType(input: {
  companyId: string
  key: string
  name: string
  safe: Range
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await addDoc(collection(db, 'foodTypes'), {
      companyId: input.companyId,
      key: input.key,
      name: input.name,
      ideal: input.safe,
      safe: input.safe,
      createdAt: serverTimestamp(),
    })
    return { ok: true }
  } catch (error) {
    return { ok: false, error: friendlyError(error) }
  }
}

export function useFoodTypes(companyId: string | undefined): FoodItem[] {
  const [foods, setFoods] = useState<FoodItem[]>(FOODS)
  useEffect(() => {
    if (!companyId) {
      return
    }
    let cancelled = false
    void listFoodTypes(companyId)
      .then((saved) => {
        if (!cancelled) {
          setFoods(mergeFoods(saved))
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFoods(FOODS)
        }
      })
    return () => {
      cancelled = true
    }
  }, [companyId])
  return foods
}
