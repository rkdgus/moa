import { useState } from 'react'
import { setPassword } from '../../data/household'
import { Button, Field } from '../../components/ui'

/** 비밀번호 설정: 안드로이드 앱에서는 이메일 + 비밀번호로 로그인한다 */
export default function PasswordSetting() {
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setMsg(null)
    setError(null)
    setBusy(true)
    try {
      await setPassword(pw)
      setPw('')
      setMsg('저장했어요. moa 앱에서는 이메일과 이 비밀번호로 로그인하세요.')
    } catch {
      setError('저장하지 못했어요. 메일 링크로 다시 로그인한 뒤 해 보세요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-2">
      <p className="text-xs text-muted">안드로이드 moa 앱에서는 이메일과 비밀번호로 로그인해요.</p>
      <Field className="bg-cream" label="새 비밀번호 (8자 이상)" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
      <Button type="submit" variant="ghost" className="bg-cream" disabled={busy || pw.length < 8}>비밀번호 저장</Button>
      {msg && <p className="text-sm text-ink font-semibold">{msg}</p>}
      {error && <p className="text-sm text-danger">{error}</p>}
    </form>
  )
}
