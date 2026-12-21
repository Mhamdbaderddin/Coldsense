import { useEffect, useState } from 'react'
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet'
import { Link } from 'react-router-dom'
import { useSession, type UserRole } from '../auth/session'
import { watchLocations, type LocationRecord } from '../locations/locations'
import { useFoodTypes } from '../food/types'
import { listStorage, type StorageRecord } from '../food/storage'
import { readingReason } from '../readings/reason'
import { ColorKey } from '../ui/ColorKey'
import { Brand } from '../ui/Brand'
import { PageTitle } from '../ui/NavIcon'
import { ErrorMessage, Loading } from '../ui/Status'
import {
  shownReading,
  sourceLabel,
  watchReadings,
  type ReadingOutcome,
  type ReadingRecord,
} from '../readings/readings'
import 'leaflet/dist/leaflet.css'

type Pin = LocationRecord & { latitude: number; longitude: number }

function visiblePlaces(places: LocationRecord[], role: UserRole, locationIds: string[]) {
  if (role === 'owner') {
    return places
  }
  return places.filter((place) => locationIds.includes(place.id))
}

function isPin(place: LocationRecord): place is Pin {
  return place.latitude !== null && place.longitude !== null
}

function FitPins({ pins }: { pins: Pin[] }) {
  const map = useMap()
  const key = pins.map((pin) => `${pin.id}:${pin.latitude}:${pin.longitude}`).join('|')
  useEffect(() => {
    if (pins.length === 1) {
      map.setView([pins[0].latitude, pins[0].longitude], 12)
    } else if (pins.length > 1) {
      map.fitBounds(
        pins.map((pin) => [pin.latitude, pin.longitude]),
        { padding: [40, 40] },
      )
    }
  }, [map, key])
  return null
}

const DOT_COLOR: Record<ReadingOutcome, string> = {
  ok: '#166534',
  minor: '#b45309',
  critical: '#991b1b',
  'no-food': '#475569',
}

const OUTCOME_LABEL: Record<ReadingOutcome, string> = {
  ok: 'OK',
  minor: 'Minor',
  critical: 'Critical',
  'no-food': 'No food',
}

export function MapPage() {
  const { user } = useSession()
  const foods = useFoodTypes(user?.companyId)
  const [places, setPlaces] = useState<LocationRecord[]>([])
  const [records, setRecords] = useState<StorageRecord[]>([])
  const [readings, setReadings] = useState<ReadingRecord[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user?.companyId) {
      return
    }
    const companyId = user.companyId
    const role = user.role
    const locationIds = user.locationIds
    const viewer = { role, locationIds }
    let cancel = false
    void (async () => {
      try {
        const nextRecords = await listStorage(companyId, viewer)
        if (!cancel) {
          setRecords(nextRecords)
        }
      } catch {
        if (!cancel) {
          setError('Cannot reach the database. Check the connection, then try again.')
        }
      }
    })()
    const stopPlaces = watchLocations(
      companyId,
      viewer,
      (rows) => {
        setPlaces(visiblePlaces(rows, role, locationIds))
        setLoading(false)
        setError('')
      },
      () => setError('Cannot reach the database. Check the connection, then try again.'),
    )
    const stopReadings = watchReadings(
      companyId,
      viewer,
      (rows) => setReadings(rows),
      () => setError('Cannot reach the database. Check the connection, then try again.'),
    )
    return () => {
      cancel = true
      stopPlaces()
      stopReadings()
    }
  }, [user?.companyId, user?.role, user?.locationIds])

  const pins = places.filter(isPin)
  const center: [number, number] = pins[0]
    ? [pins[0].latitude, pins[0].longitude]
    : [33.9, 35.8]

  return (
    <main className="home-page">
      <header className="home-header">
        <Brand />
        <Link className="header-back" to="/">Back</Link>
      </header>
      <section className="panel">
        <PageTitle kind="map">Map</PageTitle>
        <p className="subtitle">
          Each dot is a place. The truck pin is its latest saved position. A GPS tracker later moves
          that same pin. New positions show up without a refresh.
        </p>
        <ColorKey includeWaiting />
        <ErrorMessage text={error} />
        {loading ? <Loading /> : null}
        {!loading && pins.length === 0 ? (
          <p>No places on the map yet. Add a location and pick it on the map.</p>
        ) : null}
        {!loading ? (
          <MapContainer center={center} zoom={pins.length > 0 ? 12 : 7} className="map-frame">
            <FitPins pins={pins} />
            <TileLayer
              attribution="&copy; OpenStreetMap"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {pins.map((pin) => {
              const reading = shownReading(pin, readings)
              const color = reading ? DOT_COLOR[reading.outcome] : '#0e7490'
              return (
                <CircleMarker
                  key={pin.id}
                  center={[pin.latitude, pin.longitude]}
                  radius={10}
                  pathOptions={{ color, fillColor: color, fillOpacity: 0.9 }}
                >
                  <Popup>
                    <strong>{pin.name}</strong>
                    <br />
                    {reading ? (
                      <>
                        {OUTCOME_LABEL[reading.outcome]} · {reading.temperature}°C · {reading.humidity}% humidity ·{' '}
                        {sourceLabel(reading.source)}
                        <br />
                        {readingReason(reading, records, pin.name, foods)}
                      </>
                    ) : (
                      'No reading yet.'
                    )}
                    <br />
                    <Link to={`/chart?place=${pin.id}`}>Open chart</Link>
                  </Popup>
                </CircleMarker>
              )
            })}
          </MapContainer>
        ) : null}
      </section>
    </main>
  )
}
