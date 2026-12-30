import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useSession } from '../auth/session'
import { listStorage, type StorageRecord } from '../food/storage'
import { listLocations, removeLocation, saveLocation, type LocationRecord, type LocationType } from '../locations/locations'
import { PlacePicker } from '../locations/PlacePicker'
import { ConfirmBox } from '../ui/Confirm'
import { isOffline } from '../readings/freshness'
import { useNotice } from '../ui/Notice'
import { Badge, Page, showForm } from '../ui/Page'
import { ROLE_LABEL, TYPE_LABEL, ago } from '../ui/labels'
import { Empty, ErrorMessage, Loading } from '../ui/Status'
import { listReadings, shownReading, type ReadingRecord } from '../readings/readings'
import { listTeam, type TeamMember } from '../team/team'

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
  const { show, notice } = useNotice()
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
    showForm('location-form')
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
      return
    }
    show(editingId ? 'Changes saved.' : 'Place added.')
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
    show('Place removed.')
    await refresh(user.companyId)
  }

  if (user && user.role !== 'owner') {
    return <Navigate to="/" replace />
  }

  return (
    <Page title="Places" intro="The warehouses, stores and trucks that ColdSense watches.">
      {notice}
      <div className="split">
        <section className="surface">
          <h2>Your places</h2>
          {loading ? <Loading text="Getting your places" /> : null}
          {!loading && places.length === 0 ? (
            <Empty text="No places yet. Add the first one with the form on this page." />
          ) : null}
          <ul className="rows">
            {places.map((place) => {
              const reading = shownReading(place, readings)
              const hasFood = records.some((record) => record.locationId === place.id)
              const team = people
                .filter((person) => person.role !== 'owner' && person.locationIds.includes(place.id))
                .map((person) => `${person.name} (${ROLE_LABEL[person.role]})`)
                .join(', ')
              return (
                <li key={place.id}>
                  <div>
                    <div className="row-title">
                      <Badge tone={reading?.outcome ?? (hasFood ? 'waiting' : 'no-food')} />
                      <h3>
                        <Link to={`/place/${place.id}`}>{place.name}</Link>
                      </h3>
                    </div>
                    <p>
                      {TYPE_LABEL[place.type]}
                      {place.latitude === null ? ', no pin on the map yet' : ''}
                    </p>
                    <p>
                      {reading
                        ? `${reading.temperature}°C, ${reading.humidity}% humidity, ${isOffline(reading.savedAt) ? 'offline, read' : 'read'} ${ago(reading.savedAt)}`
                        : 'No reading yet'}
                    </p>
                    <p className="quiet">{team ? `Assigned: ${team}` : 'Nobody assigned yet'}</p>
                  </div>
                  <div className="row-actions">
                    {!hasFood ? (
                      <Link className="button button-quiet button-small" to="/food">
                        Add food
                      </Link>
                    ) : null}
                    <button type="button" className="button button-quiet button-small" onClick={() => startEdit(place)}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="button button-quiet button-small"
                      onClick={() => setPendingRemove(place)}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
        <form id="location-form" className="surface form" onSubmit={handleSubmit}>
          <h2>{editingId ? 'Edit place' : 'Add a place'}</h2>
          <ErrorMessage text={error} />
          <label>
            Name
            <input type="text" name="name" value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label>
            Type
            <select name="type" value={type} onChange={(event) => setType(event.target.value as LocationType)}>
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
            <button type="submit" className="button">
              {editingId ? 'Save changes' : 'Add place'}
            </button>
            {editingId ? (
              <button type="button" className="button button-quiet" onClick={cancelEdit}>
                Cancel
              </button>
            ) : null}
          </div>
        </form>
      </div>
      {pendingRemove ? (
        <ConfirmBox
          title={`Remove ${pendingRemove.name}?`}
          detail="It disappears from the map, the charts and your team's lists."
          onConfirm={() => void confirmRemove()}
          onCancel={() => setPendingRemove(null)}
        />
      ) : null}
    </Page>
  )
}
