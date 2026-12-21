import { useState } from 'react'
import { createInviteLink, signOut } from '../../data/household'
import { useHousehold } from '../../app/HouseholdContext'
import { Button, Page, Card } from '../../components/ui'
import CategoryManager from './CategoryManager'
import CardManager from './CardManager'
import NotificationLab from './NotificationLab'
import RecurringManager from './RecurringManager'
import DeviceManager from './DeviceManager'
import PasswordSetting from './PasswordSetting'

export default function SettingsPage() {
  const { householdId, householdName, members, userId } = useHousehold()
  const [link, setLink] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  async function invite() {
    setMsg(null)
    try {
      const url = await createInviteLink(householdId)
      setLink(url)
      if (navigator.share) {
        await navigator.share({ title: '모아가계부 초대', text: `${householdName} 가계부에 초대해요`, url }).catch(() => {})
      } else {
        await navigator.clipboard?.writeText(url)
        setMsg('링크를 복사했어요')
      }
    } catch {
      setMsg('초대 링크를 만들지 못했어요')
    }
  }

  return (
    <Page title="설정">
      <Card className="mb-3">
        <h2 className="mb-3 text-[17px] font-bold">가족 ({householdName})</h2>
        <ul className="mb-3 text-sm">
          {members.map((m) => (
            <li key={m.user_id} className="py-1">
              {m.display_name} {m.role === 'owner' && <span className="text-muted">· 만든 사람</span>} {m.user_id === userId && <span className="text-ink font-semibold">· 나</span>}
            </li>
          ))}
        </ul>
        <Button variant="ghost" className="bg-cream" onClick={invite}>가족 초대 링크 만들기</Button>
        {link && <p className="mt-2 break-all rounded-2xl bg-cream p-3 text-xs">{link}</p>}
        {msg && <p className="mt-1 text-sm text-ink font-semibold">{msg}</p>}
        <p className="mt-1 text-xs text-muted">링크는 7일 동안 한 사람만 쓸 수 있어요.</p>
      </Card>

      <Card className="mb-3">
        <h2 className="mb-3 text-[17px] font-bold">카테고리</h2>
        <CategoryManager />
      </Card>

      <Card className="mb-3">
        <h2 className="mb-3 text-[17px] font-bold">카드</h2>
        <CardManager />
      </Card>

      <Card className="mb-3">
        <h2 className="mb-3 text-[17px] font-bold">비밀번호</h2>
        <PasswordSetting />
      </Card>

      <Card className="mb-3">
        <h2 className="mb-3 text-[17px] font-bold">고정지출</h2>
        <RecurringManager />
      </Card>

      <Card className="mb-3">
        <h2 className="mb-3 text-[17px] font-bold">알림 받는 폰</h2>
        <DeviceManager />
      </Card>

      <Card className="mb-3">
        <h2 className="mb-3 text-[17px] font-bold">카드 알림 시험</h2>
        <NotificationLab />
      </Card>

      <Button variant="ghost" onClick={() => signOut()}>로그아웃</Button>
    </Page>
  )
}
