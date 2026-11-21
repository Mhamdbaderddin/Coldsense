import { describeProblem, judgeFoods } from '../alerts/severity'
import { findFoodIn, FOODS, type FoodItem } from '../food/catalog'
import type { StorageRecord } from '../food/storage'
import type { ReadingRecord } from './readings'

export function readingReason(
  reading: ReadingRecord,
  records: StorageRecord[],
  place: string,
  catalog: FoodItem[] = FOODS,
): string {
  const foods = records.flatMap((record) => {
    if (record.locationId !== reading.locationId) {
      return []
    }
    const food = findFoodIn(catalog, record.foodKey)
    if (!food) {
      return []
    }
    return [
      {
        foodKey: record.foodKey,
        foodName: food.name,
        confirmed: record.confirmedRange,
        safe: food.safe,
      },
    ]
  })
  if (foods.length === 0) {
    return 'No food is stored here.'
  }
  const numbers = { temperature: reading.temperature, humidity: reading.humidity }
  const judged = judgeFoods(numbers, foods)
  if (judged.severity === 'ok' || !judged.food) {
    return 'Inside the saved range.'
  }
  return describeProblem(place, judged.food.foodName, numbers, judged.food.confirmed)
}
