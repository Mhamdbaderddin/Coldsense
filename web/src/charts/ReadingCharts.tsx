import { judgeValue } from '../alerts/severity'
import type { Range } from '../food/catalog'
import type { ReadingRecord } from '../readings/readings'
import { TemperatureChart, type ChartPoint } from './TemperatureChart'

export function ReadingCharts({
  readings,
  saved,
  safe,
  light = false,
}: {
  readings: ReadingRecord[]
  saved?: Range
  safe?: Range
  light?: boolean
}) {
  const ordered = [...readings].sort((a, b) => a.savedAt - b.savedAt)
  const both = saved && safe ? { saved, safe } : null

  function points(kind: 'temperature' | 'humidity' | 'light'): ChartPoint[] {
    return ordered.map((reading) => ({
      at: reading.savedAt,
      value: reading[kind],
      tone:
        !both || kind === 'light'
          ? undefined
          : kind === 'temperature'
            ? judgeValue(reading.temperature, both.saved.tempMin, both.saved.tempMax, both.safe.tempMin, both.safe.tempMax)
            : judgeValue(
                reading.humidity,
                both.saved.humidityMin,
                both.saved.humidityMax,
                both.safe.humidityMin,
                both.safe.humidityMax,
              ),
    }))
  }

  return (
    <>
      <section className="surface">
        <TemperatureChart
          title="Temperature"
          unit="°C"
          points={points('temperature')}
          low={both?.saved.tempMin}
          high={both?.saved.tempMax}
          safeLow={both?.safe.tempMin}
          safeHigh={both?.safe.tempMax}
        />
      </section>
      <section className="surface">
        <TemperatureChart
          title="Humidity"
          unit="%"
          points={points('humidity')}
          low={both?.saved.humidityMin}
          high={both?.saved.humidityMax}
          safeLow={both?.safe.humidityMin}
          safeHigh={both?.safe.humidityMax}
        />
      </section>
      {light ? (
        <section className="surface">
          <TemperatureChart title="Light" unit=" lux" points={points('light')} />
        </section>
      ) : null}
    </>
  )
}
