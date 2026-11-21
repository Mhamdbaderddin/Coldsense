export type Range = {
  tempMin: number
  tempMax: number
  humidityMin: number
  humidityMax: number
}

export type ReadingNumbers = {
  temperature: number
  humidity: number
}

export type Severity = 'ok' | 'minor' | 'critical'

type FoodCheck = {
  foodKey: string
  foodName: string
  confirmed: Range
  safe: Range
}

const RANK: Record<Severity, number> = {
  ok: 0,
  minor: 1,
  critical: 2,
}

const SAFE: Record<string, { name: string; safe: Range }> = {
  dairy: {
    name: 'Dairy',
    safe: { tempMin: -2, tempMax: 8, humidityMin: 70, humidityMax: 100 },
  },
  chicken: {
    name: 'Chicken',
    safe: { tempMin: 0, tempMax: 6, humidityMin: 60, humidityMax: 95 },
  },
  vegetables: {
    name: 'Vegetables',
    safe: { tempMin: 0, tempMax: 15, humidityMin: 70, humidityMax: 100 },
  },
  'ice-cream': {
    name: 'Ice cream',
    safe: { tempMin: -30, tempMax: -12, humidityMin: 70, humidityMax: 100 },
  },
}

const SHELF_MINUTES: Record<string, number> = {
  dairy: 120,
  chicken: 60,
  vegetables: 240,
  'ice-cream': 30,
}

function outside(value: number, min: number, max: number): boolean {
  return value < min || value > max
}

export function builtinFood(foodKey: string): { name: string; safe: Range } | undefined {
  return SAFE[foodKey]
}

export function judgeReading(reading: ReadingNumbers, confirmed: Range, safe: Range): Severity {
  const tempOutside = outside(reading.temperature, confirmed.tempMin, confirmed.tempMax)
  const humidityOutside = outside(reading.humidity, confirmed.humidityMin, confirmed.humidityMax)
  if (!tempOutside && !humidityOutside) {
    return 'ok'
  }
  const tempUnsafe = outside(reading.temperature, safe.tempMin, safe.tempMax)
  const humidityUnsafe = outside(reading.humidity, safe.humidityMin, safe.humidityMax)
  if (tempUnsafe || humidityUnsafe) {
    return 'critical'
  }
  return 'minor'
}

export function judgeFoods(
  reading: ReadingNumbers,
  foods: FoodCheck[],
): { severity: Severity; food: FoodCheck | null } {
  let chosen: { severity: Severity; food: FoodCheck } | null = null
  for (const food of foods) {
    const severity = judgeReading(reading, food.confirmed, food.safe)
    if (!chosen || RANK[severity] > RANK[chosen.severity]) {
      chosen = { severity, food }
    }
  }
  if (!chosen || chosen.severity === 'ok') {
    return { severity: 'ok', food: null }
  }
  return chosen
}

export function describeProblem(
  placeName: string,
  foodName: string,
  reading: ReadingNumbers,
  confirmed: Range,
): string {
  const parts: string[] = []
  if (outside(reading.temperature, confirmed.tempMin, confirmed.tempMax)) {
    parts.push(`${reading.temperature}°C, outside ${confirmed.tempMin}°C to ${confirmed.tempMax}°C`)
  }
  if (outside(reading.humidity, confirmed.humidityMin, confirmed.humidityMax)) {
    parts.push(
      `${reading.humidity}% humidity, outside ${confirmed.humidityMin}% to ${confirmed.humidityMax}%`,
    )
  }
  return `${placeName}: ${foodName} is outside its saved range (${parts.join('; ')}).`
}

export function correctiveAction(reading: ReadingNumbers, confirmed: Range): string {
  const parts: string[] = []
  if (reading.temperature > confirmed.tempMax) {
    parts.push('Check the refrigeration unit.')
  } else if (reading.temperature < confirmed.tempMin) {
    parts.push('Check the door or a unit that is too cold.')
  }
  if (reading.humidity > confirmed.humidityMax || reading.humidity < confirmed.humidityMin) {
    parts.push('Check the door seal.')
  }
  return parts.join(' ')
}

export function shelfBudgetMinutes(foodKey: string): number {
  return SHELF_MINUTES[foodKey] ?? 120
}

export function shelfMinutesLeft(input: { foodKey: string; alertAt: number; now: number }): number {
  const start = input.alertAt || input.now
  const spent = Math.max(0, Math.round((input.now - start) / 60000))
  return Math.max(0, shelfBudgetMinutes(input.foodKey) - spent)
}

export function shelfLifeText(minutesLeft: number): string {
  if (minutesLeft <= 0) {
    return 'No time left on this rule.'
  }
  if (minutesLeft < 60) {
    return `About ${minutesLeft} ${minutesLeft === 1 ? 'minute' : 'minutes'} left.`
  }
  const hours = Math.floor(minutesLeft / 60)
  const minutes = minutesLeft % 60
  const hourWord = hours === 1 ? 'hour' : 'hours'
  if (minutes === 0) {
    return `About ${hours} ${hourWord} left.`
  }
  const minuteWord = minutes === 1 ? 'minute' : 'minutes'
  return `About ${hours} ${hourWord} ${minutes} ${minuteWord} left.`
}

export function shouldWriteAlert(input: {
  alerts: { foodKey: string; severity: string; status: string; savedAt: number }[]
  readings: { outcome: string; savedAt: number }[]
  foodKey: string
  severity: string
}): boolean {
  const same = input.alerts
    .filter(
      (alert) =>
        alert.foodKey === input.foodKey &&
        alert.severity === input.severity &&
        alert.status === 'new',
    )
    .sort((a, b) => b.savedAt - a.savedAt)
  if (same.length === 0) {
    return true
  }
  const latest = same[0].savedAt
  return input.readings.some((reading) => reading.outcome === 'ok' && reading.savedAt > latest)
}
