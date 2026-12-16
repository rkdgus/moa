import { shiftMonth, type YearMonth } from '../lib/month'

export default function MonthPicker({ value, onChange }: { value: YearMonth; onChange: (v: YearMonth) => void }) {
  const [y, m] = value.split('-')
  return (
    <div className="flex items-center gap-3">
      <button type="button" aria-label="이전 달" className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-xl" onClick={() => onChange(shiftMonth(value, -1))}>‹</button>
      <span className="font-semibold">{y}년 {Number(m)}월</span>
      <button type="button" aria-label="다음 달" className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-xl" onClick={() => onChange(shiftMonth(value, 1))}>›</button>
    </div>
  )
}
