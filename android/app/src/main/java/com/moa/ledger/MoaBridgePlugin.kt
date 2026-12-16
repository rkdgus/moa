package com.moa.ledger

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import android.util.Base64
import androidx.core.content.FileProvider
import androidx.core.app.NotificationManagerCompat
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/** 웹(src/native/moaBridge.ts)에서 부르는 폰 기능 */
@CapacitorPlugin(name = "MoaBridge")
class MoaBridgePlugin : Plugin() {
    @PluginMethod
    fun getStatus(call: PluginCall) {
        val ctx = context
        val store = BridgeStore(ctx)
        val power = ctx.getSystemService(PowerManager::class.java)
        // 앱을 열 때마다 남은 대기열 전송을 깨운다
        if (store.config() != null && BridgeStore.queue(ctx).size() > 0) UploadWorker.schedule(ctx)
        call.resolve(JSObject().apply {
            put("listenerEnabled", NotificationManagerCompat.getEnabledListenerPackages(ctx).contains(ctx.packageName))
            put("batteryOptimizationIgnored", power?.isIgnoringBatteryOptimizations(ctx.packageName) ?: true)
            put("connected", store.config() != null)
            put("queued", BridgeStore.queue(ctx).size())
            put("lastSentAt", store.lastSentAt)
            put("revoked", store.revoked)
            put("lastError", store.lastError)
        })
    }

    @PluginMethod
    fun openListenerSettings(call: PluginCall) {
        activity.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
        call.resolve()
    }

    @SuppressLint("BatteryLife")
    @PluginMethod
    fun requestIgnoreBatteryOptimization(call: PluginCall) {
        val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${context.packageName}"))
        runCatching { activity.startActivity(intent) }
            .recoverCatching { activity.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) }
        call.resolve()
    }

    @PluginMethod
    fun connect(call: PluginCall) {
        val key = call.getString("deviceKey")
        val url = call.getString("supabaseUrl")
        val anon = call.getString("anonKey")
        if (key.isNullOrEmpty() || url.isNullOrEmpty() || anon.isNullOrEmpty()) {
            call.reject("deviceKey, supabaseUrl, anonKey 가 필요해요")
            return
        }
        BridgeStore(context).save(BridgeConfig(key, url, anon))
        UploadWorker.schedule(context)
        call.resolve()
    }

    @PluginMethod
    fun disconnect(call: PluginCall) {
        BridgeStore(context).clear()
        call.resolve()
    }

    /** 웹에서 만든 파일을 임시 폴더에 쓰고 공유 창을 연다 (카톡·드라이브·내 파일에 저장 등) */
    @PluginMethod
    fun shareFile(call: PluginCall) {
        val name = call.getString("name")
        val data = call.getString("base64")
        val mime = call.getString("mimeType") ?: "application/octet-stream"
        if (name.isNullOrEmpty() || data.isNullOrEmpty()) {
            call.reject("name, base64 가 필요해요")
            return
        }
        try {
            val file = ExportFiles.write(context.cacheDir, name, Base64.decode(data, Base64.DEFAULT))
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
            val send = Intent(Intent.ACTION_SEND).apply {
                type = mime
                putExtra(Intent.EXTRA_STREAM, uri)
                putExtra(Intent.EXTRA_TITLE, file.name)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            activity.startActivity(Intent.createChooser(send, "통계 파일 저장·보내기").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
            call.resolve()
        } catch (e: Exception) {
            call.reject("파일을 공유하지 못했어요: ${e.message}")
        }
    }
}
