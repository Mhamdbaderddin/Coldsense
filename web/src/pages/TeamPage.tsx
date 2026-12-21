import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useSession } from '../auth/session'
import { listLocations, type LocationRecord } from '../locations/locations'
import { listReadings, shownReading, type ReadingRecord } from '../readings/readings'
import { ConfirmBox } from '../ui/Confirm'
import { Brand } from '../ui/Brand'
import { PageTitle } from '../ui/NavIcon'
import { ErrorMessage, Loading } from '../ui/Status'
import { createTeamMember, listTeam, removeTeamMember, updateTeamMember, type TeamMember } from '../team/team'

const ROLE_LABELS = {
  owner: 'Owner',
  warehouseStaff: 'Warehouse staff',
  driver: 'Driver',
} as const

const DRAFT_KEY = 'coldsense-team-draft'

type TeamDraft = {
  name: string
  email: string
  password: string
  role: 'warehouseStaff' | 'driver'
  selectedIds: string[]
}

function readDraft(): TeamDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY)
    if (!raw) {
      return null
    }
    const draft = JSON.parse(raw) as Partial<TeamDraft>
    return {
      name: typeof draft.name === 'string' ? draft.name : '',
      email: typeof draft.email === 'string' ? draft.email : '',
      password: typeof draft.password === 'string' ? draft.password : '',
      role: draft.role === 'driver' ? 'driver' : 'warehouseStaff',
      selectedIds: Array.isArray(draft.selectedIds)
        ? draft.selectedIds.filter((id): id is string => typeof id === 'string')
        : [],
    }
  } catch {
    return null
  }
}

const OUTCOME_LABEL = {
  ok: 'OK',
  minor: 'Minor',
  critical: 'Critical',
  'no-food': 'No food',
} as const

