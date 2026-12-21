import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useSession } from '../auth/session'
import { listStorage, type StorageRecord } from '../food/storage'
import { listLocations, removeLocation, saveLocation, type LocationRecord, type LocationType } from '../locations/locations'
import { PlacePicker } from '../locations/PlacePicker'
import { ConfirmBox } from '../ui/Confirm'
import { Brand } from '../ui/Brand'
import { PageTitle } from '../ui/NavIcon'
import { isOffline, lastReadingLine } from '../readings/freshness'
import { Empty, ErrorMessage, Loading } from '../ui/Status'
import { listReadings, shownReading, type ReadingRecord } from '../readings/readings'
import { listTeam, type TeamMember } from '../team/team'

const TYPE_LABELS: Record<LocationType, string> = {
  warehouse: 'Warehouse',
  booth: 'Store',
  truck: 'Truck',
}

const ROLE_LABELS = {
  owner: 'Owner',
  warehouseStaff: 'Warehouse staff',
  driver: 'Driver',
} as const

const OUTCOME_LABEL = {
  ok: 'OK',
  minor: 'Minor',
  critical: 'Critical',
  'no-food': 'No food',
} as const

export function LocationsPage() {
  const { user } = useSession()
  const [places, setPlaces] = useState<LocationRecord[]>([])
  const [people, setPeople] = useState<TeamMember[]>([])
  const [readings, setReadings] = useState<ReadingRecord[]>([])
  const [records, setRecords] = useState<StorageRecord[]>([])
  const [name, setName] = useState('')
  const [type, setType] = useState<LocationType>('warehouse')
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [area, setArea] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [pendingRemove, setPendingRemove] = useState<LocationRecord | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  async function refresh(companyId: string) {
    setLoading(true)
    try {
      const [nextPlaces, nextPeople, nextReadings, nextRecords] = await Promise.all([
        listLocations(companyId),
        listTeam(companyId),
        listReadings(companyId),
        listStorage(companyId),
      ])
      setPlaces(nextPlaces)
      setPeople(nextPeople)
      setReadings(nextReadings)
      setRecords(nextRecords)
      setError('')
    } catch {
      setError('Cannot reach the database. Check the connection, then try again.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!user?.companyId) {
      return
    }
    void refresh(user.companyId)
  }, [user?.companyId])

  function startEdit(place: LocationRecord) {
    setEditingId(place.id)
    setName(place.name)
    setType(place.type)
    setLatitude(place.latitude === null ? '' : String(place.latitude))
    setLongitude(place.longitude === null ? '' : String(place.longitude))
    setArea(place.area)
    setError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cancelEdit() {
    setEditingId(null)
    setName('')
    setType('warehouse')
    setLatitude('')
    setLongitude('')
    setArea('')
    setError('')
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!user?.companyId) {
      setError('This account has no company yet.')
      return
    }
    const latitudeNumber = latitude.trim() === '' ? null : Number(latitude)
    const longitudeNumber = longitude.trim() === '' ? null : Number(longitude)
    const result = await saveLocation({
      companyId: user.companyId,
      id: editingId ?? undefined,
      name,
      type,
      latitude: latitudeNumber,
      longitude: longitudeNumber,
      area,
    })
    if (!result.ok) {
      setError(result.error)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    cancelEdit()
    await refresh(user.companyId)
  }

  async function confirmRemove() {
    if (!user?.companyId || !pendingRemove) {
      return
    }
    const result = await removeLocation(pendingRemove.id)
    if (!result.ok) {
      setError(result.error)
      setPendingRemove(null)
      return
    }
    if (editingId === pendingRemove.id) {
      cancelEdit()
    }
    setPendingRemove(null)
    await refresh(user.companyId)
  }

  if (user && user.role !== 'owner') {
    return <Navigate to="/" replace />
  }

  return (
    <main className="home-page">
      <header className="home-header">
        <Brand />
        <Link className="header-back" to="/">Back</Link>
      </header>

      <section className="panel">
        <PageTitle kind="pin">Locations</PageTitle>
        <p className="subtitle">Warehouses, stores, and trucks. Pick each one on the map.</p>

        <ErrorMessage text={error} />

        {editingId ? <p className="form-success">Editing this place.</p> : null}
        <form id="location-form" className="place-form" onSubmit={handleSubmit}>
          <label>
            Name
            <input
              type="text"
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label>
            Type
            <select
              name="type"
              value={type}
              onChange={(event) => setType(event.target.value as LocationType)}
            >
              <option value="warehouse">Warehouse</option>
              <option value="booth">Store</option>
              <option value="truck">Truck</option>
            </select>
          </label>
          <PlacePicker
            latitude={latitude.trim() === '' ? null : Number(latitude)}
            longitude={longitude.trim() === '' ? null : Number(longitude)}
            area={area}
            onPick={(lat, lng, nextArea) => {
              setLatitude(String(lat))
              setLongitude(String(lng))
              setArea(nextArea)
            }}
          />
          <div className="row-actions">
            <button type="submit">{editingId ? 'Save changes' : 'Add location'}</button>
            {editingId ? (
              <button type="button" className="button-quiet" onClick={cancelEdit}>
                Cancel
              </button>
            ) : null}
          </div>
        </form>

        {loading ? <Loading /> : null}
        {!loading && places.length === 0 ? <Empty text="No locations yet." /> : null}

        <ul className="place-list">
          {places.map((place) => {
            const reading = shownReading(place, readings)
            return (
              <li key={place.id} className="place-card">
              <span>
                <strong>
                  {reading ? (
                    <span className={`severity severity-${reading.outcome}`}>
                      {OUTCOME_LABEL[reading.outcome]}
                    </span>
                  ) : records.some((record) => record.locationId === place.id) ? (
                    <span className="severity severity-no-food">No reading yet</span>
                  ) : (
                    <span className="severity severity-no-food">No food</span>
                  )}
                  {place.name}
                  {reading && isOffline(reading.savedAt) ? <span className="offline"> Offline</span> : null}
                </strong>
                <span className="place-type">
                  {reading
                    ? `${reading.temperature}°C · ${reading.humidity}% humidity · ${lastReadingLine(reading.savedAt)}`
                    : records.some((record) => record.locationId === place.id)
                      ? 'No reading yet'
                      : 'No food stored here yet.'}
                </span>
                <span className="place-type">
                  {TYPE_LABELS[place.type]}
                  {place.area ? ` · ${place.area}` : ''}
                </span>
                <span className="place-type">
                  {people
                    .filter(
                      (person) => person.role !== 'owner' && person.locationIds.includes(place.id),
                    )
                    .map((person) => `${person.name} · ${ROLE_LABELS[person.role]}`)
                    .join(', ') || 'Nobody assigned yet.'}
                </span>
              </span>
              <span className="row-actions">
                {!records.some((record) => record.locationId === place.id) ? (
                  <Link className="home-link" to="/food">
                    Add food
                  </Link>
                ) : null}
                <button type="button" className="button-quiet" onClick={() => startEdit(place)}>
                  Edit
                </button>
                <button type="button" className="button-quiet" onClick={() => setPendingRemove(place)}>
                  Remove
                </button>
              </span>
              </li>
            )
          })}
        </ul>
        {pendingRemove ? (
          <ConfirmBox
            title={`Remove ${pendingRemove.name}?`}
            onConfirm={() => void confirmRemove()}
            onCancel={() => setPendingRemove(null)}
          />
        ) : null}
      </section>
    </main>
  )
}
