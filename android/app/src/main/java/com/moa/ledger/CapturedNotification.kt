package com.moa.ledger

/** 서버로 보낼 알림 하나 */
data class CapturedNotification(
    val packageName: String,
    val title: String,
    val body: String,
    val postedAtMillis: Long,
) {
    companion object {
        /** 허용된 앱의 본문 있는 알림만 만든다. 긴 본문(bigText)이 있으면 그걸 쓴다. */
        fun from(pkg: String, title: CharSequence?, text: CharSequence?, bigText: CharSequence?, postedAtMillis: Long): CapturedNotification? {
            if (pkg !in AllowedPackages.ALL) return null
            val body = (bigText?.toString()?.takeIf { it.isNotBlank() } ?: text?.toString() ?: "").trim()
            if (body.isEmpty()) return null
            return CapturedNotification(pkg, title?.toString()?.trim() ?: "", body, postedAtMillis)
        }
    }
}
