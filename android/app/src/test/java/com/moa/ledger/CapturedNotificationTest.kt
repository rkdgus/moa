package com.moa.ledger

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class CapturedNotificationTest {
    @Test fun kakaoIsAllowedAndBigTextWins() {
        val n = CapturedNotification.from("com.kakao.talk", "KB국민카드", "짧은", "긴 본문 12,000원", 1000L)!!
        assertEquals(CapturedNotification("com.kakao.talk", "KB국민카드", "긴 본문 12,000원", 1000L), n)
    }

    @Test fun otherAppsAreDropped() {
        assertNull(CapturedNotification.from("com.whatsapp", "친구", "안녕", null, 1000L))
    }

    @Test fun fallsBackToTextWhenNoBigText() {
        assertEquals("승인 3,000원", CapturedNotification.from("kr.co.samsungcard.mpocket", null, "승인 3,000원", null, 1L)!!.body)
    }

    @Test fun blankBodyIsDropped() {
        assertNull(CapturedNotification.from("com.kakao.talk", "KB국민카드", "  ", null, 1L))
    }
}
