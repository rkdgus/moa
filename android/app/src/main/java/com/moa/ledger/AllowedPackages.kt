package com.moa.ledger

/**
 * 알림을 가져올 앱 목록.
 * src/notifications/parse.ts 의 CARD_APP_PACKAGES + 카카오톡, 서버(0006_devices.sql)와 같아야 한다
 * (src/notifications/packages.consistency.test.ts 가 검사).
 */
object AllowedPackages {
    const val KAKAO = "com.kakao.talk"

    val ALL: Set<String> = setOf(
        "kr.co.samsungcard.mpocket",
        "com.lcacApp", "com.lotte.lottesmartpay",
        "com.kbcard.cxh.appcard", "com.kbcard.kbkookmincard",
        "nh.smart.card", "nh.smart.nhallonepay", "com.nh.cashcardapp",
        "com.shcard.smartpay", "com.shinhancard.smartshinhan",
        "com.hyundaicard.appcard",
        "com.wooricard.smartapp", "com.wooricard.wpay",
        "com.hanaskcard.paycla", "com.hanaskcard.rocomo.potal",
        "com.bccard.bcpaybooc", "kvp.jjy.MispAndroid320",
        "com.kakao.talk",
    )
}
