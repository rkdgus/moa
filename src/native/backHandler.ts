import { useEffect, useRef } from 'react'

/**
 * 안드로이드 뒤로가기: 앱(MainActivity)이 먼저 window.moaHandleBack() 을 부른다.
 * 열린 시트·창이 있으면 가장 최근 것을 닫고 true, 없으면 false (그러면 앱이 페이지 뒤로 가기).
 */
const stack: Array<{ current: () => void }> = []

export function handleBack(): boolean {
  const top = stack[stack.length - 1]
  if (!top) return false
  top.current()
  return true
}

/** 열려 있는 동안 뒤로가기로 닫히게 한다 */
export function useBackClose(onClose: () => void): void {
  const ref = useRef(onClose)
  ref.current = onClose
  useEffect(() => {
    const entry = ref
    stack.push(entry)
    return () => {
      const i = stack.lastIndexOf(entry)
      if (i >= 0) stack.splice(i, 1)
    }
  }, [])
}

export function installBackHandler(): void {
  ;(window as unknown as { moaHandleBack: () => boolean }).moaHandleBack = handleBack
}
