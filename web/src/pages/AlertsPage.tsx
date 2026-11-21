import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  correctiveAction,
  shelfLifeText,
  shelfMinutesLeft,
} from '../alerts/severity'
import { useSession, type UserRole } from '../auth/session'
import { Brand } from '../ui/Brand'
import { PageTitle } from '../ui/NavIcon'
import { findFoodIn, type FoodItem } from '../food/catalog'
import { useFoodTypes } from '../food/types'
import { listStorage, type StorageRecord } from '../food/storage'
import { listLocations, type LocationRecord } from '../locations/locations'
import { closeAlert, listAlerts, type AlertRecord } from '../readings/readings'
import { Empty, ErrorMessage, Loading } from '../ui/Status'

function visible(locationId: string, role: UserRole, locationIds: string[]) {
  return role === 'owner' || locationIds.includes(locationId)
}

function when(ms: number): string {
  if (!ms) {
    return 'Just now'
  }
  return new Date(ms).toLocaleString()
}

function linesFor(
  alert: AlertRecord,
  records: StorageRecord[],
  foods: FoodItem[],
): { action: string; shelfLife: string } {
  const stored = records.find(
    (record) => record.locationId === alert.locationId && record.foodKey === alert.foodKey,
  )
  const food = stored ? findFoodIn(foods, stored.foodKey) : undefined
  const confirmed = stored?.confirmedRange
  if (!confirmed || !food) {
    return { action: alert.action, shelfLife: alert.shelfLife }
  }
  const reading = { temperature: alert.temperature, humidity: alert.humidity }
  return {
    action: alert.action || correctiveAction(reading, confirmed),
    shelfLife: shelfLifeText(
      shelfMinutesLeft({
        foodKey: alert.foodKey,
        alertAt: alert.savedAt || Date.now(),
        now: Date.now(),
      }),
    ),
  }
}

export function AlertsPage() {
  const { user } = useSession()
  const foods = useFoodTypes(user?.companyId)
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedPlace = searchParams.get('place') ?? ''
  const [places, setPlaces] = useState<LocationRecord[]>([])
  const [records, setRecords] = useState<StorageRecord[]>([])
  const [alerts, setAlerts] = useState<AlertRecord[]>([])
  const [placeId, setPlaceId] = useState('all')
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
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
        const [nextPlaces, nextRecords, nextAlerts] = await Promise.all([
          listLocations(companyId, viewer),
          listStorage(companyId, viewer),
          listAlerts(companyId, viewer),
        ])
        const allowed = nextPlaces.filter((place) => visible(place.id, role, locationIds))
        setPlaces(allowed)
        setRecords(nextRecords.filter((record) => visible(record.locationId, role, locationIds)))
        setAlerts(nextAlerts.filter((alert) => visible(alert.locationId, role, locationIds)))
        setPlaceId(allowed.some((place) => place.id === requestedPlace) ? requestedPlace : 'all')
        setError('')
      } catch {
        setError('Cannot reach the practice database. Start it, then try again.')
      } finally {
        setLoading(false)
      }
    })()
  }, [user?.companyId, user?.role, user?.locationIds, requestedPlace])

  const placeName = (id: string) => places.find((place) => place.id === id)?.name ?? 'Unknown place'
  const shown = alerts.filter((alert) => placeId === 'all' || alert.locationId === placeId)

  async function handleClose(alertId: string) {
    const result = await closeAlert(alertId)
    if (!result.ok) {
      setNote('')
      setError(result.error)
      return
    }
    setError('')
    setNote('Alert closed.')
    setAlerts((current) =>
      current.map((alert) => (alert.id === alertId ? { ...alert, status: 'closed' } : alert)),
    )
  }

  return (
    <main className="home-page">
      <header className="home-header">
        <Brand />
        <Link className="header-back" to={requestedPlace ? `/?place=${requestedPlace}` : '/'}>Back</Link>
      </header>
      <section className="panel">
        <PageTitle kind="alert">Alerts</PageTitle>
        <p className="subtitle">
          Each alert says what to check and how much time the rule still allows. The time is a rule,
          not a lab measurement.
        </p>
        <ErrorMessage text={error} />
        {note ? <p className="form-success">{note}</p> : null}
        {loading ? <Loading /> : null}
        {!loading && alerts.length === 0 ? <Empty text="No alerts." /> : null}
        {alerts.length > 0 ? (
          <form className="place-form">
            <label>
              Place
              <select
                value={placeId}
                onChange={(event) => {
                  const next = event.target.value
                  setPlaceId(next)
                  setSearchParams(next === 'all' ? {} : { place: next })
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
          </form>
        ) : null}
        {!loading && alerts.length > 0 && shown.length === 0 ? (
          <Empty text="No alerts for this place." />
        ) : null}
        <ul className="place-list">
          {shown.map((alert) => {
            const detail = linesFor(alert, records, foods)
            const foodName = findFoodIn(foods, alert.foodKey)?.name ?? alert.foodKey
            return (
              <li key={alert.id} className="place-row">
                <span>
                  <strong>
                    <span className={`severity severity-${alert.severity}`}>{alert.severity}</span>
                    {placeName(alert.locationId)} · {foodName}
                  </strong>
                  <span className="place-type">
                    {alert.message} · {when(alert.savedAt)}
                  </span>
                  {detail.action ? <span className="place-type">{detail.action}</span> : null}
                  {alert.status === 'closed' ? (
                    <span className="place-type">Closed</span>
                  ) : detail.shelfLife ? (
                    <span className="place-type">{detail.shelfLife}</span>
                  ) : null}
                </span>
                {user?.role === 'owner' && alert.status !== 'closed' ? (
                  <button type="button" className="button-quiet" onClick={() => void handleClose(alert.id)}>
                    Close
                  </button>
                ) : null}
              </li>
            )
          })}
        </ul>
      </section>
    </main>
  )
}
