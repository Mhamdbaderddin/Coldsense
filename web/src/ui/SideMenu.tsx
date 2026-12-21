import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useSearchParams } from 'react-router-dom'
import { logout, useSession, type UserRole } from '../auth/session'
import { listAlerts } from '../readings/readings'
import { ConfirmBox } from './Confirm'
import { NavIcon } from './NavIcon'
import { applyTheme, readTheme, type ThemeName } from './theme'

const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Owner',
  warehouseStaff: 'Warehouse staff',
  driver: 'Driver',
}

const MENU_KEY = 'coldsense-menu'

export function AppShell({ children }: { children: ReactNode }) {
  const { user } = useSession()
  const [searchParams] = useSearchParams()
  const [open, setOpen] = useState(() => localStorage.getItem(MENU_KEY) !== 'closed')
  const [theme, setTheme] = useState<ThemeName>(() => readTheme())
  const [alertCount, setAlertCount] = useState<number | null>(null)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const place = searchParams.get('place') ?? ''
  const placeQuery = place ? `?place=${place}` : ''

  useEffect(() => {
    if (!user?.companyId) {
      return
    }
    const companyId = user.companyId
    const role = user.role
    const locationIds = user.locationIds
    void listAlerts(companyId, { role, locationIds })
      .then((alerts) => {
        const openAlerts = alerts.filter((alert) => {
          if (alert.status === 'closed') {
            return false
          }
          if (place && alert.locationId !== place) {
            return false
          }
          return role === 'owner' || locationIds.includes(alert.locationId)
        })
        setAlertCount(openAlerts.length)
      })
      .catch(() => setAlertCount(null))
  }, [user?.companyId, user?.role, user?.locationIds, place])

  function toggle() {
    const next = !open
    setOpen(next)
    localStorage.setItem(MENU_KEY, next ? 'open' : 'closed')
  }

  function chooseTheme(next: ThemeName) {
    setTheme(next)
    applyTheme(next)
  }

  return (
    <div className={open ? 'app-shell menu-open' : 'app-shell'}>
      <button type="button" className="menu-toggle" aria-label="Menu" onClick={toggle}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
      <aside className="side-menu">
        <h2>Account</h2>
        <p>
          <span>Name</span>
          {user?.name}
        </p>
        <p>
          <span>Email</span>
          {user?.email}
        </p>
        <p>
          <span>Company</span>
          {user?.companyName}
        </p>
        <p>
          <span>Role</span>
          {user ? ROLE_LABELS[user.role] : ''}
        </p>
        <nav className="side-nav">
          {user?.role === 'owner' ? (
            <>
              <NavLink className="home-link nav-row" to="/locations">
                <NavIcon kind="pin" />
                Locations
              </NavLink>
              <NavLink className="home-link nav-row" to="/food">
                <NavIcon kind="box" />
                Food
              </NavLink>
              <NavLink className="home-link nav-row" to="/team">
                <NavIcon kind="people" />
                Team
              </NavLink>
              <NavLink className="home-link nav-row" to={`/simulator${placeQuery}`}>
                <NavIcon kind="sensor" />
                Practice sensor
              </NavLink>
            </>
          ) : null}
          <NavLink className="home-link nav-row" to={`/chart${placeQuery}`}>
            <NavIcon kind="chart" />
            Chart
          </NavLink>
          <NavLink className="home-link nav-row" to="/map">
            <NavIcon kind="map" />
            Map
          </NavLink>
          <NavLink className="home-link nav-row" to="/track">
            <NavIcon kind="truck" />
            Track
          </NavLink>
          <NavLink className="home-link nav-row" to={`/report${placeQuery}`}>
            <NavIcon kind="report" />
            Report
          </NavLink>
          <NavLink className="home-link nav-row" to={`/alerts${placeQuery}`}>
            <NavIcon kind="alert" />
            {alertCount === null ? 'Alerts' : `Alerts ${alertCount}`}
          </NavLink>
        </nav>
        <button type="button" onClick={() => setConfirmLogout(true)}>
          Log out
        </button>
        {confirmLogout ? (
          <ConfirmBox
            title="Are you sure you want to log out?"
            confirmLabel="Yes"
            onConfirm={() => void logout()}
            onCancel={() => setConfirmLogout(false)}
          />
        ) : null}
        <h2>Settings</h2>
        <p className="side-label">Theme</p>
        <div className="theme-switch">
          <button
            type="button"
            className={theme === 'light' ? 'active' : 'button-quiet'}
            onClick={() => chooseTheme('light')}
          >
            Light
          </button>
          <button
            type="button"
            className={theme === 'dark' ? 'active' : 'button-quiet'}
            onClick={() => chooseTheme('dark')}
          >
            Dark
          </button>
        </div>
      </aside>
      <div className="app-main">{children}</div>
    </div>
  )
}
