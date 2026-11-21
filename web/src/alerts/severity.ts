import type { Range } from '../food/catalog'

export type Severity = 'ok' | 'minor' | 'critical'

export type ReadingNumbers = {
  temperature: number
  humidity: number
}

export type FoodCheck = {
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

function outside(value: number, min: number, max: number): boolean {
  return value < min || value > max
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

export function judgeValue(
  value: number,
  confirmedMin: number,
  confirmedMax: number,
  safeMin: number,
  safeMax: number,
): Severity {
  if (!outside(value, confirmedMin, confirmedMax)) {
    return 'ok'
  }
  if (outside(value, safeMin, safeMax)) {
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
    parts.push(
      `${reading.temperature}°C, outside ${confirmed.tempMin}°C to ${confirmed.tempMax}°C`,
    )
  }
  if (outside(reading.humidity, confirmed.humidityMin, confirmed.humidityMax)) {
    parts.push(
      `${reading.humidity}% humidity, outside ${confirmed.humidityMin}% to ${confirmed.humidityMax}%`,
    )
  }
  return `${placeName}: ${foodName} is outside its saved range (${parts.join('; ')}).`
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

export function sampleReading(
  kind: 'normal' | 'minor' | 'critical',
  confirmed: Range,
  safe: Range,
): ReadingNumbers {
  const midTemp = (confirmed.tempMin + confirmed.tempMax) / 2
  const midHumidity = (confirmed.humidityMin + confirmed.humidityMax) / 2
  if (kind === 'normal') {
    return { temperature: round1(midTemp), humidity: round1(midHumidity) }
  }
  if (kind === 'critical') {
    return { temperature: round1(safe.tempMax + 4), humidity: round1(midHumidity) }
  }
  let temperature = confirmed.tempMax + 1
  if (temperature > safe.tempMax) {
    temperature = confirmed.tempMin - 1
  }
  if (temperature < safe.tempMin) {
    temperature = confirmed.tempMax
  }
  return { temperature: round1(temperature), humidity: round1(midHumidity) }
}

const SHELF_MINUTES: Record<string, number> = {
  dairy: 120,
  chicken: 60,
  vegetables: 240,
  'ice-cream': 30,
}

export const RANGE_LEGEND =
  'OK means inside the saved range. Minor means outside the saved range and still inside the safe limit. Critical means past the safe limit.'

export function shelfBudgetMinutes(foodKey: string): number {
  return SHELF_MINUTES[foodKey] ?? 120
}

export function correctiveAction(reading: ReadingNumbers, confirmed: Range): string {
  const parts: string[] = []
  if (reading.temperature > confirmed.tempMax) {
    parts.push('Check the refrigeration unit.')
  } else if (reading.temperature < confirmed.tempMin) {
    parts.push('Check the door or a unit that is too cold.')
  }
  if (
    reading.humidity > confirmed.humidityMax ||
    reading.humidity < confirmed.humidityMin
  ) {
    parts.push('Check the door seal.')
  }
  return parts.join(' ')
}

export function outsideSavedRange(reading: ReadingNumbers, confirmed: Range): boolean {
  return (
    outside(reading.temperature, confirmed.tempMin, confirmed.tempMax) ||
    outside(reading.humidity, confirmed.humidityMin, confirmed.humidityMax)
  )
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

export function dryReading(confirmed: Range, safe: Range): ReadingNumbers {
  const midTemp = (confirmed.tempMin + confirmed.tempMax) / 2
  let humidity = confirmed.humidityMin - 5
  if (humidity >= safe.humidityMin && humidity < confirmed.humidityMin) {
    return { temperature: round1(midTemp), humidity: round1(humidity) }
  }
  humidity = safe.humidityMin - 10
  return { temperature: round1(midTemp), humidity: round1(Math.max(0, humidity)) }
}
