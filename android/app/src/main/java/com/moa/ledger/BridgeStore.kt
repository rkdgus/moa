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
            .putString("anonKey", cfg.anonKey).remove("lastError").apply()
    }

    fun clear() { prefs.edit().clear().apply() }

    var lastSentAt: String?
        get() = prefs.getString("lastSentAt", null)
        set(v) { prefs.edit().putString("lastSentAt", v).apply() }

    var lastError: String?
        get() = prefs.getString("lastError", null)
        set(v) { prefs.edit().putString("lastError", v).apply() }

    companion object {
        fun queue(context: Context) = NotificationQueue(java.io.File(context.applicationContext.filesDir, "moa-queue"))
    }
}
