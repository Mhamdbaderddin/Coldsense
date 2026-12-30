import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ReadingCharts } from '../charts/ReadingCharts'
import { foodsAt, rangesAt, useCompany } from '../data/useCompany'
import { sourceLine } from '../readings/readings'
import { withinWindow, type TimeWindow } from '../readings/window'
import { Page, TimeFilter, ToneKey } from '../ui/Page'
import { Empty, ErrorMessage, Loading } from '../ui/Status'

export function ChartPage() {
  const { user, foods, places, records, readings, error, loading } = useCompany()
  const [searchParams, setSearchParams] = useSearchParams()
  const [window, setWindow] = useState<TimeWindow>('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const asked = searchParams.get('place') ?? ''
  const place =
    places.find((item) => item.id === asked) ??
    places.find((item) => item.id === readings[0]?.locationId) ??
    places[0]
  const shown = readings.filter(
    (reading) => reading.locationId === place?.id && withinWindow(reading.savedAt, window, from, to),
  )
  const food = place ? foodsAt(place.id, records, foods) : ''

  return (
    <Page title="Charts" intro="How one place has changed over time. New readings join the line on their own.">
      <ErrorMessage text={error} />
      {loading ? <Loading text="Getting readings" /> : null}
      {!loading && !error && !place ? (
        <Empty text="There are no places to chart yet.">
          {user?.role === 'owner' ? (
            <Link className="button" to="/locations">
              Add a place
            </Link>
          ) : null}
        </Empty>
      ) : null}
      {place ? (
        <>
          <div className="filters">
            <TimeFilter value={window} from={from} to={to} onChange={setWindow} onFrom={setFrom} onTo={setTo} />
            <label>
              Place
              <select value={place.id} onChange={(event) => setSearchParams({ place: event.target.value })}>
                {places.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {shown.length === 0 ? (
            <Empty text={window === 'all' ? 'No readings from this place yet.' : 'No readings in this time.'} />
          ) : (
            <>
              <p>
                {food ? `Stored here: ${food}. ` : 'No food is stored here, so readings have no range. '}
                {sourceLine(shown.map((reading) => reading.source))}
              </p>
              <ReadingCharts readings={shown} light {...rangesAt(place.id, records, foods)} />
              <ToneKey />
              <p>
                <Link to={`/report?place=${place.id}`}>See these readings as a table</Link>
              </p>
            </>
          )}
        </>
      ) : null}
    </Page>
  )
}
