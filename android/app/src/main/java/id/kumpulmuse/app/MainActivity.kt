package id.kumpulmuse.app

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.provider.OpenableColumns
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.os.Bundle
import android.text.InputType
import android.text.SpannableString
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.text.style.StyleSpan
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.util.Base64
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.ProgressBar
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
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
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
    private lateinit var pengelolaUnduhan: PengelolaUnduhan
    private lateinit var klien: SinkronKlien
    private lateinit var akar: FrameLayout
    private lateinit var gulir: ScrollView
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
    private var lampiranMenunggu: JSONObject? = null
    private var composerGrup: EditText? = null
    private var composerPribadi: EditText? = null
    private val pelaksanaKamera = Executors.newSingleThreadExecutor()

    // Keadaan pembaruan dan unduhan dalam aplikasi.
    private var statusPembaruan = "Belum dicek."
    private var versiTerbaru = ""
    private var namaApkTerbaru = ""
    private var urlApkTerbaru = ""
    private var berkasApkSiap: File? = null
    private var berkasTerakhir: File? = null
    private var mimeBerkasTerakhir = ""
    private var progresTeks: TextView? = null
    private var progresBar: ProgressBar? = null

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
        pengelolaUnduhan = PengelolaUnduhan(this)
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
        // Keadaan layar dipulihkan sesudah activity dibuat ulang,
        // misalnya saat ganti tema. Tanpa ini tabAktif kembali ke
        // nilai bawaan Monitor dan chat yang terbuka ikut hilang.
        var gulirPulih = 0
        if (savedInstanceState != null) {
            tabAktif = savedInstanceState.getString("tabAktif") ?: "monitor"
            grupTerbuka = savedInstanceState.getBoolean("grupTerbuka")
            grupId = savedInstanceState.getInt("grupId", -1).takeIf { it >= 0 }
            chatMemberId = savedInstanceState.getInt("chatMemberId", -1).takeIf { it >= 0 }
            drafGrup = savedInstanceState.getString("drafGrup") ?: ""
            drafPribadi = savedInstanceState.getString("drafPribadi") ?: ""
            gulirPulih = savedInstanceState.getInt("gulirY")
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
        if (gulirPulih > 0) {
            gulir.post { gulir.scrollTo(0, gulirPulih) }
        }
    }

    /* Keadaan layar disimpan sebelum activity dibuat ulang saat
       ganti tema atau tema sistem berubah, supaya pengguna tetap
       di tab dan layar yang sedang dibuka. */
    override fun onSaveInstanceState(outState: Bundle) {
        composerGrup?.let { drafGrup = it.text.toString() }
        composerPribadi?.let { drafPribadi = it.text.toString() }
        outState.putString("tabAktif", tabAktif)
        outState.putBoolean("grupTerbuka", grupTerbuka)
        outState.putInt("grupId", grupId ?: -1)
        outState.putInt("chatMemberId", chatMemberId ?: -1)
        outState.putString("drafGrup", drafGrup)
        outState.putString("drafPribadi", drafPribadi)
        outState.putInt("gulirY", if (::gulir.isInitialized) gulir.scrollY else 0)
        super.onSaveInstanceState(outState)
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
        kepala.setPadding(dp(20), dp(20), dp(20), dp(12))
        val barisJudul = LinearLayout(this)
        barisJudul.orientation = LinearLayout.HORIZONTAL
        barisJudul.gravity = Gravity.CENTER_VERTICAL
        barisJudul.addView(logoView(44))
        val judul = TextView(this)
        judul.text = "KumpulMuse"
        judul.textSize = 24f
        judul.setTypeface(null, Typeface.BOLD)
        judul.setTextColor(warnaTeks)
        val judulParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        judulParams.leftMargin = dp(12)
        barisJudul.addView(judul, judulParams)
        kepala.addView(barisJudul)
        statusTeks = TextView(this)
        statusTeks.text = "Mode lokal di HP ini. Desktop opsional, ada di Pengaturan."
        statusTeks.textSize = 13f
        statusTeks.setTextColor(warnaRedup)
        statusTeks.setLineSpacing(0f, 1.25f)
        val statusParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        statusParams.topMargin = dp(6)
        statusTeks.layoutParams = statusParams
        kepala.addView(statusTeks)
        kolom.addView(kepala)
        gulir = ScrollView(this)
        konten = LinearLayout(this)
        konten.orientation = LinearLayout.VERTICAL
        konten.setPadding(dp(20), dp(12), dp(20), dp(24))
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
        // Ikon Flaticon Uicons Regular Rounded yang sama dengan
        // desktop, digambar vektor di kode lewat IkonMenuView.
        val tab = listOf(
            Triple("anggota", "anggota", "Anggota"),
            Triple("monitor", "monitor", "Monitor"),
            Triple("sesi", "sesi", "Sesi"),
            Triple("skill", "skill", "Skill"),
            Triple("analitik", "analitik", "Analitik"),
            Triple("pengaturan", "pengaturan", "Pengaturan")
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
            val ikonTeks = IkonMenuView(
                this, ikon, if (aktif) warnaTealAktif else warnaRedup
            )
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
            val ikonParams = LinearLayout.LayoutParams(dp(22), dp(22))
            ikonParams.gravity = Gravity.CENTER_HORIZONTAL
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
        t.setLineSpacing(0f, 1.22f)
        if (tebal) t.setTypeface(null, Typeface.BOLD)
        return t
    }

    /* Beri jarak atas konsisten pada isi kartu supaya teks
       tidak dempet elemen di atasnya (audit 1.0.46). */
    private fun <T : View> jarakAtas(v: T, nilaiDp: Int = 8): T {
        val params = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        params.topMargin = dp(nilaiDp)
        v.layoutParams = params
        return v
    }

    private fun kartu(): LinearLayout {
        val k = LinearLayout(this)
        k.orientation = LinearLayout.VERTICAL
        k.setPadding(dp(16), dp(16), dp(16), dp(16))
        val latar = GradientDrawable()
        latar.setColor(warnaPermukaan)
        latar.cornerRadius = dp(16).toFloat()
        k.background = latar
        val params = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        params.bottomMargin = dp(16)
        k.layoutParams = params
        return k
    }

    /* Logo kumpulan robot dari aset, dipakai di kepala layar
       dan bagian Tentang Pengaturan. */
    private fun logoView(ukuranDp: Int): ImageView {
        val v = ImageView(this)
        try {
            assets.open("logo.png").use { v.setImageBitmap(BitmapFactory.decodeStream(it)) }
        } catch (e: Throwable) {
            // Logo gagal dimuat tidak boleh menjatuhkan layar.
        }
        v.contentDescription = "Logo KumpulMuse"
        v.layoutParams = LinearLayout.LayoutParams(dp(ukuranDp), dp(ukuranDp))
        return v
    }

    private fun tombol(isi: String, utama: Boolean = false, aksi: () -> Unit): Button {
        val b = Button(this)
        b.text = isi
        b.isAllCaps = false
        b.textSize = 14f
        b.minHeight = dp(48)
        b.minimumHeight = dp(48)
        b.setPadding(dp(16), dp(10), dp(16), dp(10))
        val params = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        params.topMargin = dp(6)
        params.bottomMargin = dp(6)
        b.layoutParams = params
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
        val paramsBaris = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        paramsBaris.topMargin = dp(6)
        paramsBaris.bottomMargin = dp(6)
        baris.layoutParams = paramsBaris
        tombol.forEachIndexed { i, t ->
            val params = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            if (i > 0) params.leftMargin = dp(10)
            t.layoutParams = params
            baris.addView(t)
        }
        return baris
    }

    /* Pil pemilih grup, hanya tampil bila grup lebih dari
       satu supaya tidak duplikat dengan judul layar. */
    private fun pilPilihGrup(label: String, aktif: Boolean, aksi: () -> Unit): TextView {
        val pil = teks(label, 13.5f, true, if (aktif) Color.WHITE else warnaTealAktif)
        pil.gravity = Gravity.CENTER
        pil.minimumHeight = dp(44)
        pil.setPadding(dp(14), dp(10), dp(14), dp(10))
        val latar = GradientDrawable()
        latar.setColor(if (aktif) warnaTeal else warnaPermukaan)
        latar.cornerRadius = dp(999).toFloat()
        if (!aktif) {
            latar.setStroke(dp(1), if (gelap) Color.parseColor("#4A3F30") else Color.parseColor("#E7DDCB"))
        }
        pil.background = latar
        pil.isClickable = true
        pil.isFocusable = true
        pil.contentDescription = "Pilih grup " + label
        pil.setOnClickListener { aksi() }
        return pil
    }

    /* Composer chat (1.0.46): kotak pesan membulat dengan
       tombol lampiran dan tombol kirim berikon garis membulat
       gaya Flaticon Uicons, target sentuh 48dp, jarak jelas
       dari kartu terakhir dan navigasi bawah. Placeholder
       menyebut nama tujuan. */
    private fun ikonComposer(nama: String, warna: Int): View {
        val v = object : View(this) {
            override fun onDraw(canvas: Canvas) {
                super.onDraw(canvas)
                val cat = Paint(Paint.ANTI_ALIAS_FLAG)
                cat.color = warna
                cat.style = Paint.Style.STROKE
                cat.strokeWidth = width * 0.09f
                cat.strokeCap = Paint.Cap.ROUND
                cat.strokeJoin = Paint.Join.ROUND
                val w = width.toFloat(); val h = height.toFloat()
                if (nama == "lampiran") {
                    val jalur = Path()
                    jalur.moveTo(w * 0.62f, h * 0.78f)
                    jalur.lineTo(w * 0.30f, h * 0.46f)
                    jalur.arcTo(w * 0.18f, h * 0.34f, w * 0.42f, h * 0.58f, 135f, 180f, false)
                    jalur.lineTo(w * 0.70f, h * 0.18f)
                    jalur.arcTo(w * 0.60f, h * 0.08f, w * 0.84f, h * 0.32f, -45f, 180f, false)
                    jalur.lineTo(w * 0.38f, h * 0.70f)
                    canvas.drawPath(jalur, cat)
                } else {
                    val jalur = Path()
                    jalur.moveTo(w * 0.14f, h * 0.50f)
                    jalur.lineTo(w * 0.86f, h * 0.14f)
                    jalur.lineTo(w * 0.62f, h * 0.86f)
                    jalur.lineTo(w * 0.48f, h * 0.62f)
                    jalur.close()
                    canvas.drawPath(jalur, cat)
                    canvas.drawLine(w * 0.48f, h * 0.62f, w * 0.86f, h * 0.14f, cat)
                }
            }
        }
        v.layoutParams = FrameLayout.LayoutParams(dp(22), dp(22), Gravity.CENTER)
        return v
    }

    private fun tombolIkonComposer(
        nama: String, keterangan: String, utama: Boolean, aksi: () -> Unit
    ): FrameLayout {
        val wadah = FrameLayout(this)
        val latar = GradientDrawable()
        latar.setColor(if (utama) warnaTeal else warnaPermukaan)
        latar.cornerRadius = dp(999).toFloat()
        if (!utama) {
            latar.setStroke(dp(1), if (gelap) Color.parseColor("#4A3F30") else Color.parseColor("#E7DDCB"))
        }
        wadah.background = latar
        wadah.minimumWidth = dp(48)
        wadah.minimumHeight = dp(48)
        wadah.isClickable = true
        wadah.isFocusable = true
        wadah.contentDescription = keterangan
        wadah.addView(ikonComposer(nama, if (utama) Color.WHITE else warnaTealAktif))
        wadah.setOnClickListener { aksi() }
        return wadah
    }

    private fun barisComposer(
        petunjuk: String, draf: String, onKirim: (EditText) -> Unit
    ): Pair<LinearLayout, EditText> {
        val baris = LinearLayout(this)
        baris.orientation = LinearLayout.HORIZONTAL
        baris.gravity = Gravity.BOTTOM
        val paramsBaris = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        paramsBaris.topMargin = dp(12)
        paramsBaris.bottomMargin = dp(16)
        baris.layoutParams = paramsBaris
        val lampiran = tombolIkonComposer("lampiran", "Lampirkan berkas", false) {
            pilihLampiran()
        }
        baris.addView(lampiran, LinearLayout.LayoutParams(dp(48), dp(48)))
        val kolom = EditText(this)
        kolom.hint = petunjuk
        kolom.setText(draf)
        kolom.textSize = 15f
        kolom.minHeight = dp(52)
        kolom.maxLines = 5
        kolom.setPadding(dp(16), dp(13), dp(16), dp(13))
        val latar = GradientDrawable()
        latar.setColor(warnaPermukaan)
        latar.cornerRadius = dp(24).toFloat()
        latar.setStroke(dp(1), if (gelap) Color.parseColor("#4A3F30") else Color.parseColor("#E7DDCB"))
        kolom.background = latar
        val paramsKolom = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        paramsKolom.leftMargin = dp(10)
        paramsKolom.rightMargin = dp(10)
        kolom.layoutParams = paramsKolom
        baris.addView(kolom)
        val kirim = tombolIkonComposer("kirim", "Kirim pesan", true) { onKirim(kolom) }
        baris.addView(kirim, LinearLayout.LayoutParams(dp(48), dp(48)))
        return Pair(baris, kolom)
    }

    /* Pilih berkas lampiran dari HP, paling besar 8 MB,
       disimpan sebagai data URL untuk pesan berikutnya. */
    private fun pilihLampiran() {
        val maksud = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "*/*"
        }
        @Suppress("DEPRECATION")
        startActivityForResult(maksud, 77)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != 77 || resultCode != Activity.RESULT_OK) return
        val uri = data?.data ?: return
        try {
            var nama = "lampiran"
            contentResolver.query(uri, null, null, null, null)?.use { kursor ->
                val indeks = kursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (indeks >= 0 && kursor.moveToFirst()) nama = kursor.getString(indeks) ?: nama
            }
            val mime = contentResolver.getType(uri) ?: "application/octet-stream"
            val bytes = contentResolver.openInputStream(uri)?.use { it.readBytes() }
                ?: throw IllegalStateException("Berkas tidak terbaca")
            if (bytes.size > 8 * 1024 * 1024) {
                statusTeks.text = "Lampiran terlalu besar, paling besar 8 MB."
                return
            }
            lampiranMenunggu = JSONObject()
                .put("name", nama)
                .put("mime", mime)
                .put("size", bytes.size)
                .put("dataUrl", "data:" + mime + ";base64," +
                    Base64.encodeToString(bytes, Base64.NO_WRAP))
            statusTeks.text = "Lampiran siap: " + nama + ". Tulis pesan lalu tekan kirim."
        } catch (e: Throwable) {
            statusTeks.text = "Lampiran gagal dipilih. " + (e.message ?: "")
        }
    }

    private fun ikonMenu(nama: String, warna: Int, ukuranDp: Int = 20): IkonMenuView {
        val v = IkonMenuView(this, nama, warna)
        v.layoutParams = LinearLayout.LayoutParams(dp(ukuranDp), dp(ukuranDp))
        return v
    }

    private fun judulBagian(isi: String, ikon: String? = null) {
        val baris = LinearLayout(this)
        baris.orientation = LinearLayout.HORIZONTAL
        baris.gravity = Gravity.CENTER_VERTICAL
        if (ikon != null) {
            val v = ikonMenu(ikon, warnaTealAktif, 20)
            (v.layoutParams as LinearLayout.LayoutParams).rightMargin = dp(8)
            baris.addView(v)
        }
        baris.addView(teks(isi, 17f, true))
        val params = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        params.topMargin = dp(18)
        params.bottomMargin = dp(12)
        baris.layoutParams = params
        konten.addView(baris)
    }

    private fun daftarJson(array: JSONArray?): List<JSONObject> {
        if (array == null) return emptyList()
        return (0 until array.length()).mapNotNull { array.optJSONObject(it) }
    }

    private fun anggota(id: Int): JSONObject? =
        daftarJson(snapshot?.optJSONArray("members")).firstOrNull { it.optInt("id") == id }

    /* Riwayat lama tetap menyebut agent yang sudah dihapus. */
    private fun anggotaRiwayat(id: Int): JSONObject? =
        anggota(id) ?: daftarJson(snapshot?.optJSONArray("archivedMembers"))
            .firstOrNull { it.optInt("id") == id }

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
        val judulCatatan = teks("Mode lokal", 14f, true, warnaTeal)
        val paramsJudulCatatan = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        paramsJudulCatatan.bottomMargin = dp(6)
        judulCatatan.layoutParams = paramsJudulCatatan
        k.addView(judulCatatan)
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
                params.bottomMargin = dp(16)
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

    private fun kartuAngka(label: String, nilai: String, keterangan: String = "", warna: Int = warnaTeal, ikon: String? = null): LinearLayout {
        val k = kartu()
        if (ikon != null) {
            val v = ikonMenu(ikon, warna, 20)
            (v.layoutParams as LinearLayout.LayoutParams).bottomMargin = dp(6)
            k.addView(v)
        }
        k.addView(teks(label, 12f, true, warnaRedup))
        k.addView(jarakAtas(teks(nilai, if (nilai.length > 6) 18f else 24f, true, warna), 4))
        if (keterangan.isNotBlank()) k.addView(jarakAtas(teks(keterangan, 12f, false, warnaRedup), 4))
        return k
    }

    private fun kartuSesi(s: JSONObject): LinearLayout {
        val k = kartu()
        k.addView(teks(s.optString("judul").ifBlank { "Sesi tanpa judul" }, 16f, true))
        k.addView(jarakAtas(teks(
            formatTanggalSesi(s.optString("tanggal"), s.optString("jam")),
            13f, true, warnaTeal
        ), 6))
        val penanggung = anggotaRiwayat(s.optInt("memberId"))
        if (penanggung != null) {
            k.addView(jarakAtas(barisAgent(penanggung, penanggung.optString("name"), penanggung.optString("role")), 10))
        } else {
            k.addView(jarakAtas(namaDanPeran("Belum ditunjuk", "Penanggung jawab"), 10))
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
        judulBagian("Anggota", "anggota")
        if (menungguSnapshot()) return
        val grup = kartu()
        grup.addView(teks("Chat grup", 16f, true))
        val grupDaftar = daftarJson(snapshot?.optJSONArray("groups"))
        grup.addView(jarakAtas(teks(
            if (grupDaftar.isEmpty()) if (modeLokal) "Belum ada grup lokal." else "Belum ada grup di desktop."
            else grupDaftar.joinToString(", ") { it.optString("name") },
            13f, false, warnaRedup
        ), 6))
        grup.addView(tombol("Buka chat grup", true) {
            grupTerbuka = true
            tampilkan()
        })
        konten.addView(grup)
        judulBagian("Agent")
        val anggotaDaftar = anggotaDaftar()
        konten.addView(teks(
            anggotaDaftar.size.toString() + " dari " + DataLokal.MAKS_ANGGOTA + " agent" +
                if (modeLokal) ". Agent lokal tersimpan di HP ini."
                else ". Perubahan agent diteruskan ke desktop.",
            13f, false, warnaRedup
        ))
        konten.addView(tombol("Tambah agent", true) { formAgent(null) })
        if (anggotaDaftar.size >= DataLokal.MAKS_ANGGOTA) {
            konten.addView(teks(DataLokal.pesanPenuh(), 13f, true, warnaOranye))
        }
        if (anggotaDaftar.isEmpty()) {
            konten.addView(jarakAtas(teks(
                if (modeLokal) "Belum ada agent lokal. Tekan Tambah agent untuk membuat agent pertama."
                else "Belum ada agent di desktop. Tekan Tambah agent untuk meminta desktop menambahkannya.",
                14f, false, warnaRedup
            ), 10))
            return
        }
        gridKartu(anggotaDaftar.map { m ->
            val k = kartu()
            k.addView(barisAgent(m, m.optString("name"), m.optString("role")))
            k.addView(barisTombol(
                tombol("Chat", true) {
                    chatMemberId = m.optInt("id")
                    tampilkan()
                },
                tombol("Atur") { formAgent(m) },
                tombol("Hapus") { konfirmasiHapusAgent(m) }
            ))
            k
        })
    }

    /* Form tambah dan atur agent. Nama, peran, wajah robot,
       dan warna dipilih di sini. Mode lokal tersimpan di HP.
       Saat terhubung, permintaan diteruskan ke desktop dan
       snapshot berikutnya mencerminkan hasilnya. Penolakan
       desktop tampil sebagai pesan hasil aksi. */
    private fun formAgent(existing: JSONObject?) {
        val anggotaDaftar = anggotaDaftar()
        if (existing == null && anggotaDaftar.size >= DataLokal.MAKS_ANGGOTA) {
            AlertDialog.Builder(this)
                .setTitle("Agent sudah penuh")
                .setMessage(DataLokal.pesanPenuh())
                .setPositiveButton("Oke", null)
                .show()
            return
        }
        val avatarAwal = existing?.optJSONObject("avatar")
        var wajahPilih = avatarAwal?.optString("wajah")?.ifBlank { null }
            ?: PustakaAvatar.WAJAH[anggotaDaftar.size % PustakaAvatar.WAJAH.size].first
        var warnaPilih = avatarAwal?.optString("warna")?.ifBlank { null }
            ?: existing?.optString("color")?.ifBlank { null }
            ?: PustakaAvatar.WARNA[anggotaDaftar.size % PustakaAvatar.WARNA.size].first
        if (PustakaAvatar.WARNA.none { it.first.equals(warnaPilih, true) }) {
            warnaPilih = PustakaAvatar.WARNA[0].first
        }

        val gulirForm = ScrollView(this)
        val kolom = LinearLayout(this)
        kolom.orientation = LinearLayout.VERTICAL
        kolom.setPadding(dp(20), dp(8), dp(20), dp(8))
        gulirForm.addView(kolom)

        val barisPratinjau = LinearLayout(this)
        barisPratinjau.orientation = LinearLayout.HORIZONTAL
        barisPratinjau.gravity = Gravity.CENTER_VERTICAL
        val wadahPratinjau = FrameLayout(this)
        wadahPratinjau.layoutParams = LinearLayout.LayoutParams(dp(64), dp(64))
        barisPratinjau.addView(wadahPratinjau)
        val keteranganPratinjau = teks("", 13f, false, warnaRedup)
        val paramsKeterangan = LinearLayout.LayoutParams(
            0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f
        )
        paramsKeterangan.leftMargin = dp(12)
        keteranganPratinjau.layoutParams = paramsKeterangan
        barisPratinjau.addView(keteranganPratinjau)
        kolom.addView(barisPratinjau)

        fun kolomTeks(petunjuk: String, isi: String): EditText {
            val e = EditText(this)
            e.hint = petunjuk
            e.setText(isi)
            e.textSize = 15f
            e.minHeight = dp(52)
            e.setPadding(dp(14), dp(10), dp(14), dp(10))
            val latar = GradientDrawable()
            latar.setColor(warnaPermukaan)
            latar.cornerRadius = dp(14).toFloat()
            latar.setStroke(dp(1), if (gelap) Color.parseColor("#4A3F30") else Color.parseColor("#E7DDCB"))
            e.background = latar
            val params = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            )
            params.topMargin = dp(10)
            e.layoutParams = params
            return e
        }
        val kolomNama = kolomTeks("Nama tampil", existing?.optString("name") ?: "")
        val kolomPeran = kolomTeks("Peran", existing?.optString("role") ?: "")
        kolom.addView(kolomNama)
        kolom.addView(kolomPeran)

        val galat = teks("", 13f, true, warnaOranye)
        galat.visibility = View.GONE
        kolom.addView(jarakAtas(galat, 10))

        kolom.addView(jarakAtas(teks("Wajah robot, 16 pilihan", 13f, true), 14))
        val wadahWajah = LinearLayout(this)
        wadahWajah.orientation = LinearLayout.VERTICAL
        kolom.addView(wadahWajah)
        kolom.addView(jarakAtas(teks("Warna kepala, 10 pilihan", 13f, true), 14))
        val wadahWarna = LinearLayout(this)
        wadahWarna.orientation = LinearLayout.VERTICAL
        kolom.addView(wadahWarna)
        kolom.addView(jarakAtas(teks(
            if (modeLokal) "Agent tersimpan lokal di HP ini dan masuk Grup Tim."
            else "Permintaan diteruskan ke desktop. Agent baru masuk Grup Tim sesudah desktop menerimanya.",
            13f, false, warnaRedup
        ), 14))

        fun segarkanPilihan() {
            wadahPratinjau.removeAllViews()
            val pratinjau = AvatarRobotView(this, wajahPilih, warnaPilih)
            pratinjau.layoutParams = FrameLayout.LayoutParams(dp(64), dp(64))
            wadahPratinjau.addView(pratinjau)
            val namaWajah = PustakaAvatar.WAJAH.firstOrNull { it.first == wajahPilih }?.second ?: wajahPilih
            val namaWarna = PustakaAvatar.WARNA.firstOrNull {
                it.first.equals(warnaPilih, true)
            }?.second ?: warnaPilih
            keteranganPratinjau.text = namaWajah + ", warna " + namaWarna.lowercase() + "."

            wadahWajah.removeAllViews()
            PustakaAvatar.WAJAH.chunked(4).forEach { sebaris ->
                val baris = LinearLayout(this)
                baris.orientation = LinearLayout.HORIZONTAL
                val paramsBaris = LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
                )
                paramsBaris.topMargin = dp(8)
                baris.layoutParams = paramsBaris
                sebaris.forEachIndexed { indeks, (idWajah, nama) ->
                    val sel = FrameLayout(this)
                    sel.minimumHeight = dp(56)
                    sel.isClickable = true
                    sel.isFocusable = true
                    sel.contentDescription = "Wajah " + nama
                    val latar = GradientDrawable()
                    latar.setColor(
                        if (idWajah == wajahPilih) {
                            Color.argb(44, Color.red(warnaTeal), Color.green(warnaTeal), Color.blue(warnaTeal))
                        } else warnaPermukaan
                    )
                    latar.cornerRadius = dp(14).toFloat()
                    latar.setStroke(
                        dp(if (idWajah == wajahPilih) 2 else 1),
                        if (idWajah == wajahPilih) warnaTeal
                        else if (gelap) Color.parseColor("#4A3F30") else Color.parseColor("#E7DDCB")
                    )
                    sel.background = latar
                    val ikon = AvatarRobotView(this, idWajah, warnaPilih)
                    ikon.layoutParams = FrameLayout.LayoutParams(
                        dp(48), dp(48), Gravity.CENTER
                    )
                    sel.addView(ikon)
                    sel.setOnClickListener {
                        wajahPilih = idWajah
                        segarkanPilihan()
                    }
                    val paramsSel = LinearLayout.LayoutParams(
                        0, dp(56), 1f
                    )
                    if (indeks > 0) paramsSel.leftMargin = dp(8)
                    baris.addView(sel, paramsSel)
                }
                wadahWajah.addView(baris)
            }

            wadahWarna.removeAllViews()
            PustakaAvatar.WARNA.chunked(5).forEach { sebaris ->
                val baris = LinearLayout(this)
                baris.orientation = LinearLayout.HORIZONTAL
                val paramsBaris = LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
                )
                paramsBaris.topMargin = dp(8)
                baris.layoutParams = paramsBaris
                sebaris.forEachIndexed { indeks, (hex, nama) ->
                    val sel = FrameLayout(this)
                    sel.minimumHeight = dp(48)
                    sel.isClickable = true
                    sel.isFocusable = true
                    sel.contentDescription = "Warna " + nama
                    val bulat = View(this)
                    val latarBulat = GradientDrawable()
                    latarBulat.shape = GradientDrawable.OVAL
                    latarBulat.setColor(Color.parseColor(hex))
                    if (hex.equals(warnaPilih, true)) {
                        latarBulat.setStroke(dp(3), warnaTeal)
                    }
                    bulat.background = latarBulat
                    bulat.layoutParams = FrameLayout.LayoutParams(
                        dp(40), dp(40), Gravity.CENTER
                    )
                    sel.addView(bulat)
                    sel.setOnClickListener {
                        warnaPilih = hex
                        segarkanPilihan()
                    }
                    val paramsSel = LinearLayout.LayoutParams(0, dp(48), 1f)
                    if (indeks > 0) paramsSel.leftMargin = dp(8)
                    baris.addView(sel, paramsSel)
                }
                wadahWarna.addView(baris)
            }
        }
        segarkanPilihan()

        val dialog = AlertDialog.Builder(this)
            .setTitle(if (existing == null) "Tambah agent" else "Atur agent")
            .setView(gulirForm)
            .setNegativeButton("Batal", null)
            .setPositiveButton(if (existing == null) "Tambah agent" else "Simpan", null)
            .create()
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val nama = kolomNama.text.toString()
                val peran = kolomPeran.text.toString()
                if (desktopTerhubung) {
                    val aksi = JSONObject()
                        .put("aksi", if (existing == null) "agent-tambah" else "agent-ubah")
                        .put("name", nama.trim())
                        .put("role", peran.trim())
                        .put(
                            "avatar", JSONObject()
                                .put("wajah", wajahPilih)
                                .put("warna", warnaPilih.lowercase())
                        )
                    if (existing != null) aksi.put("memberId", existing.optInt("id"))
                    klien.kirimAksi(aksi)
                    statusTeks.text = if (existing == null) {
                        "Permintaan tambah agent dikirim ke desktop."
                    } else {
                        "Permintaan ubah agent dikirim ke desktop."
                    }
                    dialog.dismiss()
                    return@setOnClickListener
                }
                val data = dataLokal ?: return@setOnClickListener
                val hasil = if (existing == null) {
                    DataLokal.tambahAgent(data, nama, peran, wajahPilih, warnaPilih)
                } else {
                    DataLokal.ubahAgent(
                        data, existing.optInt("id"), nama, peran, wajahPilih, warnaPilih
                    )
                }
                if (!hasil.ok) {
                    galat.text = hasil.pesan
                    galat.visibility = View.VISIBLE
                    return@setOnClickListener
                }
                simpanDataLokal()
                snapshot = dataLokal
                statusTeks.text = hasil.pesan
                dialog.dismiss()
                tampilkan()
            }
        }
        dialog.show()
    }

    private fun konfirmasiHapusAgent(m: JSONObject) {
        AlertDialog.Builder(this)
            .setTitle("Hapus agent")
            .setMessage(
                "Hapus " + m.optString("name") + " dari KumpulMuse? Agent ini hilang " +
                    "dari daftar, Grup Tim, dan chat pribadi. Riwayat pesan, proyek, " +
                    "dan laporan lama tetap menyebut namanya." +
                    if (desktopTerhubung) " Permintaan hapus diteruskan ke desktop." else ""
            )
            .setNegativeButton("Batal", null)
            .setPositiveButton("Hapus agent") { _, _ ->
                if (desktopTerhubung) {
                    klien.kirimAksi(JSONObject()
                        .put("aksi", "agent-hapus")
                        .put("memberId", m.optInt("id")))
                    statusTeks.text = "Permintaan hapus agent dikirim ke desktop."
                } else {
                    val data = dataLokal ?: return@setPositiveButton
                    val hasil = DataLokal.hapusAgent(data, m.optInt("id"))
                    if (hasil.ok) {
                        if (chatMemberId == m.optInt("id")) chatMemberId = null
                        simpanDataLokal()
                        snapshot = dataLokal
                    }
                    statusTeks.text = hasil.pesan
                    tampilkan()
                }
            }
            .show()
    }

    /* ---------- Monitor ---------- */

    private fun layarMonitor() {
        judulBagian("Monitor", "monitor")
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
                kartuAngka("Proyek aktif", aktif.size.toString(), ikon = "monitor"),
                kartuAngka(
                    "Hambatan", hambatan.size.toString(), "",
                    if (hambatan.isEmpty()) warnaTeal else warnaOranye
                ),
                kartuAngka("Menunggu persetujuan", menunggu.size.toString(), ikon = "sesi"),
                kartuAngka("Laporan", laporan.size.toString(), ikon = "analitik"),
                kartuAngka("Agent", anggotaDaftar().size.toString(), ikon = "anggota"),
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
                val pelapor = anggotaRiwayat(r.optInt("memberId"))
                k.addView(barisAgent(
                    pelapor ?: snapshot?.optJSONObject("owner"),
                    r.optString("nama", "Bos"),
                    r.optString("peran", "Pemilik") + " · " + formatWaktu(r.optLong("ts"))
                ))
                k.addView(jarakAtas(teks(r.optString("isi"), 14f, false, warnaRedup), 10))
                k
            })
        }
    }

    /* ---------- Sesi ---------- */

    private fun layarSesi() {
        judulBagian("Sesi", "sesi")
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
        judulBagian("Skill", "skill")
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
            k.addView(jarakAtas(teks(
                s.optString("description").ifBlank { "Tidak ada deskripsi." },
                14f, false, warnaRedup
            ), 6))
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
        judulBagian("Analitik", "analitik")
        if (menungguSnapshot()) return
        val proyek = proyekDaftar()
        val laporan = laporanDaftar()
        val sesi = sesiDaftar()
        val skill = skillDaftar()
        val anggotaDaftar = anggotaDaftar()

        gridKartu(
            listOf(
                kartuAngka("Total proyek", proyek.size.toString(), ikon = "monitor"),
                kartuAngka("Total sesi", sesi.size.toString(), ikon = "sesi"),
                kartuAngka(
                    "Skill aktif",
                    skill.count { it.optBoolean("enabled") }.toString(),
                    "dari " + skill.size + " skill"
                ),
                kartuAngka("Total laporan", laporan.size.toString(), ikon = "analitik")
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
                anggotaRiwayat(r.optInt("memberId"))?.optString("name")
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
        val penanggung = anggotaRiwayat(p.optInt("memberId"))
        if (penanggung != null) {
            k.addView(jarakAtas(barisAgent(penanggung, penanggung.optString("name"), penanggung.optString("role")), 10))
        }
        k.addView(jarakAtas(teks(labelStatus(p.optString("status")), 12f, true,
            if (p.optString("status") == "terhambat") warnaOranye else warnaTeal), 10))
        val kemajuan = p.optString("kemajuan")
        if (kemajuan.isNotBlank()) k.addView(jarakAtas(teks(kemajuan, 14f, false, warnaRedup), 6))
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


    /* Lampiran dari desktop: gambar dan teks berpratinjau di
       dalam aplikasi, berkas lain disimpan lalu dibuka lewat
       aplikasi lain. Data blob datang sebagai data URL di
       snapshot sinkron. */
    private fun tambahLampiran(kartuPesan: LinearLayout, att: JSONObject?) {
        if (att == null) return
        val nama = att.optString("name").ifBlank { "lampiran" }
        val mime = att.optString("mime")
        val dataUrl = att.optString("dataUrl")
        val url = att.optString("url")
        if (dataUrl.isBlank() && url.isBlank()) {
            kartuPesan.addView(teks(
                "Lampiran $nama terlalu besar untuk dikirim ke HP. Buka di desktop untuk menyimpannya.",
                13f, false, warnaRedup
            ))
            return
        }
        val jenis = UnduhanLogika.jenisPratinjau(mime, nama)
        if (jenis == "gambar" && dataUrl.isNotBlank()) {
            try {
                val base64 = dataUrl.substringAfter(";base64,", "")
                val data = Base64.decode(base64, Base64.DEFAULT)
                val bitmap = BitmapFactory.decodeByteArray(data, 0, data.size)
                if (bitmap != null) {
                    val gambar = ImageView(this)
                    gambar.setImageBitmap(bitmap)
                    gambar.adjustViewBounds = true
                    gambar.contentDescription = nama
                    val params = LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
                    )
                    params.topMargin = dp(8)
                    gambar.layoutParams = params
                    gambar.maxHeight = dp(320)
                    kartuPesan.addView(gambar)
                }
            } catch (e: Throwable) {
                // Pratinjau gagal, tombol simpan tetap jalan.
            }
        } else if (jenis == "teks" && dataUrl.isNotBlank()) {
            try {
                val base64 = dataUrl.substringAfter(";base64,", "")
                val isi = String(Base64.decode(base64, Base64.DEFAULT), Charsets.UTF_8)
                kartuPesan.addView(teks(
                    if (isi.length > 2000) isi.take(2000) + "\n…" else isi,
                    13f, false, warnaRedup
                ))
            } catch (e: Throwable) {
                // Pratinjau gagal, tombol simpan tetap jalan.
            }
        }
        val ukuran = att.optLong("size")
        kartuPesan.addView(teks(
            nama + if (ukuran > 0) " (" + UnduhanLogika.formatUkuran(ukuran) + ")" else "",
            13f, true, warnaTeal
        ))
        kartuPesan.addView(barisTombol(
            tombol("Simpan di HP", true) { simpanLampiran(att) },
            tombol("Buka") { bukaLampiran(att) },
            tombol("Bagikan") { bagikanLampiran(att) }
        ))
    }

    private fun simpanLampiran(att: JSONObject, sesudah: ((File) -> Unit)? = null) {
        val nama = att.optString("name").ifBlank { "lampiran" }
        val mime = att.optString("mime")
        val dataUrl = att.optString("dataUrl")
        val url = att.optString("url")
        if (dataUrl.isNotBlank()) {
            try {
                val berkas = pengelolaUnduhan.simpanDataUrl(dataUrl, nama, mime)
                berkasTerakhir = berkas
                mimeBerkasTerakhir = mime
                statusTeks.text = "Lampiran tersimpan: " + berkas.name
                sesudah?.invoke(berkas)
            } catch (e: Throwable) {
                statusTeks.text = "Lampiran gagal disimpan. " + (e.message ?: "")
            }
            return
        }
        if (url.startsWith("https://")) {
            statusTeks.text = "Mengunduh lampiran $nama."
            pengelolaUnduhan.unduhHttps(url, nama, "",
                onProgres = { diterima, total ->
                    runOnUiThread {
                        val persen = UnduhanLogika.persen(diterima, total)
                        statusTeks.text = "Mengunduh $nama" +
                            if (persen != null) " · $persen%" else " · " + UnduhanLogika.formatUkuran(diterima)
                    }
                },
                onSelesai = { berkas, galat ->
                    runOnUiThread {
                        if (berkas != null) {
                            berkasTerakhir = berkas
                            mimeBerkasTerakhir = mime
                            statusTeks.text = "Lampiran tersimpan: " + berkas.name
                            sesudah?.invoke(berkas)
                        } else {
                            statusTeks.text = galat ?: "Lampiran gagal diunduh."
                        }
                    }
                })
        }
    }

    private fun bukaLampiran(att: JSONObject) {
        simpanLampiran(att) { berkas ->
            try {
                pengelolaUnduhan.bukaBerkas(berkas, att.optString("mime"))
            } catch (e: Throwable) {
                statusTeks.text = "Tidak ada aplikasi untuk membuka berkas ini."
            }
        }
    }

    private fun bagikanLampiran(att: JSONObject) {
        simpanLampiran(att) { berkas ->
            try {
                pengelolaUnduhan.bagikanBerkas(berkas, att.optString("mime"))
            } catch (e: Throwable) {
                statusTeks.text = "Berkas gagal dibagikan."
            }
        }
    }


    /* ---------- Chat papan diskusi (1.0.45) ---------- */

    private fun warnaDariHex(hex: String?, cadangan: Int = warnaTeal): Int {
        if (hex.isNullOrBlank()) return cadangan
        return try { Color.parseColor(hex) } catch (e: Throwable) { cadangan }
    }

    /* Badan pesan dengan mention @nama berwarna teal tebal. */
    private fun teksMention(isi: String): TextView {
        val t = teks(isi, 14.5f)
        val rentang = SpannableString(isi)
        val nama = anggotaDaftar().map {
            it.optString("name").trim().split(Regex("\\s+")).firstOrNull()?.lowercase() ?: ""
        }.toSet() + setOf("semua", "all")
        Regex("@([A-Za-z0-9_.-]+)").findAll(isi).forEach { cocok ->
            if (cocok.groupValues[1].lowercase() in nama) {
                rentang.setSpan(
                    ForegroundColorSpan(warnaTealAktif),
                    cocok.range.first, cocok.range.last + 1,
                    Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
                )
                rentang.setSpan(
                    StyleSpan(Typeface.BOLD),
                    cocok.range.first, cocok.range.last + 1,
                    Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
                )
            }
        }
        t.text = rentang
        t.setLineSpacing(0f, 1.25f)
        return t
    }

    /* Kartu pesan papan diskusi: avatar robot di luar kartu,
       kartu lebar bergaris warna agent di kiri, nama tampil
       dengan peran tepat di bawahnya, waktu di kanan kepala
       kartu. Isi tambahan, lampiran, reaksi, dan tombol
       persetujuan ditambahkan pemanggil ke kolom isi. */
    private fun kartuPesanDiskusi(
        pengirim: JSONObject?,
        nama: String,
        peran: String,
        waktu: String,
        isi: String,
        warnaHex: String?
    ): Pair<LinearLayout, LinearLayout> {
        val baris = LinearLayout(this)
        baris.orientation = LinearLayout.HORIZONTAL
        baris.gravity = Gravity.TOP
        val paramsBaris = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        paramsBaris.bottomMargin = dp(16)
        baris.layoutParams = paramsBaris
        baris.addView(avatarDari(pengirim))

        val kartuLuar = LinearLayout(this)
        kartuLuar.orientation = LinearLayout.HORIZONTAL
        val latar = GradientDrawable()
        latar.setColor(warnaPermukaan)
        latar.cornerRadius = dp(16).toFloat()
        kartuLuar.background = latar
        kartuLuar.clipToOutline = true
        val paramsKartu = LinearLayout.LayoutParams(
            0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f
        )
        paramsKartu.leftMargin = dp(10)
        kartuLuar.layoutParams = paramsKartu

        val garis = View(this)
        garis.setBackgroundColor(warnaDariHex(warnaHex))
        garis.layoutParams = LinearLayout.LayoutParams(dp(4), ViewGroup.LayoutParams.MATCH_PARENT)
        kartuLuar.addView(garis)

        val isiKolom = LinearLayout(this)
        isiKolom.orientation = LinearLayout.VERTICAL
        isiKolom.setPadding(dp(16), dp(14), dp(16), dp(15))
        isiKolom.layoutParams = LinearLayout.LayoutParams(
            0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f
        )
        val kepala = LinearLayout(this)
        kepala.orientation = LinearLayout.HORIZONTAL
        kepala.gravity = Gravity.TOP
        val kolomNama = namaDanPeran(nama, peran)
        kepala.addView(kolomNama, LinearLayout.LayoutParams(
            0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f
        ))
        if (waktu.isNotBlank()) {
            val tWaktu = teks(waktu, 11.5f, false, warnaRedup)
            val paramsWaktu = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
            )
            paramsWaktu.leftMargin = dp(8)
            tWaktu.layoutParams = paramsWaktu
            kepala.addView(tWaktu)
        }
        isiKolom.addView(kepala)
        if (isi.isNotBlank()) {
            val tIsi = teksMention(isi)
            val paramsIsi = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            )
            paramsIsi.topMargin = dp(8)
            tIsi.layoutParams = paramsIsi
            isiKolom.addView(tIsi)
        }
        kartuLuar.addView(isiKolom)
        baris.addView(kartuLuar)
        return Pair(baris, isiKolom)
    }

    /* Strip balasan kutip di dalam kartu pesan. */
    private fun tambahKutipan(isiKolom: LinearLayout, kutipan: String) {
        if (kutipan.isBlank()) return
        val t = teks(kutipan, 12.5f, false, warnaRedup)
        val latar = GradientDrawable()
        latar.setColor(if (gelap) Color.parseColor("#383126") else Color.parseColor("#F3ECDD"))
        latar.cornerRadius = dp(8).toFloat()
        t.background = latar
        t.setPadding(dp(10), dp(7), dp(10), dp(7))
        val params = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        params.topMargin = dp(8)
        t.layoutParams = params
        isiKolom.addView(t)
    }

    /* Pil reaksi di bawah isi pesan. */
    private fun tambahReaksi(isiKolom: LinearLayout, reaksi: JSONArray?) {
        val daftar = daftarJson(reaksi)
        if (daftar.isEmpty()) return
        val baris = LinearLayout(this)
        baris.orientation = LinearLayout.HORIZONTAL
        val paramsBaris = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        paramsBaris.topMargin = dp(9)
        baris.layoutParams = paramsBaris
        daftar.forEachIndexed { i, r ->
            val emoji = r.optString("emoji")
            val jumlah = r.optJSONArray("members")?.length() ?: r.optInt("jumlah", 1)
            if (emoji.isBlank()) return@forEachIndexed
            val pil = teks("$emoji $jumlah", 12f, true, warnaTealAktif)
            val latar = GradientDrawable()
            latar.setColor(warnaPermukaan)
            latar.cornerRadius = dp(999).toFloat()
            latar.setStroke(dp(1), if (gelap) Color.parseColor("#4A3F30") else Color.parseColor("#E7DDCB"))
            pil.background = latar
            pil.setPadding(dp(11), dp(4), dp(11), dp(4))
            val params = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
            )
            if (i > 0) params.leftMargin = dp(6)
            pil.layoutParams = params
            baris.addView(pil)
        }
        isiKolom.addView(baris)
    }

    /* Kartu permintaan persetujuan menyatu di feed chat.
       memberId membatasi ke penanggung jawab itu untuk chat
       pribadi, null menampilkan semua yang menunggu. */
    private fun tambahKartuPersetujuan(memberId: Int?) {
        proyekDaftar()
            .filter { it.optString("status") == "menunggu" }
            .filter { memberId == null || it.optInt("memberId") == memberId }
            .forEach { p ->
                val penanggung = anggotaRiwayat(p.optInt("memberId"))
                val (baris, isiKolom) = kartuPesanDiskusi(
                    penanggung,
                    penanggung?.optString("name") ?: "Tim",
                    penanggung?.optString("role") ?: "Penanggung jawab",
                    "Menunggu persetujuan",
                    p.optString("nama") +
                        if (p.optString("kemajuan").isNotBlank())
                            "\n" + p.optString("kemajuan") else "",
                    penanggung?.optString("color")
                )
                isiKolom.addView(barisTombol(
                    tombol("Setujui", true) { putuskanProyek(p.optInt("id"), "setujui") },
                    tombol("Minta revisi") { putuskanProyek(p.optInt("id"), "revisi") }
                ))
                konten.addView(baris)
            }
    }

    /* ---------- Grup ---------- */

    private fun layarGrup() {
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
        // Pemilih grup hanya perlu bila grupnya lebih dari
        // satu. Satu grup cukup judul layar, tanpa tombol
        // duplikat yang dempet kartu di bawahnya.
        if (grupDaftar.size > 1) {
            val pemilih = LinearLayout(this)
            pemilih.orientation = LinearLayout.HORIZONTAL
            val paramsPemilih = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            )
            paramsPemilih.bottomMargin = dp(16)
            pemilih.layoutParams = paramsPemilih
            grupDaftar.forEachIndexed { i, g ->
                val t = pilPilihGrup(g.optString("name"), g.optInt("id") == grupId) {
                    grupId = g.optInt("id")
                    tampilkan()
                }
                val params = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                if (i > 0) params.leftMargin = dp(10)
                t.layoutParams = params
                pemilih.addView(t)
            }
            konten.addView(pemilih)
        }
        val pesanDaftar = daftarJson(
            snap.optJSONObject("pesanGrup")?.optJSONArray(grupId.toString())
        )
        if (pesanDaftar.isEmpty()) {
            konten.addView(teks("Belum ada pesan di grup ini.", 14f, false, warnaRedup))
        }
        pesanDaftar.forEach { pesan ->
            val dariBos = pesan.optString("senderType") == "owner"
            val pengirim = if (dariBos) snap.optJSONObject("owner") else anggotaRiwayat(pesan.optInt("memberId"))
            val (baris, isiKolom) = kartuPesanDiskusi(
                pengirim,
                if (dariBos) pengirim?.optString("name", "Bos") ?: "Bos"
                else pengirim?.optString("name") ?: "Anggota",
                if (dariBos) pengirim?.optString("role", "Pemilik") ?: "Pemilik"
                else pengirim?.optString("role") ?: "",
                formatWaktu(pesan.optLong("ts")),
                pesan.optString("body"),
                pengirim?.optString("color")
            )
            tambahKutipan(isiKolom, pesan.optString("kutipan"))
            tambahLampiran(isiKolom, pesan.optJSONObject("attachment"))
            tambahReaksi(isiKolom, pesan.optJSONArray("reaksi"))
            konten.addView(baris)
        }
        tambahKartuPersetujuan(null)
        if (lampiranMenunggu != null) {
            konten.addView(teks(
                "Lampiran siap: " + lampiranMenunggu!!.optString("name"),
                13f, true, warnaTeal
            ))
        }
        val (barisComposerGrup, kolom) = barisComposer(
            "Tulis pesan untuk " + grup.optString("name").ifBlank { "Grup Tim" },
            drafGrup
        ) { kolomKirim ->
            val isi = kolomKirim.text.toString().trim()
            if (isi.isEmpty() && lampiranMenunggu == null) return@barisComposer
            drafGrup = ""
            kolomKirim.setText("")
            val lampiran = lampiranMenunggu
            lampiranMenunggu = null
            if (desktopTerhubung) {
                val aksi = JSONObject()
                    .put("aksi", "kirim-grup")
                    .put("groupId", grupId)
                    .put("teks", isi)
                if (lampiran != null) aksi.put("attachment", lampiran)
                klien.kirimAksi(aksi)
            } else {
                val idGrup = grupId ?: 1
                dataLokal?.let { DataLokal.tambahPesanGrup(it, idGrup, isi, lampiran = lampiran) }
                simpanDataLokal()
                snapshot = dataLokal
                tampilkan()
            }
        }
        composerGrup = kolom
        konten.addView(barisComposerGrup)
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
        val kepalaChat = barisAgent(m, m.optString("name"), m.optString("role"))
        val paramsKepalaChat = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        paramsKepalaChat.bottomMargin = dp(16)
        kepalaChat.layoutParams = paramsKepalaChat
        konten.addView(kepalaChat)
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
            val pengirim = when (dari) {
                "bos" -> snap.optJSONObject("owner")
                "agent" -> m
                else -> null
            }
            val (baris, isiKolom) = kartuPesanDiskusi(
                pengirim,
                when (dari) {
                    "bos" -> pengirim?.optString("name", "Bos") ?: "Bos"
                    "agent" -> m.optString("name")
                    else -> "Sistem"
                },
                when (dari) {
                    "bos" -> pengirim?.optString("role", "Pemilik") ?: "Pemilik"
                    "agent" -> m.optString("role")
                    else -> "Catatan"
                },
                formatWaktu(pesan.optLong("ts")),
                pesan.optString("isi"),
                pengirim?.optString("color")
            )
            tambahKutipan(isiKolom, pesan.optString("kutipan"))
            tambahLampiran(isiKolom, pesan.optJSONObject("attachment"))
            tambahReaksi(isiKolom, pesan.optJSONArray("reaksi"))
            konten.addView(baris)
        }
        tambahKartuPersetujuan(memberId)
        if (lampiranMenunggu != null) {
            konten.addView(teks(
                "Lampiran siap: " + lampiranMenunggu!!.optString("name"),
                13f, true, warnaTeal
            ))
        }
        val (barisComposerPribadi, kolom) = barisComposer(
            "Tulis pesan untuk " + m.optString("name").ifBlank { "agent" },
            drafPribadi
        ) { kolomKirim ->
            val isi = kolomKirim.text.toString().trim()
            if (isi.isEmpty() && lampiranMenunggu == null) return@barisComposer
            drafPribadi = ""
            kolomKirim.setText("")
            val lampiran = lampiranMenunggu
            lampiranMenunggu = null
            if (desktopTerhubung) {
                val aksi = JSONObject()
                    .put("aksi", "kirim-pribadi")
                    .put("memberId", memberId)
                    .put("teks", isi)
                if (lampiran != null) aksi.put("attachment", lampiran)
                klien.kirimAksi(aksi)
            } else {
                dataLokal?.let { DataLokal.tambahPesanPribadi(it, memberId, isi, lampiran = lampiran) }
                simpanDataLokal()
                snapshot = dataLokal
                tampilkan()
            }
        }
        composerPribadi = kolom
        konten.addView(barisComposerPribadi)
    }

    /* ---------- Pengaturan ---------- */

    private fun bagianTema() {
        judulBagian("Tema")
        val baris = LinearLayout(this)
        baris.orientation = LinearLayout.HORIZONTAL
        val paramsBaris = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        paramsBaris.bottomMargin = dp(14)
        baris.layoutParams = paramsBaris
        listOf("terang" to "Terang", "gelap" to "Gelap", "sistem" to "Sistem")
            .forEachIndexed { i, (mode, label) ->
                val t = tombol(label, penyimpanan.temaMode == mode) {
                    penyimpanan.temaMode = mode
                    terapkanTema(mode)
                    recreate()
                }
                val params = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                if (i > 0) params.leftMargin = dp(10)
                t.layoutParams = params
                baris.addView(t)
            }
        konten.addView(baris)
    }


    /* ---------- Pembaruan dan unduhan dalam aplikasi ---------- */

    private fun versiTerpasang(): String = try {
        packageManager.getPackageInfo(packageName, 0).versionName ?: ""
    } catch (e: Throwable) {
        ""
    }

    /* Cek versi terbaru di GitHub Releases, unduh APK di
       dalam aplikasi dengan progres, lalu pasang lewat
       installer sistem. Repo masih privat, token GitHub
       opsional tersimpan terenkripsi di HP dan tidak pernah
       tampil lagi sesudah disimpan. */
    private fun bagianPembaruan() {
        judulBagian("Pembaruan")
        val k = kartu()
        k.addView(teks("Versi terpasang " + versiTerpasang(), 15f, true))
        k.addView(teks(statusPembaruan, 13f, false, warnaRedup))
        val tokenAda = penyimpanan.ambilTokenGithub().isNotBlank()
        k.addView(teks(
            if (tokenAda) {
                "Token GitHub tersimpan terenkripsi di HP ini."
            } else {
                "Repo KumpulMuse masih privat. Tanpa token GitHub, cek " +
                    "pembaruan akan gagal. Isi token bila punya, token " +
                    "tersimpan terenkripsi di HP dan tidak ditampilkan lagi."
            },
            13f, false, warnaRedup
        ))
        val kolomToken = EditText(this)
        kolomToken.hint = if (tokenAda) "Token baru untuk mengganti" else "Token GitHub"
        kolomToken.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        k.addView(kolomToken)
        k.addView(barisTombol(
            tombol("Simpan token", true) {
                val token = kolomToken.text.toString().trim()
                if (token.isNotEmpty()) {
                    penyimpanan.simpanTokenGithub(token)
                    kolomToken.setText("")
                    statusPembaruan = "Token tersimpan. Tekan Cek pembaruan."
                    tampilkan()
                }
            },
            tombol("Hapus token") {
                penyimpanan.hapusTokenGithub()
                statusPembaruan = "Token dihapus dari HP ini."
                tampilkan()
            }
        ))
        k.addView(tombol("Cek pembaruan", true) { cekPembaruan() })
        if (urlApkTerbaru.isNotBlank()) {
            k.addView(tombol("Unduh APK pembaruan", true) { unduhApkPembaruan() })
        }
        val bar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal)
        bar.max = 100
        bar.progress = 0
        bar.visibility = View.GONE
        progresBar = bar
        k.addView(bar)
        val progres = teks("", 13f, false, warnaRedup)
        progresTeks = progres
        k.addView(progres)
        if (berkasApkSiap != null) {
            k.addView(teks(
                "APK siap dipasang: " + berkasApkSiap!!.name,
                13f, true, warnaHijau
            ))
            k.addView(tombol("Pasang", true) { pasangApkSiap() })
        }
        konten.addView(k)
    }

    private fun cekPembaruan() {
        statusPembaruan = "Mengecek GitHub Releases."
        tampilkan()
        Thread {
            var hasilTeks: String
            try {
                val token = penyimpanan.ambilTokenGithub()
                val koneksi = (URL(
                    "https://api.github.com/repos/robbysaifulrahman/kumpulmuse/releases/latest"
                ).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 30000
                    readTimeout = 30000
                    setRequestProperty("Accept", "application/vnd.github+json")
                    setRequestProperty("User-Agent", "KumpulMuse Android")
                    if (token.isNotBlank()) {
                        setRequestProperty("Authorization", "Bearer $token")
                    }
                }
                val kode = koneksi.responseCode
                if (kode == 401 || kode == 403 || kode == 404) {
                    hasilTeks = "Cek pembaruan gagal. Repo masih privat, " +
                        "token GitHub yang punya akses ke repo dibutuhkan. " +
                        "Isi token di atas lalu cek lagi."
                    versiTerbaru = ""
                    urlApkTerbaru = ""
                    namaApkTerbaru = ""
                } else if (kode !in 200..299) {
                    hasilTeks = "Cek pembaruan gagal, GitHub menjawab $kode."
                } else {
                    val isi = koneksi.inputStream.bufferedReader().readText()
                    val hasil = UnduhanLogika.parseRilis(JSONObject(isi), versiTerpasang())
                    versiTerbaru = hasil.versi
                    namaApkTerbaru = hasil.namaApk
                    urlApkTerbaru = if (hasil.adaBaru) hasil.urlApk else ""
                    hasilTeks = when {
                        hasil.adaBaru && hasil.urlApk.isNotBlank() ->
                            "Versi " + hasil.versi + " tersedia. Tekan Unduh APK pembaruan, " +
                                "unduhannya jalan di dalam aplikasi."
                        hasil.adaBaru ->
                            "Versi " + hasil.versi + " tersedia, tetapi rilis itu " +
                                "tidak membawa aset APK."
                        else -> "Sudah versi terbaru, " + versiTerpasang() + "."
                    }
                }
            } catch (e: Throwable) {
                hasilTeks = "Cek pembaruan gagal. Periksa koneksi internet, lalu coba lagi."
            }
            runOnUiThread {
                statusPembaruan = hasilTeks
                if (tabAktif == "pengaturan") tampilkan()
            }
        }.start()
    }

    private fun unduhApkPembaruan() {
        if (urlApkTerbaru.isBlank()) return
        progresBar?.visibility = View.VISIBLE
        progresBar?.progress = 0
        progresTeks?.text = "Mengunduh " + namaApkTerbaru + "."
        pengelolaUnduhan.unduhHttps(
            urlApkTerbaru,
            namaApkTerbaru,
            penyimpanan.ambilTokenGithub(),
            onProgres = { diterima, total ->
                runOnUiThread {
                    val persen = UnduhanLogika.persen(diterima, total)
                    if (persen != null) progresBar?.progress = persen
                    progresTeks?.text = "Mengunduh " + namaApkTerbaru + " · " +
                        if (persen != null) {
                            "$persen% (" + UnduhanLogika.formatUkuran(diterima) +
                                " dari " + UnduhanLogika.formatUkuran(total) + ")"
                        } else {
                            UnduhanLogika.formatUkuran(diterima)
                        }
                }
            },
            onSelesai = { berkas, galat ->
                runOnUiThread {
                    if (berkas != null) {
                        berkasApkSiap = berkas
                        berkasTerakhir = berkas
                        mimeBerkasTerakhir = "application/vnd.android.package-archive"
                        statusPembaruan = "APK versi " + versiTerbaru +
                            " selesai diunduh. Tekan Pasang untuk memasangnya."
                    } else {
                        statusPembaruan = galat ?: "Unduhan APK gagal."
                    }
                    if (tabAktif == "pengaturan") tampilkan()
                }
            }
        )
    }

    private fun pasangApkSiap() {
        val berkas = berkasApkSiap ?: return
        try {
            val pesan = pengelolaUnduhan.pasangApk(berkas)
            if (pesan != null) {
                statusPembaruan = pesan
                tampilkan()
            }
        } catch (e: Throwable) {
            statusPembaruan = "Installer tidak bisa dibuka. " + (e.message ?: "")
            tampilkan()
        }
    }

    /* Unduh berkas https apa pun di dalam aplikasi, hasilnya
       bisa dibuka dan dibagikan tanpa browser. */
    private fun bagianUnduhan() {
        judulBagian("Unduhan")
        val k = kartu()
        k.addView(teks(
            "Unduh berkas dari alamat https langsung di aplikasi. Hasilnya " +
                "tersimpan di folder unduhan KumpulMuse di HP ini.",
            13f, false, warnaRedup
        ))
        val kolomUrl = EditText(this)
        kolomUrl.hint = "Alamat https berkas"
        kolomUrl.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
        k.addView(kolomUrl)
        k.addView(tombol("Unduh berkas", true) {
            val url = kolomUrl.text.toString().trim()
            if (!url.startsWith("https://")) {
                statusTeks.text = "Alamat harus diawali https://"
                return@tombol
            }
            progresBar?.visibility = View.VISIBLE
            pengelolaUnduhan.unduhHttps(url, "", "",
                onProgres = { diterima, total ->
                    runOnUiThread {
                        val persen = UnduhanLogika.persen(diterima, total)
                        if (persen != null) progresBar?.progress = persen
                        progresTeks?.text = "Mengunduh berkas · " +
                            if (persen != null) "$persen%" else UnduhanLogika.formatUkuran(diterima)
                    }
                },
                onSelesai = { berkas, galat ->
                    runOnUiThread {
                        if (berkas != null) {
                            berkasTerakhir = berkas
                            mimeBerkasTerakhir = ""
                            statusTeks.text = "Unduhan selesai: " + berkas.name
                        } else {
                            statusTeks.text = galat ?: "Unduhan gagal."
                        }
                        if (tabAktif == "pengaturan") tampilkan()
                    }
                })
        })
        if (berkasTerakhir != null) {
            k.addView(teks(
                "Berkas terakhir: " + berkasTerakhir!!.name,
                13f, true, warnaTeal
            ))
            k.addView(barisTombol(
                tombol("Buka berkas", true) {
                    try {
                        pengelolaUnduhan.bukaBerkas(berkasTerakhir!!, mimeBerkasTerakhir)
                    } catch (e: Throwable) {
                        statusTeks.text = "Tidak ada aplikasi untuk membuka berkas ini."
                    }
                },
                tombol("Bagikan") {
                    try {
                        pengelolaUnduhan.bagikanBerkas(berkasTerakhir!!, mimeBerkasTerakhir)
                    } catch (e: Throwable) {
                        statusTeks.text = "Berkas gagal dibagikan."
                    }
                }
            ))
        }
        konten.addView(k)
    }

    private fun layarPengaturan() {
        judulBagian("Pengaturan", "pengaturan")
        bagianKoneksiDesktop()
        bagianPembaruan()
        bagianUnduhan()
        bagianTema()
        val tentang = kartu()
        val barisTentang = LinearLayout(this)
        barisTentang.orientation = LinearLayout.HORIZONTAL
        barisTentang.gravity = Gravity.CENTER_VERTICAL
        barisTentang.addView(logoView(40))
        val judulTentang = teks("Tentang", 15f, true)
        val judulTentangParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        judulTentangParams.leftMargin = dp(12)
        barisTentang.addView(judulTentang, judulTentangParams)
        tentang.addView(barisTentang)
        tentang.addView(jarakAtas(teks(
            "KumpulMuse Android bisa dipakai dengan data lokal di HP ini. " +
                "Menghubungkan desktop bersifat opsional. Sesudah terhubung, data " +
                "dan balasan agent datang dari desktop, dan sesi login akun Muse " +
                "tetap di desktop. Ikon menu memakai Uicons by Flaticon, " +
                "https://www.flaticon.com/uicons",
            13f, false, warnaRedup
        ), 10))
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

    override fun onHasilAksi(ok: Boolean, pesan: String) {
        runOnUiThread {
            // Hasil tambah, ubah, hapus agent dari desktop.
            // Penolakan desktop tampil apa adanya di status.
            statusTeks.text = pesan
            if (!ok) {
                AlertDialog.Builder(this)
                    .setTitle("Desktop menolak")
                    .setMessage(pesan)
                    .setPositiveButton("Oke", null)
                    .show()
            }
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
