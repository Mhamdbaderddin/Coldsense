import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { logout, useSession, type UserRole } from '../auth/session'
import { findFoodIn } from '../food/catalog'
import { useFoodTypes } from '../food/types'
import { listStorage, type StorageRecord } from '../food/storage'
import { listLocations, type LocationRecord } from '../locations/locations'
import { listTeam, type TeamMember } from '../team/team'
import {
  shownReading,
  listAlerts,
  listReadings,
  sourceLabel,
  type AlertRecord,
  type ReadingRecord,
} from '../readings/readings'
import { isOffline, lastReadingLine } from '../readings/freshness'
import { readingReason } from '../readings/reason'
import { publicUrl } from '../lib/publicUrl'
import { Brand } from '../ui/Brand'
import { ConfirmBox } from '../ui/Confirm'
import { NavIcon } from '../ui/NavIcon'
import { Empty, ErrorMessage, Loading } from '../ui/Status'

type CardFilter = 'all' | 'ok' | 'minor' | 'critical' | 'waiting'

const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Owner',
  warehouseStaff: 'Warehouse staff',
  driver: 'Driver',
}

const OUTCOME_LABEL = {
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

export function HomePage() {
  const { user } = useSession()
  const foods = useFoodTypes(user?.companyId)
  const navigate = useNavigate()
  const [places, setPlaces] = useState<LocationRecord[]>([])
  const [records, setRecords] = useState<StorageRecord[]>([])
  const [alerts, setAlerts] = useState<AlertRecord[]>([])
  const [readings, setReadings] = useState<ReadingRecord[]>([])
  const [people, setPeople] = useState<TeamMember[]>([])
  const [searchParams, setSearchParams] = useSearchParams()
  const [card, setCard] = useState<CardFilter>('all')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [confirmLogout, setConfirmLogout] = useState(false)

  useEffect(() => {
    if (loading) {
      return
    }
    const saved = sessionStorage.getItem('coldsense-home-scroll')
    if (saved) {
      window.scrollTo(0, Number(saved))
    }
    const remember = () => {
      sessionStorage.setItem('coldsense-home-scroll', String(window.scrollY))
    }
    window.addEventListener('scroll', remember, { passive: true })
    return () => window.removeEventListener('scroll', remember)
  }, [loading])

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
        const [nextPlaces, nextRecords, nextAlerts, nextReadings, nextPeople] = await Promise.all([
          listLocations(companyId, viewer),
          listStorage(companyId, viewer),
          listAlerts(companyId, viewer),
          listReadings(companyId, viewer),
          role === 'owner' ? listTeam(companyId) : Promise.resolve([]),
        ])
        setPlaces(nextPlaces.filter((place) => visible(place.id, role, locationIds)))
        setRecords(nextRecords.filter((record) => visible(record.locationId, role, locationIds)))
        setAlerts(nextAlerts.filter((alert) => visible(alert.locationId, role, locationIds)))
        setReadings(nextReadings.filter((reading) => visible(reading.locationId, role, locationIds)))
        setPeople(nextPeople)
        setError('')
      } catch {
        setError('Cannot reach the database. Check the connection, then try again.')
      } finally {
        setLoading(false)
      }
    })()
  }, [user?.companyId, user?.role, user?.locationIds])

  async function handleLogout() {
    await logout()
    navigate('/login', { replace: true })
  }

  const placeName = (id: string) => places.find((place) => place.id === id)?.name ?? 'Unknown place'
  const foodNames = (locationId: string) =>
    records
      .filter((record) => record.locationId === locationId)
      .map((record) => {
        const name = findFoodIn(foods, record.foodKey)?.name ?? record.foodKey
        return `${name} ${record.quantity} kg`
      })
      .join(', ')

  const assigned = (locationId: string) =>
    people
      .filter((person) => person.role !== 'owner' && person.locationIds.includes(locationId))
      .map((person) => `${person.name} · ${ROLE_LABELS[person.role]}`)
      .join(', ')

  const requestedPlace = searchParams.get('place') ?? ''
  const focusId = places.some((place) => place.id === requestedPlace) ? requestedPlace : 'all'
  const placeQuery = focusId === 'all' ? '' : `?place=${focusId}`

  function choosePlace(next: string) {
    if (next === 'all') {
      setSearchParams({})
      return
    }
    setSearchParams({ place: next })
  }

  function bucket(placeId: string): CardFilter {
    const place = places.find((item) => item.id === placeId)
    const reading = place ? shownReading(place, readings) : null
    if (!reading || reading.outcome === 'no-food') {
      return 'waiting'
    }
    return reading.outcome
  }

  const cardCounts = { ok: 0, minor: 0, critical: 0, waiting: 0 }
  for (const place of places) {
    const key = bucket(place.id)
    if (key !== 'all') {
      cardCounts[key] += 1
    }
  }

  function chooseCard(next: CardFilter) {
    setCard((current) => (current === next ? 'all' : next))
  }

  const shownPlaces = places.filter((place) => {
    const samePlace = focusId === 'all' || place.id === focusId
    const sameCard = card === 'all' || bucket(place.id) === card
    return samePlace && sameCard
  })
  const shownAlerts = alerts.filter(
    (alert) => alert.status !== 'closed' && (focusId === 'all' || alert.locationId === focusId),
  )
  const shownReadings = readings.filter(
    (reading) => focusId === 'all' || reading.locationId === focusId,
  )

  return (
    <main className="home-page home-board">
      <header className="home-header">
        <Brand />
        <button type="button" onClick={() => setConfirmLogout(true)}>
          Log out
        </button>
      </header>
      {confirmLogout ? (
        <ConfirmBox
          title="Are you sure you want to log out?"
          confirmLabel="Yes"
          onConfirm={() => void handleLogout()}
          onCancel={() => setConfirmLogout(false)}
        />
      ) : null}
      <section className="panel">
        <div className="hello-row">
        <h1 className="hello-line">
          <img className="wave emoji-pop" src={publicUrl('emoji/wave.png')} alt="" />
          Hello {user?.name}
        </h1>
        <div className="identity">
          <p>
            <span>Company</span>
            {user?.companyName}
          </p>
          <p>
            <span>Role</span>
            {user ? ROLE_LABELS[user.role] : ''}
          </p>
        </div>
        </div>
        <p className="guide">
          <span className="tone-ok">OK</span> is inside the saved range.{' '}
          <span className="tone-minor">Minor</span> is a little outside it.{' '}
          <span className="tone-critical">Critical</span> is past the safe limit.
        </p>
        <div className="home-actions">
          {user?.role === 'owner' ? (
            <>
              <Link className="home-link nav-row" to="/locations">
                <NavIcon kind="pin" />
                Locations
              </Link>
              <Link className="home-link nav-row" to="/food">
                <NavIcon kind="box" />
                Food
              </Link>
              <Link className="home-link nav-row" to="/team">
                <NavIcon kind="people" />
                Team
              </Link>
            </>
          ) : null}
          <Link className="home-link nav-row" to={`/simulator${placeQuery}`}>
            <NavIcon kind="sensor" />
            Practice sensor
          </Link>
          <Link className="home-link nav-row" to={`/chart${placeQuery}`}>
            <NavIcon kind="chart" />
            Chart
          </Link>
          <Link className="home-link nav-row" to="/map">
            <NavIcon kind="map" />
            Map
          </Link>
          <Link className="home-link nav-row" to="/track">
            <NavIcon kind="truck" />
            Track
          </Link>
          <Link className="home-link nav-row" to={`/report${placeQuery}`}>
            <NavIcon kind="report" />
            Report
          </Link>
          <Link className="home-link nav-row" to={`/alerts${placeQuery}`}>
            <NavIcon kind="alert" />
            {loading ? 'Alerts' : `Alerts ${shownAlerts.length}`}
          </Link>
        </div>
        <div className="home-live">
        <ErrorMessage text={error} />
        {loading ? <Loading /> : null}
        {places.length > 0 ? (
          <div className="place-filter">
            <h2 className="section-title" id="place-heading">
              Place
            </h2>
            <select
              aria-labelledby="place-heading"
              value={focusId}
              onChange={(event) => choosePlace(event.target.value)}
            >
              <option value="all">All places</option>
              {places.map((place) => (
                <option key={place.id} value={place.id}>
                  {place.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        <h2 className="section-title">Right now</h2>
        {!loading && places.length > 0 ? (
          <div className="status-cards">
            {(
              [
                ['ok', 'OK'],
                ['minor', 'Minor'],
                ['critical', 'Critical'],
                ['waiting', 'Waiting'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={card === key ? `status-card status-${key} active` : `status-card status-${key}`}
                onClick={() => chooseCard(key)}
              >
                <strong>{cardCounts[key]}</strong>
                {label}
              </button>
            ))}
          </div>
        ) : null}
        {!loading && shownPlaces.length > 0 ? (
          <p
            className={
              cardCounts.minor === 0 && cardCounts.critical === 0 && cardCounts.waiting === 0
                ? 'now-line now-ok'
                : 'now-line'
            }
          >
            {cardCounts.ok > 0 ? (
              <span className="tone-ok">
                {cardCounts.ok} {cardCounts.ok === 1 ? 'place is OK' : 'places are OK'}.{' '}
              </span>
            ) : null}
            {cardCounts.minor > 0 ? (
              <span className="tone-minor">
                {cardCounts.minor} {cardCounts.minor === 1 ? 'place is Minor' : 'places are Minor'}.{' '}
              </span>
            ) : null}
            {cardCounts.critical > 0 ? (
              <span className="tone-critical">
                {cardCounts.critical}{' '}
                {cardCounts.critical === 1 ? 'place is Critical' : 'places are Critical'}.{' '}
              </span>
            ) : null}
            {cardCounts.waiting > 0 ? (
              <span className="tone-waiting">
                {cardCounts.waiting}{' '}
                {cardCounts.waiting === 1 ? 'place has no reading yet' : 'places have no reading yet'}.
              </span>
            ) : null}
          </p>
        ) : null}
        {!loading && places.length === 0 ? <Empty text="No places yet." /> : null}
        <ul className="place-list home-places">
          {shownPlaces.map((place) => {
            const reading = shownReading(place, readings)
            const foodLine = foodNames(place.id)
            return (
              <li
                key={place.id}
                className={reading ? 'place-card rise-in' : 'place-card place-card-waiting rise-in'}
              >
                <span>
                  <strong>
                    {reading ? (
                      <span className={`severity severity-${reading.outcome}`}>
                        {OUTCOME_LABEL[reading.outcome]}
                      </span>
                    ) : (
                      <span className="severity severity-no-food">
                        {foodLine ? 'No reading yet' : 'Add food'}
                      </span>
                    )}
                    {place.name}
                    {reading && isOffline(reading.savedAt) ? (
                      <span className="offline"> Offline</span>
                    ) : null}
                  </strong>
                  <span className="place-type">
                    {reading
                      ? `${foodLine ? `${foodLine} · ` : ''}${reading.temperature}°C · ${reading.humidity}% humidity · light ${reading.light} · ${sourceLabel(reading.source)} · ${lastReadingLine(reading.savedAt)}`
                      : foodLine
                        ? <Link className="button-quiet" to={`/simulator?place=${place.id}`}>No reading yet</Link>
                        : user?.role === 'owner'
                          ? <Link className="home-link" to="/food">Add food</Link>
                          : 'Add food'}
                  </span>
                  {reading ? (
                    <span className="place-type">
                      {readingReason(reading, records, place.name, foods)}
                    </span>
                  ) : null}
                  {user?.role === 'owner' ? (
                    <span className="place-type">{assigned(place.id) || 'Nobody assigned yet.'}</span>
                  ) : null}
                </span>
                <span className="row-actions">
                  <Link className="button-quiet" to={`/place/${place.id}`}>
                    Details
                  </Link>
                </span>
              </li>
            )
          })}
        </ul>
        <h2 className="section-title section-gap">Older alerts</h2>
        {!loading && shownAlerts.length === 0 ? (
          <Empty text={focusId === 'all' ? 'No alerts.' : 'No alerts for this place.'} />
        ) : null}
        <ul className="place-list">
          {shownAlerts.slice(0, 8).map((alert) => (
            <li key={alert.id} className="place-row">
              <span>
                <strong>
                  <span className={`severity severity-${alert.severity}`}>{alert.severity}</span>
                  {placeName(alert.locationId)}
                </strong>
                <span className="place-type">
                  {alert.message} · {when(alert.savedAt)}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <h2 className="section-title">Recent readings</h2>
        {!loading && shownReadings.length === 0 ? (
          <Empty
            text={
              focusId === 'all'
                ? 'No readings yet. Use Practice sensor to send one.'
                : 'No readings for this place yet.'
            }
          />
        ) : null}
        <ul className="place-list">
          {shownReadings.slice(0, 6).map((reading) => (
            <li key={reading.id} className="place-row">
              <span>
                <strong>
                  <span className={`severity severity-${reading.outcome}`}>
                    {OUTCOME_LABEL[reading.outcome]}
                  </span>
                  {placeName(reading.locationId)}
                </strong>
                <span className="place-type">
                  {reading.temperature}°C · {reading.humidity}% humidity · light {reading.light} ·{' '}
                  {sourceLabel(reading.source)} · {when(reading.savedAt)}
                </span>
                <span className="place-type">
                  {readingReason(reading, records, placeName(reading.locationId), foods)}
                </span>
              </span>
            </li>
          ))}
        </ul>
        </div>
      </section>
    </main>
  )
}
