import { useEffect, useState } from 'react'
import { CircleMarker, MapContainer, TileLayer } from 'react-leaflet'
import { Link, useParams } from 'react-router-dom'
import { judgeValue } from '../alerts/severity'
import { useSession, type UserRole } from '../auth/session'
import { TemperatureChart } from '../charts/TemperatureChart'
import { findFoodIn, rangeText } from '../food/catalog'
import { listStorage, type StorageRecord } from '../food/storage'
import { useFoodTypes } from '../food/types'
import { listLocations, type LocationRecord } from '../locations/locations'
import { readingReason } from '../readings/reason'
import { Brand } from '../ui/Brand'
import { PageTitle } from '../ui/NavIcon'
import { shownReading, sourceLabel, watchReadings, type ReadingRecord } from '../readings/readings'
import { withinWindow, type TimeWindow } from '../readings/window'
import { ColorKey } from '../ui/ColorKey'
import { Empty, ErrorMessage, Loading } from '../ui/Status'
import 'leaflet/dist/leaflet.css'

type Filter = 'overview' | 'chart' | 'readings' | 'map'

const TYPE_LABELS = {
  warehouse: 'Warehouse',
  booth: 'Store',
  truck: 'Truck',
} as const

function clock(ms: number): string {
  if (!ms) {
    return 'Just now'
  }
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

function when(ms: number): string {
  if (!ms) {
    return 'Just now'
  }
  return new Date(ms).toLocaleString()
}

export function PlacePage() {
  const { placeId = '' } = useParams()
  const { user } = useSession()
  const foods = useFoodTypes(user?.companyId)
  const [place, setPlace] = useState<LocationRecord | null>(null)
  const [records, setRecords] = useState<StorageRecord[]>([])
  const [readings, setReadings] = useState<ReadingRecord[]>([])
  const [filter, setFilter] = useState<Filter>('overview')
  const [window, setWindow] = useState<TimeWindow>('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user?.companyId || !placeId) {
      return
    }
    const companyId = user.companyId
    const role: UserRole = user.role
    const locationIds = user.locationIds
    let cancel = false
    void (async () => {
      try {
        const viewer = { role, locationIds }
        const [nextPlaces, nextRecords] = await Promise.all([
          listLocations(companyId, viewer),
          listStorage(companyId, viewer),
        ])
        if (cancel) {
          return
        }
        const allowed =
          role === 'owner' ? nextPlaces : nextPlaces.filter((item) => locationIds.includes(item.id))
        setPlace(allowed.find((item) => item.id === placeId) ?? null)
        setRecords(nextRecords.filter((record) => record.locationId === placeId))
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
      { role, locationIds: role === 'owner' ? [placeId] : locationIds },
      (rows) => {
        setReadings(rows.filter((reading) => reading.locationId === placeId))
        setLoading(false)
      },
      () => setError('Cannot reach the database. Check the connection, then try again.'),
    )
    return () => {
      cancel = true
      stop()
    }
  }, [user?.companyId, user?.role, user?.locationIds, placeId])

  const stored = records[0]
  const food = stored ? findFoodIn(foods, stored.foodKey) : undefined
  const latest = place ? shownReading(place, readings) : null
  const ordered = readings
    .filter((reading) => withinWindow(reading.savedAt, window, from, to))
    .slice()
    .sort((a, b) => a.savedAt - b.savedAt)
  const hasMap = place?.latitude !== null && place?.longitude !== null
  const filters: Filter[] = hasMap
    ? ['overview', 'chart', 'readings', 'map']
    : ['overview', 'chart', 'readings']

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

  return (
    <main className="home-page">
      <header className="home-header">
        <Brand />
        <Link className="header-back" to="/">Back</Link>
      </header>
      <section className="panel">
        <PageTitle kind="pin">{place?.name ?? 'Place'}</PageTitle>
        <p className="subtitle">
          {place ? TYPE_LABELS[place.type] : 'Details'} for this place. Choose one view.
        </p>
        <div className="preset-row">
          {filters.map((item) => (
            <button
              key={item}
              type="button"
              className={filter === item ? 'status-card active' : 'status-card'}
              onClick={() => setFilter(item)}
            >
              {item === 'overview' ? 'Overview' : item === 'chart' ? 'Chart' : item === 'readings' ? 'Readings' : 'Map'}
            </button>
          ))}
        </div>
        <ErrorMessage text={error} />
        {loading ? <Loading /> : null}
        {!loading && !place ? <Empty text="This place is not on your list." /> : null}
        {place && filter === 'overview' ? (
          <div className="place-card">
            {latest ? (
              <p>
                <span className={`severity severity-${latest.outcome}`}>{latest.outcome}</span>
                {latest.temperature}°C · {latest.humidity}% humidity · light {latest.light} ·{' '}
                {sourceLabel(latest.source)}
              </p>
            ) : (
              <p className="tone-waiting">No reading yet.</p>
            )}
            {stored && food ? (
              <p>
                {food.name}, {stored.quantity} kg. Saved range {rangeText(stored.confirmedRange)}. Safe
                limit {rangeText(food.safe)}.
              </p>
            ) : (
              <p>
                No food stored here.{' '}
                {user?.role === 'owner' ? <Link to="/food">Add food</Link> : null}
              </p>
            )}
            {latest ? <p>{readingReason(latest, records, place.name, foods)}</p> : null}
            {place.type === 'truck' ? (
              <p>The map follows this truck from the latest position.</p>
            ) : null}
          </div>
        ) : null}
        {place && filter === 'chart' ? (
          <>
            <ColorKey />
            <form className="place-form">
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
            {temperatures.length === 0 ? <Empty text="No readings for this place yet." /> : null}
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
              </>
            ) : null}
          </>
        ) : null}
        {place && filter === 'readings' ? (
          <>
            {ordered.length === 0 ? <Empty text="No readings for this place yet." /> : null}
            <ul className="place-list">
              {ordered
                .slice()
                .reverse()
                .map((reading) => (
                  <li key={reading.id} className="place-card">
                    <strong>
                      <span className={`severity severity-${reading.outcome}`}>{reading.outcome}</span>
                      {when(reading.savedAt)}
                    </strong>
                    <span className="place-type">
                      {reading.temperature}°C · {reading.humidity}% · light {reading.light} ·{' '}
                      {sourceLabel(reading.source)}
                    </span>
                  </li>
                ))}
            </ul>
          </>
        ) : null}
        {place && filter === 'map' && place.latitude !== null && place.longitude !== null ? (
          <>
            <p className="subtitle">
              This pin is the latest saved position. A GPS tracker later will move the same pin.
            </p>
            <MapContainer
              center={[place.latitude, place.longitude]}
              zoom={13}
              className="map-frame"
            >
              <TileLayer
                attribution="&copy; OpenStreetMap"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <CircleMarker
                center={[place.latitude, place.longitude]}
                radius={10}
                pathOptions={{ color: '#0e7490', fillColor: '#0e7490', fillOpacity: 0.9 }}
              />
            </MapContainer>
          </>
        ) : null}
      </section>
    </main>
  )
}
