package id.kumpulmuse.app

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class UnduhanTest {

    @Test
    fun namaBerkasBlobDanData() {
        assertEquals(
            "laporan.pdf",
            UnduhanLogika.namaBerkas("laporan.pdf", "blob:https://contoh/abc", "application/pdf")
        )
        assertEquals(
            "unduhan.png",
            UnduhanLogika.namaBerkas("", "blob:https://contoh/abc", "image/png")
        )
        assertEquals(
            "catatan.txt",
            UnduhanLogika.namaBerkas("catatan", "data:text/plain;base64,aGk=", "text/plain")
        )
        assertEquals(
            "KumpulMuse-1.0.43-android-debug.apk",
            UnduhanLogika.namaBerkas(
                "",
                "https://github.com/x/KumpulMuse-1.0.43-android-debug.apk",
                "application/vnd.android.package-archive"
            )
        )
        assertEquals("rahasia.txt", UnduhanLogika.bersihkanNamaBerkas("../../rahasia.txt"))
    }

    @Test
    fun jenisPratinjauDanUkuran() {
        assertEquals("gambar", UnduhanLogika.jenisPratinjau("image/png", "a.png"))
        assertEquals("pdf", UnduhanLogika.jenisPratinjau("application/pdf", "a.pdf"))
        assertEquals("teks", UnduhanLogika.jenisPratinjau("", "catatan.md"))
        assertEquals("berkas", UnduhanLogika.jenisPratinjau("application/zip", "a.zip"))
        assertEquals("512 B", UnduhanLogika.formatUkuran(512))
        assertEquals("1,5 MB", UnduhanLogika.formatUkuran(1572864))
        assertEquals(50, UnduhanLogika.persen(50, 100))
        assertNull(UnduhanLogika.persen(50, 0))
    }

    @Test
    fun bandingVersi() {
        assertTrue(UnduhanLogika.versiLebihBaru("v1.0.43", "1.0.42"))
        assertTrue(UnduhanLogika.versiLebihBaru("1.1.0", "1.0.99"))
        assertFalse(UnduhanLogika.versiLebihBaru("1.0.42", "1.0.42"))
        assertFalse(UnduhanLogika.versiLebihBaru("1.0.41", "1.0.42"))
    }

    @Test
    fun parseRilisMemilihAsetApk() {
        val json = JSONObject(
            """
            {
              "tag_name": "v1.0.43",
              "body": "Catatan rilis",
              "assets": [
                {"name": "KumpulMuse-1.0.43-windows-x64-setup.exe", "url": "https://api.github.com/a/1"},
                {"name": "KumpulMuse-1.0.43-android-debug.apk", "url": "https://api.github.com/a/2",
                 "browser_download_url": "https://github.com/x/app.apk"}
              ]
            }
            """.trimIndent()
        )
        val hasil = UnduhanLogika.parseRilis(json, "1.0.42")
        assertEquals("1.0.43", hasil.versi)
        assertEquals("KumpulMuse-1.0.43-android-debug.apk", hasil.namaApk)
        assertEquals("https://api.github.com/a/2", hasil.urlApk)
        assertTrue(hasil.adaBaru)
        assertFalse(UnduhanLogika.parseRilis(json, "1.0.43").adaBaru)
    }
}
