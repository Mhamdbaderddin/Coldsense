import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { findFoodIn, rangeText } from '../food/catalog'
import { useFoodTypes } from '../food/types'
import { listStorage, type StorageRecord } from '../food/storage'
import { listLocations, type LocationRecord } from '../locations/locations'
import { sendPracticeReading } from '../readings/readings'
import { sampleReading, dryReading, describeProblem, judgeFoods } from '../alerts/severity'
import { useSession, type UserRole } from '../auth/session'
import { Brand } from '../ui/Brand'
import { PageTitle } from '../ui/NavIcon'
import { ErrorMessage, Loading } from '../ui/Status'

const RESULT_TEXT = {
  ok: 'Saved. The food is inside its range. No alert.',
  minor: 'Saved. Minor alert: a little outside the saved range, still inside the safe limit.',
  critical: 'Saved. Critical alert: outside the safe limit.',
  'no-food': 'Saved. No food is stored here, so there is no alert.',
} as const

function visiblePlaces(places: LocationRecord[], role: UserRole, locationIds: string[]) {
  if (role === 'owner') {
    return places
  }
  return places.filter((place) => locationIds.includes(place.id))
}

export function SimulatorPage() {
  const { user } = useSession()
  const navigate = useNavigate()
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
  }, [locationId, records])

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
    const foods = foodsHere()
    setSending(true)
    const result = await sendPracticeReading({
      companyId: user.companyId,
      locationId,
      placeName: place?.name ?? 'This place',
      temperature: Number(temperature),
      humidity: Number(humidity),
      light: Number(light),
      foods,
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
        text: 'Sending saves the reading and does not create an alert.',
      }
    }
    const reading = { temperature: temperatureNumber, humidity: humidityNumber }
    const judged = judgeFoods(reading, foods)
    if (judged.severity === 'ok' || !judged.food) {
      return {
        outcome: 'ok',
        label: 'OK',
        text: 'Inside the saved range. Sending does not create an alert.',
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

  return (
    <main className="home-page">
      <header className="home-header">
        <Brand />
        <button
          type="button"
          className="header-back"
          onClick={() => {
            if (window.history.length > 1) {
              navigate(-1)
              return
            }
            navigate(requestedPlace ? `/?place=${requestedPlace}` : '/')
          }}
        >
          Back
        </button>
      </header>
      <section className="panel">
        <PageTitle kind="sensor">Practice sensor</PageTitle>
        <p className="subtitle">
          This page stands in for the device until it is connected. Use a preset to test a result
          without typing numbers. The real device will send its own temperature, humidity, and light.
        </p>
        <ErrorMessage text={error} />
        {message ? <p className="form-success">{message}</p> : null}
        {loading ? <Loading /> : null}
        {!loading && places.length === 0 ? <p>Add a location before sending a reading.</p> : null}
        {places.length > 0 ? (
          <form className="place-form" onSubmit={handleSubmit}>
            <label>
              Location
              <select
                value={locationId}
                onChange={(event) => {
                  const next = event.target.value
                  setLocationId(next)
                  setSearchParams(next ? { place: next } : {})
                }}
              >
                {places.map((place) => (
                  <option key={place.id} value={place.id}>
                    {place.name}
                  </option>
                ))}
              </select>
            </label>
            {foodsHere()[0] ? (
              <p className="place-type">
                Saved range: {rangeText(foodsHere()[0].confirmed)}. Safe limit:{' '}
                {rangeText(foodsHere()[0].safe)}.
              </p>
            ) : null}
            <div className="preset-row">
              <button type="button" className="button-quiet" onClick={() => fill('normal')}>
                Normal
              </button>
              <button type="button" className="button-quiet" onClick={() => fill('minor')}>
                A bit warm
              </button>
              <button type="button" className="button-quiet" onClick={() => fill('critical')}>
                Too hot
              </button>
              <button type="button" className="button-quiet" onClick={fillDry}>
                Too dry
              </button>
              <button
                type="button"
                className="button-quiet"
                onClick={() => {
                  setMoved((value) => !value)
                  setMessage('')
                }}
              >
                {moved ? 'Truck moved: on' : 'Truck moved'}
              </button>
            </div>
            <p className="place-type">
              Normal stays inside the saved range. A bit warm is Minor. Too hot is Critical. Too dry
              checks humidity. Light is stored for the chart and does not raise an alert.
            </p>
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
              Light
              <input
                type="number"
                step="1"
                min="0"
                value={light}
                onChange={(event) => setLight(event.target.value)}
              />
            </label>
            <p>
              {preview.label ? (
                <span className={`severity severity-${preview.outcome}`}>{preview.label}</span>
              ) : null}
              {preview.text}
            </p>
            <button type="submit" disabled={sending}>
              {sending ? 'Sending...' : 'Send reading'}
            </button>
          </form>
        ) : null}
      </section>
    </main>
  )
}
