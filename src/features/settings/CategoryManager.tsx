import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { createCategory, deleteCategory, updateCategory, useCategories } from '../../data/categories'
import { useHousehold } from '../../app/HouseholdContext'
import type { TxType } from '../../lib/types'

export default function CategoryManager() {
  const { householdId } = useHousehold()
  const { data: categories = [] } = useCategories()
  const qc = useQueryClient()
  const [type, setType] = useState<TxType>('expense')
  const [newName, setNewName] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function run(fn: () => Promise<void>) {
    setError(null)
    try {
      await fn()
      await qc.invalidateQueries({ queryKey: ['categories'] })
      await qc.invalidateQueries({ queryKey: ['tx'] })
    } catch {
      setError('저장하지 못했어요. 같은 이름이 이미 있는지 확인해 주세요.')
    }
  }

  return (
    <section>
      <div className="mb-2 flex gap-2">
        {(['expense', 'income'] as const).map((t) => (
          <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${type === t ? 'bg-ink text-cream' : 'bg-cream'}`}>
            {t === 'expense' ? '지출' : '수입'}
          </button>
        ))}
      </div>
      <ul className="divide-y divide-cream">
        {categories.filter((c) => c.type === type).map((c) => (
          <li key={c.id} className="flex items-center gap-2 py-2">
            <span aria-hidden>{c.icon}</span>
            <span className="flex-1">{c.name}</span>
            <button
              type="button"
              className="text-sm text-muted"
              onClick={() => {
                const name = prompt('새 이름', c.name)?.trim()
                if (name && name !== c.name) run(() => updateCategory(c.id, { name }))
              }}
            >
              이름 변경
            </button>
            <button
              type="button"
              className="text-sm text-danger"
              onClick={() => {
                if (confirm(`'${c.name}'을(를) 삭제할까요? 이 카테고리 내역은 미분류로 바뀌어요.`)) run(() => deleteCategory(c.id))
              }}
            >
              삭제
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          const name = newName.trim()
          if (name) run(() => createCategory(householdId, name, type, null)).then(() => setNewName(''))
        }}
      >
        <input aria-label="새 카테고리" className="min-w-0 flex-1 rounded-2xl bg-cream px-3 py-2 outline-none" placeholder="새 카테고리 이름" value={newName} onChange={(e) => setNewName(e.target.value)} />
        <button type="submit" className="shrink-0 rounded-2xl bg-ink px-4 font-semibold text-cream">추가</button>
      </form>
      {error && <p className="mt-1 text-sm text-danger">{error}</p>}
    </section>
  )
}
