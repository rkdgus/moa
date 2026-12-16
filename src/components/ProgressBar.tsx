import type { BudgetLevel } from '../lib/budget'

const COLOR: Record<BudgetLevel, string> = {
  ok: 'bg-ring',
  warn: 'bg-[#E8913A]',
  over: 'bg-danger',
  none: 'bg-[#E5DACB]',
}

export default function ProgressBar({ ratio, level, label }: { ratio: number | null; level: BudgetLevel; label: string }) {
  const pct = level === 'over' ? 100 : Math.min(100, Math.round((ratio ?? 0) * 100))
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-2 w-full overflow-hidden rounded-full bg-cream">
      <div className={`h-full ${COLOR[level]}`} style={{ width: `${pct}%` }} />
    </div>
  )
}
