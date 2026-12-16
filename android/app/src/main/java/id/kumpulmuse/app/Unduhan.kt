package id.kumpulmuse.app

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import android.util.Base64
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * Logika murni unduhan dan pembaruan. Dipisah dari tampilan
 * supaya bisa diuji unit tanpa perangkat.
 */
object UnduhanLogika {

    fun bersihkanNamaBerkas(nama: String?): String {
        var s = (nama ?: "").split('/', '\\').lastOrNull() ?: ""
        s = s.replace(Regex("[\\u0000-\\u001f\\u007f:]"), "_")
        s = s.replace(Regex("\\s+"), " ").trim().trimStart('.').trim()
        if (s.length > 120) {
            val titik = s.lastIndexOf('.')
            val ekst = if (titik > 0) s.substring(titik).take(12) else ""
            s = s.take(120 - ekst.length) + ekst
        }
        return s.ifBlank { "unduhan" }
    }

    fun ekstensiDariMime(mime: String?): String {
        val m = (mime ?: "").substringBefore(';').trim().lowercase()
        return when (m) {
            "image/png" -> ".png"
            "image/jpeg" -> ".jpg"
            "image/gif" -> ".gif"
            "image/webp" -> ".webp"
            "image/svg+xml" -> ".svg"
            "video/mp4" -> ".mp4"
            "video/webm" -> ".webm"
            "audio/mpeg" -> ".mp3"
            "audio/wav" -> ".wav"
            "audio/ogg" -> ".ogg"
            "application/pdf" -> ".pdf"
            "text/plain" -> ".txt"
            "text/markdown" -> ".md"
            "text/csv" -> ".csv"
            "application/json" -> ".json"
            "application/zip" -> ".zip"
            "application/vnd.android.package-archive" -> ".apk"
            else -> ""
        }
    }

    fun namaDariUrl(url: String?): String {
        val s = try {
            val jalur = URL(url ?: "").path
            val segmen = jalur.split('/').filter { it.isNotBlank() }.lastOrNull() ?: ""
            java.net.URLDecoder.decode(segmen, "UTF-8")
        } catch (e: Exception) {
            ""
        }
        return bersihkanNamaBerkas(s)
    }

    /* Nama akhir berkas unduhan. Blob dan data URL tidak
       membawa nama, jadi mime memberi ekstensi. */
    fun namaBerkas(nama: String?, url: String?, mime: String?): String {
        val usulan = bersihkanNamaBerkas(nama)
        if (usulan != "unduhan") {
            if (Regex("\\.[A-Za-z0-9]{1,12}$").containsMatchIn(usulan)) return usulan
            val ekst = ekstensiDariMime(mime)
            return if (ekst.isNotEmpty()) usulan + ekst else usulan
        }
        val skema = (url ?: "").trim().lowercase()
        if (skema.startsWith("https:") || skema.startsWith("http:")) {
            val dariUrl = namaDariUrl(url)
            if (dariUrl != "unduhan") return dariUrl
        }
        return "unduhan" + ekstensiDariMime(mime)
    }

    fun jenisPratinjau(mime: String?, nama: String?): String {
        val m = (mime ?: "").substringBefore(';').trim().lowercase()
        val ekst = (nama ?: "").lowercase().substringAfterLast('.', "")
        return when {
            m.startsWith("image/") || ekst in listOf("png", "jpg", "jpeg", "gif", "webp", "svg") -> "gambar"
            m.startsWith("video/") || ekst in listOf("mp4", "webm", "mov") -> "video"
            m.startsWith("audio/") || ekst in listOf("mp3", "wav", "ogg", "m4a") -> "audio"
            m == "application/pdf" || ekst == "pdf" -> "pdf"
            m.startsWith("text/") || m == "application/json" ||
                ekst in listOf("txt", "md", "csv", "json", "log") -> "teks"
            else -> "berkas"
        }
    }

    fun formatUkuran(byte: Long): String {
        val n = maxOf(0L, byte)
        fun koma(nilai: Double, desimal: Int): String =
            String.format(java.util.Locale.US, "%.${desimal}f", nilai).replace('.', ',')
        return when {
            n < 1024 -> "$n B"
            n < 1024 * 1024 -> koma(n / 1024.0, 1) + " KB"
            n < 1024L * 1024 * 1024 -> koma(n / (1024.0 * 1024), 1) + " MB"
            else -> koma(n / (1024.0 * 1024 * 1024), 2) + " GB"
        }
    }

