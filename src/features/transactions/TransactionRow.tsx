import { formatKRW } from '../../lib/money'
import type { Category, Member, Transaction } from '../../lib/types'
import { memberName } from '../../app/HouseholdContext'

export function signedAmount(t: Transaction): string {
  if (t.amount === null) return '금액 입력 필요'
  return `${t.type === 'expense' ? '-' : '+'}${formatKRW(t.amount)}`
}

export default function TransactionRow({ t, category, members, onClick }: { t: Transaction; category?: Category; members: Member[]; onClick?: () => void }) {
  const title = t.memo || t.merchant || category?.name || '미분류'
  const sub = [category?.name ?? '미분류', t.memo && t.merchant ? t.merchant : null, memberName(members, t.author_id)].filter(Boolean).join(' · ')
  return (
    <li>
      <button type="button" onClick={onClick} className="flex w-full items-center gap-3 py-3 text-left">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 text-lg" aria-hidden>{category?.icon ?? '❔'}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate font-medium">{title}</span>
            {t.status === 'pending' && <span className="shrink-0 rounded bg-amber-100 px-1.5 text-xs text-amber-800">확인 필요</span>}
          </span>
          <span className="block truncate text-xs text-gray-500">{sub}</span>
        </span>
        <span className={`font-semibold tabular-nums ${t.amount === null ? 'text-amber-700 text-sm' : t.type === 'expense' ? 'text-red-600' : 'text-blue-600'}`}>{signedAmount(t)}</span>
      </button>
    </li>
  )
}
