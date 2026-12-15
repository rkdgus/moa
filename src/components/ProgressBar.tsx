import type { BudgetLevel } from '../lib/budget'

const COLOR: Record<BudgetLevel, string> = {
  ok: 'bg-teal-600',
  warn: 'bg-amber-500',
  over: 'bg-red-600',
  none: 'bg-gray-300',
}

export default function ProgressBar({ ratio, level, label }: { ratio: number | null; level: BudgetLevel; label: string }) {
  const pct = level === 'over' ? 100 : Math.min(100, Math.round((ratio ?? 0) * 100))
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
      <div className={`h-full ${COLOR[level]}`} style={{ width: `${pct}%` }} />
    </div>
  )
}
