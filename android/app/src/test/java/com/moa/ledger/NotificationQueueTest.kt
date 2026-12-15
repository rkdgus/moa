package com.moa.ledger

import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class NotificationQueueTest {
    @get:Rule val tmp = TemporaryFolder()

    private fun n(i: Int) = CapturedNotification("com.kakao.talk", "KB국민카드", "본문 $i\n줄바꿈 \"따옴표\"", i.toLong())

    @Test fun keepsOrderAndContent() {
        val q = NotificationQueue(tmp.root)
        q.add(n(1)); q.add(n(2))
        assertEquals(listOf(n(1), n(2)), q.peekAll().map { it.second })
    }

    @Test fun removeDeletesOne() {
        val q = NotificationQueue(tmp.root)
        q.add(n(1)); q.add(n(2))
        q.remove(q.peekAll().first().first)
        assertEquals(1, q.size())
        assertEquals(n(2), q.peekAll().single().second)
    }

    @Test fun dropsOldestBeyondLimit() {
        val q = NotificationQueue(tmp.root, maxItems = 3)
        (1..4).forEach { q.add(n(it)) }
        assertEquals(listOf(n(2), n(3), n(4)), q.peekAll().map { it.second })
    }

    @Test fun survivesNewInstance() {
        NotificationQueue(tmp.root).add(n(7))
        assertEquals(listOf(n(7)), NotificationQueue(tmp.root).peekAll().map { it.second })
    }

    @Test fun twoInstancesInTheSameMillisecondKeepBoth() {
        val a = NotificationQueue(tmp.root); val b = NotificationQueue(tmp.root)
        a.add(n(1)); b.add(n(2))
        assertEquals(2, NotificationQueue(tmp.root).size())
    }
}
