import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useSearchParams } from 'react-router-dom'
import { logout, useSession } from '../auth/session'
import { listAlerts } from '../readings/readings'
import { ConfirmBox } from './Confirm'
import { Icon, type IconName } from './Icon'
import { ROLE_LABEL } from './labels'
import { applyTheme, readTheme, type ThemeName } from './theme'

export const ALERTS_CHANGED = 'coldsense-alerts-changed'

function Item({ to, icon, children }: { to: string; icon: IconName; children: ReactNode }) {
  return (
    <li>
      <NavLink to={to} end={to === '/'}>
        <Icon name={icon} />
        {children}
      </NavLink>
    </li>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user } = useSession()
  const { pathname } = useLocation()
  const [searchParams] = useSearchParams()
  const [open, setOpen] = useState(false)
  const [theme, setTheme] = useState<ThemeName>(() => readTheme())
  const [alertCount, setAlertCount] = useState(0)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const place = searchParams.get('place') ?? ''
  const placeQuery = place ? `?place=${place}` : ''

  useEffect(() => {
    setOpen(false)
    window.scrollTo(0, 0)
  }, [pathname])

  useEffect(() => {
    if (!open) {
      return
    }
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [open])

  useEffect(() => {
    if (!user?.companyId) {
      return
    }
    const { companyId, role, locationIds } = user
    const count = () => {
      void listAlerts(companyId, { role, locationIds })
        .then((alerts) => setAlertCount(alerts.filter((alert) => alert.status !== 'closed').length))
        .catch(() => undefined)
    }
    count()
    const timer = setInterval(count, 30000)
    window.addEventListener(ALERTS_CHANGED, count)
    return () => {
      clearInterval(timer)
      window.removeEventListener(ALERTS_CHANGED, count)
    }
  }, [user])

  function chooseTheme(next: ThemeName) {
    setTheme(next)
    applyTheme(next)
  }

  return (
    <div className={open ? 'shell shell-open' : 'shell'}>
      <a className="skip" href="#content" onClick={(event) => {
        event.preventDefault()
        document.getElementById('content')?.focus()
      }}>
        Skip to the page
      </a>
      <header className="topbar no-print">
        <button
          type="button"
          className="icon-button"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <Icon name={open ? 'close' : 'menu'} />
        </button>
        <Link className="wordmark" to="/">
          ColdSense
        </Link>
        <Link className="topbar-alerts" to="/alerts" aria-label={`${alertCount} open alerts`}>
          <Icon name="alert" />
          {alertCount}
        </Link>
      </header>
      <div className="scrim" onClick={() => setOpen(false)} />
      <aside className="nav no-print">
        <Link className="wordmark" to="/">
          ColdSense
        </Link>
        <nav aria-label="Main">
          <ul>
            <Item to="/" icon="home">
              Home
            </Item>
            <Item to={`/alerts${placeQuery}`} icon="alert">
              Alerts
              {alertCount > 0 ? <span className="count">{alertCount}</span> : null}
            </Item>
            <Item to="/map" icon="map">
              Map
            </Item>
            <Item to="/track" icon="truck">
              Trucks
            </Item>
            <Item to={`/chart${placeQuery}`} icon="chart">
              Charts
            </Item>
            <Item to={`/report${placeQuery}`} icon="report">
              Report
            </Item>
          </ul>
          {user?.role === 'owner' ? (
            <>
              <h2>Set up</h2>
              <ul>
                <Item to="/locations" icon="place">
                  Places
                </Item>
                <Item to="/food" icon="food">
                  Food
                </Item>
                <Item to="/team" icon="team">
                  Team
                </Item>
                <Item to={`/simulator${placeQuery}`} icon="sensor">
                  Practice sensor
                </Item>
              </ul>
            </>
          ) : null}
        </nav>
        <NavLink className="ask-link" to="/ask">
          <Icon name="ask" />
          Ask ColdSense
        </NavLink>
        <div className="account">
          <strong>{user?.name}</strong>
          <span>
            {user ? ROLE_LABEL[user.role] : ''}
            {user?.companyName ? `, ${user.companyName}` : ''}
          </span>
          <div className="account-actions">
            <button type="button" onClick={() => chooseTheme(theme === 'dark' ? 'light' : 'dark')}>
              {theme === 'dark' ? 'Light theme' : 'Dark theme'}
            </button>
            <button type="button" onClick={() => setConfirmLogout(true)}>
              Log out
            </button>
          </div>
        </div>
      </aside>
      <div id="content" className="content" tabIndex={-1}>
        {children}
      </div>
      {confirmLogout ? (
        <ConfirmBox
          title="Log out of ColdSense?"
          confirmLabel="Log out"
          safe
          onConfirm={() => void logout()}
          onCancel={() => setConfirmLogout(false)}
        />
      ) : null}
    </div>
  )
}
