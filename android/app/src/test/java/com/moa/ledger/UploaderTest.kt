package com.moa.ledger

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

class UploaderTest {
    private val cfg = BridgeConfig(deviceKey = "k1", supabaseUrl = "https://x.supabase.co", anonKey = "anon")
    private val note = CapturedNotification("com.kakao.talk", "KB국민카드", "승인 \"스벅\"\n12,000원", 1000L)

    @Test fun postsToRpcWithHeadersAndEscapedJson() {
        var url = ""; var headers = emptyMap<String, String>(); var body = ""
        val up = Uploader { u, h, b -> url = u; headers = h; body = b; Uploader.Response(201, "") }
        assertEquals(Uploader.Result.SENT, up.send(cfg, note))
        assertEquals("https://x.supabase.co/rest/v1/rpc/ingest_notification_with_key", url)
        assertEquals("anon", headers["apikey"])
        assertEquals("Bearer anon", headers["Authorization"])
        assertEquals("application/json", headers["Content-Type"])
        assertEquals(
            "{\"p_key\":\"k1\",\"p_package\":\"com.kakao.talk\",\"p_title\":\"KB국민카드\"," +
                "\"p_body\":\"승인 \\\"스벅\\\"\\n12,000원\",\"p_posted_at\":\"1970-01-01T00:00:01Z\"}",
            body,
        )
    }

    @Test fun serverErrorsAndNetworkFailuresRetry() {
        assertEquals(Uploader.Result.RETRY, Uploader { _, _, _ -> Uploader.Response(503, "") }.send(cfg, note))
        assertEquals(Uploader.Result.RETRY, Uploader { _, _, _ -> Uploader.Response(429, "") }.send(cfg, note))
        assertEquals(Uploader.Result.RETRY, Uploader { _, _, _ -> throw IOException("offline") }.send(cfg, note))
    }

    @Test fun authAndMissingFunctionKeepTheQueue() {
        // 공개 키 교체(401/403)나 서버 함수 배포 전(404)에는 버리지 않고 나중에 다시 보낸다
        for (code in listOf(401, 403, 404)) assertEquals(Uploader.Result.RETRY, Uploader { _, _, _ -> Uploader.Response(code, "") }.send(cfg, note))
    }

    @Test fun revokedKeyIsReportedSeparately() {
        val r = Uploader { _, _, _ -> Uploader.Response(400, "{\"code\":\"P0001\",\"message\":\"invalid_device_key\"}") }.send(cfg, note)
        assertEquals(Uploader.Result.REVOKED, r)
    }

    @Test fun notAllowedPackageIsDropped() {
        val r = Uploader { _, _, _ -> Uploader.Response(400, "{\"message\":\"package_not_allowed\"}") }.send(cfg, note)
        assertEquals(Uploader.Result.DROP, r)
    }

    @Test fun controlCharactersAreEscaped() {
        var body = ""
        Uploader { _, _, b -> body = b; Uploader.Response(200, "") }.send(cfg, note.copy(body = "a\tb\u0001c\\d"))
        assertTrue(body, body.contains("\"p_body\":\"a\\tb\\u0001c\\\\d\""))
    }
}
