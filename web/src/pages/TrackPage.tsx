import { Link } from 'react-router-dom'
import { foodsAt, useCompany } from '../data/useCompany'
import { PlaceMap, type MapPin } from '../locations/PlaceMap'
import { isOffline } from '../readings/freshness'
import { shownReading } from '../readings/readings'
import { Badge, Page } from '../ui/Page'
import { Empty, ErrorMessage, Loading } from '../ui/Status'
import { ago } from '../ui/labels'

export function TrackPage() {
  const { user, foods, places, records, readings, people, error, loading } = useCompany({ people: true })
  const trucks = places.filter((place) => place.type === 'truck')

  function driver(truckId: string) {
    if (user?.role === 'driver') {
      return user.name
    }
    const names = people
      .filter((person) => person.role === 'driver' && person.locationIds.includes(truckId))
      .map((person) => person.name)
    return names.join(', ') || (user?.role === 'owner' ? 'No driver yet' : 'Only the owner can see the driver')
  }

  const pins: MapPin[] = trucks.flatMap((truck) =>
    truck.latitude === null || truck.longitude === null
      ? []
      : [
          {
            id: truck.id,
            name: truck.name,
            latitude: truck.latitude,
            longitude: truck.longitude,
            tone: shownReading(truck, readings)?.outcome ?? 'waiting',
          },
        ],
  )

  return (
    <Page title="Trucks" intro="Where each truck is, who drives it, and how cold it is inside.">
      <ErrorMessage text={error} />
      {loading ? <Loading text="Finding your trucks" /> : null}
      {!loading && !error && trucks.length === 0 ? (
        <Empty text="No trucks yet. Add one as a place and choose the type Truck.">
          {user?.role === 'owner' ? (
            <Link className="button" to="/locations">
              Add a truck
            </Link>
          ) : null}
        </Empty>
      ) : null}
      {!loading && pins.length > 0 ? <PlaceMap pins={pins} /> : null}
      {trucks.length > 0 ? (
        <section className="surface">
          <ul className="rows">
            {trucks.map((truck) => {
              const reading = shownReading(truck, readings)
              return (
                <li key={truck.id}>
                  <div>
                    <div className="row-title">
                      <Badge tone={reading?.outcome ?? 'waiting'} />
                      <h2>{truck.name}</h2>
                    </div>
                    <p>
                      {reading
                        ? `${reading.temperature}°C, ${reading.humidity}% humidity, ${isOffline(reading.savedAt) ? 'offline, read' : 'read'} ${ago(reading.savedAt)}`
                        : 'No reading yet'}
                    </p>
                    <p>On board: {foodsAt(truck.id, records, foods) || 'no food'}</p>
                    <p className="quiet">Driver: {driver(truck.id)}</p>
                    {truck.latitude === null ? <p className="quiet">No position yet, so it is not on the map.</p> : null}
                  </div>
                  <Link className="button button-quiet button-small" to={`/place/${truck.id}`}>
                    Open truck
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}
    </Page>
  )
}
