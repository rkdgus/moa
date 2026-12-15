package com.moa.ledger

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/** 카드사 앱·카톡 알림을 대기열에 넣고 전송을 예약한다 */
class MoaListenerService : NotificationListenerService() {
    override fun onNotificationPosted(sbn: StatusBarNotification) {
        val n = sbn.notification ?: return
        if (n.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
        if (BridgeStore(this).config() == null) return
        val extras = n.extras
        val captured = CapturedNotification.from(
            sbn.packageName,
            extras.getCharSequence(Notification.EXTRA_TITLE),
            extras.getCharSequence(Notification.EXTRA_TEXT),
            extras.getCharSequence(Notification.EXTRA_BIG_TEXT),
            sbn.postTime,
        ) ?: return
        BridgeStore.queue(this).add(captured)
        UploadWorker.schedule(this)
    }
}
