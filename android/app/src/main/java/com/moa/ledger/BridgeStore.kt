package com.moa.ledger

import android.content.Context

/** 연결 정보·전송 기록 (앱 전용 저장소) */
class BridgeStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("moa_bridge", Context.MODE_PRIVATE)

    fun config(): BridgeConfig? {
        val key = prefs.getString("deviceKey", null) ?: return null
        return BridgeConfig(key, prefs.getString("supabaseUrl", "")!!, prefs.getString("anonKey", "")!!)
    }

    fun save(cfg: BridgeConfig) {
        prefs.edit().putString("deviceKey", cfg.deviceKey).putString("supabaseUrl", cfg.supabaseUrl)
            .putString("anonKey", cfg.anonKey).remove("lastError").putBoolean("revoked", false).apply()
    }

    fun clear() { prefs.edit().clear().apply() }

    /** 서버에서 끊긴 열쇠: 열쇠만 지우고 대기열은 남긴다 (다시 연결하면 이어서 보낸다) */
    fun markRevoked() {
        prefs.edit().remove("deviceKey").putBoolean("revoked", true).putString("lastError", "이 폰 연결이 끊겼어요").apply()
    }

    val revoked: Boolean get() = prefs.getBoolean("revoked", false)

    var lastSentAt: String?
        get() = prefs.getString("lastSentAt", null)
        set(v) { prefs.edit().putString("lastSentAt", v).apply() }

    var lastError: String?
        get() = prefs.getString("lastError", null)
        set(v) { prefs.edit().putString("lastError", v).apply() }

    companion object {
        @Volatile private var q: NotificationQueue? = null

        /** 프로세스 전체에서 하나 (리스너와 전송 작업이 같은 잠금을 쓰도록) */
        fun queue(context: Context): NotificationQueue = q ?: synchronized(this) {
            q ?: NotificationQueue(java.io.File(context.applicationContext.filesDir, "moa-queue")).also { q = it }
        }
    }
}
