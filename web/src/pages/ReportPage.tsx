import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useSession, type UserRole } from '../auth/session'
import { useFoodTypes } from '../food/types'
import { listStorage, type StorageRecord } from '../food/storage'
import { listLocations, type LocationRecord } from '../locations/locations'
import { readingReason } from '../readings/reason'
import { listReadings, sourceLabel, type ReadingRecord } from '../readings/readings'
import { withinWindow, type TimeWindow } from '../readings/window'
import { Brand } from '../ui/Brand'
import { PageTitle } from '../ui/NavIcon'
import { Empty, ErrorMessage, Loading } from '../ui/Status'

const RESULT_LABEL = {
  ok: 'OK',
  minor: 'Minor',
  critical: 'Critical',
  'no-food': 'No food',
} as const

function visible(locationId: string, role: UserRole, locationIds: string[]) {
  return role === 'owner' || locationIds.includes(locationId)
}

function when(ms: number): string {
  if (!ms) {
    return 'Just now'
  }
  return new Date(ms).toLocaleString()
}

export function ReportPage() {
  const { user } = useSession()
  const foods = useFoodTypes(user?.companyId)
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedPlace = searchParams.get('place') ?? ''
  const [places, setPlaces] = useState<LocationRecord[]>([])
  const [records, setRecords] = useState<StorageRecord[]>([])
  const [readings, setReadings] = useState<ReadingRecord[]>([])
  const [placeId, setPlaceId] = useState('all')
  const [result, setResult] = useState('all')
  const [window, setWindow] = useState<TimeWindow>('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user?.companyId) {
      return
    }
    const companyId = user.companyId
    const role = user.role
    const locationIds = user.locationIds
    void (async () => {
      setLoading(true)
      try {
        const viewer = { role, locationIds }
        const [nextPlaces, nextRecords, nextReadings] = await Promise.all([
          listLocations(companyId, viewer),
          listStorage(companyId, viewer),
          listReadings(companyId, viewer),
        ])
        const allowed = nextPlaces.filter((place) => visible(place.id, role, locationIds))
        setPlaces(allowed)
        setRecords(nextRecords.filter((record) => visible(record.locationId, role, locationIds)))
        setReadings(nextReadings.filter((reading) => visible(reading.locationId, role, locationIds)))
        if (requestedPlace && allowed.some((place) => place.id === requestedPlace)) {
          setPlaceId(requestedPlace)
        }
        setError('')
      } catch {
        setError('Cannot reach the database. Check the connection, then try again.')
      } finally {
        setLoading(false)
      }
    })()
  }, [user?.companyId, user?.role, user?.locationIds, requestedPlace])

  const placeName = (id: string) => places.find((place) => place.id === id)?.name ?? 'Unknown place'
  const shown = readings.filter((reading) => {
    const samePlace = placeId === 'all' || reading.locationId === placeId
    const sameResult = result === 'all' || reading.outcome === result
    return samePlace && sameResult && withinWindow(reading.savedAt, window, from, to)
  })

  return (
    <main className="home-page">
      <header className="home-header">
        <Brand />
        <Link className="header-back" to={requestedPlace ? `/?place=${requestedPlace}` : '/'}>Back</Link>
      </header>
      <section className="panel">
        <PageTitle kind="report">Report</PageTitle>
        <p className="print-only">
          {user?.companyName} · {new Date().toLocaleString()}
        </p>
        <ErrorMessage text={error} />
        {loading ? <Loading /> : null}
        {!loading && readings.length === 0 ? <Empty text="No readings yet." /> : null}
        {readings.length > 0 ? (
          <form className="place-form no-print">
            <label>
              Place
              <select
                value={placeId}
                onChange={(event) => {
                  const next = event.target.value
                  setPlaceId(next)
                  if (next === 'all') {
                    setSearchParams({})
                  } else {
                    setSearchParams({ place: next })
                  }
                }}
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
              <select
                value={result}
                onChange={(event) => {
                  setResult(event.target.value)
                }}
              >
                <option value="all">All results</option>
                <option value="ok">OK</option>
                <option value="minor">Minor</option>
                <option value="critical">Critical</option>
                <option value="no-food">No food</option>
              </select>
            </label>
            <label>
              Time
              <select
                value={window}
                onChange={(event) => {
                  setWindow(event.target.value as TimeWindow)
                }}
              >
                <option value="all">All</option>
                <option value="day">Last 24 hours</option>
                <option value="week">Last 7 days</option>
                <option value="custom">Custom</option>
              </select>
            </label>
            {window === 'custom' ? (
              <>
                <label>
                  From
                  <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
                </label>
                <label>
                  To
                  <input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
                </label>
              </>
            ) : null}
          </form>
        ) : null}
        {!loading && readings.length > 0 && shown.length === 0 ? (
          <Empty text="No readings match this filter." />
        ) : null}
        {shown.length > 0 ? (
          <>
            <p>{shown.length === 1 ? '1 reading.' : `${shown.length} readings.`}</p>
            <button type="button" className="no-print" onClick={() => globalThis.print()}>
              Print
            </button>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Place</th>
                  <th>°C</th>
                  <th>Humidity</th>
                  <th>Light</th>
                  <th>Result</th>
                  <th>Why</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((reading) => (
                  <tr key={reading.id}>
                    <td>{when(reading.savedAt)}</td>
                    <td>{placeName(reading.locationId)}</td>
                    <td>{reading.temperature}</td>
                    <td>{reading.humidity}%</td>
                    <td>{reading.light}</td>
                    <td>{RESULT_LABEL[reading.outcome]}</td>
                    <td>{readingReason(reading, records, placeName(reading.locationId), foods)}</td>
                    <td>{sourceLabel(reading.source)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : null}
      </section>
    </main>
  )
}