export function TeamPage() {
  const { user } = useSession()
  const [places, setPlaces] = useState<LocationRecord[]>([])
  const [people, setPeople] = useState<TeamMember[]>([])
  const [readings, setReadings] = useState<ReadingRecord[]>([])
  const [name, setName] = useState(() => readDraft()?.name ?? '')
  const [email, setEmail] = useState(() => readDraft()?.email ?? '')
  const [password, setPassword] = useState(() => readDraft()?.password ?? '')
  const [role, setRole] = useState<'warehouseStaff' | 'driver'>(() => readDraft()?.role ?? 'warehouseStaff')
  const [selectedIds, setSelectedIds] = useState<string[]>(() => readDraft()?.selectedIds ?? [])
  const [movingId, setMovingId] = useState<string | null>(null)
  const [moveIds, setMoveIds] = useState<string[]>([])
  const [savingMove, setSavingMove] = useState(false)
  const [pendingRemove, setPendingRemove] = useState<TeamMember | null>(null)
  const [saving, setSaving] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  async function refresh(companyId: string) {
    setLoading(true)
    try {
      const [nextPlaces, nextPeople, nextReadings] = await Promise.all([
        listLocations(companyId),
        listTeam(companyId),
        listReadings(companyId),
      ])
      setPlaces(nextPlaces)
      setPeople(nextPeople)
      setReadings(nextReadings)
      setError('')
    } catch {
      setError('Cannot reach the database. Check the connection, then try again.')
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
    const draft: TeamDraft = { name, email, password, role, selectedIds }
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  }, [name, email, password, role, selectedIds])

  if (user && user.role !== 'owner') {
    return <Navigate to="/" replace />
  }

  function togglePlace(id: string) {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!user?.companyId || saving) {
      return
    }
    const taken = role === 'driver' ? truckDriver(selectedIds[0]) : undefined
    if (taken) {
      setError(`${taken.name} is already on this truck.`)
      return
    }
    setSaving(true)
    const result = await createTeamMember({
      companyId: user.companyId,
      companyName: user.companyName,
      name,
      email,
      password,
      role,
      locationIds: selectedIds,
    })
    setSaving(false)
    if (!result.ok) {
      setError(result.error)
      if (result.error.toLowerCase().includes('already')) {
        const nextPeople = await listTeam(user.companyId)
        setPeople(nextPeople)
      }
      return
    }
    setName('')
    setEmail('')
    setPassword('')
    setSelectedIds([])
    sessionStorage.removeItem(DRAFT_KEY)
    setError('')
    await refresh(user.companyId)
  }

  function toggleMove(id: string) {
    setMoveIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  function startMove(person: TeamMember) {
    setMovingId(person.id)
    setMoveIds(person.locationIds)
    setPendingRemove(null)
    setError('')
  }

  async function confirmRemove() {
    if (!pendingRemove || removing) {
      return
    }
    setRemoving(true)
    const result = await removeTeamMember(pendingRemove.id)
    setRemoving(false)
    if (!result.ok) {
      setError(result.error)
      setPendingRemove(null)
      return
    }
    setPendingRemove(null)
    setError('')
    if (user?.companyId) {
      await refresh(user.companyId)
    }
  }

  async function saveMove(person: TeamMember) {
    const taken = person.role === 'driver' ? truckDriver(moveIds[0], person.id) : undefined
    if (taken) {
      setError(`${taken.name} is already on this truck.`)
      return
    }
    setSavingMove(true)
    const result = await updateTeamMember({ uid: person.id, locationIds: moveIds })
    setSavingMove(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setMovingId(null)
    setMoveIds([])
    setError('')
    if (user?.companyId) {
      await refresh(user.companyId)
    }
  }

  const choices = role === 'driver' ? places.filter((place) => place.type === 'truck') : places
  function truckDriver(truckId: string | undefined, exceptId?: string) {
    if (!truckId) {
      return undefined
    }
    return people.find(
      (person) =>
        person.role === 'driver' && person.id !== exceptId && person.locationIds.includes(truckId),
    )
  }
  const placeName = (id: string) => places.find((place) => place.id === id)?.name ?? 'Unknown place'

  return (
    <main className="home-page">
      <header className="home-header">
        <Brand />
        <Link className="header-back" to="/">Back</Link>
      </header>
      <section className="panel">
        <PageTitle kind="people">Team</PageTitle>
        <p className="subtitle">
          A driver sees one truck. A warehouse staff member, like Sam, can open the warehouse, see
          its reading, and cannot add food or see the truck.
        </p>
        <ErrorMessage text={error} />
        <form className="place-form" onSubmit={handleSubmit}>
          <label>
            Name
            <input value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label>
            Password (at least 8 characters)
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <label>
            Role
            <select
              value={role}
              onChange={(event) => {
                setRole(event.target.value as 'warehouseStaff' | 'driver')
                setSelectedIds([])
              }}
            >
              <option value="warehouseStaff">Warehouse staff</option>
              <option value="driver">Driver</option>
            </select>
          </label>
          <div className="choice-list">
            <p className="place-type">{role === 'driver' ? 'Choose one truck.' : 'Choose the places they can open.'}</p>
            {choices.length === 0 ? (
              <p>
                <Link className="home-link" to="/locations">
                  {role === 'driver' ? 'Add a truck' : 'Add a location'}
                </Link>
              </p>
            ) : null}
            {choices.map((place) => {
              const taken = role === 'driver' ? truckDriver(place.id) : undefined
              return (
              <label key={place.id} className="choice">
                <input
                  type={role === 'driver' ? 'radio' : 'checkbox'}
                  name="place"
                  value={place.id}
                  disabled={Boolean(taken)}
                  checked={selectedIds.includes(place.id)}
                  onChange={() =>
                    role === 'driver' ? setSelectedIds([place.id]) : togglePlace(place.id)
                  }
                />
                {place.name}
                {taken ? ` — ${taken.name} is already on this truck.` : ''}
              </label>
              )
            })}
          </div>
          <button type="submit" disabled={saving}>
            {saving ? 'Adding...' : role === 'driver' ? 'Add driver' : 'Add staff'}
          </button>
        </form>
        {loading ? <Loading /> : null}
        <ul className="place-list">
          {people.map((person) => {
            const moving = movingId === person.id
            const moveChoices =
              person.role === 'driver' ? places.filter((place) => place.type === 'truck') : places
            return (
              <li key={person.id} className="place-row">
                <span>
                  <strong>{person.name}</strong>
                  <span className="place-type">
                    {ROLE_LABELS[person.role]}
                    {person.email ? ` · ${person.email}` : ''}
                    {person.role === 'owner'
                      ? ''
                      : ` · ${person.locationIds.map(placeName).join(', ') || 'No place'}`}
                  </span>
                  {person.role !== 'owner' ? (
                    <span className="place-type">
                      {person.locationIds.length === 0
                        ? 'No place yet.'
                        : person.locationIds
                            .map((id) => {
                              const place = places.find((item) => item.id === id)
                              const reading = place ? shownReading(place, readings) : null
                              const result = reading ? OUTCOME_LABEL[reading.outcome] : 'Waiting'
                              return `${placeName(id)} is ${result}`
                            })
                            .join('. ')}
                    </span>
                  ) : null}
                  {moving ? (
                    <div className="choice-list">
                      <p className="place-type">{person.role === 'driver' ? 'Choose one truck.' : 'Choose places.'}</p>
                      {moveChoices.map((place) => {
                        const taken = person.role === 'driver' ? truckDriver(place.id, person.id) : undefined
                        return (
                        <label key={place.id} className="choice">
                          <input
                            type={person.role === 'driver' ? 'radio' : 'checkbox'}
                            name={`move-${person.id}`}
                            disabled={Boolean(taken)}
                            checked={moveIds.includes(place.id)}
                            onChange={() =>
                              person.role === 'driver'
                                ? setMoveIds([place.id])
                                : toggleMove(place.id)
                            }
                          />
                          {place.name}
                          {taken ? ` — ${taken.name} is already on this truck.` : ''}
                        </label>
                        )
                      })}
                      <span className="row-actions">
                        <button type="button" disabled={savingMove} onClick={() => saveMove(person)}>
                          {savingMove ? 'Saving...' : 'Save places'}
                        </button>
                        <button
                          type="button"
                          className="button-quiet"
                          onClick={() => setMovingId(null)}
                        >
                          Cancel
                        </button>
                      </span>
                    </div>
                  ) : null}
                </span>
                {person.role !== 'owner' && !moving ? (
                  <span className="row-actions">
                    <button type="button" className="button-quiet" onClick={() => startMove(person)}>
                      Move
                    </button>
                    <button type="button" className="button-quiet" onClick={() => setPendingRemove(person)}>
                      Remove
                    </button>
                  </span>
                ) : null}
              </li>
            )
          })}
        </ul>
        {pendingRemove ? (
          <ConfirmBox
            title={`Remove ${pendingRemove.name}?`}
            confirmLabel={removing ? 'Removing' : 'Remove'}
            onConfirm={() => void confirmRemove()}
            onCancel={() => setPendingRemove(null)}
          />
        ) : null}
      </section>
    </main>
  )
}
