import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useSession } from '../auth/session'
import { listLocations, type LocationRecord } from '../locations/locations'
import { listReadings, shownReading, type ReadingRecord } from '../readings/readings'
import { ConfirmBox } from '../ui/Confirm'
import { useNotice } from '../ui/Notice'
import { Page } from '../ui/Page'
import { ROLE_LABEL, TONE_LABEL } from '../ui/labels'
import { ErrorMessage, Loading } from '../ui/Status'
import { createTeamMember, listTeam, removeTeamMember, updateTeamMember, type TeamMember } from '../team/team'

const DRAFT_KEY = 'coldsense-team-draft'

type TeamDraft = {
  name: string
  email: string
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
      role: draft.role === 'driver' ? 'driver' : 'warehouseStaff',
      selectedIds: Array.isArray(draft.selectedIds)
        ? draft.selectedIds.filter((id): id is string => typeof id === 'string')
        : [],
    }
  } catch {
    return null
  }
}

export function TeamPage() {
  const { user } = useSession()
  const [places, setPlaces] = useState<LocationRecord[]>([])
  const [people, setPeople] = useState<TeamMember[]>([])
  const [readings, setReadings] = useState<ReadingRecord[]>([])
  const [name, setName] = useState(() => readDraft()?.name ?? '')
  const [email, setEmail] = useState(() => readDraft()?.email ?? '')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<'warehouseStaff' | 'driver'>(() => readDraft()?.role ?? 'warehouseStaff')
  const [selectedIds, setSelectedIds] = useState<string[]>(() => readDraft()?.selectedIds ?? [])
  const [movingId, setMovingId] = useState<string | null>(null)
  const [moveIds, setMoveIds] = useState<string[]>([])
  const [savingMove, setSavingMove] = useState(false)
  const [pendingRemove, setPendingRemove] = useState<TeamMember | null>(null)
  const [saving, setSaving] = useState(false)
  const [removing, setRemoving] = useState(false)
  const { show, notice } = useNotice()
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
    const draft: TeamDraft = { name, email, role, selectedIds }
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  }, [name, email, role, selectedIds])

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
    show(`${name.trim()} can now log in.`)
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
    show(`${pendingRemove.name} was removed.`)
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
    show('Places saved.')
    if (user?.companyId) {
      await refresh(user.companyId)
    }
  }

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

  function placeChoices(
    kind: 'warehouseStaff' | 'driver',
    group: string,
    chosen: string[],
    onChoose: (id: string) => void,
    exceptId?: string,
  ) {
    const choices = kind === 'driver' ? places.filter((place) => place.type === 'truck') : places
    return (
      <fieldset className="choices">
        <legend>{kind === 'driver' ? 'Which truck do they drive?' : 'Which places can they open?'}</legend>
        {choices.length === 0 ? (
          <p>
            <Link to="/locations">{kind === 'driver' ? 'Add a truck first' : 'Add a place first'}</Link>
          </p>
        ) : null}
        {choices.map((place) => {
          const taken = kind === 'driver' ? truckDriver(place.id, exceptId) : undefined
          return (
            <label key={place.id} className="choice">
              <input
                type={kind === 'driver' ? 'radio' : 'checkbox'}
                name={group}
                disabled={Boolean(taken)}
                checked={chosen.includes(place.id)}
                onChange={() => onChoose(place.id)}
              />
              {taken ? `${place.name} (${taken.name} drives it)` : place.name}
            </label>
          )
        })}
      </fieldset>
    )
  }

  function placesLine(person: TeamMember) {
    if (person.locationIds.length === 0) {
      return 'No place yet, so they see nothing.'
    }
    return person.locationIds
      .map((id) => {
        const place = places.find((item) => item.id === id)
        const reading = place ? shownReading(place, readings) : null
        return `${placeName(id)} (${TONE_LABEL[reading?.outcome ?? 'waiting']})`
      })
      .join(', ')
  }

  return (
    <Page
      title="Team"
      intro="Drivers see their own truck. Warehouse staff see the places you pick. Only you can change food, places and people."
    >
      {notice}
      <div className="split">
        <section className="surface">
          <h2>People</h2>
          {loading ? <Loading text="Getting your team" /> : null}
          <ul className="rows">
            {people.map((person) => (
              <li key={person.id}>
                <div>
                  <h3>{person.name}</h3>
                  <p>
                    {ROLE_LABEL[person.role]}
                    {person.email ? `, ${person.email}` : ''}
                  </p>
                  <p className="quiet">{person.role === 'owner' ? 'Sees every place' : placesLine(person)}</p>
                </div>
                {person.role !== 'owner' && movingId !== person.id ? (
                  <div className="row-actions">
                    <button type="button" className="button button-quiet button-small" onClick={() => startMove(person)}>
                      Change places
                    </button>
                    <button
                      type="button"
                      className="button button-quiet button-small"
                      onClick={() => setPendingRemove(person)}
                    >
                      Remove
                    </button>
                  </div>
                ) : null}
                {movingId === person.id && person.role !== 'owner' ? (
                  <div className="wide form">
                    {placeChoices(
                      person.role,
                      `move-${person.id}`,
                      moveIds,
                      (id) => (person.role === 'driver' ? setMoveIds([id]) : toggleMove(id)),
                      person.id,
                    )}
                    <div className="row-actions">
                      <button
                        type="button"
                        className="button button-small"
                        disabled={savingMove}
                        onClick={() => void saveMove(person)}
                      >
                        {savingMove ? 'Saving' : 'Save places'}
                      </button>
                      <button
                        type="button"
                        className="button button-quiet button-small"
                        onClick={() => setMovingId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
        <form className="surface form" onSubmit={handleSubmit}>
          <h2>Add someone</h2>
          <ErrorMessage text={error} />
          <label>
            Name
            <input value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label>
            Email
            <input type="email" autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label>
            Password, at least 8 characters
            <input
              type="password"
              autoComplete="new-password"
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
          {placeChoices(role, 'place', selectedIds, (id) =>
            role === 'driver' ? setSelectedIds([id]) : togglePlace(id),
          )}
          <button type="submit" className="button" disabled={saving}>
            {saving ? 'Adding' : role === 'driver' ? 'Add driver' : 'Add staff'}
          </button>
        </form>
      </div>
      {pendingRemove ? (
        <ConfirmBox
          title={`Remove ${pendingRemove.name}?`}
          detail="They can no longer log in to this company."
          confirmLabel={removing ? 'Removing' : 'Remove'}
          onConfirm={() => void confirmRemove()}
          onCancel={() => setPendingRemove(null)}
        />
      ) : null}
    </Page>
  )
}
