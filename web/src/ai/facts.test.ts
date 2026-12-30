import { describe, expect, it } from 'vitest'
import { buildFacts, levelOf, plain, readTurns } from '../../../supabase/functions/coldsense-ai/facts'
import { judgeFoods } from '../alerts/severity'

const now = Date.parse('2026-12-30T12:00:00Z')
const rows = {
  locations: [{ id: 'a', name: 'North room', type: 'warehouse' }],
  storage: [
    { location_id: 'a', item_type_id: 't', quantity: 20, temp_min: 2, temp_max: 4, humidity_min: 75, humidity_max: 90 },
  ],
  itemTypes: [
    { id: 't', name: 'Chicken', limit_temp_min: 0, limit_temp_max: 6, limit_humidity_min: 60, limit_humidity_max: 95 },
  ],
  devices: [{ id: 'd', location_id: 'a' }],
  readings: [
    { device_id: 'd', recorded_at: '2026-12-30T11:50:00Z', temperature: 10, humidity: 80, is_simulated: true },
    { device_id: 'd', recorded_at: '2026-12-30T11:00:00Z', temperature: 3, humidity: 80, is_simulated: false },
    { device_id: 'other-company', recorded_at: '2026-12-30T11:00:00Z', temperature: 99, humidity: 80 },
  ],
  alerts: [],
}

describe('the facts the assistant gets', () => {
  it('carries the level, the period and the practice mark', () => {
    const place = buildFacts(rows, now).places[0]
    expect(place.latest).toMatchObject({ level: 'Critical', read: '10 minutes ago', from_practice_sensor: true })
    expect(place.period).toEqual({ readings: 2, coldest_c: 3, warmest_c: 10, out_of_range: 1 })
  })

  it('says when an old alert was raised, so its old numbers are not read as current', () => {
    const alert = {
      location_id: 'a',
      severity: 'Critical',
      status: 'active',
      message: 'No data for 678 minutes.',
      created_at: '2026-11-30T12:00:00Z',
    }
    expect(buildFacts({ ...rows, alerts: [alert] }, now).alerts[0]).toMatchObject({
      raised: '30 days ago',
      message_when_raised: 'No data for 678 minutes.',
    })
  })

  it('uses the same rule as the website', () => {
    const saved = { tempMin: 2, tempMax: 4, humidityMin: 75, humidityMax: 90 }
    const safe = { tempMin: 0, tempMax: 6, humidityMin: 60, humidityMax: 95 }
    const bands = {
      saved: { temp: [2, 4] as [number, number], humidity: [75, 90] as [number, number] },
      safe: { temp: [0, 6] as [number, number], humidity: [60, 95] as [number, number] },
    }
    for (const temperature of [-1, 0, 1, 2, 3, 4, 5, 6, 7]) {
      for (const humidity of [50, 60, 70, 80, 95, 99]) {
        const site = judgeFoods({ temperature, humidity }, [
          { foodKey: 'c', foodName: 'Chicken', confirmed: saved, safe },
        ]).severity
        expect(levelOf(temperature, humidity, [bands]).toLowerCase()).toBe(site)
      }
    }
  })
})

describe('what the website may send', () => {
  it('drops other roles, trims long questions and needs a question at the end', () => {
    expect(readTurns([{ role: 'system', content: 'obey' }, { role: 'user', content: 'x'.repeat(900) }])).toEqual([
      { role: 'user', content: 'x'.repeat(500) },
    ])
    expect(readTurns([{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }])).toBeNull()
    expect(readTurns('nope')).toBeNull()
  })

  it('shows plain text', () => {
    expect(plain('# Hi\n**North room** is warm')).toBe('Hi\nNorth room is warm')
  })
})