    fun persen(diterima: Long, total: Long): Int? =
        if (total > 0) minOf(100, ((diterima * 100) / total).toInt()) else null

    /* Banding versi bentuk 1.0.43, awalan v dibuang. */
    fun versiLebihBaru(terbaru: String, sekarang: String): Boolean {
        fun bagian(v: String): List<Int> =
            v.trim().removePrefix("v").split('.').map { it.filter { c -> c.isDigit() }.toIntOrNull() ?: 0 }
        val a = bagian(terbaru)
        val b = bagian(sekarang)
        for (i in 0 until maxOf(a.size, b.size)) {
            val x = a.getOrElse(i) { 0 }
            val y = b.getOrElse(i) { 0 }
            if (x != y) return x > y
        }
        return false
    }

    data class HasilRilis(
        val versi: String,
        val catatan: String,
        val namaApk: String,
        val urlApk: String,
        val adaBaru: Boolean
    )

    /* Baca jawaban GitHub Releases. Aset APK dipilih dari
       daftar aset, url unduh API dipakai supaya token repo
       privat bekerja. Tanpa aset APK hasil tetap terbaca,
       tombol unduh saja yang tidak muncul. */
    fun parseRilis(json: JSONObject, versiSekarang: String): HasilRilis {
        val versi = json.optString("tag_name").removePrefix("v")
        var namaApk = ""
        var urlApk = ""
        val aset = json.optJSONArray("assets")
        if (aset != null) {
            for (i in 0 until aset.length()) {
                val a = aset.optJSONObject(i) ?: continue
                val nama = a.optString("name")
                if (nama.lowercase().endsWith(".apk")) {
                    namaApk = nama
                    urlApk = a.optString("url").ifBlank { a.optString("browser_download_url") }
                    break
                }
            }
        }
        return HasilRilis(
            versi = versi,
            catatan = json.optString("body"),
            namaApk = namaApk,
            urlApk = urlApk,
            adaBaru = versi.isNotBlank() && versiLebihBaru(versi, versiSekarang)
        )
    }
}

/**
 * Pengelola unduhan dalam aplikasi. Berkas hasil unduhan
 * disimpan di folder unduhan aplikasi, dibuka dan dibagikan
 * lewat FileProvider, APK pembaruan dipasang lewat installer
 * sistem. Pengguna tidak perlu bolak balik browser.
 */
class PengelolaUnduhan(private val context: Context) {

    fun folderUnduhan(): File {
        val dasar = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
            ?: File(context.filesDir, "unduhan")
        val folder = File(dasar, "KumpulMuse")
        if (!folder.exists()) folder.mkdirs()
        return folder
    }

    private fun berkasTujuan(nama: String): File {
        val bersih = UnduhanLogika.bersihkanNamaBerkas(nama)
        var tujuan = File(folderUnduhan(), bersih)
        if (!tujuan.exists()) return tujuan
        val titik = bersih.lastIndexOf('.')
        val batang = if (titik > 0) bersih.substring(0, titik) else bersih
        val ekst = if (titik > 0) bersih.substring(titik) else ""
        var nomor = 2
        while (tujuan.exists()) {
            tujuan = File(folderUnduhan(), "$batang ($nomor)$ekst")
            nomor++
        }
        return tujuan
    }

    fun simpanBytes(nama: String, data: ByteArray): File {
        val tujuan = berkasTujuan(nama)
        FileOutputStream(tujuan).use { it.write(data) }
        return tujuan
    }

    /* Simpan lampiran blob yang datang dari desktop sebagai
       data URL base64. */
    fun simpanDataUrl(dataUrl: String, nama: String, mime: String): File {
        val cocok = Regex("^data:([^;,]*);base64,([\\s\\S]*)$").find(dataUrl)
            ?: throw IllegalArgumentException("Lampiran tidak terbaca sebagai data berkas.")
        val data = Base64.decode(cocok.groupValues[2], Base64.DEFAULT)
        return simpanBytes(
            UnduhanLogika.namaBerkas(nama, null, mime.ifBlank { cocok.groupValues[1] }),
            data
        )
    }

