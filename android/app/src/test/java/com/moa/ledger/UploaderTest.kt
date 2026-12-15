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
        val up = Uploader { u, h, b -> url = u; headers = h; body = b; 201 }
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
        assertEquals(Uploader.Result.RETRY, Uploader { _, _, _ -> 503 }.send(cfg, note))
        assertEquals(Uploader.Result.RETRY, Uploader { _, _, _ -> 429 }.send(cfg, note))
        assertEquals(Uploader.Result.RETRY, Uploader { _, _, _ -> throw IOException("offline") }.send(cfg, note))
    }

    @Test fun rejectedRequestsAreDropped() {
        assertEquals(Uploader.Result.DROP, Uploader { _, _, _ -> 401 }.send(cfg, note))
        assertEquals(Uploader.Result.DROP, Uploader { _, _, _ -> 400 }.send(cfg, note))
    }

    @Test fun controlCharactersAreEscaped() {
        var body = ""
        Uploader { _, _, b -> body = b; 200 }.send(cfg, note.copy(body = "a\tb\u0001c\\d"))
        assertTrue(body, body.contains("\"p_body\":\"a\\tb\\u0001c\\\\d\""))
    }
}
