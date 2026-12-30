export type Scale = { min: number; max: number; ticks: number[] }

/** A shared scale that covers every value and starts and ends on a round number. */
export function niceScale(values: number[], target = 5): Scale {
  const clean = values.filter((value) => Number.isFinite(value))
  if (clean.length === 0) {
    return { min: 0, max: 10, ticks: [0, 5, 10] }
  }
  const low = Math.min(...clean)
  const high = Math.max(...clean)
  const rough = Math.max(high - low, 1) / target
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map((factor) => factor * power).find((size) => size >= rough) ?? 10 * power
  let min = Math.floor(low / step) * step
  let max = Math.ceil(high / step) * step
  if (min === low) {
    min -= step
  }
  if (max === high) {
    max += step
  }
  const ticks: number[] = []
  for (let index = 0; min + index * step <= max + step / 1000; index += 1) {
    ticks.push(Number((min + index * step).toFixed(6)))
  }
  return { min, max, ticks }
}

export function place(value: number, scale: Scale): number {
  const share = (value - scale.min) / (scale.max - scale.min)
  return Math.min(1, Math.max(0, share)) * 100
}
