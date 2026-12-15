import { useState } from 'react'
import AddTransactionSheet from './AddTransactionSheet'

export default function AddFab() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        aria-label="기록 추가"
        onClick={() => setOpen(true)}
        className="fixed bottom-20 right-4 z-10 flex h-14 w-14 items-center justify-center rounded-full bg-teal-700 text-3xl text-white shadow-lg mb-[env(safe-area-inset-bottom)]"
      >
        +
      </button>
      {open && <AddTransactionSheet onClose={() => setOpen(false)} />}
    </>
  )
}
