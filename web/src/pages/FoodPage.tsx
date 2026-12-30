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
import { Badge, Page, showForm } from '../ui/Page'
import { useNotice } from '../ui/Notice'
import { Empty, ErrorMessage, Loading } from '../ui/Status'
import { latestReading, listReadings, type ReadingRecord } from '../readings/readings'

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
      return
    }
    let food = findFoodIn(foods, foodKey)
    let nextKey = foodKey
    if (foodKey === 'other') {
      const name = otherName.trim()
      const known = suggestKnown(name)
      if (!name) {
        setError('Enter a food name.')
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
      return
    }
    const problem = rangeError(food, range)
    if (problem) {
      setError(problem)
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
      return
    }
    setQuantity('')
    setEditingId(null)
    setOtherName('')
    setFoodKey(nextKey)
    setError('')
    show(editingId ? 'Changes saved.' : 'Food saved.')
    await refresh(user.companyId)
  }

  function startEdit(record: StorageRecord) {
    setEditingId(record.id)
    setPendingRemove(null)
    setLocationId(record.locationId)
    setFoodKey(record.foodKey)
    setQuantity(String(record.quantity))
    setRange(record.confirmedRange)
    setNote('')
    setError('')
    showForm('food-form')
  }

  function cancelEdit() {
    setEditingId(null)
    setQuantity('')
    setError('')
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
    show('Food removed.')
    await refresh(user.companyId)
  }

  const placeName = (id: string) => places.find((place) => place.id === id)?.name ?? 'Unknown place'

  const foodName = (key: string) => findFoodIn(foods, key)?.name ?? 'Food'
  const known = foodKey === 'other' ? suggestKnown(otherName) : undefined

  function rangeField(field: keyof Range, label: string, step: string) {
    return (
      <label>
        {label}
        <input
          type="number"
          step={step}
          value={Number.isFinite(range[field]) ? range[field] : ''}
          onChange={(event) => updateRange(field, event.target.value)}
        />
      </label>
    )
  }

  return (
    <Page title="Food" intro="What you store in each place, and the temperature and humidity you want it kept at.">
      {notice}
      <div className="split">
        <section className="surface">
          <h2>Stored now</h2>
          {loading ? <Loading text="Getting your food" /> : null}
          {!loading && records.length === 0 ? (
            <Empty text="No food saved yet. Add the first one with the form on this page." />
          ) : null}
          <ul className="rows">
            {records.map((record) => {
              const reading = latestReading(readings, record.locationId)
              const place = placeName(record.locationId)
              const food = findFoodIn(foods, record.foodKey)
              return (
                <li key={record.id}>
                  <div>
                    <div className="row-title">
                      <Badge tone={reading?.outcome ?? 'waiting'} />
                      <h3>{foodName(record.foodKey)}</h3>
                    </div>
                    <p>
                      {record.quantity} kg in {place}
                    </p>
                    <p>Saved range: {rangeText(record.confirmedRange)}</p>
                    {food ? <p className="quiet">Safe limit: {rangeText(food.safe)}</p> : null}
                    <p className="quiet">
                      {reading ? readingReason(reading, records, place, foods) : 'No reading yet.'}
                    </p>
                  </div>
                  <div className="row-actions">
                    <button type="button" className="button button-quiet button-small" onClick={() => startEdit(record)}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="button button-quiet button-small"
                      onClick={() => setPendingRemove(record)}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
        <form id="food-form" className="surface form" onSubmit={handleSubmit}>
          <h2>{editingId ? `Edit ${foodName(foodKey)}` : 'Add food'}</h2>
          <ErrorMessage text={error} />
          {!loading && places.length === 0 ? (
            <Empty text="Food needs a place first.">
              <Link className="button button-quiet" to="/locations">
                Add a place
              </Link>
            </Empty>
          ) : null}
          <label>
            Place
            <select value={locationId} onChange={(event) => setLocationId(event.target.value)}>
              {places.length === 0 ? <option value="">Add a place first</option> : null}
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
                setEditingId(null)
                setFoodKey(event.target.value)
              }}
            >
              {foods.map((food) => (
                <option key={food.key} value={food.key}>
                  {food.name}
                </option>
              ))}
              <option value="other">Something else</option>
            </select>
          </label>
          {foodKey === 'other' ? (
            <label>
              Name
              <input value={otherName} onChange={(event) => setOtherName(event.target.value)} placeholder="Fish" />
            </label>
          ) : null}
          <label>
            Quantity in kg
            <input
              type="number"
              min="0"
              step="0.1"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </label>
          <div className="pair">
            {rangeField('tempMin', 'Lowest °C', '0.1')}
            {rangeField('tempMax', 'Highest °C', '0.1')}
            {rangeField('humidityMin', 'Lowest humidity %', '1')}
            {rangeField('humidityMax', 'Highest humidity %', '1')}
          </div>
          <p className="quiet">
            {known ? `Suggested for ${known.name}. You can change it before saving.` : foodKey === 'other' ? '' : note}
          </p>
          <div className="row-actions">
            <button type="submit" className="button">
              {editingId ? 'Save changes' : 'Save food'}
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
          title={`Remove ${foodName(pendingRemove.foodKey)} from ${placeName(pendingRemove.locationId)}?`}
          detail="Readings there stop raising alerts for it."
          onConfirm={() => void confirmRemove()}
          onCancel={() => setPendingRemove(null)}
        />
      ) : null}
    </Page>
  )
}
