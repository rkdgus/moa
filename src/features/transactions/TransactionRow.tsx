import { formatKRW } from '../../lib/money'
import type { Category, Member, Transaction } from '../../lib/types'
import { memberName } from '../../app/HouseholdContext'
import CategoryIcon from '../../components/CategoryIcon'

export function signedAmount(t: Transaction): string {
  if (t.amount === null) return '금액 입력 필요'
  return `${t.type === 'expense' ? '-' : '+'}${formatKRW(t.amount)}`
}

/** 카테고리마다 늘 같은 파스텔 색이 나오도록 id에서 색 번호를 뽑는다 */
export function toneIndex(id: string | null | undefined): number {
  if (!id) return 0
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return h
}

export default function TransactionRow({
  t, category, members, payLabel, onClick,
}: { t: Transaction; category?: Category; members: Member[]; payLabel?: string | null; onClick?: () => void }) {
  const title = t.memo || t.merchant || category?.name || '미분류'
  const sub = [category?.name ?? '미분류', t.memo && t.merchant ? t.merchant : null, payLabel, memberName(members, t.author_id)].filter(Boolean).join(' · ')
  return (
    <li>
      <button type="button" onClick={onClick} className="flex w-full items-center gap-3 py-2.5 text-left">
        <CategoryIcon icon={category?.icon ?? null} index={toneIndex(category?.id)} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate font-semibold">{title}</span>
            {t.status === 'pending' && <span className="shrink-0 rounded-full bg-peach px-2 py-0.5 text-[11px] font-bold text-ink">확인 필요</span>}
          </span>
          <span className="block truncate text-xs text-muted">{sub}</span>
        </span>
        <span className={`shrink-0 font-bold tabular-nums ${t.amount === null ? 'text-sm text-muted' : t.type === 'expense' ? 'text-ink' : 'text-income'}`}>{signedAmount(t)}</span>
      </button>
    </li>
  )
}
