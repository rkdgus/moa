import { Delete } from 'lucide-react'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0']
const MAX_DIGITS = 12

export default function AmountKeypad({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  function press(k: string) {
    const next = (value + k).replace(/^0+/, '')
    if (next.length <= MAX_DIGITS) onChange(next)
  }
  return (
    <div className="grid grid-cols-3 gap-2">
      {KEYS.map((k) => (
        <button key={k} type="button" onClick={() => press(k)} className="rounded-2xl bg-cream py-3 text-xl font-semibold tabular-nums active:bg-[#F0E8DC]">
          {k}
        </button>
      ))}
      <button type="button" aria-label="지우기" onClick={() => onChange(value.slice(0, -1))} className="flex items-center justify-center rounded-2xl bg-cream py-3 text-xl active:bg-[#F0E8DC]">
        <Delete size={22} aria-hidden />
      </button>
    </div>
  )
}
