package com.moa.ledger

import java.time.Instant

data class BridgeConfig(val deviceKey: String, val supabaseUrl: String, val anonKey: String)

/** 알림 하나를 Supabase RPC로 보낸다. post는 HTTP 상태 코드를 돌려주거나 네트워크 오류를 던진다. */
class Uploader(private val post: (url: String, headers: Map<String, String>, body: String) -> Int) {
    enum class Result { SENT, RETRY, DROP }

    fun send(cfg: BridgeConfig, n: CapturedNotification): Result {
        val url = cfg.supabaseUrl.trimEnd('/') + "/rest/v1/rpc/ingest_notification_with_key"
        val headers = mapOf(
            "apikey" to cfg.anonKey,
            "Authorization" to "Bearer ${cfg.anonKey}",
            "Content-Type" to "application/json",
        )
        val body = "{" + listOf(
            "p_key" to cfg.deviceKey,
            "p_package" to n.packageName,
            "p_title" to n.title,
            "p_body" to n.body,
            "p_posted_at" to Instant.ofEpochMilli(n.postedAtMillis).toString(),
        ).joinToString(",") { (k, v) -> "\"$k\":\"${escape(v)}\"" } + "}"
        val code = try { post(url, headers, body) } catch (e: Exception) { return Result.RETRY }
        return when {
            code in 200..299 -> Result.SENT
            code == 408 || code == 429 || code >= 500 -> Result.RETRY
            else -> Result.DROP // 열쇠가 끊겼거나 허용되지 않은 요청: 다시 보내도 안 된다
        }
    }

    companion object {
        fun escape(s: String): String = buildString {
            for (c in s) when {
                c == '"' -> append("\\\"")
                c == '\\' -> append("\\\\")
                c == '\n' -> append("\\n")
                c == '\r' -> append("\\r")
                c == '\t' -> append("\\t")
                c < ' ' -> append("\\u%04x".format(c.code))
                else -> append(c)
            }
        }
    }
}
