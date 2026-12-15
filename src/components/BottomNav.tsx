import { NavLink } from 'react-router-dom'

const items = [
  { to: '/', label: '홈', icon: '🏠' },
  { to: '/transactions', label: '내역', icon: '📋' },
  { to: '/budgets', label: '예산', icon: '🎯' },
  { to: '/stats', label: '통계', icon: '📊' },
  { to: '/settings', label: '설정', icon: '⚙️' },
]

export default function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-xl">
        {items.map((i) => (
          <li key={i.to} className="flex-1">
            <NavLink
              to={i.to}
              end={i.to === '/'}
              className={({ isActive }) => `flex flex-col items-center py-2 text-xs ${isActive ? 'text-teal-700 font-semibold' : 'text-gray-500'}`}
            >
              <span className="text-lg" aria-hidden>{i.icon}</span>
              {i.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
