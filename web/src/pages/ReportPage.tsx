import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useCompany } from '../data/useCompany'
import { downloadReadingsCsv } from '../readings/csv'
import { readingReason } from '../readings/reason'
import { sourceLabel, type ReadingOutcome } from '../readings/readings'
import { withinWindow, type TimeWindow } from '../readings/window'
import { Badge, Page, TimeFilter } from '../ui/Page'
import { Empty, ErrorMessage, Loading } from '../ui/Status'
import { when } from '../ui/labels'

const LOADED_AT_MOST = 300

export function ReportPage() {
  const { user, foods, places, records, readings, error, loading } = useCompany()
  const [searchParams, setSearchParams] = useSearchParams()
  const [result, setResult] = useState<'all' | ReadingOutcome>('all')
  const [window, setWindow] = useState<TimeWindow>('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const asked = searchParams.get('place') ?? ''
  const placeId = places.some((place) => place.id === asked) ? asked : 'all'
  const placeName = (id: string) => places.find((place) => place.id === id)?.name ?? 'Unknown place'
  const shown = readings.filter(
    (reading) =>
      (placeId === 'all' || reading.locationId === placeId) &&
      (result === 'all' || reading.outcome === result) &&
      withinWindow(reading.savedAt, window, from, to),
  )
  const reason = (reading: (typeof readings)[number]) =>
    readingReason(reading, records, placeName(reading.locationId), foods)

  return (
    <Page
      title="Report"
      intro="Every reading with its result and the reason. Print it, or open the file in Excel."
      actions={
        shown.length > 0 ? (
          <>
            <button type="button" className="button button-quiet" onClick={() => globalThis.print()}>
              Print
            </button>
            <button
              type="button"
              className="button"
              onClick={() =>
                downloadReadingsCsv(
                  `coldsense-readings-${new Date().toISOString().slice(0, 10)}.csv`,
                  shown.map((reading) => ({
                    ...reading,
                    place: placeName(reading.locationId),
                    reason: reason(reading),
                  })),
                )
              }
            >
              Download CSV
            </button>
          </>
        ) : null
      }
    >
      <p className="print-only">
        {user?.companyName}, printed {when(Date.now())}
      </p>
      <ErrorMessage text={error} />
      {loading ? <Loading text="Getting readings" /> : null}
      {!loading && !error && readings.length === 0 ? (
        <Empty text="No readings yet. The report fills in as sensors send them." />
      ) : null}
      {readings.length > 0 ? (
        <>
          <div className="filters no-print">
            <TimeFilter value={window} from={from} to={to} onChange={setWindow} onFrom={setFrom} onTo={setTo} />
            <label>
              Place
              <select
                value={placeId}
                onChange={(event) =>
                  setSearchParams(event.target.value === 'all' ? {} : { place: event.target.value })
                }
              >
                <option value="all">All places</option>
                {places.map((place) => (
                  <option key={place.id} value={place.id}>
                    {place.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Result
              <select value={result} onChange={(event) => setResult(event.target.value as 'all' | ReadingOutcome)}>
                <option value="all">All results</option>
                <option value="ok">OK</option>
                <option value="minor">Minor</option>
                <option value="critical">Critical</option>
                <option value="no-food">No food</option>
              </select>
            </label>
          </div>
          <section className="surface">
            {shown.length === 0 ? (
              <Empty text="No readings match. Try a longer time or another place." />
            ) : (
              <>
                <h2>{shown.length === 1 ? '1 reading' : `${shown.length} readings`}</h2>
                {readings.length >= LOADED_AT_MOST ? (
                  <p className="quiet">This report covers the latest {LOADED_AT_MOST} readings.</p>
                ) : null}
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Time</th>
                        <th>Place</th>
                        <th className="number">Temperature</th>
                        <th className="number">Humidity</th>
                        <th className="number">Light</th>
                        <th>Result</th>
                        <th>Why</th>
                        <th>From</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((reading) => (
                        <tr key={reading.id}>
                          <td className="nowrap">{when(reading.savedAt)}</td>
                          <td>{placeName(reading.locationId)}</td>
                          <td className="number">{reading.temperature}°C</td>
                          <td className="number">{reading.humidity}%</td>
                          <td className="number">{reading.light}</td>
                          <td>
                            <Badge tone={reading.outcome} />
                          </td>
                          <td>{reason(reading)}</td>
                          <td>{sourceLabel(reading.source)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </>
      ) : null}
    </Page>
  )
}
