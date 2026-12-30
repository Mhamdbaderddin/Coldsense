import { describe, expect, it } from 'vitest'
import { niceScale, place } from './scale'

describe('niceScale', () => {
  it('covers fresh and frozen food on one scale', () => {
    const scale = niceScale([-18, 4, 10])
    expect(scale.min).toBeLessThan(-18)
    expect(scale.max).toBeGreaterThan(10)
    expect(scale.ticks[0]).toBe(scale.min)
    expect(scale.ticks.at(-1)).toBe(scale.max)
  })

  it('still gives a scale for one value and for none', () => {
    const one = niceScale([3])
    expect(one.min).toBeLessThan(3)
    expect(one.max).toBeGreaterThan(3)
    expect(niceScale([]).ticks.length).toBeGreaterThan(1)
  })
})

describe('place', () => {
  const scale = { min: 0, max: 10, ticks: [0, 10] }

  it('puts a value on the scale and keeps strays at the edge', () => {
    expect(place(5, scale)).toBe(50)
    expect(place(-20, scale)).toBe(0)
    expect(place(99, scale)).toBe(100)
  })
})
