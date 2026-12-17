/** 앱 시작·로그인 확인 중 전체 화면 (모양은 index.html 의 .moa-loading 스타일) */
export function AppLoading() {
  return (
    <div className="moa-loading" role="status" aria-label="불러오는 중">
      <img src="/icons/icon.svg" alt="" />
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