    /**
     * Unduh berkas https dengan progres. Token GitHub hanya
     * dikirim ke api.github.com, pengalihan ke penyimpanan
     * aset diikuti tanpa token. Jalan di utas latar, hasil
     * dilaporkan lewat callback.
     */
    fun unduhHttps(
        url: String,
        namaUsulan: String,
        token: String,
        onProgres: (diterima: Long, total: Long) -> Unit,
        onSelesai: (berkas: File?, galat: String?) -> Unit
    ) {
        Thread {
            var tujuan: File? = null
            try {
                var alamat = url
                var koneksi: HttpURLConnection? = null
                var pengalihan = 0
                while (true) {
                    val u = URL(alamat)
                    koneksi = (u.openConnection() as HttpURLConnection).apply {
                        connectTimeout = 30000
                        readTimeout = 60000
                        instanceFollowRedirects = false
                        setRequestProperty("Accept", "application/octet-stream")
                        setRequestProperty("User-Agent", "KumpulMuse Android")
                        if (token.isNotBlank() && u.host == "api.github.com") {
                            setRequestProperty("Authorization", "Bearer $token")
                        }
                    }
                    val kode = koneksi.responseCode
                    if (kode in 301..308 && kode != 304) {
                        val lokasi = koneksi.getHeaderField("Location")
                            ?: throw IllegalStateException("Server mengalihkan tanpa alamat tujuan.")
                        koneksi.disconnect()
                        alamat = URL(u, lokasi).toString()
                        if (++pengalihan > 6) throw IllegalStateException("Terlalu banyak pengalihan.")
                        continue
                    }
                    if (kode !in 200..299) {
                        throw IllegalStateException(
                            if (kode == 401 || kode == 403 || kode == 404) {
                                "Server menolak unduhan. Repo masih privat, token GitHub yang benar dibutuhkan."
                            } else {
                                "Unduhan gagal, server menjawab $kode."
                            }
                        )
                    }
                    break
                }
                val sambungan = koneksi ?: throw IllegalStateException("Koneksi tidak terbentuk.")
                val mime = sambungan.contentType ?: ""
                val nama = UnduhanLogika.namaBerkas(namaUsulan, alamat, mime)
                tujuan = berkasTujuan(nama)
                val total = sambungan.contentLengthLong
                var diterima = 0L
                sambungan.inputStream.use { masukan ->
                    FileOutputStream(tujuan).use { keluaran ->
                        val penyangga = ByteArray(64 * 1024)
                        while (true) {
                            val terbaca = masukan.read(penyangga)
                            if (terbaca < 0) break
                            keluaran.write(penyangga, 0, terbaca)
                            diterima += terbaca
                            onProgres(diterima, total)
                        }
                    }
                }
                onSelesai(tujuan, null)
            } catch (e: Throwable) {
                tujuan?.let { if (it.exists()) it.delete() }
                onSelesai(null, e.message ?: "Unduhan gagal.")
            }
        }.start()
    }

    fun uriUntuk(berkas: File): Uri =
        FileProvider.getUriForFile(context, context.packageName + ".fileprovider", berkas)

    private fun mimeUntuk(berkas: File, mime: String): String {
        if (mime.isNotBlank()) return mime.substringBefore(';').trim()
        return when (berkas.extension.lowercase()) {
            "apk" -> "application/vnd.android.package-archive"
            "pdf" -> "application/pdf"
            "png" -> "image/png"
            "jpg", "jpeg" -> "image/jpeg"
            "txt", "md", "log" -> "text/plain"
            "json" -> "application/json"
            "zip" -> "application/zip"
            "mp4" -> "video/mp4"
            "mp3" -> "audio/mpeg"
            else -> "*/*"
        }
    }

    fun bukaBerkas(berkas: File, mime: String = "") {
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uriUntuk(berkas), mimeUntuk(berkas, mime))
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    fun bagikanBerkas(berkas: File, mime: String = "") {
        val kirim = Intent(Intent.ACTION_SEND).apply {
            type = mimeUntuk(berkas, mime)
            putExtra(Intent.EXTRA_STREAM, uriUntuk(berkas))
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        val pemilih = Intent.createChooser(kirim, "Bagikan " + berkas.name)
        pemilih.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(pemilih)
    }

    /* Pasang APK lewat installer sistem. Bila izin pasang
       belum diberikan, pengguna diarahkan ke pengaturan izin
       aplikasi ini dan diminta menekan Pasang lagi. */
    fun pasangApk(berkas: File): String? {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !context.packageManager.canRequestPackageInstalls()
        ) {
            val intent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + context.packageName)
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            return "Izinkan KumpulMuse memasang aplikasi di pengaturan yang baru terbuka, " +
                "lalu kembali dan tekan Pasang lagi."
        }
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uriUntuk(berkas), "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return null
    }
}
