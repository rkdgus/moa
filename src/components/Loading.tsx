/** 시작 화면에서 차례로 바뀌는 카테고리 아이콘 (index.html 의 정적 화면과 같아야 한다: Loading.test.tsx 가 검사) */
export const LOADING_ICONS = ['🍚', '🛒', '⛽', '☕', '🛍️', '🚌', '🎬', '💊']

/** 앱 시작·로그인 확인 중 전체 화면 (모양과 움직임은 index.html 의 .moa-loading 스타일) */
export function AppLoading() {
  return (
    <div className="moa-loading" role="status" aria-label="불러오는 중">
      <div className="moa-cycle" aria-hidden>
        {LOADING_ICONS.map((icon) => <span key={icon}>{icon}</span>)}
      </div>
      <div className="moa-bar"><i /></div>
    </div>
  )
}

/** 화면 안에서 목록을 불러오는 동안 보이는 얇은 막대 */
export function LoadingBar() {
  return (
    <div role="status" aria-label="불러오는 중" className="flex justify-center py-6">
      <div className="moa-bar"><i /></div>
    </div>
  )
}
