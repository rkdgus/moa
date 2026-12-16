package com.moa.ledger

import java.io.File

/** 웹에서 만든 파일(통계 엑셀 등)을 앱 임시 폴더에 둔다. 공유할 때 FileProvider 로 넘긴다. */
object ExportFiles {
    /** 파일 이름에서 경로·예약 문자를 지우고 길이를 줄인다 */
    fun safeName(name: String): String {
        val cleaned = name.replace(Regex("[\\\\/:*?\"<>|\\u0000-\\u001F]"), "_").trim().trimStart('.')
        return cleaned.take(100).ifEmpty { "moa-file" }
    }

    /** cacheDir/exports 를 비우고 새 파일 하나를 쓴다 (예전 파일이 쌓이지 않게) */
    fun write(cacheDir: File, name: String, bytes: ByteArray): File {
        val dir = File(cacheDir, "exports").apply { mkdirs() }
        dir.listFiles()?.forEach { it.delete() }
        return File(dir, safeName(name)).apply { writeBytes(bytes) }
    }
}
