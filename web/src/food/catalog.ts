export type Range = {
  tempMin: number
  tempMax: number
  humidityMin: number
  humidityMax: number
}

export type FoodItem = {
  key: string
  name: string
  ideal: Range
  safe: Range
}

export const FOODS: FoodItem[] = [
  {
    key: 'dairy',
    name: 'Dairy',
    ideal: { tempMin: 0, tempMax: 4, humidityMin: 80, humidityMax: 95 },
    safe: { tempMin: -2, tempMax: 8, humidityMin: 70, humidityMax: 100 },
  },
  {
    key: 'chicken',
    name: 'Chicken',
    ideal: { tempMin: 2, tempMax: 4, humidityMin: 75, humidityMax: 90 },
    safe: { tempMin: 0, tempMax: 6, humidityMin: 60, humidityMax: 95 },
  },
  {
    key: 'vegetables',
    name: 'Vegetables',
    ideal: { tempMin: 4, tempMax: 10, humidityMin: 85, humidityMax: 95 },
    safe: { tempMin: 0, tempMax: 15, humidityMin: 70, humidityMax: 100 },
  },
  {
    key: 'ice-cream',
    name: 'Ice cream',
    ideal: { tempMin: -25, tempMax: -18, humidityMin: 80, humidityMax: 90 },
    safe: { tempMin: -30, tempMax: -12, humidityMin: 70, humidityMax: 100 },
  },
]

const SUGGESTED: FoodItem[] = [
  {
    key: 'fish',
    name: 'Fish',
    ideal: { tempMin: 0, tempMax: 2, humidityMin: 90, humidityMax: 95 },
    safe: { tempMin: -1, tempMax: 4, humidityMin: 85, humidityMax: 100 },
  },
  {
    key: 'meat',
    name: 'Meat',
    ideal: { tempMin: 0, tempMax: 2, humidityMin: 85, humidityMax: 95 },
    safe: { tempMin: -2, tempMax: 4, humidityMin: 80, humidityMax: 95 },
  },
  {
    key: 'eggs',
    name: 'Eggs',
    ideal: { tempMin: 1, tempMax: 4, humidityMin: 80, humidityMax: 85 },
    safe: { tempMin: 0, tempMax: 7, humidityMin: 70, humidityMax: 90 },
  },
  {
    key: 'cheese',
    name: 'Cheese',
    ideal: { tempMin: 1, tempMax: 4, humidityMin: 80, humidityMax: 90 },
    safe: { tempMin: 0, tempMax: 8, humidityMin: 70, humidityMax: 95 },
  },
  {
    key: 'juice',
    name: 'Juice',
    ideal: { tempMin: 0, tempMax: 4, humidityMin: 80, humidityMax: 90 },
    safe: { tempMin: -1, tempMax: 6, humidityMin: 70, humidityMax: 95 },
  },
]

export function findFood(key: string): FoodItem | undefined {
  return FOODS.find((food) => food.key === key)
}

export function findFoodIn(foods: FoodItem[], key: string): FoodItem | undefined {
  return foods.find((food) => food.key === key) ?? findFood(key)
}

export function suggestKnown(name: string): FoodItem | undefined {
  const key = foodKeyFromName(name)
  const typed = name.trim().toLowerCase()
  if (!key && !typed) {
    return undefined
  }
  return [...FOODS, ...SUGGESTED].find(
    (food) => food.key === key || food.name.toLowerCase() === typed,
  )
}

export function foodKeyFromName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
}

export function safeRangeError(name: string, safe: Range): string | null {
  if (!name.trim()) {
    return 'Enter a food name.'
  }
  if (!foodKeyFromName(name)) {
    return 'Use a name with letters or numbers.'
  }
  const numbers = [safe.tempMin, safe.tempMax, safe.humidityMin, safe.humidityMax]
  if (numbers.some((value) => !Number.isFinite(value))) {
    return 'Enter a number in every safe-limit box.'
  }
  if (safe.tempMin >= safe.tempMax) {
    return 'Lowest temperature must be below the highest.'
  }
  if (safe.humidityMin >= safe.humidityMax) {
    return 'Lowest humidity must be below the highest.'
  }
  if (safe.humidityMin < 0 || safe.humidityMax > 100) {
    return 'Humidity must stay between 0% and 100%.'
  }
  return null
}

export function rangeText(range: Range): string {
  return `${range.tempMin}°C to ${range.tempMax}°C, ${range.humidityMin}% to ${range.humidityMax}% humidity`
}

export function suggestRange(food: FoodItem, remembered: Range | null): {
  range: Range
  fromMemory: boolean
} {
  if (remembered) {
    return { range: { ...remembered }, fromMemory: true }
  }
  return { range: { ...food.ideal }, fromMemory: false }
}

export function rangeError(food: FoodItem, range: Range): string | null {
  const numbers = [range.tempMin, range.tempMax, range.humidityMin, range.humidityMax]
  if (numbers.some((value) => !Number.isFinite(value))) {
    return 'Enter a number in every range box.'
  }
  if (range.tempMin >= range.tempMax) {
    return 'Lowest temperature must be below the highest.'
  }
  if (range.humidityMin >= range.humidityMax) {
    return 'Lowest humidity must be below the highest.'
  }
  if (range.tempMin < food.safe.tempMin || range.tempMax > food.safe.tempMax) {
    return `${food.name} must stay between ${food.safe.tempMin}°C and ${food.safe.tempMax}°C.`
  }
  if (range.humidityMin < food.safe.humidityMin || range.humidityMax > food.safe.humidityMax) {
    return `${food.name} humidity must stay between ${food.safe.humidityMin}% and ${food.safe.humidityMax}%.`
  }
  return null
}
