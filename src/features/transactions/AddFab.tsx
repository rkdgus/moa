import { useState } from 'react'
import { Plus } from 'lucide-react'
import AddTransactionSheet from './AddTransactionSheet'

export default function AddFab() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        aria-label="기록 추가"
        onClick={() => setOpen(true)}
        className="fixed bottom-[88px] right-4 z-10 mb-[env(safe-area-inset-bottom)] flex h-[52px] items-center gap-1.5 rounded-full bg-ink px-5 text-[15px] font-bold text-cream shadow-[0_8px_20px_rgba(43,33,24,0.25)] transition active:scale-95"
      >
        <Plus size={20} strokeWidth={2.6} aria-hidden />
        기록
      </button>
      {open && <AddTransactionSheet onClose={() => setOpen(false)} />}
    </>
  )
}
