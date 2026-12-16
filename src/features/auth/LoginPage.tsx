import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { signInWithEmail, signInWithPassword } from '../../data/household'
import { isNativeApp } from '../../native/moaBridge'
import { Button, Field } from '../../components/ui'

export default function LoginPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = params.get('next') ?? '/'
  // 앱 안에서는 메일 링크가 앱으로 돌아오지 않으므로 비밀번호가 기본
  const [mode, setMode] = useState<'link' | 'password'>(isNativeApp() ? 'password' : 'link')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function sendLink(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      await signInWithEmail(email.trim(), next)
      setSent(true)
    } catch {
      setError('로그인 링크를 보내지 못했어요. 잠시 후 다시 시도해 주세요.')
    }
  }

  async function loginWithPassword(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      await signInWithPassword(email.trim(), password)
      navigate(next, { replace: true })
    } catch {
      setError('이메일이나 비밀번호가 맞지 않아요. 비밀번호는 웹에서 메일 링크로 로그인한 뒤 설정 → 비밀번호에서 정할 수 있어요.')
    }
  }

  function switchTo(m: 'link' | 'password') {
    setMode(m)
    setError(null)
    setSent(false)
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-6">
      <div>
        <img src="/icons/icon.svg" alt="" className="mb-3 h-16 w-16" />
        <h1 className="text-4xl font-extrabold tracking-tight text-ink">모아가계부</h1>
        <p className="text-muted">우리 가족 가계부</p>
      </div>
      {mode === 'link' && sent && (
        <div className="flex flex-col gap-3">
          <p className="rounded-[28px] bg-mint p-5 text-ink">
            {email} 메일함을 확인해 주세요. 메일의 링크를 누르면 로그인돼요.
          </p>
          <Button variant="ghost" onClick={() => switchTo('password')}>처음 화면으로</Button>
        </div>
      )}
      {mode === 'link' && !sent && (
        <form onSubmit={sendLink} className="flex flex-col gap-3">
          <Field label="이메일" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button type="submit">로그인 링크 받기</Button>
          <button type="button" className="text-sm text-muted underline" onClick={() => switchTo('password')}>비밀번호로 로그인하기</button>
        </form>
      )}
      {mode === 'password' && (
        <form onSubmit={loginWithPassword} className="flex flex-col gap-3">
          <Field label="이메일" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Field label="비밀번호" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button type="submit">비밀번호로 로그인</Button>
          <button type="button" className="text-sm text-muted underline" onClick={() => switchTo('link')}>메일 링크로 로그인하기</button>
        </form>
      )}
    </div>
  )
}
