package com.moa.ledger

/** 서버로 보낼 알림 하나 */
data class CapturedNotification(
    val packageName: String,
    val title: String,
    val body: String,
    val postedAtMillis: Long,
) {
    companion object {
        const val MAX_BODY = 4000
        const val MAX_TITLE = 200

        // 카톡은 카드사·은행 알림톡만: 보낸 사람(제목)이 카드사이고 본문에 승인/취소/"…이용"이 있거나,
        // 은행이고 본문에 입출금 표시가 있어야 한다. 웹 파서(parse.ts·bank.ts)보다 넓게만 잡으면 된다.
        private val KAKAO_CARD_TITLE = Regex("카드|KB\\s*국민|NH\\s*pay", RegexOption.IGNORE_CASE)
        private val PAYMENT_WORD = Regex("승인|취소|[가-힣]+이용(?![가-힣])")
        private val KAKAO_BANK_TITLE = Regex("은행|뱅크|뱅킹|원큐|토스|IBK", RegexOption.IGNORE_CASE)
        private val MONEY_MOVE_WORD = Regex("입금|출금|보냈|받았|이체|지급")

        /** 허용된 앱의 본문 있는 알림만 만든다. 긴 본문(bigText)이 있으면 그걸 쓴다. */
        fun from(pkg: String, title: CharSequence?, text: CharSequence?, bigText: CharSequence?, postedAtMillis: Long): CapturedNotification? {
            if (pkg !in AllowedPackages.ALL) return null
            val body = (bigText?.toString()?.takeIf { it.isNotBlank() } ?: text?.toString() ?: "").trim()
            if (body.isEmpty()) return null
            val t = title?.toString()?.trim() ?: ""
            if (pkg == AllowedPackages.KAKAO) {
                val card = KAKAO_CARD_TITLE.containsMatchIn(t) && PAYMENT_WORD.containsMatchIn(body)
                val bank = KAKAO_BANK_TITLE.containsMatchIn(t) && MONEY_MOVE_WORD.containsMatchIn(body)
                if (!card && !bank) return null
            }
            return CapturedNotification(pkg, t.take(MAX_TITLE), body.take(MAX_BODY), postedAtMillis)
        }

        /** 알림이 다시 게시돼도 같은 시각이 되도록, 메시지 자체 시각(when)을 우선한다 */
        fun pickTime(whenMillis: Long, postTime: Long): Long = if (whenMillis > 0) whenMillis else postTime
    }
}
