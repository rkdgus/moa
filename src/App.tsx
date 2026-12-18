import NativeSetupBanner from './app/NativeSetupBanner'
import { useQueryClient } from '@tanstack/react-query'
import PullToRefresh from './components/PullToRefresh'
import { AppLoading as Loading } from './components/Loading'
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


function RequireAuth() {
  const { session, loading } = useSession()
  const loc = useLocation()
  if (loading) return <Loading />
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />
  return <Outlet />
}

/** 쌓인 카드 알림 처리 + 화면을 아래로 당기면 알림 처리 후 모든 데이터를 다시 불러온다 */
function NotificationProcessor() {
  const run = useNotificationProcessor()
  const qc = useQueryClient()
  return <PullToRefresh onRefresh={async () => { await run(); await qc.invalidateQueries() }} />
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
