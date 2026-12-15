import NativeSetupBanner from './app/NativeSetupBanner'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useCurrentHousehold, useSession } from './data/household'
import { HouseholdContext } from './app/HouseholdContext'
import BottomNav from './components/BottomNav'
import AddFab from './features/transactions/AddFab'
import { useNotificationProcessor } from './app/useNotificationProcessor'
import LoginPage from './features/auth/LoginPage'
import OnboardingPage from './features/household/OnboardingPage'
import InvitePage from './features/household/InvitePage'
import HomePage from './features/home/HomePage'
import TransactionListPage from './features/transactions/TransactionListPage'
import BudgetPage from './features/budgets/BudgetPage'
import StatsPage from './features/stats/StatsPage'
import SettingsPage from './features/settings/SettingsPage'

function Loading() {
  return <div className="flex min-h-screen items-center justify-center text-gray-400">불러오는 중…</div>
}

function RequireAuth() {
  const { session, loading } = useSession()
  const loc = useLocation()
  if (loading) return <Loading />
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />
  return <Outlet />
}

function NotificationProcessor() {
  useNotificationProcessor()
  return null
}

function RequireHousehold() {
  const { session } = useSession()
  const userId = session?.user.id
  const { household, members, loading } = useCurrentHousehold(userId)
  if (!userId || loading) return <Loading />
  if (!household) return <Navigate to="/onboarding" replace />
  return (
    <HouseholdContext.Provider value={{ householdId: household.id, householdName: household.name, userId, members }}>
      <NotificationProcessor />
      <NativeSetupBanner />
      <Outlet />
      <AddFab />
      <BottomNav />
    </HouseholdContext.Provider>
  )
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route path="/invite/:token" element={<InvitePage />} />
        <Route element={<RequireHousehold />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/transactions" element={<TransactionListPage />} />
          <Route path="/budgets" element={<BudgetPage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
