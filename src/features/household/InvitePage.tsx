import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { acceptInvite } from '../../data/household'
import { Button, Field } from '../../components/ui'

export default function InvitePage({ onDone = '/' }: { onDone?: string }) {
  const { token = '' } = useParams()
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
      await acceptInvite(token, displayName.trim())
      await qc.invalidateQueries({ queryKey: ['household'] })
      navigate(onDone, { replace: true })
    } catch (err) {
      setError(
        err instanceof Error && err.message.includes('invalid_invite')
          ? '초대 링크가 만료되었거나 이미 사용되었어요'
          : '참여하지 못했어요. 다시 시도해 주세요.',
      )
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-6">
      <h1 className="text-2xl font-bold">가계부 초대</h1>
      <p className="text-gray-600">가족 가계부에 초대받았어요. 가족에게 보일 이름을 적어 주세요.</p>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field label="내 이름" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <Button type="submit" disabled={busy || !displayName.trim()}>참여하기</Button>
      </form>
    </div>
  )
}
