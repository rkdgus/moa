package com.moa.ledger

import java.time.Instant

data class BridgeConfig(val deviceKey: String, val supabaseUrl: String, val anonKey: String)

/** 알림 하나를 Supabase RPC로 보낸다. post는 HTTP 응답을 돌려주거나 네트워크 오류를 던진다. */
class Uploader(private val post: (url: String, headers: Map<String, String>, body: String) -> Response) {
    data class Response(val code: Int, val body: String)

    /** REVOKED: 이 폰의 열쇠가 끊겼다 (대기열은 남겨 두고 다시 연결을 기다린다) */
    enum class Result { SENT, RETRY, DROP, REVOKED }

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
        val res = try { post(url, headers, body) } catch (e: Exception) { return Result.RETRY }
        return when {
            res.code in 200..299 -> Result.SENT
            res.code == 400 && res.body.contains("invalid_device_key") -> Result.REVOKED
            res.code == 400 || res.code == 413 || res.code == 422 -> Result.DROP // 이 알림 자체가 거부됨
            else -> Result.RETRY // 401/403/404(키 교체·배포 전), 408/429/5xx: 나중에 다시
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
