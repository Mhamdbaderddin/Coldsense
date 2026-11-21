import { describe, expect, it } from 'vitest'
import { withinWindow } from '../readings/window'
import {
  correctiveAction,
  judgeFoods,
  judgeReading,
  shelfLifeText,
  shelfMinutesLeft,
} from './severity'
import * as cloudRules from '../../../functions/src/severity'
import type { Range } from '../food/catalog'

const confirmed: Range = { tempMin: 0, tempMax: 5, humidityMin: 80, humidityMax: 95 }
const safe: Range = { tempMin: -2, tempMax: 8, humidityMin: 70, humidityMax: 100 }

describe('withinWindow', () => {
  const morning = Date.parse('2026-11-06T06:59:00Z')

  it('keeps a reading on or after the from date when the end is open', () => {
    expect(withinWindow(morning, 'custom', '2026-11-07', '')).toBe(false)
    expect(withinWindow(Date.parse('2026-11-07T12:00:00Z'), 'custom', '2026-11-07', '')).toBe(true)
  })
})

const copies = [
  ['website', { judgeReading, judgeFoods, shelfMinutesLeft }],
  ['cloud', cloudRules],
] as const

describe('both rule copies', () => {
  const now = Date.parse('2026-11-06T09:00:00Z')

  for (const [name, rules] of copies) {
    it(`${name} treats the saved edge as OK and the safe edge as Minor`, () => {
      expect(rules.judgeReading({ temperature: 0, humidity: 80 }, confirmed, safe)).toBe('ok')
      expect(rules.judgeReading({ temperature: 5, humidity: 95 }, confirmed, safe)).toBe('ok')
      expect(rules.judgeReading({ temperature: 6, humidity: 87 }, confirmed, safe)).toBe('minor')
      expect(rules.judgeReading({ temperature: 8, humidity: 87 }, confirmed, safe)).toBe('minor')
      expect(rules.judgeReading({ temperature: 2, humidity: 70 }, confirmed, safe)).toBe('minor')
      expect(rules.judgeReading({ temperature: 8.1, humidity: 87 }, confirmed, safe)).toBe('critical')
      expect(rules.judgeReading({ temperature: 2, humidity: 69 }, confirmed, safe)).toBe('critical')
    })

    it(`${name} keeps the worse food`, () => {
      const result = rules.judgeFoods({ temperature: 7, humidity: 87 }, [
        { foodKey: 'dairy', foodName: 'Dairy', confirmed, safe },
        {
          foodKey: 'chicken',
          foodName: 'Chicken',
          confirmed: { tempMin: 2, tempMax: 4, humidityMin: 75, humidityMax: 90 },
          safe: { tempMin: 0, tempMax: 6, humidityMin: 60, humidityMax: 95 },
        },
      ])
      expect(result.severity).toBe('critical')
      expect(result.food?.foodKey).toBe('chicken')
    })

    it(`${name} starts the shelf clock at the alert`, () => {
      expect(rules.shelfMinutesLeft({ foodKey: 'dairy', alertAt: now, now })).toBe(120)
      expect(rules.shelfMinutesLeft({ foodKey: 'dairy', alertAt: now - 30 * 60 * 1000, now })).toBe(90)
    })
  }
})

describe('judgeReading', () => {
  it('stays quiet inside the saved range', () => {
    expect(judgeReading({ temperature: 2.5, humidity: 87.5 }, confirmed, safe)).toBe('ok')
  })

  it('is minor a little outside the saved range', () => {
    expect(judgeReading({ temperature: 6, humidity: 87.5 }, confirmed, safe)).toBe('minor')
    expect(judgeReading({ temperature: 2.5, humidity: 75 }, confirmed, safe)).toBe('minor')
  })

  it('is critical past the safe limit', () => {
    expect(judgeReading({ temperature: 12, humidity: 87.5 }, confirmed, safe)).toBe('critical')
  })
})

describe('judgeFoods', () => {
  it('picks the worse food', () => {
    const result = judgeFoods(
      { temperature: 12, humidity: 87.5 },
      [
        { foodKey: 'dairy', foodName: 'Dairy', confirmed, safe },
        {
          foodKey: 'chicken',
          foodName: 'Chicken',
          confirmed: { tempMin: 2, tempMax: 4, humidityMin: 75, humidityMax: 90 },
          safe: { tempMin: 0, tempMax: 6, humidityMin: 60, humidityMax: 95 },
        },
      ],
    )
    expect(result.severity).toBe('critical')
    expect(result.food?.foodKey).toBe('dairy')
  })
})

describe('correctiveAction', () => {
  it('names the check for heat, cold, and humidity', () => {
    expect(correctiveAction({ temperature: 6, humidity: 87 }, confirmed)).toBe(
      'Check the refrigeration unit.',
    )
    expect(correctiveAction({ temperature: -1, humidity: 87 }, confirmed)).toBe(
      'Check the door or a unit that is too cold.',
    )
    expect(correctiveAction({ temperature: 2, humidity: 70 }, confirmed)).toBe('Check the door seal.')
    expect(correctiveAction({ temperature: 6, humidity: 70 }, confirmed)).toBe(
      'Check the refrigeration unit. Check the door seal.',
    )
  })
})

describe('shelf life', () => {
  const now = Date.parse('2026-11-06T09:00:00Z')

  it('starts the clock at the alert time', () => {
    expect(shelfMinutesLeft({ foodKey: 'dairy', alertAt: now, now })).toBe(120)
    expect(shelfMinutesLeft({ foodKey: 'dairy', alertAt: now - 30 * 60 * 1000, now })).toBe(90)
    expect(shelfMinutesLeft({ foodKey: 'chicken', alertAt: now, now })).toBe(60)
  })

  it('writes the remaining time as a rule', () => {
    expect(shelfLifeText(120)).toBe('About 2 hours left.')
    expect(shelfLifeText(90)).toBe('About 1 hour 30 minutes left.')
    expect(shelfLifeText(0)).toBe('No time left on this rule.')
  })
})
