package com.moa.ledger

/** 안드로이드 뒤로가기 판단: 웹이 시트를 닫았으면 끝, 아니면 페이지 뒤로, 더 갈 곳이 없으면 앱을 뒤로 보낸다 */
object BackNav {
    enum class Action { HANDLED_BY_WEB, GO_BACK, LEAVE_APP }

    /** webResult: evaluateJavascript 결과 (JSON 문자열, 닫았으면 "true") */
    @JvmStatic
    fun decide(webResult: String?, canGoBack: Boolean): Action = when {
        webResult == "true" -> Action.HANDLED_BY_WEB
        canGoBack -> Action.GO_BACK
        else -> Action.LEAVE_APP
    }

    /** 웹에 먼저 물어보는 스크립트 (옛 웹이라 함수가 없으면 false) */
    const val ASK_WEB = "(function(){try{return !!(window.moaHandleBack&&window.moaHandleBack())}catch(e){return false}})()"
}
