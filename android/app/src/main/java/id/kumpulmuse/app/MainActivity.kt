package id.kumpulmuse.app

import android.Manifest
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.app.AppCompatDelegate
import androidx.camera.core.CameraSelector
import androidx.camera.core.ExperimentalGetImage
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

/**
 * KumpulMuse Android. Aplikasi dibuka langsung ke Monitor dan
 * semua tab bisa dipakai dengan data lokal di HP. Menghubungkan
 * ke desktop lewat QR pairing adalah opsi di Pengaturan. Sesudah
 * pairing, data desktop menggantikan data lokal lewat snapshot
 * sinkron di jaringan lokal, dan aksi dari HP diteruskan ke
 * desktop.
 */
class MainActivity : AppCompatActivity(), SinkronKlien.Pendengar {

    private lateinit var penyimpanan: PenyimpananAman
    private lateinit var klien: SinkronKlien
    private lateinit var akar: FrameLayout
    private lateinit var konten: LinearLayout
    private lateinit var tabBar: LinearLayout
    private lateinit var wadahTab: FrameLayout
    private lateinit var statusTeks: TextView

    private var snapshot: JSONObject? = null
    private var dataLokal: JSONObject? = null
    private var desktopTerhubung = false
    private var tabAktif = "monitor"
    private var chatMemberId: Int? = null
    private var grupTerbuka = false
    private var grupId: Int? = null
    private var sudahPasang = false
    private var memindai = false
    private var drafGrup = ""
    private var drafPribadi = ""
    private var composerGrup: EditText? = null
    private var composerPribadi: EditText? = null
    private val pelaksanaKamera = Executors.newSingleThreadExecutor()
    private val fontIkon: Typeface by lazy {
        Typeface.createFromAsset(assets, "uicons-regular-rounded-subset.ttf")
    }

