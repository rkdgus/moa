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
        <button key={k} type="button" onClick={() => press(k)} className="rounded-xl bg-gray-100 py-3 text-xl font-medium active:bg-gray-200">
          {k}
        </button>
      ))}
      <button type="button" aria-label="지우기" onClick={() => onChange(value.slice(0, -1))} className="rounded-xl bg-gray-100 py-3 text-xl active:bg-gray-200">
        ⌫
      </button>
    </div>
  )
}
