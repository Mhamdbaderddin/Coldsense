import { useState } from 'react'
import { Link } from 'react-router-dom'
import { askAi } from '../ai/assistant'
import { TemperatureRail, type RailRow } from '../charts/TemperatureRail'
import { foodsAt, rangesAt, useCompany } from '../data/useCompany'
import { isOffline } from '../readings/freshness'
import { shownReading } from '../readings/readings'
import { Badge, Page } from '../ui/Page'
import { Empty, ErrorMessage, Loading } from '../ui/Status'
import { TONE_LABEL, TYPE_LABEL, ago, type Tone } from '../ui/labels'

const ORDER: Tone[] = ['critical', 'minor', 'no-food', 'waiting', 'ok']

function headline(rows: RailRow[]): string {
  if (rows.length === 0) {
    return 'Your cold rooms'
  }
  const live = rows.filter((row) => !row.offline)
  const critical = live.filter((row) => row.tone === 'critical')
  const minor = live.filter((row) => row.tone === 'minor')
  if (critical.length === 1) {
    return `${critical[0].name} is past its safe limit`
  }
  if (critical.length > 1) {
    return `${critical.length} places are past their safe limit`
  }
  if (minor.length === 1) {
    return `${minor[0].name} is outside its saved range`
  }
  if (minor.length > 1) {
    return `${minor.length} places are outside their saved range`
  }
  if (live.length === rows.length && live.every((row) => row.tone === 'ok')) {
    return 'Everything is in range'
  }
  const silent = rows.filter((row) => row.offline).length
  if (silent > 0) {
    return silent === 1 ? '1 place has stopped sending readings' : `${silent} places have stopped sending readings`
  }
  return 'Waiting for readings'
}

function DailyBrief() {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)

  async function write() {
    setWorking(true)
    setError('')
    const result = await askAi({ mode: 'brief' })
    setWorking(false)
    if (result.ok) {
      setText(result.text)
    } else {
      setError(result.error)
    }
  }

  return (
    <section className="ai-note brief" aria-live="polite">
      <h2>The last 24 hours</h2>
      {text ? <p>{text}</p> : <p className="quiet">Get a short summary of what happened and what to check first.</p>}
      <ErrorMessage text={error} />
      <div className="row-actions">
        <button type="button" className="button button-quiet button-small" disabled={working} onClick={() => void write()}>
          {working ? 'Writing summary' : text ? 'Write it again' : 'Write summary'}
        </button>
      </div>
      {text ? <p className="quiet">Written by AI from your readings. Check the numbers before you act.</p> : null}
    </section>
  )
}

export function HomePage() {
  const { user, foods, places, records, readings, alerts, error, loading } = useCompany()
  const [tone, setTone] = useState<Tone | 'all'>('all')

  const rows: RailRow[] = places
    .map((place) => {
      const reading = shownReading(place, readings)
      return {
        id: place.id,
        name: place.name,
        detail: foodsAt(place.id, records, foods) || `${TYPE_LABEL[place.type]}, no food yet`,
        tone: reading?.outcome ?? ('waiting' as const),
        offline: reading ? isOffline(reading.savedAt) : false,
        temperature: reading?.temperature ?? null,
        humidity: reading?.humidity ?? null,
        savedAt: reading?.savedAt ?? 0,
        ...rangesAt(place.id, records, foods),
      }
    })
    .sort((a, b) => ORDER.indexOf(a.tone) - ORDER.indexOf(b.tone) || a.name.localeCompare(b.name))
  const tones = ORDER.filter((item) => rows.some((row) => row.tone === item))
  const shown = tone === 'all' || !tones.includes(tone) ? rows : rows.filter((row) => row.tone === tone)
  const open = alerts.filter((alert) => alert.status !== 'closed')
  const placeName = (id: string) => places.find((place) => place.id === id)?.name ?? 'Unknown place'

  return (
    <Page
      title={loading ? 'Checking your cold rooms' : headline(rows)}
      intro="Each marker is the latest temperature. The blue band is where you want it to be."
    >
      <ErrorMessage text={error} />
      {loading ? <Loading text="Getting the latest readings" /> : null}
      {!loading && !error && places.length === 0 ? (
        <Empty
          text={
            user?.role === 'owner'
              ? 'Add your first warehouse, store or truck to start watching it.'
              : 'You have no places yet. Ask the owner to add you to one.'
          }
        >
          {user?.role === 'owner' ? (
            <Link className="button" to="/locations">
              Add a place
            </Link>
          ) : null}
        </Empty>
      ) : null}
      {rows.length > 0 ? (
        <section aria-label="Places">
          {tones.length > 1 ? (
            <div className="segments" style={{ marginBottom: 16 }}>
              <button type="button" aria-pressed={shown === rows} onClick={() => setTone('all')}>
                All <b>{rows.length}</b>
              </button>
              {tones.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={shown !== rows && tone === item}
                  onClick={() => setTone(item)}
                >
                  {TONE_LABEL[item]} <b>{rows.filter((row) => row.tone === item).length}</b>
                </button>
              ))}
            </div>
          ) : null}
          <TemperatureRail rows={shown} />
        </section>
      ) : null}
      {rows.length > 0 ? (
        <div className="split">
          <section className="surface">
            <div className="section-head">
              <h2>Open alerts</h2>
              <Link to="/alerts">See all alerts</Link>
            </div>
            {open.length === 0 ? <p className="quiet">No open alerts. New ones appear here on their own.</p> : null}
            <ul className="rows">
              {open.slice(0, 5).map((alert) => (
                <li key={alert.id}>
                  <div>
                    <div className="row-title">
                      <Badge tone={alert.severity} />
                      <h3>{placeName(alert.locationId)}</h3>
                    </div>
                    <p>{alert.message}</p>
                  </div>
                  <span className="quiet">{ago(alert.savedAt)}</span>
                </li>
              ))}
            </ul>
          </section>
          <DailyBrief />
        </div>
      ) : null}
    </Page>
  )
}