    private val gelap: Boolean
        get() = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
            Configuration.UI_MODE_NIGHT_YES
    private val warnaLatar get() = if (gelap) Color.parseColor("#1D1712") else Color.parseColor("#F7F1E5")
    private val warnaPermukaan get() = if (gelap) Color.parseColor("#2A211A") else Color.WHITE
    private val warnaTeks get() = if (gelap) Color.parseColor("#F3E9DA") else Color.parseColor("#2B2118")
    private val warnaRedup get() = if (gelap) Color.parseColor("#B8A68F") else Color.parseColor("#7A6A58")
    private val warnaTeal get() = Color.parseColor("#0E7C86")
    private val warnaTealAktif get() = if (gelap) Color.parseColor("#63C7CF") else Color.parseColor("#0B6B73")
    private val warnaOranye get() = Color.parseColor("#E4572E")
    private val warnaAmber get() = Color.parseColor("#B7791F")
    private val warnaHijau get() = Color.parseColor("#2E7D32")
    private val lebarBesar: Boolean
        get() = resources.configuration.screenWidthDp >= 600

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        penyimpanan = PenyimpananAman(this)
        terapkanTema(penyimpanan.temaMode)
        klien = SinkronKlien(this)
        dataLokal = muatDataLokal()
        snapshot = dataLokal
        bangunKerangka()
        statusTeks.text = "Mode lokal di HP ini. Desktop opsional, ada di Pengaturan." 
        val sesiTersimpan = penyimpanan.ambilSesi()
        if (sesiTersimpan != null) {
            sudahPasang = true
            try {
                klien.sambungUlang(JSONObject(sesiTersimpan))
            } catch (e: Throwable) {
                // Sesi lama yang rusak tidak boleh menjatuhkan
                // startup. Pengguna pairing ulang lewat QR.
                sudahPasang = false
                penyimpanan.hapusSesi()
                statusTeks.text = "Mode lokal di HP ini. Desktop opsional, ada di Pengaturan." 
            }
        }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                when {
                    memindai -> tutupPindai()
                    grupTerbuka -> {
                        grupTerbuka = false
                        tampilkan()
                    }
                    chatMemberId != null -> {
                        chatMemberId = null
                        tampilkan()
                    }
                    else -> {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                    }
                }
            }
        })
        tampilkan()
    }

    override fun onDestroy() {
        pelaksanaKamera.shutdown()
        super.onDestroy()
    }

    /* Data lokal dimuat dari penyimpanan HP. Pertama kali dibuka
       atau data lama rusak, data awal dibuat lalu disimpan. */
    private fun muatDataLokal(): JSONObject {
        val tersimpan = penyimpanan.ambilDataLokal()
        if (tersimpan != null) {
            try {
                val data = JSONObject(tersimpan)
                if (data.optJSONArray("members") != null) return data
            } catch (e: Throwable) {
                // Data lokal rusak diganti data awal di bawah.
            }
        }
        val awal = DataLokal.buatAwal()
        penyimpanan.simpanDataLokal(awal.toString())
        return awal
    }

    private fun simpanDataLokal() {
        dataLokal?.let { penyimpanan.simpanDataLokal(it.toString()) }
    }

    private val modeLokal: Boolean
        get() = !desktopTerhubung

    private fun terapkanTema(mode: String) {
        AppCompatDelegate.setDefaultNightMode(
            when (mode) {
                "terang" -> AppCompatDelegate.MODE_NIGHT_NO
                "gelap" -> AppCompatDelegate.MODE_NIGHT_YES
                else -> AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM
            }
        )
    }

    private fun dp(nilai: Int): Int = (nilai * resources.displayMetrics.density).toInt()

    private fun bangunKerangka() {
        akar = FrameLayout(this)
        akar.setBackgroundColor(warnaLatar)
        val kolom = LinearLayout(this)
        kolom.orientation = LinearLayout.VERTICAL
        val kepala = LinearLayout(this)
        kepala.orientation = LinearLayout.VERTICAL
        kepala.setPadding(dp(20), dp(18), dp(20), dp(8))
        val judul = TextView(this)
        judul.text = "KumpulMuse"
        judul.textSize = 24f
        judul.setTypeface(null, Typeface.BOLD)
        judul.setTextColor(warnaTeks)
        kepala.addView(judul)
        statusTeks = TextView(this)
        statusTeks.text = "Mode lokal di HP ini. Desktop opsional, ada di Pengaturan."
        statusTeks.textSize = 13f
        statusTeks.setTextColor(warnaRedup)
        kepala.addView(statusTeks)
        kolom.addView(kepala)
        val gulir = ScrollView(this)
        konten = LinearLayout(this)
        konten.orientation = LinearLayout.VERTICAL
        konten.setPadding(dp(20), dp(8), dp(20), dp(20))
        gulir.addView(konten)
        kolom.addView(gulir, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f
        ))
        // Bar bawah melayang dengan jarak tepi yang sama kiri kanan.
        // Padding bawah mengikuti gesture bar supaya tidak tertutup.
        wadahTab = FrameLayout(this)
        wadahTab.setPadding(dp(8), dp(4), dp(8), dp(10))
        ViewCompat.setOnApplyWindowInsetsListener(wadahTab) { v, insets ->
            val bawah = insets.getInsets(WindowInsetsCompat.Type.systemBars()).bottom
            v.setPadding(dp(8), dp(4), dp(8), bawah + dp(10))
            insets
        }
        tabBar = LinearLayout(this)
        tabBar.orientation = LinearLayout.HORIZONTAL
        tabBar.gravity = Gravity.CENTER_VERTICAL
        val latarBar = GradientDrawable()
        latarBar.setColor(warnaPermukaan)
        latarBar.cornerRadius = dp(24).toFloat()
        latarBar.setStroke(dp(1), if (gelap) Color.parseColor("#3A2E24") else Color.parseColor("#E7DCC8"))
        tabBar.background = latarBar
        tabBar.elevation = dp(8).toFloat()
        tabBar.clipToOutline = true
        tabBar.setPadding(dp(4), dp(6), dp(4), dp(6))
        wadahTab.addView(tabBar, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(68)
        ))
        kolom.addView(wadahTab)
        akar.addView(kolom)
        setContentView(akar)
    }

    private fun tangkapDraf() {
        composerGrup?.let { drafGrup = it.text.toString() }
        composerPribadi?.let { drafPribadi = it.text.toString() }
        composerGrup = null
        composerPribadi = null
    }

    private fun tampilkan() {
        if (memindai) return
        try {
            tampilkanIsi()
        } catch (e: Throwable) {
            // Pengaman startup: error tampilan awal ditampilkan
            // sebagai teks supaya aplikasi tidak mental dan
            // penyebabnya terbaca di layar.
            try {
                konten.removeAllViews()
                val k = kartu()
                k.addView(teks("Aplikasi gagal menampilkan layar.", 16f, true))
                k.addView(teks(
                    e.javaClass.simpleName + ": " + (e.message ?: "tanpa pesan"),
                    13f, false, warnaRedup
                ))
                k.addView(teks(
                    "Tangkap layar pesan ini lalu kirim ke pengembang.",
                    13f, false, warnaRedup
                ))
                konten.addView(k)
            } catch (abaikan: Throwable) {
                // Kerangka dasar pun gagal, tidak ada layar cadangan.
            }
        }
    }

    private fun tampilkanIsi() {
        tangkapDraf()
        konten.removeAllViews()
        bangunTabBar()
        when {
            grupTerbuka -> layarGrup()
            chatMemberId != null -> layarChat()
            else -> when (tabAktif) {
                "anggota" -> layarAnggota()
                "sesi" -> layarSesi()
                "skill" -> layarSkill()
                "analitik" -> layarAnalitik()
                "pengaturan" -> layarPengaturan()
                else -> layarMonitor()
            }
        }
    }

    private fun bangunTabBar() {
        tabBar.removeAllViews()
        wadahTab.visibility = View.VISIBLE
        // Ikon Flaticon Uicons Regular Rounded yang sama dengan desktop.
        val tab = listOf(
            Triple("anggota", "\uFEA6", "Anggota"),
            Triple("monitor", "\uF523", "Monitor"),
            Triple("sesi", "\uF325", "Sesi"),
            Triple("skill", "\uF1F0", "Skill"),
            Triple("analitik", "\uF3A2", "Analitik"),
            Triple("pengaturan", "\uFBD2", "Pengaturan")
        )
        tab.forEach { (id, ikon, label) ->
            val aktif = tabAktif == id
            // Setiap tab kolomnya sama lebar persis. Pil di dalamnya
            // mengisi kolom dengan inset 2dp kiri kanan yang sama untuk
            // semua tab, jadi pil aktif dan pil sentuh tidak pernah
            // lebih lebar atau lebih tinggi dari tab lain.
            val tombol = FrameLayout(this)
            tombol.setPadding(dp(2), 0, dp(2), 0)
            tombol.contentDescription = label
            tombol.isClickable = true
            tombol.isFocusable = true
            val pil = LinearLayout(this)
            pil.orientation = LinearLayout.VERTICAL
            pil.gravity = Gravity.CENTER
            pil.setPadding(dp(1), dp(4), dp(1), dp(4))
            // Pil aktif dan pil sentuh memakai bentuk yang sama persis,
            // hanya beda kepekatan warna. Tab tidak aktif tetap punya
            // pil transparan supaya ukurannya tidak bergeser.
            fun bentukPil(alpha: Int): GradientDrawable {
                val latar = GradientDrawable()
                latar.setColor(
                    Color.argb(alpha, Color.red(warnaTeal), Color.green(warnaTeal), Color.blue(warnaTeal))
                )
                latar.cornerRadius = dp(16).toFloat()
                return latar
            }
            val keadaan = StateListDrawable()
            keadaan.addState(intArrayOf(android.R.attr.state_pressed), bentukPil(if (aktif) 64 else 40))
            keadaan.addState(intArrayOf(), bentukPil(if (aktif) 44 else 0))
            pil.background = keadaan
            val ikonTeks = TextView(this)
            ikonTeks.text = ikon
            ikonTeks.typeface = fontIkon
            ikonTeks.textSize = 22f
            ikonTeks.includeFontPadding = false
            ikonTeks.gravity = Gravity.CENTER
            ikonTeks.setTextColor(if (aktif) warnaTealAktif else warnaRedup)
            val labelTeks = TextView(this)
            labelTeks.text = label
            labelTeks.textSize = 11f
            labelTeks.includeFontPadding = false
            labelTeks.maxLines = 1
            labelTeks.letterSpacing = -0.02f
            labelTeks.setTextScaleX(0.92f)
            labelTeks.gravity = Gravity.CENTER
            labelTeks.setTextColor(if (aktif) warnaTealAktif else warnaRedup)
            labelTeks.setTypeface(null, if (aktif) Typeface.BOLD else Typeface.NORMAL)
            val ikonParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(24)
            )
            pil.addView(ikonTeks, ikonParams)
            val labelParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            )
            labelParams.topMargin = dp(2)
            pil.addView(labelTeks, labelParams)
            tombol.addView(pil, FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
            ))
            tombol.setOnClickListener {
                tabAktif = id
                grupTerbuka = false
                chatMemberId = null
                tampilkan()
            }
            // Sentuhan diteruskan ke pil supaya pil sentuh muncul,
            // klik tetap ditangani tombol.
            tombol.setOnTouchListener { _, event ->
                pil.isPressed = event.action == android.view.MotionEvent.ACTION_DOWN ||
                    event.action == android.view.MotionEvent.ACTION_MOVE
                false
            }
            tabBar.addView(tombol, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f))
        }
    }

    /* ---------- Pembantu tampilan ---------- */

    private fun teks(isi: String, ukuran: Float, tebal: Boolean = false, warna: Int = warnaTeks): TextView {
        val t = TextView(this)
        t.text = isi
        t.textSize = ukuran
        t.setTextColor(warna)
        if (tebal) t.setTypeface(null, Typeface.BOLD)
        return t
    }

    private fun kartu(): LinearLayout {
        val k = LinearLayout(this)
        k.orientation = LinearLayout.VERTICAL
        k.setPadding(dp(16), dp(14), dp(16), dp(14))
        val latar = GradientDrawable()
        latar.setColor(warnaPermukaan)
        latar.cornerRadius = dp(16).toFloat()
        k.background = latar
        val params = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        params.bottomMargin = dp(12)
        k.layoutParams = params
        return k
    }

    private fun tombol(isi: String, utama: Boolean = false, aksi: () -> Unit): Button {
        val b = Button(this)
        b.text = isi
        b.isAllCaps = false
        b.textSize = 14f
        if (utama) {
            val latar = GradientDrawable()
            latar.setColor(warnaTeal)
            latar.cornerRadius = dp(999).toFloat()
            b.background = latar
            b.setTextColor(Color.WHITE)
        } else {
            b.background = null
            b.setTextColor(warnaTeal)
        }
        b.setOnClickListener { aksi() }
        return b
    }

    private fun barisTombol(vararg tombol: Button): LinearLayout {
        val baris = LinearLayout(this)
        baris.orientation = LinearLayout.HORIZONTAL
        tombol.forEach { baris.addView(it) }
        return baris
    }

    private fun judulBagian(isi: String) {
        val t = teks(isi, 17f, true)
        val params = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        params.topMargin = dp(14)
        params.bottomMargin = dp(8)
        t.layoutParams = params
        konten.addView(t)
    }

    private fun daftarJson(array: JSONArray?): List<JSONObject> {
        if (array == null) return emptyList()
        return (0 until array.length()).mapNotNull { array.optJSONObject(it) }
    }

    private fun anggota(id: Int): JSONObject? =
        daftarJson(snapshot?.optJSONArray("members")).firstOrNull { it.optInt("id") == id }

    /* Nama tampil dengan peran tepat di bawahnya. */
    private fun namaDanPeran(nama: String, peran: String): LinearLayout {
        val kolom = LinearLayout(this)
        kolom.orientation = LinearLayout.VERTICAL
        kolom.addView(teks(nama, 15f, true))
        kolom.addView(teks(peran, 12f, false, warnaRedup))
        return kolom
    }


    /* Baris agent: avatar robot dari snapshot desktop di kiri,
       nama tampil dengan peran tepat di bawahnya. Snapshot lama
       tanpa bidang avatar jatuh ke wajah bawaan berdasarkan id. */
    private fun avatarDari(m: JSONObject?): AvatarRobotView {
        val a = m?.optJSONObject("avatar")
        val wajahBawaan = listOf(
            "kotak-antena", "lingkaran-visor", "kubah-senyum", "segienam-zigzag",
            "kapsul-cincin", "kapsul-visor", "berlian-bintang", "segitiga-senyum",
            "kotak-visor", "lingkaran-antena", "kubah-visor", "segienam-senyum",
            "berlian-zigzag", "segitiga-bintang", "persegi-telinga", "kapsul-bintang"
        )
        val wajah = a?.optString("wajah")?.ifBlank { null }
            ?: wajahBawaan[(m?.optInt("id") ?: 0).mod(wajahBawaan.size)]
        val warna = a?.optString("warna")?.ifBlank { null }
            ?: m?.optString("color")?.ifBlank { null } ?: "#0E7C86"
        val v = AvatarRobotView(this, wajah, warna)
        v.layoutParams = LinearLayout.LayoutParams(dp(40), dp(40))
        v.contentDescription = "Avatar " + (m?.optString("name") ?: "agent")
        return v
    }

    private fun barisAgent(m: JSONObject?, nama: String, peran: String): LinearLayout {
        val baris = LinearLayout(this)
        baris.orientation = LinearLayout.HORIZONTAL
        baris.gravity = Gravity.CENTER_VERTICAL
        baris.addView(avatarDari(m))
        val kolom = namaDanPeran(nama, peran)
        val params = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        params.leftMargin = dp(10)
        kolom.layoutParams = params
        baris.addView(kolom)
        return baris
    }

    private fun formatWaktu(ts: Long): String {
        if (ts <= 0) return ""
        return SimpleDateFormat("d MMM HH.mm", Locale("id", "ID")).format(Date(ts))
    }

    /* ---------- Data snapshot ---------- */

    private fun anggotaDaftar(): List<JSONObject> =
        daftarJson(snapshot?.optJSONArray("members"))

    private fun proyekDaftar(): List<JSONObject> =
        daftarJson(snapshot?.optJSONArray("projects"))

    private fun laporanDaftar(): List<JSONObject> =
        daftarJson(snapshot?.optJSONArray("reports"))

    /* Snapshot lama tidak membawa sessions dan skills. Keduanya
       dibaca sebagai daftar kosong supaya aplikasi tetap jalan. */
    private fun sesiDaftar(): List<JSONObject> =
        daftarJson(snapshot?.optJSONArray("sessions"))
            .sortedWith(compareBy({ it.optString("tanggal") }, { it.optString("jam") }))

    private fun skillDaftar(): List<JSONObject> =
        daftarJson(snapshot?.optJSONArray("skills"))

    private fun menungguSnapshot(): Boolean {
        if (snapshot != null) return false
        // Hanya terjadi sesudah pairing sebelum snapshot pertama
        // tiba. Mode lokal selalu punya data di HP.
        konten.addView(teks(
            "Menunggu data dari desktop. Pastikan KumpulMuse desktop terbuka " +
                "dan HP satu jaringan lokal dengan desktop.",
            14f, false, warnaRedup
        ))
        return true
    }

    /* Catatan mode lokal di layar chat: pesan tersimpan di HP,
       agent menjawab sesudah desktop terhubung. */
    private fun catatanModeLokal() {
        if (!modeLokal) return
        val k = kartu()
        k.addView(teks("Mode lokal", 14f, true, warnaTeal))
        k.addView(teks(
            "Pesanmu tersimpan di HP ini. Agent menjawab sesudah desktop " +
                "terhubung. Menghubungkan desktop ada di Pengaturan, sifatnya opsional.",
            13f, false, warnaRedup
        ))
        konten.addView(k)
    }

    /* Kartu menumpuk di lebar kecil dan berdampingan di lebar
       besar. kolomKecil dipakai layar sempit, misalnya kartu
       angka dua kolom di HP dan tiga kolom di tablet. */
    private fun gridKartu(kartuDaftar: List<LinearLayout>, kolomKecil: Int = 1, kolomBesar: Int = 2) {
        val kolom = if (lebarBesar) kolomBesar else kolomKecil
        kartuDaftar.chunked(kolom).forEach { sebaris ->
            if (sebaris.size == 1 && kolom == 1) {
                konten.addView(sebaris[0])
                return@forEach
            }
            val baris = LinearLayout(this)
            baris.orientation = LinearLayout.HORIZONTAL
            baris.gravity = Gravity.TOP
            sebaris.forEachIndexed { indeks, k ->
                val params = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                params.bottomMargin = dp(12)
                if (indeks < kolom - 1) params.rightMargin = dp(12)
                k.layoutParams = params
                baris.addView(k)
            }
            repeat(kolom - sebaris.size) {
                baris.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))
            }
            konten.addView(baris)
        }
    }

    private fun pilStatus(label: String, warna: Int): TextView {
        val pil = teks(label, 11f, true, warna)
        pil.setPadding(dp(10), dp(4), dp(10), dp(4))
        val latar = GradientDrawable()
        latar.setColor(Color.argb(36, Color.red(warna), Color.green(warna), Color.blue(warna)))
        latar.cornerRadius = dp(999).toFloat()
        pil.background = latar
        val params = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        params.topMargin = dp(6)
        params.bottomMargin = dp(6)
        pil.layoutParams = params
        return pil
    }

    private fun labelStatusSesi(status: String): String = when (status) {
        "terjadwal" -> "Terjadwal"
        "berjalan" -> "Berjalan"
        "selesai" -> "Selesai"
        "" -> "Tanpa status"
        else -> status.replaceFirstChar { it.uppercase() }
    }

    private fun warnaStatusSesi(status: String): Int = when (status) {
        "berjalan" -> warnaTeal
        "selesai" -> warnaHijau
        else -> warnaAmber
    }

    private fun formatTanggalSesi(tanggal: String, jam: String): String {
        val jamTampil = jam.replace(":", ".")
        val terbaca = try {
            SimpleDateFormat("yyyy-MM-dd", Locale("id", "ID")).parse(tanggal)
        } catch (e: Exception) {
            null
        }
        val tanggalTampil = if (terbaca != null) {
            SimpleDateFormat("EEEE, d MMM yyyy", Locale("id", "ID")).format(terbaca)
        } else {
            tanggal
        }
        return listOf(tanggalTampil, jamTampil).filter { it.isNotBlank() }.joinToString(" · ")
    }

    private fun formatTanggalPendek(tanggal: String): String {
        val terbaca = try {
            SimpleDateFormat("yyyy-MM-dd", Locale("id", "ID")).parse(tanggal)
        } catch (e: Exception) {
            null
        }
        return if (terbaca != null) {
            SimpleDateFormat("d MMM yyyy", Locale("id", "ID")).format(terbaca)
        } else {
            tanggal
        }
    }

    private fun kartuAngka(label: String, nilai: String, keterangan: String = "", warna: Int = warnaTeal): LinearLayout {
        val k = kartu()
        k.addView(teks(label, 12f, true, warnaRedup))
        k.addView(teks(nilai, if (nilai.length > 6) 18f else 24f, true, warna))
        if (keterangan.isNotBlank()) k.addView(teks(keterangan, 12f, false, warnaRedup))
        return k
    }

    private fun kartuSesi(s: JSONObject): LinearLayout {
        val k = kartu()
        k.addView(teks(s.optString("judul").ifBlank { "Sesi tanpa judul" }, 16f, true))
        k.addView(teks(
            formatTanggalSesi(s.optString("tanggal"), s.optString("jam")),
            13f, true, warnaTeal
        ))
        val penanggung = anggota(s.optInt("memberId"))
        if (penanggung != null) {
            k.addView(barisAgent(penanggung, penanggung.optString("name"), penanggung.optString("role")))
        } else {
            k.addView(namaDanPeran("Belum ditunjuk", "Penanggung jawab"))
        }
        k.addView(pilStatus(labelStatusSesi(s.optString("status")), warnaStatusSesi(s.optString("status"))))
        val catatan = s.optString("catatan")
        k.addView(teks(
            catatan.ifBlank { "Tidak ada catatan." },
            14f, false, warnaRedup
        ))
        return k
    }

    /* Batang sederhana dari hitungan sungguhan. Nilai terbesar
       menjadi lebar penuh, sisanya sebanding. */
    private fun kartuBatang(judul: String, data: List<Pair<String, Int>>, warna: Int = warnaTeal): LinearLayout {
        val k = kartu()
        k.addView(teks(judul, 16f, true))
        val terbesar = data.maxOfOrNull { it.second } ?: 0
        if (terbesar == 0) {
            k.addView(teks("Belum ada data.", 14f, false, warnaRedup))
            return k
        }
        data.forEach { (label, jumlah) ->
            val barisLabel = LinearLayout(this)
            barisLabel.orientation = LinearLayout.HORIZONTAL
            val paramsLabel = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            )
            paramsLabel.topMargin = dp(10)
            barisLabel.layoutParams = paramsLabel
            barisLabel.addView(
                teks(label, 13f),
                LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            )
            barisLabel.addView(teks(jumlah.toString(), 13f, true))
            k.addView(barisLabel)
            val jalur = LinearLayout(this)
            jalur.orientation = LinearLayout.HORIZONTAL
            val latarJalur = GradientDrawable()
            latarJalur.setColor(Color.argb(36, Color.red(warnaRedup), Color.green(warnaRedup), Color.blue(warnaRedup)))
            latarJalur.cornerRadius = dp(999).toFloat()
            jalur.background = latarJalur
            val paramsJalur = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(10)
            )
            paramsJalur.topMargin = dp(4)
            jalur.layoutParams = paramsJalur
            val isi = View(this)
            val latarIsi = GradientDrawable()
            latarIsi.setColor(warna)
            latarIsi.cornerRadius = dp(999).toFloat()
            isi.background = latarIsi
            val fraksi = jumlah.toFloat() / terbesar.toFloat()
            jalur.addView(isi, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, fraksi))
            jalur.addView(View(this), LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f - fraksi))
            k.addView(jalur)
        }
        return k
    }

    /* ---------- Koneksi desktop opsional ---------- */

    /* Bagian Pengaturan untuk menghubungkan desktop. Ini opsi,
       aplikasi tetap bisa dipakai penuh tanpa pairing. Layar
       pemindai hanya muncul dari tombol di sini. */
    private fun bagianKoneksiDesktop() {
        judulBagian("Koneksi desktop opsional")
        val k = kartu()
        k.addView(pilStatus(
            if (desktopTerhubung) "Terhubung" else "Belum terhubung",
            if (desktopTerhubung) warnaHijau else warnaAmber
        ))
        k.addView(teks(statusTeks.text.toString(), 13f, false, warnaRedup))
        if (desktopTerhubung) {
            k.addView(teks(
                "Data yang tampil sekarang dari desktop. Putuskan koneksi " +
                    "untuk kembali ke data lokal terakhir di HP ini.",
                13f, false, warnaRedup
            ))
            k.addView(tombol("Putuskan koneksi", true) { putuskanDesktop() })
        } else {
            k.addView(teks(
                "Tanpa desktop, aplikasi memakai data lokal di HP ini. " +
                    "Hubungkan desktop bila ingin data dan balasan agent dari sana. " +
                    "Buka KumpulMuse di desktop, masuk Pengaturan bagian Perangkat " +
                    "terhubung, lalu tampilkan QR pairing dan pindai dari sini. " +
                    "HP dan desktop perlu satu jaringan lokal yang sama, misalnya Wi-Fi yang sama.",
                13f, false, warnaRedup
            ))
            k.addView(tombol("Pindai QR pairing", true) { mulaiPindai() })
            if (sudahPasang) {
                k.addView(tombol("Sambungkan ulang") {
                    val sesi = penyimpanan.ambilSesi()
                    if (sesi != null) klien.sambungUlang(JSONObject(sesi))
                })
            }
        }
        konten.addView(k)
        if (!desktopTerhubung) {
            val manual = kartu()
            manual.addView(teks("Tidak bisa memindai", 15f, true))
            manual.addView(teks(
                "Tempel isi QR pairing di kolom ini. Isi QR ada di desktop saat kode ditampilkan.",
                13f, false, warnaRedup
            ))
            val kolom = EditText(this)
            kolom.hint = "Tempel isi QR di sini"
            kolom.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
            manual.addView(kolom)
            manual.addView(tombol("Hubungkan", true) {
                val isi = kolom.text.toString().trim()
                if (isi.isNotEmpty()) klien.pasangDariQr(isi)
            })
            konten.addView(manual)
        }
    }

    /* Putus koneksi kembali ke data lokal terakhir. Pairing
       dihapus dari HP, pairing berikutnya memindai QR lagi. */
    private fun putuskanDesktop() {
        klien.putuskan()
        penyimpanan.hapusSesi()
        sudahPasang = false
        desktopTerhubung = false
        snapshot = dataLokal
        tabAktif = "monitor"
        grupTerbuka = false
        chatMemberId = null
        statusTeks.text = "Mode lokal di HP ini. Desktop opsional, ada di Pengaturan."
        tampilkan()
    }

    private fun mulaiPindai() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
            != PackageManager.PERMISSION_GRANTED
        ) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.CAMERA), 41)
            return
        }
        bukaKameraPindai()
    }

    override fun onRequestPermissionsResult(
        requestCode: Int, permissions: Array<out String>, grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 41 && grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) {
            bukaKameraPindai()
        } else if (requestCode == 41) {
            statusTeks.text = "Izin kamera ditolak. Pakai tempel isi QR di Pengaturan."
        }
    }

    @OptIn(ExperimentalGetImage::class)
    private fun bukaKameraPindai() {
        memindai = true
        val wadah = FrameLayout(this)
        wadah.setBackgroundColor(Color.BLACK)
        val pratinjau = PreviewView(this)
        wadah.addView(pratinjau, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
        ))
        val keterangan = teks("Arahkan kamera ke QR pairing di desktop.", 15f, true, Color.WHITE)
        keterangan.gravity = Gravity.CENTER
        val paramsKeterangan = FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        paramsKeterangan.gravity = Gravity.TOP
        paramsKeterangan.topMargin = dp(48)
        wadah.addView(keterangan, paramsKeterangan)
        val batal = tombol("Batal", true) { tutupPindai() }
        val paramsBatal = FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        paramsBatal.gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
        paramsBatal.bottomMargin = dp(40)
        wadah.addView(batal, paramsBatal)
        akar.addView(wadah, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
        ))
        wadah.tag = "pindai"

        val penyediaFuture = ProcessCameraProvider.getInstance(this)
        penyediaFuture.addListener({
            val penyedia = penyediaFuture.get()
            val preview = Preview.Builder().build()
            preview.setSurfaceProvider(pratinjau.surfaceProvider)
            val pemindai = BarcodeScanning.getClient()
            val analisis = ImageAnalysis.Builder()
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                .build()
            analisis.setAnalyzer(pelaksanaKamera) { proksi: ImageProxy ->
                val gambar = proksi.image
                if (gambar == null) {
                    proksi.close()
                    return@setAnalyzer
                }
                val masukan = InputImage.fromMediaImage(gambar, proksi.imageInfo.rotationDegrees)
                pemindai.process(masukan)
                    .addOnSuccessListener { kodeDaftar: List<Barcode> ->
                        val isi = kodeDaftar.firstOrNull()?.rawValue
                        if (!isi.isNullOrBlank() && memindai) {
                            runOnUiThread {
                                tutupPindai()
                                klien.pasangDariQr(isi)
                            }
                        }
                    }
                    .addOnCompleteListener { proksi.close() }
            }
            try {
                penyedia.unbindAll()
                penyedia.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, preview, analisis)
            } catch (e: Exception) {
                runOnUiThread {
                    tutupPindai()
                    statusTeks.text = "Kamera tidak bisa dibuka. Pakai tempel isi QR di Pengaturan."
                }
            }
        }, ContextCompat.getMainExecutor(this))
    }

    private fun tutupPindai() {
        memindai = false
        for (i in akar.childCount - 1 downTo 0) {
            if (akar.getChildAt(i).tag == "pindai") akar.removeViewAt(i)
        }
        try {
            ProcessCameraProvider.getInstance(this).get().unbindAll()
        } catch (e: Exception) {
            // kamera sudah lepas
        }
        tampilkan()
    }

    /* ---------- Anggota ---------- */

    private fun layarAnggota() {
        judulBagian("Anggota")
        if (menungguSnapshot()) return
        val grup = kartu()
        grup.addView(teks("Chat grup", 16f, true))
        val grupDaftar = daftarJson(snapshot?.optJSONArray("groups"))
        grup.addView(teks(
            if (grupDaftar.isEmpty()) if (modeLokal) "Belum ada grup lokal." else "Belum ada grup di desktop."
            else grupDaftar.joinToString(", ") { it.optString("name") },
            13f, false, warnaRedup
        ))
        grup.addView(tombol("Buka chat grup", true) {
            grupTerbuka = true
            tampilkan()
        })
        konten.addView(grup)
        judulBagian("Agent")
        val anggotaDaftar = anggotaDaftar()
        if (anggotaDaftar.isEmpty()) {
            konten.addView(teks(if (modeLokal) "Belum ada agent lokal." else "Belum ada agent di desktop.", 14f, false, warnaRedup))
            return
        }
        gridKartu(anggotaDaftar.map { m ->
            val k = kartu()
            k.addView(barisAgent(m, m.optString("name"), m.optString("role")))
            k.addView(teks("Ketuk untuk chat pribadi", 12f, true, warnaTeal))
            k.isClickable = true
            k.isFocusable = true
            k.contentDescription = "Chat pribadi " + m.optString("name")
            k.setOnClickListener {
                chatMemberId = m.optInt("id")
                tampilkan()
            }
            k
        })
    }

    /* ---------- Monitor ---------- */

    private fun layarMonitor() {
        judulBagian("Monitor")
        if (menungguSnapshot()) return
        val proyek = proyekDaftar()
        val laporan = laporanDaftar()
        val sesi = sesiDaftar()
        val aktif = proyek.filter { it.optString("status") != "selesai" }
        val hambatan = proyek.filter { it.optString("status") == "terhambat" }
        val menunggu = proyek.filter { it.optString("status") == "menunggu" }
        val sesiTerdekat = sesi.firstOrNull { it.optString("status") != "selesai" }

        gridKartu(
            listOf(
                kartuAngka("Proyek aktif", aktif.size.toString()),
                kartuAngka(
                    "Hambatan", hambatan.size.toString(), "",
                    if (hambatan.isEmpty()) warnaTeal else warnaOranye
                ),
                kartuAngka("Menunggu persetujuan", menunggu.size.toString()),
                kartuAngka("Laporan", laporan.size.toString()),
                kartuAngka("Agent", anggotaDaftar().size.toString()),
                kartuAngka(
                    "Sesi terdekat",
                    if (sesiTerdekat == null) "Tidak ada"
                    else formatTanggalPendek(sesiTerdekat.optString("tanggal")),
                    if (sesiTerdekat == null) ""
                    else sesiTerdekat.optString("jam").replace(":", ".") +
                        " · " + sesiTerdekat.optString("judul")
                )
            ),
            kolomKecil = 2, kolomBesar = 3
        )
        konten.addView(tombol("Buka chat grup", true) {
            grupTerbuka = true
            tampilkan()
        })

        judulBagian("Kegiatan terdekat")
        val kegiatan = sesi.filter { it.optString("status") != "selesai" }.take(5)
        if (kegiatan.isEmpty()) {
            konten.addView(teks(
                if (modeLokal) "Belum ada sesi yang belum selesai di HP ini." else "Belum ada sesi yang belum selesai. Sesi dari desktop akan tampil di sini.",
                14f, false, warnaRedup
            ))
        } else {
            gridKartu(kegiatan.map { kartuSesi(it) })
        }

        judulBagian("Proyek butuh perhatian")
        val perhatian = hambatan + menunggu
        if (perhatian.isEmpty()) {
            konten.addView(teks(
                "Tidak ada hambatan dan tidak ada yang menunggu keputusan Bos.",
                14f, false, warnaRedup
            ))
        } else {
            gridKartu(perhatian.map {
                kartuProyek(it, it.optString("status") == "menunggu")
            })
        }

        judulBagian("Proyek aktif")
        if (aktif.isEmpty()) {
            konten.addView(teks("Belum ada proyek aktif.", 14f, false, warnaRedup))
        } else {
            gridKartu(aktif.map { kartuProyek(it, false) })
        }

        judulBagian("Laporan terbaru")
        if (laporan.isEmpty()) {
            konten.addView(teks("Belum ada laporan.", 14f, false, warnaRedup))
        } else {
            gridKartu(laporan.sortedByDescending { it.optLong("ts") }.take(5).map { r ->
                val k = kartu()
                val pelapor = anggota(r.optInt("memberId"))
                k.addView(barisAgent(
                    pelapor ?: snapshot?.optJSONObject("owner"),
                    r.optString("nama", "Bos"),
                    r.optString("peran", "Pemilik") + " · " + formatWaktu(r.optLong("ts"))
                ))
                k.addView(teks(r.optString("isi"), 14f, false, warnaRedup))
                k
            })
        }
    }

    /* ---------- Sesi ---------- */

    private fun layarSesi() {
        judulBagian("Sesi")
        if (menungguSnapshot()) return
        val sesi = sesiDaftar()
        if (sesi.isEmpty()) {
            val k = kartu()
            k.addView(teks("Belum ada sesi", 16f, true))
            k.addView(teks(
                if (modeLokal) "Sesi lokal akan tampil di sini urut tanggal dan jam." else "Sesi yang dijadwalkan di desktop akan tampil di sini urut tanggal dan jam.",
                14f, false, warnaRedup
            ))
            konten.addView(k)
            return
        }
        gridKartu(sesi.map { kartuSesi(it) })
    }

    /* ---------- Skill ---------- */

    private fun layarSkill() {
        judulBagian("Skill")
        if (menungguSnapshot()) return
        val skill = skillDaftar()
        if (skill.isEmpty()) {
            val k = kartu()
            k.addView(teks("Belum ada skill", 16f, true))
            k.addView(teks(
                if (modeLokal) "Skill lokal akan tampil di sini beserta status dan pemakainya." else "Skill yang terdaftar di desktop akan tampil di sini beserta status dan pemakainya.",
                14f, false, warnaRedup
            ))
            konten.addView(k)
            return
        }
        gridKartu(skill.map { s ->
            val k = kartu()
            k.addView(teks(s.optString("name").ifBlank { "Skill tanpa nama" }, 16f, true))
            k.addView(teks(
                s.optString("description").ifBlank { "Tidak ada deskripsi." },
                14f, false, warnaRedup
            ))
            val aktif = s.optBoolean("enabled")
            k.addView(pilStatus(
                if (aktif) "Aktif" else "Nonaktif",
                if (aktif) warnaHijau else warnaRedup
            ))
            val sumber = s.optString("source")
            if (sumber.isNotBlank()) {
                k.addView(teks("Sumber: $sumber", 12f, false, warnaRedup))
            }
            val pemakaiId = s.optJSONArray("memberIds")
            val pemakai = mutableListOf<String>()
            if (pemakaiId != null) {
                for (i in 0 until pemakaiId.length()) {
                    val id = pemakaiId.optInt(i, -1)
                    anggota(id)?.let { pemakai.add(it.optString("name")) }
                }
            }
            k.addView(teks(
                if (pemakai.isEmpty()) "Pemakai: belum ada agent terdaftar"
                else "Pemakai: " + pemakai.joinToString(", "),
                13f, false, warnaRedup
            ))
            k
        })
    }

    /* ---------- Analitik ---------- */

    private fun layarAnalitik() {
        judulBagian("Analitik")
        if (menungguSnapshot()) return
        val proyek = proyekDaftar()
        val laporan = laporanDaftar()
        val sesi = sesiDaftar()
        val skill = skillDaftar()
        val anggotaDaftar = anggotaDaftar()

        gridKartu(
            listOf(
                kartuAngka("Total proyek", proyek.size.toString()),
                kartuAngka("Total sesi", sesi.size.toString()),
                kartuAngka(
                    "Skill aktif",
                    skill.count { it.optBoolean("enabled") }.toString(),
                    "dari " + skill.size + " skill"
                ),
                kartuAngka("Total laporan", laporan.size.toString())
            ),
            kolomKecil = 2, kolomBesar = 4
        )

        val proyekPerStatus = listOf(
            "Berjalan" to proyek.count {
                it.optString("status") !in listOf("terhambat", "menunggu", "selesai")
            },
            "Terhambat" to proyek.count { it.optString("status") == "terhambat" },
            "Menunggu persetujuan" to proyek.count { it.optString("status") == "menunggu" },
            "Selesai" to proyek.count { it.optString("status") == "selesai" }
        )
        val sesiPerStatus = listOf(
            "Terjadwal" to sesi.count { it.optString("status") == "terjadwal" },
            "Berjalan" to sesi.count { it.optString("status") == "berjalan" },
            "Selesai" to sesi.count { it.optString("status") == "selesai" }
        )
        val laporanPerAgent = laporan
            .groupingBy { r ->
                anggota(r.optInt("memberId"))?.optString("name")
                    ?: r.optString("nama").ifBlank { "Tanpa nama" }
            }
            .eachCount()
            .entries
            .sortedByDescending { it.value }
            .map { it.key to it.value }

        gridKartu(listOf(
            kartuBatang("Proyek per status", proyekPerStatus),
            kartuBatang("Sesi per status", sesiPerStatus, warnaAmber),
            kartuBatang("Laporan per agent", laporanPerAgent, warnaOranye)
        ))

        judulBagian("Per agent")
        if (anggotaDaftar.isEmpty()) {
            konten.addView(teks(if (modeLokal) "Belum ada agent lokal." else "Belum ada agent di desktop.", 14f, false, warnaRedup))
            return
        }
        val tabel = kartu()
        anggotaDaftar.forEachIndexed { indeks, m ->
            val id = m.optInt("id")
            val jumlahProyek = proyek.count { it.optInt("memberId") == id }
            val jumlahSesi = sesi.count { it.optInt("memberId") == id }
            val jumlahLaporan = laporan.count { r ->
                r.optInt("memberId") == id ||
                    (r.optInt("memberId") == 0 && r.optString("nama") == m.optString("name"))
            }
            val baris = LinearLayout(this)
            baris.orientation = if (lebarBesar) LinearLayout.HORIZONTAL else LinearLayout.VERTICAL
            baris.gravity = Gravity.CENTER_VERTICAL
            val params = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            )
            if (indeks > 0) params.topMargin = dp(12)
            baris.layoutParams = params
            val nama = barisAgent(m, m.optString("name"), m.optString("role"))
            if (lebarBesar) {
                baris.addView(nama, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            } else {
                baris.addView(nama)
            }
            baris.addView(teks(
                "$jumlahProyek proyek · $jumlahSesi sesi · $jumlahLaporan laporan",
                13f, true, warnaTeal
            ))
            tabel.addView(baris)
        }
        konten.addView(tabel)
    }

    private fun labelStatus(status: String): String = when (status) {
        "terhambat" -> "Terhambat"
        "menunggu" -> "Menunggu persetujuan"
        "selesai" -> "Selesai"
        else -> "Berjalan"
    }

    private fun kartuProyek(p: JSONObject, denganKeputusan: Boolean): LinearLayout {
        val k = kartu()
        k.addView(teks(p.optString("nama"), 16f, true))
        val penanggung = anggota(p.optInt("memberId"))
        if (penanggung != null) {
            k.addView(barisAgent(penanggung, penanggung.optString("name"), penanggung.optString("role")))
        }
        k.addView(teks(labelStatus(p.optString("status")), 12f, true,
            if (p.optString("status") == "terhambat") warnaOranye else warnaTeal))
        val kemajuan = p.optString("kemajuan")
        if (kemajuan.isNotBlank()) k.addView(teks(kemajuan, 14f, false, warnaRedup))
        val hambatan = p.optString("hambatan")
        if (p.optString("status") == "terhambat" && hambatan.isNotBlank()) {
            k.addView(teks("Hambatan: $hambatan", 14f, false, warnaOranye))
        }
        val keputusan = p.optString("keputusan")
        if (keputusan.isNotBlank()) {
            k.addView(teks(keputusan + " · " + formatWaktu(p.optLong("keputusanAt")), 12f, false, warnaTeal))
        }
        if (denganKeputusan) {
            k.addView(barisTombol(
                tombol("Setujui", true) { putuskanProyek(p.optInt("id"), "setujui") },
                tombol("Minta revisi") { putuskanProyek(p.optInt("id"), "revisi") }
            ))
        }
        return k
    }

    /* Keputusan diteruskan ke desktop saat terhubung. Di mode
       lokal keputusan tercatat di data HP. */
    private fun putuskanProyek(projectId: Int, keputusan: String) {
        if (desktopTerhubung) {
            klien.kirimAksi(JSONObject()
                .put("aksi", "putuskan")
                .put("projectId", projectId)
                .put("keputusan", keputusan))
        } else {
            dataLokal?.let { DataLokal.putuskan(it, projectId, keputusan) }
            simpanDataLokal()
            snapshot = dataLokal
            tampilkan()
        }
    }

    /* ---------- Grup ---------- */

    private fun layarGrup() {
        konten.addView(tombol("Kembali") {
            grupTerbuka = false
            tampilkan()
        })
        val snap = snapshot ?: run {
            konten.addView(teks("Menunggu data dari desktop.", 14f, false, warnaRedup))
            return
        }
        val grupDaftar = daftarJson(snap.optJSONArray("groups"))
        if (grupDaftar.isEmpty()) {
            konten.addView(teks(if (modeLokal) "Belum ada grup lokal." else "Belum ada grup di desktop.", 14f, false, warnaRedup))
            return
        }
        val grup = grupDaftar.firstOrNull { it.optInt("id") == grupId } ?: grupDaftar[0]
        grupId = grup.optInt("id")
        judulBagian(grup.optString("name"))
        catatanModeLokal()
        val pemilih = LinearLayout(this)
        pemilih.orientation = LinearLayout.HORIZONTAL
        grupDaftar.forEach { g ->
            pemilih.addView(tombol(g.optString("name"), g.optInt("id") == grupId) {
                grupId = g.optInt("id")
                tampilkan()
            })
        }
        konten.addView(pemilih)
        val pesanDaftar = daftarJson(
            snap.optJSONObject("pesanGrup")?.optJSONArray(grupId.toString())
        )
        if (pesanDaftar.isEmpty()) {
            konten.addView(teks("Belum ada pesan di grup ini.", 14f, false, warnaRedup))
        }
        pesanDaftar.forEach { pesan ->
            val dariBos = pesan.optString("senderType") == "owner"
            val pengirim = if (dariBos) null else anggota(pesan.optInt("memberId"))
            val k = kartu()
            k.addView(barisAgent(
                if (dariBos) snap.optJSONObject("owner") else pengirim,
                if (dariBos) snap.optJSONObject("owner")?.optString("name", "Bos") ?: "Bos"
                else pengirim?.optString("name") ?: "Anggota",
                (if (dariBos) "Pemilik" else pengirim?.optString("role") ?: "") +
                    " · " + formatWaktu(pesan.optLong("ts"))
            ))
            k.addView(teks(pesan.optString("body"), 14f))
            konten.addView(k)
        }
        val kolom = EditText(this)
        kolom.hint = "Tulis pesan ke grup"
        kolom.setText(drafGrup)
        composerGrup = kolom
        konten.addView(kolom)
        konten.addView(tombol("Kirim ke grup", true) {
            val isi = kolom.text.toString().trim()
            if (isi.isEmpty()) return@tombol
            drafGrup = ""
            kolom.setText("")
            if (desktopTerhubung) {
                klien.kirimAksi(JSONObject()
                    .put("aksi", "kirim-grup")
                    .put("groupId", grupId)
                    .put("teks", isi))
            } else {
                val idGrup = grupId ?: 1
                dataLokal?.let { DataLokal.tambahPesanGrup(it, idGrup, isi) }
                simpanDataLokal()
                snapshot = dataLokal
                tampilkan()
            }
        })
    }

    /* ---------- Chat pribadi ---------- */

    private fun layarChat() {
        val snap = snapshot ?: run {
            konten.addView(teks("Menunggu data dari desktop.", 14f, false, warnaRedup))
            return
        }
        val memberId = chatMemberId
        if (memberId == null) {
            layarAnggota()
            return
        }
        val m = anggota(memberId)
        if (m == null) {
            chatMemberId = null
            tampilkan()
            return
        }
        konten.addView(tombol("Kembali ke Anggota") {
            chatMemberId = null
            tampilkan()
        })
        judulBagian(m.optString("name"))
        konten.addView(barisAgent(m, m.optString("name"), m.optString("role")))
        catatanModeLokal()
        val pesanDaftar = daftarJson(
            snap.optJSONObject("privateChats")?.optJSONArray(memberId.toString())
        )
        if (pesanDaftar.isEmpty()) {
            konten.addView(teks(
                "Belum ada pesan pribadi dengan " + m.optString("name") + ".",
                14f, false, warnaRedup
            ))
        }
        pesanDaftar.forEach { pesan ->
            val dari = pesan.optString("dari")
            val k = kartu()
            k.addView(barisAgent(
                when (dari) {
                    "bos" -> snap.optJSONObject("owner")
                    "agent" -> m
                    else -> null
                },
                when (dari) {
                    "bos" -> snap.optJSONObject("owner")?.optString("name", "Bos") ?: "Bos"
                    "agent" -> m.optString("name")
                    else -> "Sistem"
                },
                (when (dari) {
                    "bos" -> "Pemilik"
                    "agent" -> m.optString("role")
                    else -> "Catatan"
                }) + " · " + formatWaktu(pesan.optLong("ts"))
            ))
            k.addView(teks(pesan.optString("isi"), 14f))
            konten.addView(k)
        }
        val kolom = EditText(this)
        kolom.hint = "Tulis pesan pribadi"
        kolom.setText(drafPribadi)
        composerPribadi = kolom
        konten.addView(kolom)
        konten.addView(tombol("Kirim", true) {
            val isi = kolom.text.toString().trim()
            if (isi.isEmpty()) return@tombol
            drafPribadi = ""
            kolom.setText("")
            if (desktopTerhubung) {
                klien.kirimAksi(JSONObject()
                    .put("aksi", "kirim-pribadi")
                    .put("memberId", memberId)
                    .put("teks", isi))
            } else {
                dataLokal?.let { DataLokal.tambahPesanPribadi(it, memberId, isi) }
                simpanDataLokal()
                snapshot = dataLokal
                tampilkan()
            }
        })
    }

    /* ---------- Pengaturan ---------- */

    private fun bagianTema() {
        judulBagian("Tema")
        val baris = LinearLayout(this)
        baris.orientation = LinearLayout.HORIZONTAL
        listOf("terang" to "Terang", "gelap" to "Gelap", "sistem" to "Sistem").forEach { (mode, label) ->
            baris.addView(tombol(label, penyimpanan.temaMode == mode) {
                penyimpanan.temaMode = mode
                terapkanTema(mode)
                recreate()
            })
        }
        konten.addView(baris)
    }

    private fun layarPengaturan() {
        judulBagian("Pengaturan")
        bagianKoneksiDesktop()
        bagianTema()
        val tentang = kartu()
        tentang.addView(teks("Tentang", 15f, true))
        tentang.addView(teks(
            "KumpulMuse Android bisa dipakai dengan data lokal di HP ini. " +
                "Menghubungkan desktop bersifat opsional. Sesudah terhubung, data " +
                "dan balasan agent datang dari desktop, dan sesi login akun Muse " +
                "tetap di desktop. Ikon menu memakai Uicons by Flaticon, " +
                "https://www.flaticon.com/uicons",
            13f, false, warnaRedup
        ))
        konten.addView(tentang)
    }

    /* ---------- Pendengar sinkron ---------- */

    override fun onStatus(teks: String, terhubung: Boolean) {
        runOnUiThread {
            statusTeks.text = teks
            if (!terhubung && desktopTerhubung) {
                // Desktop lepas di tengah jalan: kembali ke data
                // lokal, pairing tersimpan tetap untuk sambung ulang.
                desktopTerhubung = false
                snapshot = dataLokal
                tampilkan()
            }
        }
    }

    override fun onSnapshot(snapshotBaru: JSONObject) {
        runOnUiThread {
            // Data desktop menggantikan data lokal selama terhubung.
            desktopTerhubung = true
            snapshot = snapshotBaru
            tampilkan()
        }
    }

    override fun onPasangOk(sesi: JSONObject) {
        runOnUiThread {
            sudahPasang = true
            desktopTerhubung = true
            tabAktif = "monitor"
            grupTerbuka = false
            chatMemberId = null
            penyimpanan.simpanSesi(sesi.toString())
            tampilkan()
        }
    }

    override fun onGalat(pesan: String) {
        runOnUiThread {
            statusTeks.text = pesan
            if (!klien.terhubung) {
                // Pairing gagal atau perangkat dicabut: tetap di
                // mode lokal, pengguna bisa memindai lagi dari
                // Pengaturan kapan saja.
                if (pesan.contains("dicabut") || pesan.contains("tidak dikenal")) {
                    penyimpanan.hapusSesi()
                    sudahPasang = false
                }
                desktopTerhubung = false
                snapshot = dataLokal
                tampilkan()
            }
        }
    }
}
