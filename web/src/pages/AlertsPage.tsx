import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { askAi } from '../ai/assistant'
import { correctiveAction, shelfLifeText, shelfMinutesLeft } from '../alerts/severity'
import { useCompany } from '../data/useCompany'
import { findFoodIn, type FoodItem } from '../food/catalog'
import type { StorageRecord } from '../food/storage'
import { closeAlert, type AlertRecord } from '../readings/readings'
import { ConfirmBox } from '../ui/Confirm'
import { useNotice } from '../ui/Notice'
import { Badge, Page } from '../ui/Page'
import { ALERTS_CHANGED } from '../ui/SideMenu'
import { Empty, ErrorMessage, Loading } from '../ui/Status'
import { when } from '../ui/labels'

function linesFor(alert: AlertRecord, records: StorageRecord[], foods: FoodItem[]) {
  const stored = records.find(
    (record) => record.locationId === alert.locationId && record.foodKey === alert.foodKey,
  )
  const food = stored ? findFoodIn(foods, stored.foodKey) : undefined
  if (!stored || !food || alert.temperature === null || alert.humidity === null) {
    return { action: alert.action, shelfLife: alert.shelfLife }
  }
  const reading = { temperature: alert.temperature, humidity: alert.humidity }
  return {
    action: alert.action || correctiveAction(reading, stored.confirmedRange),
    shelfLife: shelfLifeText(
      shelfMinutesLeft({ foodKey: alert.foodKey, alertAt: alert.savedAt || Date.now(), now: Date.now() }),
    ),
  }
}

function Explanation({ alert }: { alert: AlertRecord }) {
  const [text, setText] = useState(alert.aiExplanation)
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)

  async function explain() {
    setWorking(true)
    setError('')
    const result = await askAi({ mode: 'explain', alertId: alert.id })
    setWorking(false)
    if (result.ok) {
      setText(result.text)
    } else {
      setError(result.error)
    }
  }

  return (
    <div className="wide" aria-live="polite">
      {text ? (
        <div className="ai-note">
          <p>{text}</p>
          <p className="quiet">Written by AI. It does not decide the alert level or whether food is safe.</p>
        </div>
      ) : (
        <button type="button" className="button button-quiet button-small" disabled={working} onClick={() => void explain()}>
          {working ? 'Looking at the readings' : 'Explain this alert'}
        </button>
      )}
      <ErrorMessage text={error} />
    </div>
  )
}

export function AlertsPage() {
  const { user, foods, places, records, alerts, error, loading, refresh } = useCompany()
  const [searchParams, setSearchParams] = useSearchParams()
  const [show, setShow] = useState<'new' | 'closed'>('new')
  const [closing, setClosing] = useState<AlertRecord | null>(null)
  const { show: notify, notice } = useNotice()

  const asked = searchParams.get('place') ?? ''
  const placeId = places.some((place) => place.id === asked) ? asked : 'all'
  const placeName = (id: string) => places.find((place) => place.id === id)?.name ?? 'Unknown place'
  const here = alerts.filter((alert) => placeId === 'all' || alert.locationId === placeId)
  const shown = here.filter((alert) => alert.status === show)

  async function confirmClose() {
    if (!closing) {
      return
    }
    const id = closing.id
    setClosing(null)
    const result = await closeAlert(id)
    if (!result.ok) {
      notify(result.error, 'error')
      return
    }
    notify('Alert closed.')
    window.dispatchEvent(new Event(ALERTS_CHANGED))
    await refresh()
  }

  return (
    <Page
      title="Alerts"
      intro="What went wrong, what to check, and how much time the rule still allows. The time is a rule, not a lab test."
    >
      <ErrorMessage text={error} />
      {notice}
      {loading ? <Loading text="Getting alerts" /> : null}
      {!loading ? (
        <>
          <div className="filters">
            <label>
              Place
              <select
                value={placeId}
                onChange={(event) =>
                  setSearchParams(event.target.value === 'all' ? {} : { place: event.target.value })
                }
              >
                <option value="all">All places</option>
                {places.map((place) => (
                  <option key={place.id} value={place.id}>
                    {place.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="segments" style={{ alignSelf: 'end' }}>
              <button type="button" aria-pressed={show === 'new'} onClick={() => setShow('new')}>
                Open <b>{here.filter((alert) => alert.status === 'new').length}</b>
              </button>
              <button type="button" aria-pressed={show === 'closed'} onClick={() => setShow('closed')}>
                Closed <b>{here.filter((alert) => alert.status === 'closed').length}</b>
              </button>
            </div>
          </div>
          <section className="surface">
            {shown.length === 0 ? (
              <Empty
                text={
                  show === 'new'
                    ? 'No open alerts. A new one appears here as soon as a reading goes out of range.'
                    : 'No closed alerts.'
                }
              />
            ) : null}
            <ul className="rows">
              {shown.map((alert) => {
                const detail = linesFor(alert, records, foods)
                return (
                  <li key={alert.id}>
                    <div>
                      <div className="row-title">
                        <Badge tone={alert.severity} />
                        <h2>{placeName(alert.locationId)}</h2>
                        <span className="quiet">{when(alert.savedAt)}</span>
                      </div>
                      <p>{alert.message}</p>
                      {detail.action ? (
                        <p>
                          <strong>What to check:</strong> {detail.action}
                        </p>
                      ) : null}
                      {alert.status !== 'closed' && detail.shelfLife ? (
                        <p>
                          <strong>Time left:</strong> {detail.shelfLife}
                        </p>
                      ) : null}
                    </div>
                    {alert.status !== 'closed' && user?.role === 'owner' ? (
                      <button type="button" className="button button-small" onClick={() => setClosing(alert)}>
                        Close alert
                      </button>
                    ) : null}
                    <Explanation alert={alert} />
                  </li>
                )
              })}
            </ul>
          </section>
        </>
      ) : null}
      {closing ? (
        <ConfirmBox
          title={`Close the alert for ${placeName(closing.locationId)}?`}
          detail={
            closing.offline
              ? 'This one comes back within minutes while the sensor is silent. Get the sensor sending again and it closes on its own.'
              : 'Close it once someone has checked the place. The next reading out of range raises a new alert.'
          }
          confirmLabel="Close alert"
          safe
          onConfirm={() => void confirmClose()}
          onCancel={() => setClosing(null)}
        />
      ) : null}
    </Page>
  )
}
