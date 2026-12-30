import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../ui/Page'
import { ago, type Tone } from '../ui/labels'
import type { Range } from '../food/catalog'
import { niceScale, place } from './scale'

export type RailRow = {
  id: string
  name: string
  detail: string
  tone: Tone
  offline: boolean
  temperature: number | null
  humidity: number | null
  savedAt: number
  saved?: Range
  safe?: Range
}

function band(low: number, high: number, scale: ReturnType<typeof niceScale>): CSSProperties {
  const left = place(low, scale)
  return { left: `${left}%`, width: `${place(high, scale) - left}%` }
}

function HumidityNote({ humidity, saved }: { humidity: number; saved?: Range }) {
  const word = !saved || (humidity >= saved.humidityMin && humidity <= saved.humidityMax)
    ? ''
    : humidity < saved.humidityMin
      ? 'too dry'
      : 'too humid'
  return (
    <span className={word ? 'rail-off' : undefined}>
      {humidity}% humidity{word ? `, ${word}` : ''}
    </span>
  )
}

/** Every place on one shared temperature scale. */
export function TemperatureRail({ rows }: { rows: RailRow[] }) {
  const scale = niceScale(
    rows.flatMap((row) =>
      [row.temperature, row.saved?.tempMin, row.saved?.tempMax, row.safe?.tempMin, row.safe?.tempMax].filter(
        (value): value is number => typeof value === 'number',
      ),
    ),
    6,
  )
  return (
    <div className="rail">
      <div className="rail-axis" aria-hidden="true">
        <div>
          {scale.ticks.map((tick) => (
            <span key={tick} style={{ left: `${place(tick, scale)}%` }}>
              {tick}°
            </span>
          ))}
        </div>
      </div>
      <ul>
        {rows.map((row) => (
          <li key={row.id}>
            <Link to={`/place/${row.id}`} className="rail-row">
              <span className="rail-name">
                <strong>{row.name}</strong>
                <span>{row.detail}</span>
              </span>
              <span className="rail-track">
                {scale.ticks.map((tick) => (
                  <i key={tick} className="rail-tick" style={{ left: `${place(tick, scale)}%` }} />
                ))}
                {row.safe ? <i className="rail-safe" style={band(row.safe.tempMin, row.safe.tempMax, scale)} /> : null}
                {row.saved ? (
                  <i className="rail-saved" style={band(row.saved.tempMin, row.saved.tempMax, scale)} />
                ) : null}
                {row.temperature !== null ? (
                  <i
                    className={`rail-needle tone-${row.tone}${row.offline ? ' rail-old' : ''}`}
                    style={{ left: `${place(row.temperature, scale)}%` }}
                  />
                ) : null}
              </span>
              <span className="rail-value">
                {row.temperature === null ? (
                  <b>–</b>
                ) : (
                  <b>
                    {row.temperature}
                    <small>°C</small>
                  </b>
                )}
                {row.humidity === null ? null : <HumidityNote humidity={row.humidity} saved={row.saved} />}
              </span>
              <span className="rail-state">
                <Badge tone={row.tone} />
                <span>
                  {row.temperature === null ? 'No reading yet' : `${row.offline ? 'Offline, read' : 'Read'} ${ago(row.savedAt)}`}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="rail-key">
        <span>
          <i className="rail-saved" /> Saved range
        </span>
        <span>
          <i className="rail-safe" /> Safe limit
        </span>
        <span>
          <i className="rail-needle" /> Latest reading
        </span>
      </p>
    </div>
  )
}
