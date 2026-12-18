import { useEffect, useRef, useState } from 'react'

/** 이만큼(손가락 이동의 절반) 당기면 놓을 때 새로고침한다 */
export const PULL_THRESHOLD = 70
const MAX_PULL = 110

interface Props {
  onRefresh: () => Promise<unknown>
  /** 금방 끝나도 돌아가는 모습이 보이도록 최소한 이만큼은 돌린다 */
  minSpinMs?: number
}

/** 화면 맨 위에서 아래로 당기면 새로고침 (열린 시트·고정된 버튼 위에서는 동작하지 않음) */
export default function PullToRefresh({ onRefresh, minSpinMs = 600 }: Props) {
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const startY = useRef<number | null>(null)
  const pullRef = useRef(0)
  const busy = useRef(false)
  const onRefreshRef = useRef(onRefresh)
  onRefreshRef.current = onRefresh

  useEffect(() => {
    const setDist = (d: number) => { pullRef.current = d; setPull(d) }

    const onStart = (e: TouchEvent) => {
      const target = e.target instanceof Element ? e.target : null
      if (busy.current || e.touches.length !== 1 || window.scrollY > 0 || target?.closest('.fixed, [role="dialog"]')) {
        startY.current = null
        return
      }
      startY.current = e.touches[0].clientY
    }
    const onMove = (e: TouchEvent) => {
      if (startY.current === null) return
      if (window.scrollY > 0) { startY.current = null; setDist(0); return }
      const dy = e.touches[0].clientY - startY.current
      setDist(dy > 0 ? Math.min(MAX_PULL, dy * 0.5) : 0)
    }
    const onEnd = async () => {
      if (startY.current === null) return
      startY.current = null
      if (pullRef.current < PULL_THRESHOLD) { setDist(0); return }
      busy.current = true
      setRefreshing(true)
      setDist(PULL_THRESHOLD)
      const minWait = new Promise((r) => setTimeout(r, minSpinMs))
      try {
        await Promise.all([onRefreshRef.current().catch(() => {}), minWait])
      } finally {
        busy.current = false
        setRefreshing(false)
        setDist(0)
      }
    }

    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: true })
    window.addEventListener('touchend', onEnd)
    window.addEventListener('touchcancel', onEnd)
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onEnd)
    }
  }, [minSpinMs])

  if (pull === 0 && !refreshing) return null
  const ready = pull >= PULL_THRESHOLD
  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top)] z-[25] flex justify-center"
      style={{ transform: `translateY(${pull - 44}px)`, transition: startY.current === null ? 'transform 200ms ease' : 'none' }}
      {...(refreshing ? { role: 'status', 'aria-label': '새로고침 중' } : { 'aria-hidden': true })}
    >
      <div className="grid size-11 place-items-center rounded-full bg-white shadow-md" style={{ opacity: refreshing ? 1 : Math.min(1, pull / PULL_THRESHOLD) }}>
        <span
          className={`block size-6 rounded-full border-[3px] border-[#EFE4D4] border-t-[#F6A945] ${refreshing ? 'animate-spin' : ''} ${ready || refreshing ? '' : 'opacity-70'}`}
          style={refreshing ? undefined : { transform: `rotate(${pull * 4}deg)` }}
        />
      </div>
    </div>
  )
}
