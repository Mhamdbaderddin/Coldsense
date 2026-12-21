import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useSession } from '../auth/session'
import {
  findFoodIn,
  foodKeyFromName,
  rangeError,
  rangeText,
  suggestKnown,
  suggestRange,
  type FoodItem,
  type Range,
} from '../food/catalog'
import { listStorage, rememberedRange, removeStorage, saveStorage, type StorageRecord } from '../food/storage'
import { ensureFoodTypes, saveFoodType } from '../food/types'
import { listLocations, type LocationRecord } from '../locations/locations'
import { readingReason } from '../readings/reason'
import { ConfirmBox } from '../ui/Confirm'
import { Brand } from '../ui/Brand'
import { PageTitle } from '../ui/NavIcon'
import { useNotice } from '../ui/Notice'
import { Empty, ErrorMessage, Loading } from '../ui/Status'
import { latestReading, listReadings, type ReadingRecord } from '../readings/readings'

const OUTCOME_LABEL = {
  ok: 'OK',
  minor: 'Minor',
  critical: 'Critical',
  'no-food': 'No food',
} as const

export function FoodPage() {
  const { user } = useSession()
  const [places, setPlaces] = useState<LocationRecord[]>([])
  const [foods, setFoods] = useState<FoodItem[]>([])
  const [records, setRecords] = useState<StorageRecord[]>([])
  const [readings, setReadings] = useState<ReadingRecord[]>([])
  const [locationId, setLocationId] = useState('')
  const [foodKey, setFoodKey] = useState('')
  const [otherName, setOtherName] = useState('')
  const [quantity, setQuantity] = useState('')
  const [range, setRange] = useState<Range>({ tempMin: 0, tempMax: 4, humidityMin: 80, humidityMax: 95 })
  const [editingId, setEditingId] = useState<string | null>(null)
  const [pendingRemove, setPendingRemove] = useState<StorageRecord | null>(null)
  const [note, setNote] = useState('')
  const { show, notice } = useNotice()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  async function refresh(companyId: string) {
    setLoading(true)
    try {
      const [nextPlaces, nextRecords, nextReadings, nextFoods] = await Promise.all([
        listLocations(companyId),
        listStorage(companyId),
        listReadings(companyId),
        ensureFoodTypes(companyId),
      ])
      setFoods(nextFoods)
      setPlaces(nextPlaces)
      setRecords(nextRecords)
      setReadings(nextReadings)
      setLocationId((current) => current || nextPlaces[0]?.id || '')
      setFoodKey((current) =>
        nextFoods.some((food) => food.key === current) ? current : nextFoods[0]?.key || '',
      )
      setError('')
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message
          ? caught.message
          : 'Cannot reach the database. Check the connection, then try again.',
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!user?.companyId || user.role !== 'owner') {
      return
    }
    void refresh(user.companyId)
  }, [user?.companyId, user?.role])

  useEffect(() => {
    if (foodKey === 'other' || editingId) {
      return
    }
    const food = findFoodIn(foods, foodKey)
    if (!food) {
      return
    }
    const suggestion = suggestRange(food, rememberedRange(records, foodKey))
    setRange({
      tempMin: suggestion.range.tempMin,
      tempMax: suggestion.range.tempMax,
      humidityMin: suggestion.range.humidityMin,
      humidityMax: suggestion.range.humidityMax,
    })
    setNote(
      suggestion.fromMemory
        ? 'Using the range you confirmed last time for this food.'
        : 'Suggested range for this food. You can change it before saving.',
    )
  }, [foodKey, records, editingId, foods])

  useEffect(() => {
    if (foodKey !== 'other' || editingId) {
      return
    }
    const known = suggestKnown(otherName)
    if (known) {
      setRange({ ...known.ideal })
    }
  }, [foodKey, otherName, editingId])

  if (user && user.role !== 'owner') {
    return <Navigate to="/" replace />
  }

  function updateRange(field: keyof Range, value: string) {
    setRange((current) => ({ ...current, [field]: value === '' ? Number.NaN : Number(value) }))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!user?.companyId) {
      setError('Choose a food.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    let food = findFoodIn(foods, foodKey)
    let nextKey = foodKey
    if (foodKey === 'other') {
      const name = otherName.trim()
      const known = suggestKnown(name)
      if (!name) {
        setError('Enter a food name.')
        window.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }
      const existingType = foods.find(
        (item) => item.name.trim().toLowerCase() === name.toLowerCase(),
      )
      if (existingType) {
        food = existingType
        nextKey = existingType.key
      } else {
        const safe = known?.safe ?? range
        const saved = await saveFoodType({
          companyId: user.companyId,
          key: foodKeyFromName(name) || 'custom',
          name,
          safe,
        })
        if (!saved.ok) {
          setError(saved.error)
          window.scrollTo({ top: 0, behavior: 'smooth' })
          return
        }
        food = {
          key: saved.id,
          name,
          ideal: known?.ideal ?? range,
          safe,
        }
        nextKey = saved.id
      }
    }
    if (!food) {
      setError('Choose a food.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    const problem = rangeError(food, range)
    if (problem) {
      setError(problem)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    const existing = records.find(
      (record) => record.locationId === locationId && record.foodKey === nextKey,
    )
    const result = await saveStorage({
      companyId: user.companyId,
      id: editingId ?? existing?.id,
      locationId,
      foodKey: nextKey,
      quantity: Number(quantity),
      confirmedRange: range,
    })
    if (!result.ok) {
      if (result.error.toLowerCase().includes('quantity')) {
        show(result.error, 'error')
        setError('')
      } else {
        setError(result.error)
      }
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    setQuantity('')
    setEditingId(null)
    setOtherName('')
    setFoodKey(nextKey)
    setError('')
    show('Data saved successfully.', 'success', 2000)
    await refresh(user.companyId)
  }

  function startEdit(record: StorageRecord) {
    setEditingId(record.id)
    setPendingRemove(null)
    setLocationId(record.locationId)
    setFoodKey(record.foodKey)
    setQuantity(String(record.quantity))
    setRange(record.confirmedRange)
    setNote('Editing this food.')
    setError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function confirmRemove() {
    if (!user?.companyId || !pendingRemove) {
      return
    }
    const result = await removeStorage(pendingRemove.id)
    if (!result.ok) {
      setError(result.error)
      setPendingRemove(null)
      return
    }
    if (editingId === pendingRemove.id) {
      setEditingId(null)
    }
    setPendingRemove(null)
    setError('')
    show('Item removed successfully.', 'success', 2000)
    await refresh(user.companyId)
  }

  const placeName = (id: string) => places.find((place) => place.id === id)?.name ?? 'Unknown place'

  return (
    <main className="home-page">
      <header className="home-header">
        <Brand />
        <Link className="header-back" to="/">Back</Link>
      </header>
      <section className="panel">
        <PageTitle kind="box">Food</PageTitle>
        <p className="guide">
          <span className="tone-ok">OK</span> is inside that range.{' '}
          <span className="tone-minor">Minor</span> is a little outside it.{' '}
          <span className="tone-critical">Critical</span> is past the safe limit.
        </p>
        <ErrorMessage text={error} />
        {notice}
        {note ? <p className="form-success">{note}</p> : null}
        {!loading && places.length === 0 ? (
          <p>
            <Link className="home-link" to="/locations">
              Add a location
            </Link>
          </p>
        ) : null}
        <form id="food-form" className="place-form" onSubmit={handleSubmit}>
          <label>
            Location
            <select value={locationId} onChange={(event) => setLocationId(event.target.value)}>
              {places.length === 0 ? <option value="">Add a location first</option> : null}
              {places.map((place) => (
                <option key={place.id} value={place.id}>
                  {place.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Food
            <select
              value={foodKey}
              onChange={(event) => {
                const next = event.target.value
                setEditingId(null)
                setFoodKey(next)
                if (next === 'other') {
                  return
                }
                const food = findFoodIn(foods, next)
                if (!food) {
                  return
                }
                const suggestion = suggestRange(food, rememberedRange(records, next))
                setRange({
                  tempMin: suggestion.range.tempMin,
                  tempMax: suggestion.range.tempMax,
                  humidityMin: suggestion.range.humidityMin,
                  humidityMax: suggestion.range.humidityMax,
                })
                setNote(
                  suggestion.fromMemory
                    ? 'Using the range you confirmed last time for this food.'
                    : 'Suggested range for this food. You can change it before saving.',
                )
              }}
            >
              {foods.map((food) => (
                <option key={food.key} value={food.key}>
                  {food.name}
                </option>
              ))}
              <option value="other">Other</option>
            </select>
          </label>
          {foodKey === 'other' ? (
            <label>
              Name
              <span className="clear-wrap">
                <input
                  value={otherName}
                  onChange={(event) => setOtherName(event.target.value)}
                  placeholder="Fish"
                />
                {otherName ? (
                  <button
                    type="button"
                    className="clear-x"
                    aria-label="Clear name"
                    onClick={() => setOtherName('')}
                  >
                    ×
                  </button>
                ) : null}
              </span>
            </label>
          ) : null}
          {foodKey === 'other' && suggestKnown(otherName) ? (
            <p className="place-type">
              Suggested for {suggestKnown(otherName)?.name}. You can change the numbers before saving.
            </p>
          ) : null}
          <label>
            Quantity (kg)
            <input
              type="number"
              min="0"
              step="0.1"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </label>
          <div className="range-grid" key={`${foodKey}-${editingId ?? 'new'}`}>
            <label>
              Lowest °C
              <input
                type="number"
                step="0.1"
                value={Number.isFinite(range.tempMin) ? range.tempMin : ''}
                onChange={(event) => updateRange('tempMin', event.target.value)}
              />
            </label>
            <label>
              Highest °C
              <input
                type="number"
                step="0.1"
                value={Number.isFinite(range.tempMax) ? range.tempMax : ''}
                onChange={(event) => updateRange('tempMax', event.target.value)}
              />
            </label>
            <label>
              Lowest humidity %
              <input
                type="number"
                step="1"
                value={Number.isFinite(range.humidityMin) ? range.humidityMin : ''}
                onChange={(event) => updateRange('humidityMin', event.target.value)}
              />
            </label>
            <label>
              Highest humidity %
              <input
                type="number"
                step="1"
                value={Number.isFinite(range.humidityMax) ? range.humidityMax : ''}
                onChange={(event) => updateRange('humidityMax', event.target.value)}
              />
            </label>
          </div>
          <p className="guide">
            The saved range is the band you accept. Inside it is OK. A little outside it, still
            inside the safe limit, is Minor. The safe limit is the widest band this food allows.
            Past it is Critical.
          </p>
          <button type="submit">{editingId ? 'Save changes' : 'Save food'}</button>
        </form>
        {loading ? <Loading /> : null}
        {!loading && records.length === 0 ? <Empty text="No food saved yet." /> : null}
        <ul className="place-list">
          {records.map((record) => {
            const reading = latestReading(readings, record.locationId)
            const place = placeName(record.locationId)
            return (
            <li key={record.id} className="place-card">
              <span>
                <strong>
                  {reading ? (
                    <span className={`severity severity-${reading.outcome}`}>
                      {OUTCOME_LABEL[reading.outcome]}
                    </span>
                  ) : (
                    <span className="severity severity-no-food">Waiting</span>
                  )}
                  {findFoodIn(foods, record.foodKey)?.name ?? record.foodKey}
                </strong>
                <span className="place-type">{place}</span>
                <span className="place-type">{record.quantity} kg</span>
                <span className="place-type">Saved range {rangeText(record.confirmedRange)}</span>
                {findFoodIn(foods, record.foodKey) ? (
                  <span className="place-type">
                    Safe limit {rangeText(findFoodIn(foods, record.foodKey)!.safe)}
                  </span>
                ) : null}
                <span className="place-type">
                  {reading ? readingReason(reading, records, place, foods) : 'No reading yet.'}
                </span>
              </span>
              <span className="row-actions">
                <button type="button" className="button-quiet" onClick={() => startEdit(record)}>
                  Edit
                </button>
                <button type="button" className="button-quiet" onClick={() => setPendingRemove(record)}>
                  Remove
                </button>
              </span>
            </li>
            )
          })}
        </ul>
        {pendingRemove ? (
          <ConfirmBox
            title={`Remove ${findFoodIn(foods, pendingRemove.foodKey)?.name ?? 'this food'}?`}
            onConfirm={() => void confirmRemove()}
            onCancel={() => setPendingRemove(null)}
          />
        ) : null}
      </section>
    </main>
  )
}
