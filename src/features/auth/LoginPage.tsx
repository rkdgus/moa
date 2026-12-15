import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { signInWithEmail } from '../../data/household'
import { Button, Field } from '../../components/ui'

export default function LoginPage() {
  const [params] = useSearchParams()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      await signInWithEmail(email.trim(), params.get('next') ?? '/')
      setSent(true)
    } catch {
      setError('로그인 링크를 보내지 못했어요. 잠시 후 다시 시도해 주세요.')
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-6">
      <div>
        <h1 className="text-3xl font-bold text-teal-700">moa</h1>
        <p className="text-gray-600">우리 가족 가계부</p>
      </div>
      {sent ? (
        <p className="rounded-xl bg-teal-50 p-4 text-teal-900">
          {email} 메일함을 확인해 주세요. 메일의 링크를 누르면 로그인돼요.
        </p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <Field label="이메일" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit">로그인 링크 받기</Button>
        </form>
      )}
    </div>
  )
}
