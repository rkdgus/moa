package com.moa.ledger

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test
import java.nio.file.Files

class ExportFilesTest {
    @Test fun keepsKoreanNamesAndStripsPathCharacters() {
        assertEquals("moa-통계-2026-12.xlsx", ExportFiles.safeName("moa-통계-2026-12.xlsx"))
        assertEquals("_.._x_y.xlsx", ExportFiles.safeName("/../x:y.xlsx"))
        assertEquals("secret", ExportFiles.safeName("..secret"))
        assertEquals("moa-file", ExportFiles.safeName("   "))
    }

    @Test fun writeReplacesOlderExports() {
        val cache = Files.createTempDirectory("moa").toFile()
        val old = ExportFiles.write(cache, "old.xlsx", byteArrayOf(1))
        val now = ExportFiles.write(cache, "new.xlsx", byteArrayOf(2, 3))
        assertFalse(old.exists())
        assertArrayEquals(byteArrayOf(2, 3), now.readBytes())
        assertEquals(cache.resolve("exports"), now.parentFile)
    }
}
