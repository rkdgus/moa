import { NavLink } from 'react-router-dom'
import { ChartColumn, House, List, Settings, Target, type LucideIcon } from 'lucide-react'

const items: Array<{ to: string; label: string; icon: LucideIcon }> = [
  { to: '/', label: '홈', icon: House },
  { to: '/transactions', label: '내역', icon: List },
  { to: '/budgets', label: '예산', icon: Target },
  { to: '/stats', label: '통계', icon: ChartColumn },
  { to: '/settings', label: '설정', icon: Settings },
]

export default function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 bg-cream/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto flex max-w-xl px-2 pt-1.5">
        {items.map(({ to, label, icon: Icon }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) => `flex flex-col items-center gap-0.5 pb-2 pt-1 text-[11px] ${isActive ? 'font-bold text-ink' : 'font-medium text-[#BCAE9C]'}`}
            >
              {({ isActive }) => (
                <>
                  <Icon size={24} strokeWidth={isActive ? 2.2 : 1.8} aria-hidden />
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
