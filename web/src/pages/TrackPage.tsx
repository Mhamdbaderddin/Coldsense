import { useEffect, useState } from 'react'
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet'
import { Link } from 'react-router-dom'
import { useSession, type UserRole } from '../auth/session'
import { findFoodIn } from '../food/catalog'
import { listStorage, type StorageRecord } from '../food/storage'
import { useFoodTypes } from '../food/types'
import { watchLocations, type LocationRecord } from '../locations/locations'
import {
  shownReading,
  watchReadings,
  type ReadingOutcome,
  type ReadingRecord,
} from '../readings/readings'
import { listTeam, type TeamMember } from '../team/team'
import { Brand } from '../ui/Brand'
import { PageTitle } from '../ui/NavIcon'
import { ErrorMessage, Loading } from '../ui/Status'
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

export function TrackPage() {
  const { user } = useSession()
  const foods = useFoodTypes(user?.companyId)
  const [places, setPlaces] = useState<LocationRecord[]>([])
  const [records, setRecords] = useState<StorageRecord[]>([])
  const [readings, setReadings] = useState<ReadingRecord[]>([])
  const [people, setPeople] = useState<TeamMember[]>([])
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
      if (role === 'owner') {
        try {
          const team = await listTeam(companyId)
          if (!cancel) {
            setPeople(team)
          }
        } catch {
          if (!cancel) {
            setPeople([])
          }
        }
      }
    })()
    const stopPlaces = watchLocations(
      companyId,
      viewer,
      (rows) => {
        setPlaces(visiblePlaces(rows, role, locationIds).filter((place) => place.type === 'truck'))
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
  const center: [number, number] = pins[0] ? [pins[0].latitude, pins[0].longitude] : [33.9, 35.8]

  function driverName(truckId: string) {
    if (user?.role === 'driver' && user.locationIds.includes(truckId)) {
      return user.name
    }
    const names = people
      .filter((person) => person.role === 'driver' && person.locationIds.includes(truckId))
      .map((person) => person.name)
    return names.length > 0 ? names.join(', ') : 'No driver yet'
  }

  function foodNames(truckId: string) {
    const names = records
      .filter((record) => record.locationId === truckId)
      .map((record) => findFoodIn(foods, record.foodKey)?.name ?? record.foodKey)
    return names.length > 0 ? names.join(', ') : 'No food on board'
  }

  return (
    <main className="home-page">
      <header className="home-header">
        <Brand />
        <Link className="header-back" to="/">
          Back
        </Link>
      </header>
      <section className="panel">
        <PageTitle kind="truck">Track</PageTitle>
        <p className="subtitle">
          Each truck, who is driving it, what food is on board, and the last temperature and humidity.
        </p>
        <ErrorMessage text={error} />
        {loading ? <Loading /> : null}
        {!loading && places.length === 0 ? <p>No trucks yet. Add a truck under Locations.</p> : null}
        {!loading && pins.length > 0 ? (
          <MapContainer center={center} zoom={12} className="map-frame">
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
                  radius={11}
                  pathOptions={{ color, fillColor: color, fillOpacity: 0.9 }}
                >
                  <Popup>
                    <strong>{pin.name}</strong>
                    <br />
                    {driverName(pin.id)}
                    <br />
                    {foodNames(pin.id)}
                  </Popup>
                </CircleMarker>
              )
            })}
          </MapContainer>
        ) : null}
        <ul className="place-list">
          {places.map((truck) => {
            const reading = shownReading(truck, readings)
            return (
              <li key={truck.id} className="place-row">
                <span>
                  <strong>{truck.name}</strong>
                  <span className="place-type">Driver: {driverName(truck.id)}</span>
                  <span className="place-type">Food: {foodNames(truck.id)}</span>
                  <span className="place-type">
                    {reading
                      ? `${reading.temperature}°C · ${reading.humidity}% humidity`
                      : 'No reading yet'}
                    {isPin(truck) ? '' : ' · No map pin yet'}
                  </span>
                </span>
                <Link className="home-link" to={`/place/${truck.id}`}>
                  Open
                </Link>
              </li>
            )
          })}
        </ul>
      </section>
    </main>
  )
}
