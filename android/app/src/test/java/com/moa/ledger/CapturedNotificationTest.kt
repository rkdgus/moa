package com.moa.ledger

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class CapturedNotificationTest {
    @Test fun kakaoIsAllowedAndBigTextWins() {
        val n = CapturedNotification.from("com.kakao.talk", "KB국민카드", "짧은", "KB국민카드 승인 12,000원", 1000L)!!
        assertEquals(CapturedNotification("com.kakao.talk", "KB국민카드", "KB국민카드 승인 12,000원", 1000L), n)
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

    @Test fun kakaoChatsNeverLeaveThePhone() {
        assertNull(CapturedNotification.from("com.kakao.talk", "엄마", "저녁 뭐 먹어? 카드 승인 났어", null, 1L))
        assertNull(CapturedNotification.from("com.kakao.talk", "삼성카드", "이번 달 혜택 안내", null, 1L))
        assertEquals("NH pay", CapturedNotification.from("com.kakao.talk", "NH pay", "승인 5,000원", null, 1L)!!.title)
        assertEquals("KB국민", CapturedNotification.from("com.kakao.talk", "KB국민", "취소 5,000원", null, 1L)!!.title)
    }

    @Test fun samsungAlimtalkWithIyongPasses() {
        assertEquals("삼성카드", CapturedNotification.from("com.kakao.talk", "삼성카드", "삼성카드 유*영님 전자상거래이용\n12/18 18:25 쿠팡 13,900원", null, 1L)!!.title)
    }

    @Test fun bankAlimtalkPassesButOnlyForMoneyMovement() {
        assertEquals("KB국민은행", CapturedNotification.from("com.kakao.talk", "KB국민은행", "[KB]12/21 09:00 홍길동 입금 100,000", null, 1L)!!.title)
        assertEquals("카카오뱅크", CapturedNotification.from("com.kakao.talk", "카카오뱅크", "김철수님에게 12,000원 출금", null, 1L)!!.title)
        assertNull(CapturedNotification.from("com.kakao.talk", "신한은행", "이번 달 금리 우대 혜택 안내", null, 1L))
        assertNull(CapturedNotification.from("com.kakao.talk", "친구", "입금했어 확인해", null, 1L))
    }

    @Test fun bankAppsAreNotFilteredByText() {
        assertEquals("입금 50,000", CapturedNotification.from("com.kbstar.kbbank", "KB스타뱅킹", "입금 50,000", null, 1L)!!.body)
    }

    @Test fun cardAppsAreNotFilteredByText() {
        assertEquals("이용 안내 3,000원", CapturedNotification.from("kr.co.samsungcard.mpocket", "알림", "이용 안내 3,000원", null, 1L)!!.body)
    }

    @Test fun hugeTextIsTruncated() {
        val n = CapturedNotification.from("kr.co.samsungcard.mpocket", "t".repeat(500), "가".repeat(30_000), null, 1L)!!
        assertEquals(4000, n.body.length)
        assertEquals(200, n.title.length)
    }

    @Test fun messageTimeIsPreferredOverRepostTime() {
        assertEquals(1000L, CapturedNotification.pickTime(whenMillis = 1000L, postTime = 99_000L))
        assertEquals(99_000L, CapturedNotification.pickTime(whenMillis = 0L, postTime = 99_000L))
    }
}
