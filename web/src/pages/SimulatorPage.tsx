import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { findFoodIn, rangeText } from '../food/catalog'
import { useFoodTypes } from '../food/types'
import { listStorage, type StorageRecord } from '../food/storage'
import { listLocations, type LocationRecord } from '../locations/locations'
import { sendPracticeReading } from '../readings/readings'
import { sampleReading, dryReading, describeProblem, judgeFoods } from '../alerts/severity'
import { useSession, type UserRole } from '../auth/session'
import { Badge, Page } from '../ui/Page'
import { ALERTS_CHANGED } from '../ui/SideMenu'
import { Empty, ErrorMessage, Loading } from '../ui/Status'

const RESULT_TEXT = {
  ok: 'Reading saved. Everything is in range, so there is no alert.',
  minor: 'Reading saved. The database raised a Minor alert.',
  critical: 'Reading saved. The database raised a Critical alert.',
  'no-food': 'Reading saved. No food is stored here, so there is no alert.',
} as const

function visiblePlaces(places: LocationRecord[], role: UserRole, locationIds: string[]) {
  if (role === 'owner') {
    return places
  }
  return places.filter((place) => locationIds.includes(place.id))
}

export function SimulatorPage() {
  const { user } = useSession()
  const foods = useFoodTypes(user?.companyId)
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedPlace = searchParams.get('place') ?? ''
  const [places, setPlaces] = useState<LocationRecord[]>([])
  const [records, setRecords] = useState<StorageRecord[]>([])
  const [locationId, setLocationId] = useState('')
  const [temperature, setTemperature] = useState('4')
  const [humidity, setHumidity] = useState('80')
  const [light, setLight] = useState('200')
  const [message, setMessage] = useState('')
  const [moved, setMoved] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)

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
        const [nextPlaces, nextRecords] = await Promise.all([
          listLocations(companyId, viewer),
          listStorage(companyId, viewer),
        ])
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
        setError('Cannot reach the database. Check the connection, then try again.')
      } finally {
        setLoading(false)
      }
    })()
  }, [user?.companyId, user?.role, user?.locationIds, requestedPlace])

  useEffect(() => {
    const stored = records.find((record) => record.locationId === locationId)
    const food = stored ? findFoodIn(foods, stored.foodKey) : undefined
    if (!stored || !food) {
      setTemperature('4')
      setHumidity('80')
      setLight('200')
      return
    }
    const sample = sampleReading('normal', stored.confirmedRange, food.safe)
    setTemperature(String(sample.temperature))
    setHumidity(String(sample.humidity))
    setLight('200')
  }, [locationId, records, foods])

  // Every hook above must run on every render, so this check comes after them.
  if (user && user.role !== 'owner') {
    return <Navigate to="/" replace />
  }

  function fill(kind: 'normal' | 'minor' | 'critical') {
    const stored = records.find((record) => record.locationId === locationId)
    const food = stored ? findFoodIn(foods, stored.foodKey) : undefined
    setError('')
    setMessage('')
    if (!stored || !food) {
      setTemperature(kind === 'critical' ? '30' : kind === 'minor' ? '10' : '4')
      setHumidity('80')
      setLight('200')
      return
    }
    const sample = sampleReading(kind, stored.confirmedRange, food.safe)
    setTemperature(String(sample.temperature))
    setHumidity(String(sample.humidity))
    setLight('200')
  }

  function fillDry() {
    const stored = records.find((record) => record.locationId === locationId)
    const food = stored ? findFoodIn(foods, stored.foodKey) : undefined
    setError('')
    setMessage('')
    if (!stored || !food) {
      setTemperature('4')
      setHumidity('40')
      setLight('200')
      return
    }
    const sample = dryReading(stored.confirmedRange, food.safe)
    setTemperature(String(sample.temperature))
    setHumidity(String(sample.humidity))
    setLight('200')
  }

  function foodsHere() {
    return records.flatMap((record) => {
      if (record.locationId !== locationId) {
        return []
      }
      const food = findFoodIn(foods, record.foodKey)
      if (!food) {
        return []
      }
      return [
        {
          foodKey: record.foodKey,
          foodName: food.name,
          confirmed: record.confirmedRange,
          safe: food.safe,
        },
      ]
    })
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!user?.companyId) {
      return
    }
    const place = places.find((item) => item.id === locationId)
    setSending(true)
    const result = await sendPracticeReading({
      locationId,
      temperature: Number(temperature),
      humidity: Number(humidity),
      light: Number(light),
      latitude:
        place && place.latitude !== null && place.longitude !== null
          ? Math.round((place.latitude + (moved ? 0.02 : 0)) * 1e5) / 1e5
          : undefined,
      longitude:
        place && place.latitude !== null && place.longitude !== null
          ? Math.round((place.longitude + (moved ? 0.02 : 0)) * 1e5) / 1e5
          : undefined,
    })
    setSending(false)
    if (!result.ok) {
      setMessage('')
      setError(result.error)
      return
    }
    setError('')
    setMessage(RESULT_TEXT[result.outcome])
    window.dispatchEvent(new Event(ALERTS_CHANGED))
  }

  const preview = readingPreview()

  function readingPreview(): {
    outcome: 'ok' | 'minor' | 'critical' | 'no-food'
    label: string
    text: string
  } {
    const temperatureNumber = Number(temperature)
    const humidityNumber = Number(humidity)
    if (
      temperature.trim() === '' ||
      humidity.trim() === '' ||
      !Number.isFinite(temperatureNumber) ||
      !Number.isFinite(humidityNumber)
    ) {
      return {
        outcome: 'no-food',
        label: '',
        text: 'Enter a temperature and a humidity to see the result.',
      }
    }
    const foods = foodsHere()
    if (foods.length === 0) {
      return {
        outcome: 'no-food',
        label: 'No food',
        text: 'No food is stored here, so it raises no alert.',
      }
    }
    const reading = { temperature: temperatureNumber, humidity: humidityNumber }
    const judged = judgeFoods(reading, foods)
    if (judged.severity === 'ok' || !judged.food) {
      return {
        outcome: 'ok',
        label: 'OK',
        text: 'Inside the saved range, so it raises no alert.',
      }
    }
    const place = places.find((item) => item.id === locationId)
    const detail = describeProblem(
      place?.name ?? 'This place',
      judged.food.foodName,
      reading,
      judged.food.confirmed,
    )
    return {
      outcome: judged.severity,
      label: judged.severity === 'minor' ? 'Minor' : 'Critical',
      text: detail,
    }
  }

  const here = foodsHere()[0]
  const place = places.find((item) => item.id === locationId)

  return (
    <Page
      title="Practice sensor"
      intro="Send a reading as if a sensor had sent it, to see what ColdSense does. It is saved as practice data and never touches a real sensor."
    >
      {loading ? <Loading text="Getting your places" /> : null}
      {!loading && places.length === 0 ? (
        <Empty text="A practice reading needs a place to come from.">
          <Link className="button" to="/locations">
            Add a place
          </Link>
        </Empty>
      ) : null}
      {places.length > 0 ? (
        <div className="split split-even">
          <form className="surface form" onSubmit={handleSubmit}>
            <label>
              Place
              <select
                value={locationId}
                onChange={(event) => {
                  const next = event.target.value
                  setLocationId(next)
                  setMessage('')
                  setSearchParams(next ? { place: next } : {})
                }}
              >
                {places.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="segments" role="group" aria-label="Fill in an example">
              <button type="button" onClick={() => fill('normal')}>
                Normal
              </button>
              <button type="button" onClick={() => fill('minor')}>
                A bit warm
              </button>
              <button type="button" onClick={() => fill('critical')}>
                Too hot
              </button>
              <button type="button" onClick={fillDry}>
                Too dry
              </button>
            </div>
            <div className="pair">
              <label>
                Temperature °C
                <input
                  type="number"
                  step="0.1"
                  value={temperature}
                  onChange={(event) => setTemperature(event.target.value)}
                />
              </label>
              <label>
                Humidity %
                <input
                  type="number"
                  step="0.1"
                  value={humidity}
                  onChange={(event) => setHumidity(event.target.value)}
                />
              </label>
              <label>
                Light in lux
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={light}
                  onChange={(event) => setLight(event.target.value)}
                />
              </label>
            </div>
            {place?.type === 'truck' && place.latitude !== null ? (
              <label className="choice">
                <input type="checkbox" checked={moved} onChange={(event) => setMoved(event.target.checked)} />
                Move the truck about 3 km
              </label>
            ) : null}
            <button type="submit" className="button" disabled={sending}>
              {sending ? 'Sending' : 'Send reading'}
            </button>
          </form>
          <section className="surface form" aria-live="polite">
            <h2>What this reading means</h2>
            <p>
              {preview.label ? (
                <>
                  <Badge tone={preview.outcome} />{' '}
                </>
              ) : null}
              {preview.text}
            </p>
            {here ? (
              <p className="quiet">
                {here.foodName}. Saved range: {rangeText(here.confirmed)}. Safe limit: {rangeText(here.safe)}.
              </p>
            ) : null}
            <p className="quiet">Light is saved for the charts. It never raises an alert.</p>
            <ErrorMessage text={error} />
            {message ? (
              <p className="message message-ok">
                {message} <Link to={`/alerts?place=${locationId}`}>See alerts</Link>
              </p>
            ) : null}
          </section>
        </div>
      ) : null}
    </Page>
  )
}
