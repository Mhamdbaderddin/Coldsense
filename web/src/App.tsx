import { lazy, Suspense } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { useSession } from './auth/session'
import { AlertsPage } from './pages/AlertsPage'
import { ChartPage } from './pages/ChartPage'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { ResetPasswordPage } from './pages/ResetPasswordPage'
import { FoodPage } from './pages/FoodPage'
import { HomePage } from './pages/HomePage'
import { LocationsPage } from './pages/LocationsPage'
import { ReportPage } from './pages/ReportPage'
import { SimulatorPage } from './pages/SimulatorPage'
import { TeamPage } from './pages/TeamPage'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { AskPage } from './pages/AskPage'
import { AppShell } from './ui/SideMenu'
import { Loading } from './ui/Status'

const MapPage = lazy(() => import('./pages/MapPage').then((module) => ({ default: module.MapPage })))
const TrackPage = lazy(() => import('./pages/TrackPage').then((module) => ({ default: module.TrackPage })))
const PlacePage = lazy(() => import('./pages/PlacePage').then((module) => ({ default: module.PlacePage })))

function RequireAuth() {
  const { user, ready } = useSession()
  if (!ready) {
    return (
      <div className="boot">
        <Loading text="Opening ColdSense" />
      </div>
    )
  }
  if (!user) {
    return <Navigate to="/login" replace />
  }
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  )
}

function PublicOnly() {
  const { user, ready } = useSession()
  if (!ready) {
    return (
      <div className="boot">
        <Loading text="Opening ColdSense" />
      </div>
    )
  }
  if (user) {
    return <Navigate to="/" replace />
  }
  return <Outlet />
}

function App() {
  return (
    <Routes>
      <Route element={<PublicOnly />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route element={<RequireAuth />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/locations" element={<LocationsPage />} />
        <Route
          path="/place/:placeId"
          element={
            <Suspense fallback={<Loading />}>
              <PlacePage />
            </Suspense>
          }
        />
        <Route path="/team" element={<TeamPage />} />
        <Route path="/food" element={<FoodPage />} />
        <Route path="/simulator" element={<SimulatorPage />} />
        <Route path="/chart" element={<ChartPage />} />
        <Route
          path="/track"
          element={
            <Suspense fallback={<Loading />}>
              <TrackPage />
            </Suspense>
          }
        />
        <Route
          path="/map"
          element={
            <Suspense fallback={<Loading />}>
              <MapPage />
            </Suspense>
          }
        />
        <Route path="/report" element={<ReportPage />} />
        <Route path="/alerts" element={<AlertsPage />} />
        <Route path="/ask" element={<AskPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
