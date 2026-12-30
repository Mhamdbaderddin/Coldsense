import { Link } from 'react-router-dom'
import { useCompany } from '../data/useCompany'
import { PlaceMap, type MapPin } from '../locations/PlaceMap'
import { readingReason } from '../readings/reason'
import { shownReading } from '../readings/readings'
import { Badge, Page, ToneKey } from '../ui/Page'
import { Empty, ErrorMessage, Loading } from '../ui/Status'

export function MapPage() {
  const { user, foods, places, records, readings, error, loading } = useCompany()
  const pins: MapPin[] = places.flatMap((place) => {
    if (place.latitude === null || place.longitude === null) {
      return []
    }
    const reading = shownReading(place, readings)
    return [
      {
        id: place.id,
        name: place.name,
        latitude: place.latitude,
        longitude: place.longitude,
        tone: reading?.outcome ?? 'waiting',
        popup: (
          <>
            <strong>{place.name}</strong>
            <span>
              <Badge tone={reading?.outcome ?? 'waiting'} />{' '}
              {reading ? `${reading.temperature}°C, ${reading.humidity}% humidity` : 'No reading yet'}
            </span>
            {reading ? <span>{readingReason(reading, records, place.name, foods)}</span> : null}
            <Link to={`/place/${place.id}`}>Open place</Link>
          </>
        ),
      },
    ]
  })
  const missing = places.length - pins.length

  return (
    <Page title="Map" intro="Every place, coloured by its latest reading. Trucks move as their position changes.">
      <ErrorMessage text={error} />
      {loading ? <Loading text="Placing your pins" /> : null}
      {!loading && pins.length > 0 ? (
        <>
          <PlaceMap pins={pins} />
          <ToneKey waiting />
        </>
      ) : null}
      {!loading && !error && pins.length === 0 ? (
        <Empty text="No place has a pin yet. Set one while adding or editing a place.">
          {user?.role === 'owner' ? (
            <Link className="button" to="/locations">
              Go to Places
            </Link>
          ) : null}
        </Empty>
      ) : null}
      {pins.length > 0 && missing > 0 ? (
        <p className="quiet">
          {missing === 1 ? '1 place has no pin' : `${missing} places have no pin`}, so the map leaves it out.
        </p>
      ) : null}
    </Page>
  )
}
