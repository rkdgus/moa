import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { createHousehold } from '../../data/household'
import { Button, Field } from '../../components/ui'

export default function OnboardingPage({ onDone = '/' }: { onDone?: string }) {
  const [name, setName] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const qc = useQueryClient()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await createHousehold(name.trim(), displayName.trim())
      await qc.invalidateQueries({ queryKey: ['household'] })
      navigate(onDone, { replace: true })
    } catch {
      setError('가계부를 만들지 못했어요. 다시 시도해 주세요.')
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-6">
      <h1 className="text-2xl font-bold">가계부 만들기</h1>
      <p className="text-sm text-gray-600">
        가족에게 초대 링크를 받았다면 새로 만들지 말고 그 링크를 열어 주세요.
      </p>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field label="가계부 이름" required value={name} onChange={(e) => setName(e.target.value)} placeholder="우리집" />
        <Field label="내 이름" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="엄마, 아빠…" />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <Button type="submit" disabled={busy || !name.trim() || !displayName.trim()}>만들기</Button>
      </form>
    </div>
  )
}
