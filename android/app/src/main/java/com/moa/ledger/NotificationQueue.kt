package com.moa.ledger

import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import java.util.UUID
import java.util.concurrent.atomic.AtomicLong

/**
 * 보내기 전 알림 대기열. 알림 하나가 파일 하나이고, 파일 이름 순서가 받은 순서다.
 * 앱이 꺼졌다 켜져도 남는다. 너무 많이 쌓이면 가장 오래된 것부터 버린다.
 */
class NotificationQueue(private val dir: File, private val maxItems: Int = 500) {
    init { dir.mkdirs() }

    @Synchronized
    fun add(n: CapturedNotification) {
        // 시각 + 프로세스 전체 순번이 순서를 정하고, UUID가 인스턴스 사이 충돌을 막는다
        val id = "%019d-%012d-%s".format(System.currentTimeMillis(), SEQ.incrementAndGet(), UUID.randomUUID())
        val tmp = File(dir, "$id.tmp")
        DataOutputStream(tmp.outputStream().buffered()).use { out ->
            out.writeUTF(n.packageName); out.writeUTF(n.title); out.writeUTF(n.body); out.writeLong(n.postedAtMillis)
        }
        tmp.renameTo(File(dir, "$id.n"))
        val files = files()
        if (files.size > maxItems) files.take(files.size - maxItems).forEach { it.delete() }
    }

    @Synchronized
    fun peekAll(): List<Pair<String, CapturedNotification>> = files().mapNotNull { f ->
        runCatching {
            DataInputStream(f.inputStream().buffered()).use { i ->
                f.nameWithoutExtension to CapturedNotification(i.readUTF(), i.readUTF(), i.readUTF(), i.readLong())
            }
        }.getOrElse { f.delete(); null }
    }

    @Synchronized
    fun remove(id: String) { File(dir, "$id.n").delete() }

    @Synchronized
    fun size(): Int = files().size

    private fun files(): List<File> = (dir.listFiles { f -> f.name.endsWith(".n") } ?: emptyArray()).sortedBy { it.name }

    private companion object {
        val SEQ = AtomicLong(0)
    }
}
