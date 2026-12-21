import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useSession, type UserRole } from '../auth/session'
import { TemperatureChart } from '../charts/TemperatureChart'
import { judgeValue } from '../alerts/severity'
import { findFoodIn, rangeText } from '../food/catalog'
import { useFoodTypes } from '../food/types'
import { listStorage, type StorageRecord } from '../food/storage'
import { listLocations, type LocationRecord } from '../locations/locations'
import { sourceLine, watchReadings, type ReadingRecord } from '../readings/readings'
import { ColorKey } from '../ui/ColorKey'
import { Brand } from '../ui/Brand'
import { PageTitle } from '../ui/NavIcon'
import { withinWindow, type TimeWindow } from '../readings/window'
import { Empty, ErrorMessage, Loading } from '../ui/Status'

function visiblePlaces(places: LocationRecord[], role: UserRole, locationIds: string[]) {
  if (role === 'owner') {
    return places
  }
  return places.filter((place) => locationIds.includes(place.id))
}

function clock(ms: number): string {
  if (!ms) {
    return 'Just now'
  }
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export function ChartPage() {
  const { user } = useSession()
  const foods = useFoodTypes(user?.companyId)
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedPlace = searchParams.get('place') ?? ''
  const [places, setPlaces] = useState<LocationRecord[]>([])
  const [records, setRecords] = useState<StorageRecord[]>([])
  const [readings, setReadings] = useState<ReadingRecord[]>([])
  const [locationId, setLocationId] = useState('')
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
    let cancel = false
    void (async () => {
      setLoading(true)
      try {
        const viewer = { role, locationIds }
        const [nextPlaces, nextRecords] = await Promise.all([
          listLocations(companyId, viewer),
          listStorage(companyId, viewer),
        ])
        if (cancel) {
          return
        }
        const allowed = visiblePlaces(nextPlaces, role, locationIds)
        setPlaces(allowed)
        setRecords(nextRecords)
        const fromLink = allowed.some((place) => place.id === requestedPlace) ? requestedPlace : ''
        setLocationId((current) => {
          if (fromLink) {
            return fromLink
          }
          if (current && allowed.some((place) => place.id === current)) {
            return current
          }
          return allowed[0]?.id || ''
        })
        setError('')
      } catch {
        if (!cancel) {
          setError('Cannot reach the database. Check the connection, then try again.')
          setLoading(false)
        }
      }
    })()
    const stop = watchReadings(
      companyId,
      { role, locationIds },
      (rows) => {
        setReadings(rows)
        setLoading(false)
      },
      () => setError('Cannot reach the database. Check the connection, then try again.'),
    )
    return () => {
      cancel = true
      stop()
    }
  }, [user?.companyId, user?.role, user?.locationIds, requestedPlace])

  const stored = records.find((record) => record.locationId === locationId)
  const food = stored ? findFoodIn(foods, stored.foodKey) : undefined
  const ordered = readings
    .filter((reading) => reading.locationId === locationId)
    .filter((reading) => withinWindow(reading.savedAt, window, from, to))
    .slice()
    .sort((a, b) => a.savedAt - b.savedAt)
  const temperatures = ordered.map((reading) => ({
    label: clock(reading.savedAt),
    value: reading.temperature,
    tone:
      stored && food
        ? judgeValue(
            reading.temperature,
            stored.confirmedRange.tempMin,
            stored.confirmedRange.tempMax,
            food.safe.tempMin,
            food.safe.tempMax,
          )
        : undefined,
  }))
  const humidities = ordered.map((reading) => ({
    label: clock(reading.savedAt),
    value: reading.humidity,
    tone:
      stored && food
        ? judgeValue(
            reading.humidity,
            stored.confirmedRange.humidityMin,
            stored.confirmedRange.humidityMax,
            food.safe.humidityMin,
            food.safe.humidityMax,
          )
        : undefined,
  }))
  const lights = ordered.map((reading) => ({
    label: clock(reading.savedAt),
    value: reading.light,
  }))

  return (
    <main className="home-page">
      <header className="home-header">
        <Brand />
        <Link className="header-back" to={requestedPlace ? `/?place=${requestedPlace}` : '/'}>Back</Link>
      </header>
      <section className="panel">
        <PageTitle kind="chart">Chart</PageTitle>
        <p className="subtitle">
          Oldest is on the left. The green band is the saved range. The light orange band runs out to
          the safe limit. Light is recorded and does not change the result. New readings appear here
          on their own.
        </p>
        <ColorKey />
        <ErrorMessage text={error} />
        {loading ? <Loading /> : null}
        {!loading && places.length === 0 ? <Empty text="Add a location first." /> : null}
        {places.length > 0 ? (
          <form className="place-form">
            <label>
              Location
              <select
                value={locationId}
                onChange={(event) => {
                  const next = event.target.value
                  setLocationId(next)
                  setSearchParams(next ? { place: next } : {})
                }}
              >
                {places.map((place) => (
                  <option key={place.id} value={place.id}>
                    {place.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Time
              <select value={window} onChange={(event) => setWindow(event.target.value as TimeWindow)}>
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
        {stored && food ? (
          <p>
            {food.name} saved range: {rangeText(stored.confirmedRange)}. Safe limit:{' '}
            {rangeText(food.safe)}.
          </p>
        ) : null}
        {temperatures.length > 0 ? <p>{sourceLine(ordered.map((reading) => reading.source))}</p> : null}
        {!loading && locationId && window !== 'all' ? (
          <p>{ordered.length === 1 ? '1 reading in this time.' : `${ordered.length} readings in this time.`}</p>
        ) : null}
        {!loading && locationId && temperatures.length === 0 && window === 'all' ? (
          <Empty text="No readings for this place yet." />
        ) : null}
        {temperatures.length > 0 ? (
          <>
            <h2 className="section-title">Temperature</h2>
            <div className="chart-wrap">
              <TemperatureChart
                label="Temperature chart"
                points={temperatures}
                low={stored?.confirmedRange.tempMin}
                high={stored?.confirmedRange.tempMax}
                safeLow={food?.safe.tempMin}
                safeHigh={food?.safe.tempMax}
              />
            </div>
            <h2 className="section-title">Humidity</h2>
            <div className="chart-wrap">
              <TemperatureChart
                label="Humidity chart"
                points={humidities}
                low={stored?.confirmedRange.humidityMin}
                high={stored?.confirmedRange.humidityMax}
                safeLow={food?.safe.humidityMin}
                safeHigh={food?.safe.humidityMax}
              />
            </div>
            <h2 className="section-title">Light</h2>
            <div className="chart-wrap">
              <TemperatureChart label="Light chart" points={lights} />
            </div>
          </>
        ) : null}
      </section>
    </main>
  )
}
