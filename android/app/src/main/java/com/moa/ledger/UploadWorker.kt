package com.moa.ledger

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant
import java.util.concurrent.TimeUnit

/** 대기열의 알림을 순서대로 보낸다. 네트워크 문제면 나중에 다시 시도한다. */
class UploadWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        val store = BridgeStore(applicationContext)
        val cfg = store.config() ?: return Result.success()
        val queue = BridgeStore.queue(applicationContext)
        val uploader = Uploader(::httpPost)
        // 보내는 동안 새로 들어온 알림도 함께 보내도록 빌 때까지 반복
        while (true) {
            val batch = queue.peekAll()
            if (batch.isEmpty()) return Result.success()
            for ((id, n) in batch) {
                when (uploader.send(cfg, n)) {
                    Uploader.Result.SENT -> { queue.remove(id); store.lastSentAt = Instant.now().toString() }
                    Uploader.Result.DROP -> { queue.remove(id); store.lastError = "서버가 알림 하나를 받지 않았어요" }
                    Uploader.Result.REVOKED -> { store.markRevoked(); return Result.success() }
                    Uploader.Result.RETRY -> return Result.retry()
                }
            }
        }
    }

    companion object {
        private const val NAME = "moa-upload"

        fun schedule(context: Context) {
            val req = OneTimeWorkRequestBuilder<UploadWorker>()
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork(NAME, ExistingWorkPolicy.KEEP, req)
        }

        private fun httpPost(url: String, headers: Map<String, String>, body: String): Uploader.Response {
            val c = URL(url).openConnection() as HttpURLConnection
            try {
                c.requestMethod = "POST"
                c.connectTimeout = 15_000
                c.readTimeout = 15_000
                c.doOutput = true
                headers.forEach { (k, v) -> c.setRequestProperty(k, v) }
                c.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
                val code = c.responseCode
                val text = (if (code >= 400) c.errorStream else c.inputStream)?.use { s -> s.readBytes().toString(Charsets.UTF_8).take(2000) } ?: ""
                return Uploader.Response(code, text)
            } finally {
                c.disconnect()
            }
        }
    }
}
