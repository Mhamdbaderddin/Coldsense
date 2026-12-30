import { Link, useParams } from 'react-router-dom'
import { ReadingCharts } from '../charts/ReadingCharts'
import { rangesAt, useCompany } from '../data/useCompany'
import { findFoodIn, rangeText } from '../food/catalog'
import { PlaceMap } from '../locations/PlaceMap'
import { isOffline } from '../readings/freshness'
import { readingReason } from '../readings/reason'
import { shownReading, sourceLabel } from '../readings/readings'
import { Badge, Page } from '../ui/Page'
import { Empty, ErrorMessage, Loading } from '../ui/Status'
import { ROLE_LABEL, TYPE_LABEL, ago, when } from '../ui/labels'

export function PlacePage() {
  const { placeId = '' } = useParams()
  const { user, foods, places, records, readings, people, alerts, error, loading } = useCompany({ people: true })
  const place = places.find((item) => item.id === placeId)

  if (!place) {
    return (
      <Page title={loading ? 'Opening place' : 'Place not found'}>
        <ErrorMessage text={error} />
        {loading ? (
          <Loading text="Getting readings" />
        ) : (
          <Empty text="This place was removed, or it is not on your list.">
            <Link className="button" to="/">
              Go to Home
            </Link>
          </Empty>
        )}
      </Page>
    )
  }

  const latest = shownReading(place, readings)
  const here = readings.filter((reading) => reading.locationId === place.id)
  const stored = records.filter((record) => record.locationId === place.id)
  const assigned = people.filter((person) => person.role !== 'owner' && person.locationIds.includes(place.id))
  const openAlerts = alerts.filter((alert) => alert.locationId === place.id && alert.status !== 'closed').length
  const hasPin = place.latitude !== null && place.longitude !== null

  return (
    <Page
      title={place.name}
      intro={TYPE_LABEL[place.type]}
      actions={
        <>
          <Link className="button button-quiet" to={`/report?place=${place.id}`}>
            Report
          </Link>
          <Link className="button" to={`/alerts?place=${place.id}`}>
            {openAlerts === 1 ? '1 open alert' : `${openAlerts} open alerts`}
          </Link>
        </>
      }
    >
      <ErrorMessage text={error} />
      <section className="surface">
        {latest ? (
          <>
            <dl className="facts">
              <div>
                <dt>Now</dt>
                <dd>
                  <Badge tone={latest.outcome} />
                </dd>
              </div>
              <div>
                <dt>Temperature</dt>
                <dd>{latest.temperature}°C</dd>
              </div>
              <div>
                <dt>Humidity</dt>
                <dd>{latest.humidity}%</dd>
              </div>
              <div>
                <dt>Light</dt>
                <dd>{latest.light} lux</dd>
              </div>
              <div>
                <dt>{isOffline(latest.savedAt) ? 'Offline, last read' : 'Last read'}</dt>
                <dd>{ago(latest.savedAt)}</dd>
              </div>
            </dl>
            <p style={{ marginTop: 18 }}>{readingReason(latest, records, place.name, foods)}</p>
          </>
        ) : (
          <Empty text="No reading yet. It appears here as soon as the sensor sends one.">
            {user?.role === 'owner' ? (
              <Link className="button button-quiet" to={`/simulator?place=${place.id}`}>
                Send a practice reading
              </Link>
            ) : null}
          </Empty>
        )}
      </section>
      <div className={hasPin ? 'split' : undefined}>
        <section className="surface">
          <h2>Stored here</h2>
          {stored.length === 0 ? (
            <Empty text="No food is stored here, so readings cannot raise an alert.">
              {user?.role === 'owner' ? (
                <Link className="button button-quiet" to="/food">
                  Add food
                </Link>
              ) : null}
            </Empty>
          ) : null}
          <ul className="rows">
            {stored.map((record) => {
              const food = findFoodIn(foods, record.foodKey)
              return (
                <li key={record.id}>
                  <div>
                    <h3>{food?.name ?? 'Food'}</h3>
                    <p>Saved range: {rangeText(record.confirmedRange)}</p>
                    {food ? <p className="quiet">Safe limit: {rangeText(food.safe)}</p> : null}
                  </div>
                  <strong>{record.quantity} kg</strong>
                </li>
              )
            })}
          </ul>
          {user?.role === 'owner' ? (
            <p className="quiet" style={{ marginTop: 18 }}>
              {assigned.length === 0
                ? 'Nobody is assigned here yet. '
                : `Assigned: ${assigned.map((person) => `${person.name} (${ROLE_LABEL[person.role]})`).join(', ')}. `}
              <Link to="/team">Change the team</Link>
            </p>
          ) : null}
        </section>
        {hasPin ? (
          <PlaceMap small pins={[{ id: place.id, name: place.name, latitude: place.latitude!, longitude: place.longitude!, tone: latest?.outcome ?? 'waiting' }]} />
        ) : null}
      </div>
      {here.length > 0 ? (
        <>
          <ReadingCharts readings={here} {...rangesAt(place.id, records, foods)} />
          <section className="surface">
            <h2>Latest readings</h2>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th className="number">Temperature</th>
                    <th className="number">Humidity</th>
                    <th>Result</th>
                    <th>From</th>
                  </tr>
                </thead>
                <tbody>
                  {here.slice(0, 12).map((reading) => (
                    <tr key={reading.id}>
                      <td className="nowrap">{when(reading.savedAt)}</td>
                      <td className="number">{reading.temperature}°C</td>
                      <td className="number">{reading.humidity}%</td>
                      <td>
                        <Badge tone={reading.outcome} />
                      </td>
                      <td>{sourceLabel(reading.source)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </Page>
  )
}
