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
import android.net.Uri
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
import android.view.animation.AlphaAnimation
import android.view.animation.Animation
import android.view.animation.TranslateAnimation
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.util.Base64
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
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
    private val pluginToolTerbuka = mutableSetOf<Int>()
    private var chatMemberId: Int? = null
    private var grupTerbuka = false
    private var grupId: Int? = null
    private var filterKategoriId: Int? = null
    private var dialogKategori: AlertDialog? = null
    private var sudahPasang = false
    private var memindai = false
    private var panelAnggotaAndroid = true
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
    private val warnaLatar get() = if (gelap) Color.parseColor("#000000") else Color.parseColor("#F7F1E5")
    private val warnaPermukaan get() = if (gelap) Color.parseColor("#111111") else Color.WHITE
    private val warnaTeks get() = if (gelap) Color.parseColor("#F2F2F2") else Color.parseColor("#2B2118")
    private val warnaRedup get() = if (gelap) Color.parseColor("#B8B8B8") else Color.parseColor("#7A6A58")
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
            filterKategoriId = savedInstanceState.getInt("filterKategoriId", -1).takeIf { it >= 0 }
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
        outState.putInt("filterKategoriId", filterKategoriId ?: -1)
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
                if (data.optJSONArray("members") != null) {
                    return DataLokal.normalisasiKategori(data)
                }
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
        latarBar.setStroke(dp(1), if (gelap) Color.parseColor("#2A2A2A") else Color.parseColor("#E7DCC8"))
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
                "kanban" -> layarKanban()
                "sesi" -> layarSesi()
                "skill" -> layarSkill()
                "plugin" -> layarPlugin()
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
            Triple("kanban", "kanban", "Kanban"),
            Triple("sesi", "sesi", "Sesi"),
            Triple("skill", "skill", "Skill"),
            Triple("plugin", "plugin", "Plugin"),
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
            val lencanaJumlah = lencanaTabAndroid(id)
            if (lencanaJumlah > 0) {
                val lencana = teks(
                    if (lencanaJumlah > 99) "99+" else lencanaJumlah.toString(),
                    10f, true, Color.WHITE
                )
                lencana.gravity = Gravity.CENTER
                val latarLencana = GradientDrawable()
                latarLencana.setColor(Color.parseColor("#EF4444"))
                latarLencana.cornerRadius = dp(9).toFloat()
                lencana.background = latarLencana
                lencana.setPadding(dp(5), dp(1), dp(5), dp(1))
                val paramsLencana = FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, dp(18), Gravity.TOP or Gravity.END
                )
                paramsLencana.topMargin = dp(2)
                paramsLencana.rightMargin = dp(4)
                tombol.addView(lencana, paramsLencana)
            }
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


    /* Lencana navigasi bawah ala Discord (1.0.69): tugas aktif,
       usulan sesi, persetujuan plugin, pesan belum dibaca. */
    private fun lencanaTabAndroid(id: String): Int {
        val snap = snapshot ?: return 0
        return when (id) {
            "kanban" -> daftarJson(snap.optJSONArray("tasks"))
                .count { it.optString("kolom") != "selesai" }
            "sesi" -> daftarJson(snap.optJSONArray("sessions"))
                .count { it.optString("persetujuan") == "menunggu" }
            "plugin" -> daftarJson(snap.optJSONArray("pluginApprovals")).size
            "anggota" -> {
                val unread = snap.optJSONObject("discord")?.optJSONObject("unread")
                var total = 0
                unread?.keys()?.forEach { total += unread.optInt(it) }
                total
            }
            else -> 0
        }
    }

    /* Tab Chat Kanban Berkas Laporan di kepala chat (1.0.69). */
    private fun barisTabChatAndroid(): LinearLayout {
        val baris = LinearLayout(this)
        baris.orientation = LinearLayout.HORIZONTAL
        val params = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        params.bottomMargin = dp(14)
        baris.layoutParams = params
        listOf("Chat", "Kanban", "Berkas", "Laporan").forEachIndexed { i, label ->
            val pil = pilPilihGrup(label, label == "Chat") {
                when (label) {
                    "Kanban" -> { tabAktif = "kanban"; grupTerbuka = false; chatMemberId = null; tampilkan() }
                    "Laporan" -> { tabAktif = "monitor"; grupTerbuka = false; chatMemberId = null; tampilkan() }
                    "Berkas" -> {
                        AlertDialog.Builder(this)
                            .setTitle("Berkas")
                            .setMessage("Berkas tampil sebagai lampiran di chat. Cari nama berkas lewat pencarian Ctrl K di desktop.")
                            .setPositiveButton("Oke", null)
                            .show()
                    }
                }
            }
            val p = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            if (i > 0) p.leftMargin = dp(8)
            pil.layoutParams = p
            baris.addView(pil)
        }
        return baris
    }

    /* Daftar terkelompok ala Discord di layar Anggota (1.0.69):
       belum dibaca, pin, mention, draf, tersimpan dari snapshot. */
    private fun daftarDiscordAndroid() {
        val discord = snapshot?.optJSONObject("discord") ?: return
        val unread = discord.optJSONObject("unread")
        val pins = discord.optJSONArray("pins")
        val mentions = daftarJson(discord.optJSONArray("mentions"))
            .count { !it.optBoolean("dibaca") }
        val drafts = discord.optJSONObject("drafts")
        val saved = daftarJson(discord.optJSONArray("saved")).size
        var totalBelum = 0
        unread?.keys()?.forEach { totalBelum += unread.optInt(it) }
        if (totalBelum == 0 && (pins == null || pins.length() == 0) &&
            mentions == 0 && saved == 0 && (drafts == null || drafts.length() == 0)) return
        judulBagian("Belum dibaca dan pin")
        val k = kartu()
        k.addView(teks(
            "Belum dibaca " + totalBelum + " · Pin " + (pins?.length() ?: 0) +
                " · Mention " + mentions + " · Draf " + (drafts?.length() ?: 0) +
                " · Tersimpan " + saved,
            13f, false, warnaRedup
        ))
        if (pins != null) {
            for (i in 0 until pins.length()) {
                val kunci = pins.optString(i)
                val bagian = kunci.split(":")
                if (bagian.size != 2) continue
                val id = bagian[1].toIntOrNull() ?: continue
                val nama = if (bagian[0] == "grup") {
                    daftarJson(snapshot?.optJSONArray("groups"))
                        .firstOrNull { it.optInt("id") == id }?.optString("name") ?: "Grup"
                } else anggota(id)?.optString("name") ?: "Agent"
                k.addView(tombol("📌 " + nama) {
                    if (bagian[0] == "grup") {
                        grupId = id; grupTerbuka = true; chatMemberId = null
                    } else {
                        chatMemberId = id; grupTerbuka = false
                    }
                    tampilkan()
                })
            }
        }
        konten.addView(k)
    }

    /* ---------- Pembantu tampilan ---------- */

    private fun teks(isi: String, ukuran: Float, tebal: Boolean = false, warna: Int = warnaTeks): TextView {
        val t = TextView(this)
        t.text = isi
        t.textSize = ukuran
        t.setTextColor(warna)
        t.setLineSpacing(0f, 1.38f)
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

    /* Standar kolom form Android (1.0.73): tinggi, padding,
       dan jarak dari label sama di dialog dan Pengaturan. */
    private fun rapikanKolomForm(e: EditText, jarakAtasDp: Int = 10): EditText {
        e.textSize = 15f
        e.minHeight = dp(52)
        e.minimumHeight = dp(52)
        e.setPadding(dp(16), dp(12), dp(16), dp(12))
        val latar = GradientDrawable()
        latar.setColor(warnaPermukaan)
        latar.cornerRadius = dp(14).toFloat()
        latar.setStroke(dp(1), if (gelap) Color.parseColor("#2A2A2A") else Color.parseColor("#E7DDCB"))
        e.background = latar
        val params = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        params.topMargin = dp(jarakAtasDp)
        e.layoutParams = params
        return e
    }

    private fun kartu(): LinearLayout {
        val k = LinearLayout(this)
        k.orientation = LinearLayout.VERTICAL
        k.setPadding(dp(20), dp(20), dp(20), dp(20))
        val latar = GradientDrawable()
        latar.setColor(warnaPermukaan)
        latar.cornerRadius = dp(16).toFloat()
        k.background = latar
        val params = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        params.bottomMargin = dp(18)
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
        b.setSingleLine(true)
        b.textSize = 14f
        b.minHeight = dp(48)
        b.minimumHeight = dp(48)
        b.setPadding(dp(16), dp(10), dp(16), dp(10))
        val params = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        params.topMargin = dp(10)
        params.bottomMargin = dp(10)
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
        paramsBaris.topMargin = dp(10)
        paramsBaris.bottomMargin = dp(10)
        baris.layoutParams = paramsBaris
        tombol.forEachIndexed { i, t ->
            val params = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            if (i > 0) params.leftMargin = dp(12)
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
            latar.setStroke(dp(1), if (gelap) Color.parseColor("#2A2A2A") else Color.parseColor("#E7DDCB"))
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
            latar.setStroke(dp(1), if (gelap) Color.parseColor("#2A2A2A") else Color.parseColor("#E7DDCB"))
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
        val lampiran = LinearLayout(this)
        lampiran.orientation = LinearLayout.HORIZONTAL
        lampiran.gravity = Gravity.CENTER
        lampiran.minimumHeight = dp(48)
        lampiran.setPadding(dp(14), 0, dp(16), 0)
        val latarLampiran = GradientDrawable()
        latarLampiran.setColor(warnaPermukaan)
        latarLampiran.cornerRadius = dp(999).toFloat()
        latarLampiran.setStroke(dp(1), if (gelap) Color.parseColor("#2A2A2A") else Color.parseColor("#E7DDCB"))
        lampiran.background = latarLampiran
        lampiran.isClickable = true
        lampiran.isFocusable = true
        lampiran.contentDescription = "Lampirkan berkas"
        lampiran.addView(ikonComposer("lampiran", warnaTealAktif))
        val teksLampiran = teks("Lampirkan", 14f, true, warnaTealAktif)
        teksLampiran.setSingleLine(true)
        val paramsTeksLampiran = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        paramsTeksLampiran.leftMargin = dp(8)
        lampiran.addView(teksLampiran, paramsTeksLampiran)
        lampiran.setOnClickListener { pilihLampiran() }
        baris.addView(lampiran, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, dp(48)
        ))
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
        latar.setStroke(dp(1), if (gelap) Color.parseColor("#2A2A2A") else Color.parseColor("#E7DDCB"))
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
        params.topMargin = dp(22)
        params.bottomMargin = dp(14)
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

    /* Indikator agent sedang bekerja dari snapshot desktop
       (1.0.65). Urutan tampil mengikuti urutan mulai bekerja
       yang dikirim desktop. Gelembung chat, kartu Anggota,
       dan kartu anggota grup memakai keadaan yang sama. */
    private fun indikatorKerjaDaftar(
        konteks: String? = null,
        groupId: Int? = null,
        memberId: Int? = null
    ): List<JSONObject> = daftarJson(snapshot?.optJSONArray("indikatorKerja"))
        .filter { konteks == null || it.optString("konteks") == konteks }
        .filter { groupId == null || it.optInt("groupId", -1) == groupId }
        .filter { memberId == null || it.optInt("memberId", -1) == memberId }
        .sortedBy { it.optInt("urutan", Int.MAX_VALUE) }

    private fun indikatorUtama(memberId: Int): JSONObject? {
        val daftar = indikatorKerjaDaftar(memberId = memberId)
        return daftar.firstOrNull { it.optString("keadaan") != "gagal" }
            ?: daftar.firstOrNull()
    }

    private fun titikBerdenyut(warna: Int, ukuran: Int = 8): View {
        val titik = View(this)
        val latar = GradientDrawable()
        latar.shape = GradientDrawable.OVAL
        latar.setColor(warna)
        titik.background = latar
        titik.layoutParams = LinearLayout.LayoutParams(dp(ukuran), dp(ukuran))
        val animasi = AlphaAnimation(1f, 0.3f)
        animasi.duration = 550
        animasi.repeatMode = Animation.REVERSE
        animasi.repeatCount = Animation.INFINITE
        titik.startAnimation(animasi)
        return titik
    }

    private fun barisStatusKerja(m: JSONObject): View? {
        val entri = indikatorUtama(m.optInt("id")) ?: return null
        val gagal = entri.optString("keadaan") == "gagal"
        val baris = LinearLayout(this)
        baris.orientation = LinearLayout.HORIZONTAL
        baris.gravity = Gravity.CENTER_VERTICAL
        val params = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        params.topMargin = dp(8)
        baris.layoutParams = params
        baris.addView(titikBerdenyut(
            if (gagal) Color.parseColor("#B3261E") else Color.parseColor("#176B45")
        ))
        val t = teks(
            entri.optString("teks"),
            12.5f, true,
            if (gagal) Color.parseColor("#B3261E") else warnaTealAktif
        )
        val paramsTeks = LinearLayout.LayoutParams(
            0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f
        )
        paramsTeks.leftMargin = dp(7)
        t.layoutParams = paramsTeks
        baris.addView(t)
        return baris
    }

    private fun gelembungIndikatorKerja(entri: JSONObject) {
        val m = anggota(entri.optInt("memberId")) ?: return
        val gagal = entri.optString("keadaan") == "gagal"
        val (baris, isiKolom) = kartuPesanDiskusi(
            m,
            m.optString("name"),
            m.optString("role"),
            if (gagal) "Gagal" else "Sedang bekerja",
            entri.optString("teks"),
            m.optString("color")
        )
        if (!gagal) {
            val titikBaris = LinearLayout(this)
            titikBaris.orientation = LinearLayout.HORIZONTAL
            titikBaris.gravity = Gravity.CENTER_VERTICAL
            val paramsTitik = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
            )
            paramsTitik.topMargin = dp(10)
            titikBaris.layoutParams = paramsTitik
            repeat(3) { indeks ->
                val titik = View(this)
                val latar = GradientDrawable()
                latar.shape = GradientDrawable.OVAL
                latar.setColor(warnaTeal)
                titik.background = latar
                val paramsSatu = LinearLayout.LayoutParams(dp(7), dp(7))
                if (indeks > 0) paramsSatu.leftMargin = dp(5)
                titik.layoutParams = paramsSatu
                val lompat = TranslateAnimation(0f, 0f, 0f, -dp(4).toFloat())
                lompat.duration = 420
                lompat.startOffset = indeks * 140L
                lompat.repeatMode = Animation.REVERSE
                lompat.repeatCount = Animation.INFINITE
                titik.startAnimation(lompat)
                titikBaris.addView(titik)
            }
            isiKolom.addView(titikBaris)
        }
        konten.addView(baris)
    }

    /* Blok Kuota Token dari snapshot desktop (1.0.59). Angka
       dibaca desktop dari halaman akun agent, HP hanya
       menampilkan. Provider API tanpa angka karangan. */
    private fun blokKuotaAndroid(m: JSONObject): View {
        val blok = LinearLayout(this)
        blok.orientation = LinearLayout.VERTICAL
        blok.setPadding(dp(12), dp(12), dp(12), dp(12))
        val latar = GradientDrawable()
        latar.setColor(if (gelap) Color.parseColor("#0D2B28") else Color.parseColor("#D9EFE9"))
        latar.cornerRadius = dp(14).toFloat()
        blok.background = latar
        val paramsBlok = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        paramsBlok.topMargin = dp(12)
        blok.layoutParams = paramsBlok
        if (m.optString("kind") == "api") {
            blok.addView(teks("Kuota Token • Provider API", 13.5f, true))
            blok.addView(jarakAtas(teks("Pemakaian mengikuti provider.", 12f, false, warnaRedup), 4))
            return blok
        }
        val kuota = m.optJSONObject("kuota")
        if (kuota == null) {
            blok.addView(teks("Kuota Token", 13.5f, true))
            blok.addView(jarakAtas(teks("Kuota belum terbaca.", 12f, false, warnaRedup), 4))
            return blok
        }
        val paket = kuota.optString("paket")
        val syncAt = kuota.optLong("syncAt")
        val kepala = StringBuilder("Kuota Token")
        if (paket.isNotBlank()) kepala.append(" • ").append(paket)
        if (syncAt > 0) kepala.append(" • Sync ").append(formatWaktu(syncAt))
        blok.addView(teks(kepala.toString(), 13.5f, true))
        fun barisKuota(label: String, bagian: JSONObject?, keterangan: String) {
            if (bagian == null) return
            val persen = bagian.optDouble("persen", -1.0)
            if (persen < 0) return
            val persenTeks = if (persen % 1.0 == 0.0) persen.toInt().toString()
                else persen.toString().replace('.', ',')
            val barisTeks = label + " " + persenTeks + "% used" +
                if (keterangan.isNotBlank()) " • " + keterangan else ""
            blok.addView(jarakAtas(teks(barisTeks, 12.5f, false), 8))
            val rel = FrameLayout(this)
            val latarRel = GradientDrawable()
            latarRel.setColor(warnaPermukaan)
            latarRel.cornerRadius = dp(999).toFloat()
            rel.background = latarRel
            val paramsRel = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(7)
            )
            paramsRel.topMargin = dp(4)
            rel.layoutParams = paramsRel
            val isi = View(this)
            val latarIsi = GradientDrawable()
            latarIsi.setColor(when {
                persen >= 85 -> Color.parseColor("#B3261E")
                persen >= 60 -> warnaOranye
                else -> Color.parseColor("#176B45")
            })
            latarIsi.cornerRadius = dp(999).toFloat()
            isi.background = latarIsi
            rel.addView(isi)
            rel.post {
                val lebar = (rel.width * persen.coerceIn(2.0, 100.0) / 100.0).toInt()
                isi.layoutParams = FrameLayout.LayoutParams(lebar, dp(7))
            }
            blok.addView(rel)
        }
        val weekly = kuota.optJSONObject("weekly")
        barisKuota("Weekly", weekly,
            weekly?.optString("reset")?.takeIf { it.isNotBlank() }?.let { "Reset " + it } ?: "")
        val additional = kuota.optJSONObject("additional")
        barisKuota("Additional • Permanen", additional,
            additional?.optString("sisa")?.takeIf { it.isNotBlank() }?.let { "sisa " + it } ?: "")
        return blok
    }

    private fun formatWaktu(ts: Long): String {
        if (ts <= 0) return ""
        return SimpleDateFormat("d MMM HH.mm", Locale("id", "ID")).format(Date(ts))
    }

    /* ---------- Data snapshot ---------- */

    private fun anggotaDaftar(): List<JSONObject> =
        daftarJson(snapshot?.optJSONArray("members"))

    private fun kategoriDaftar(): List<JSONObject> =
        daftarJson(snapshot?.optJSONArray("categories"))

    private fun kategoriAktif(): JSONObject? =
        kategoriDaftar().firstOrNull { it.optInt("id") == filterKategoriId }

    private fun namaKategoriAgent(m: JSONObject): List<String> {
        val ids = DataLokal.idsDariJson(m.optJSONArray("categoryIds")).toSet()
        return kategoriDaftar()
            .filter { ids.contains(it.optInt("id")) }
            .map { it.optString("name") }
    }

    private fun agentTampilFilter(daftar: List<JSONObject>): List<JSONObject> =
        daftar.filter { DataLokal.agentDalamKategori(it, filterKategoriId) }

    /* Pil filter kategori yang sama di Anggota dan Grup Tim.
       Semua selalu ada, tiap kategori membawa jumlah agent.
       Filter hanya mengatur daftar yang tampil. */
    private fun barisFilterKategori(): View {
        if (filterKategoriId != null && kategoriAktif() == null) filterKategoriId = null
        val semua = anggotaDaftar()
        val gulirPil = HorizontalScrollView(this)
        gulirPil.isHorizontalScrollBarEnabled = false
        val baris = LinearLayout(this)
        baris.orientation = LinearLayout.HORIZONTAL
        baris.setPadding(0, dp(4), 0, dp(8))
        fun tambahPil(label: String, id: Int?, jumlah: Int) {
            val aktif = filterKategoriId == id
            val pil = pilPilihGrup("$label $jumlah", aktif) {
                filterKategoriId = id
                tampilkan()
            }
            pil.contentDescription = "Filter kategori $label, $jumlah agent"
            val params = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
            )
            if (baris.childCount > 0) params.leftMargin = dp(8)
            baris.addView(pil, params)
        }
        tambahPil("Semua", null, semua.size)
        kategoriDaftar().forEach { k ->
            val id = k.optInt("id")
            tambahPil(
                k.optString("name"), id,
                semua.count { DataLokal.agentDalamKategori(it, id) }
            )
        }
        gulirPil.addView(baris)
        val params = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        params.bottomMargin = dp(8)
        gulirPil.layoutParams = params
        return gulirPil
    }

    private fun kolomTeksDialog(petunjuk: String, isi: String): EditText {
        val e = EditText(this)
        e.hint = petunjuk
        e.setText(isi)
        return rapikanKolomForm(e, 10)
    }

    /* Kelola kategori dari HP. Mode lokal tersimpan di HP.
       Saat terhubung, perubahan diteruskan ke desktop dan
       snapshot berikutnya mencerminkan hasilnya. */
    private fun dialogKelolaKategori(pesan: String = "") {
        dialogKategori?.dismiss()
        val gulirDialog = ScrollView(this)
        val kolom = LinearLayout(this)
        kolom.orientation = LinearLayout.VERTICAL
        kolom.setPadding(dp(20), dp(8), dp(20), dp(8))
        gulirDialog.addView(kolom)
        if (pesan.isNotBlank()) {
            kolom.addView(teks(pesan, 13f, true, warnaTeal))
        }
        kolom.addView(jarakAtas(teks(
            "Kategori bisa ditambah, diganti nama, dan dihapus. " +
                "Menghapus kategori hanya melepas label dari agent, agentnya tetap ada.",
            13f, false, warnaRedup
        ), 8))
        val semua = anggotaDaftar()
        kategoriDaftar().forEach { k ->
            val id = k.optInt("id")
            val jumlah = semua.count { DataLokal.agentDalamKategori(it, id) }
            kolom.addView(jarakAtas(teks(
                k.optString("name") + " · $jumlah agent", 14f, true
            ), 14))
            val kolomNama = kolomTeksDialog("Nama kategori", k.optString("name"))
            kolom.addView(kolomNama)
            kolom.addView(barisTombol(
                tombol("Simpan nama") {
                    val nama = kolomNama.text.toString()
                    if (desktopTerhubung) {
                        klien.kirimAksi(JSONObject()
                            .put("aksi", "kategori-ubah")
                            .put("categoryId", id)
                            .put("name", nama.trim()))
                        statusTeks.text = "Permintaan ubah kategori dikirim ke desktop."
                        dialogKategori?.dismiss()
                    } else {
                        val data = dataLokal ?: return@tombol
                        val hasil = DataLokal.ubahKategori(data, id, nama)
                        if (hasil.ok) {
                            simpanDataLokal()
                            snapshot = dataLokal
                            tampilkan()
                        }
                        dialogKelolaKategori(hasil.pesan)
                    }
                },
                tombol("Hapus") {
                    AlertDialog.Builder(this)
                        .setTitle("Hapus kategori")
                        .setMessage(
                            "Hapus kategori " + k.optString("name") +
                                "? Label ini lepas dari $jumlah agent. " +
                                "Agent, grup, dan riwayatnya tetap ada."
                        )
                        .setNegativeButton("Batal", null)
                        .setPositiveButton("Hapus kategori") { _, _ ->
                            if (desktopTerhubung) {
                                klien.kirimAksi(JSONObject()
                                    .put("aksi", "kategori-hapus")
                                    .put("categoryId", id))
                                statusTeks.text = "Permintaan hapus kategori dikirim ke desktop."
                                dialogKategori?.dismiss()
                            } else {
                                val data = dataLokal ?: return@setPositiveButton
                                val hasil = DataLokal.hapusKategori(data, id)
                                if (hasil.ok) {
                                    if (filterKategoriId == id) filterKategoriId = null
                                    simpanDataLokal()
                                    snapshot = dataLokal
                                    tampilkan()
                                }
                                dialogKelolaKategori(hasil.pesan)
                            }
                        }
                        .show()
                }
            ))
        }
        if (kategoriDaftar().isEmpty()) {
            kolom.addView(jarakAtas(teks("Belum ada kategori.", 13f, false, warnaRedup), 12))
        }
        val kolomBaru = kolomTeksDialog("Nama kategori baru, mis. Digital Marketing", "")
        kolom.addView(jarakAtas(teks("Kategori baru", 14f, true), 16))
        kolom.addView(kolomBaru)
        kolom.addView(tombol("Tambah kategori", true) {
            val nama = kolomBaru.text.toString()
            if (desktopTerhubung) {
                klien.kirimAksi(JSONObject()
                    .put("aksi", "kategori-tambah")
                    .put("name", nama.trim()))
                statusTeks.text = "Permintaan tambah kategori dikirim ke desktop."
                dialogKategori?.dismiss()
            } else {
                val data = dataLokal ?: return@tombol
                val hasil = DataLokal.tambahKategori(data, nama)
                if (hasil.ok) {
                    simpanDataLokal()
                    snapshot = dataLokal
                    tampilkan()
                }
                dialogKelolaKategori(hasil.pesan)
            }
        })
        dialogKategori = AlertDialog.Builder(this)
            .setTitle("Atur kategori agent")
            .setView(gulirDialog)
            .setPositiveButton("Tutup", null)
            .show()
    }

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

    private fun pluginDaftar(): List<JSONObject> =
        daftarJson(snapshot?.optJSONArray("plugins"))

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
        k.addView(jarakAtas(teks(statusTeks.text.toString(), 13f, false, warnaRedup), 14))
        if (desktopTerhubung) {
            k.addView(jarakAtas(teks(
                "Data yang tampil sekarang dari desktop. Putuskan koneksi " +
                    "untuk kembali ke data lokal terakhir di HP ini.",
                13f, false, warnaRedup
            ), 14))
            k.addView(tombol("Putuskan koneksi", true) { putuskanDesktop() })
        } else {
            k.addView(jarakAtas(teks(
                "Tanpa desktop, aplikasi memakai data lokal di HP ini. " +
                    "Hubungkan desktop bila ingin data dan balasan agent dari sana. " +
                    "Buka KumpulMuse di desktop, masuk Pengaturan bagian Perangkat " +
                    "terhubung, lalu tampilkan QR pairing dan pindai dari sini. " +
                    "HP dan desktop perlu satu jaringan lokal yang sama, misalnya Wi-Fi yang sama.",
                13f, false, warnaRedup
            ), 14))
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
            manual.addView(jarakAtas(teks(
                "Tempel isi QR pairing di kolom ini. Isi QR ada di desktop saat kode ditampilkan.",
                13f, false, warnaRedup
            ), 12))
            val kolom = EditText(this)
            kolom.hint = "Tempel isi QR di sini"
            kolom.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
            manual.addView(rapikanKolomForm(kolom, 14))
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
        daftarDiscordAndroid()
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
        konten.addView(barisFilterKategori())
        val anggotaTampil = agentTampilFilter(anggotaDaftar)
        konten.addView(teks(
            if (filterKategoriId == null) {
                anggotaDaftar.size.toString() + " dari " + DataLokal.MAKS_ANGGOTA + " agent" +
                    if (modeLokal) ". Agent lokal tersimpan di HP ini."
                    else ". Perubahan agent diteruskan ke desktop."
            } else {
                anggotaTampil.size.toString() + " tampil dari " + anggotaDaftar.size +
                    " agent · " + (kategoriAktif()?.optString("name") ?: "Kategori")
            },
            13f, false, warnaRedup
        ))
        konten.addView(barisTombol(
            tombol("Tambah agent", true) { formAgent(null) },
            tombol("Atur kategori") { dialogKelolaKategori() }
        ))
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
        if (anggotaTampil.isEmpty()) {
            konten.addView(jarakAtas(teks(
                "Tidak ada agent pada kategori " +
                    (kategoriAktif()?.optString("name") ?: "") +
                    ". Pilih Semua atau pasang kategori ini lewat Atur agent.",
                14f, false, warnaRedup
            ), 10))
            return
        }
        gridKartu(anggotaTampil.map { m ->
            val k = kartu()
            k.addView(barisAgent(m, m.optString("name"), m.optString("role")))
            val namaKategori = namaKategoriAgent(m)
            if (namaKategori.isNotEmpty()) {
                k.addView(jarakAtas(teks(
                    namaKategori.joinToString(" · "), 12f, true, warnaTealAktif
                ), 8))
            }
            barisStatusKerja(m)?.let { k.addView(it) }
            k.addView(blokKuotaAndroid(m))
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
            return rapikanKolomForm(e, 12)
        }
        val kolomNama = kolomTeks("Nama tampil", existing?.optString("name") ?: "")
        val kolomPeran = kolomTeks("Peran", existing?.optString("role") ?: "")
        kolom.addView(kolomNama)
        kolom.addView(kolomPeran)

        kolom.addView(jarakAtas(teks("Kategori agent", 13f, true), 14))
        kolom.addView(jarakAtas(teks(
            "Centang satu atau beberapa kategori. Kategori dipakai untuk " +
                "menyaring daftar agent dan anggota Grup Tim yang tampil.",
            12f, false, warnaRedup
        ), 4))
        val wadahKategori = LinearLayout(this)
        wadahKategori.orientation = LinearLayout.VERTICAL
        kolom.addView(wadahKategori)
        val kotakKategori = mutableMapOf<Int, CheckBox>()
        val kategoriBaruPilihan = mutableListOf<String>()
        val kotakKategoriBaru = mutableMapOf<String, CheckBox>()
        fun tambahKotakKategori(label: String, tercentang: Boolean): CheckBox {
            val kotak = CheckBox(this)
            kotak.text = label
            kotak.textSize = 14f
            kotak.isChecked = tercentang
            kotak.minHeight = dp(48)
            kotak.setTextColor(warnaTeks)
            val latar = GradientDrawable()
            latar.setColor(warnaPermukaan)
            latar.cornerRadius = dp(12).toFloat()
            latar.setStroke(dp(1), if (gelap) Color.parseColor("#2A2A2A") else Color.parseColor("#E7DDCB"))
            kotak.background = latar
            kotak.setPadding(dp(14), dp(10), dp(14), dp(10))
            val params = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            )
            params.topMargin = dp(10)
            kotak.layoutParams = params
            wadahKategori.addView(kotak)
            return kotak
        }
        val idsAwal = DataLokal.idsDariJson(existing?.optJSONArray("categoryIds")).toSet()
        if (kategoriDaftar().isEmpty()) {
            wadahKategori.addView(jarakAtas(teks(
                "Belum ada kategori. Tulis kategori baru di bawah.",
                12f, false, warnaRedup
            ), 8))
        }
        kategoriDaftar().forEach { k ->
            val id = k.optInt("id")
            kotakKategori[id] = tambahKotakKategori(
                k.optString("name"), idsAwal.contains(id)
            )
        }
        val kolomKategoriBaru = kolomTeksDialog(
            "Nama kategori baru, mis. Media", ""
        )
        kolom.addView(kolomKategoriBaru)
        val statusKategori = teks("", 12f, false, warnaRedup)
        kolom.addView(statusKategori)
        kolom.addView(tombol("Tambah kategori") {
            val nama = kolomKategoriBaru.text.toString().trim()
            if (nama.isBlank()) {
                statusKategori.text = "Tulis nama kategori dulu."
                return@tombol
            }
            val kunci = nama.lowercase(Locale("id", "ID"))
            val sudahAda = kategoriDaftar().any {
                it.optString("name").lowercase(Locale("id", "ID")) == kunci
            }
            val sudahDitulis = kategoriBaruPilihan.any {
                it.lowercase(Locale("id", "ID")) == kunci
            }
            if (sudahAda || sudahDitulis) {
                statusKategori.text = "Kategori \"$nama\" sudah ada. Centang kategori itu di daftar."
                return@tombol
            }
            if (kategoriDaftar().size + kategoriBaruPilihan.size >= DataLokal.KATEGORI_MAKS) {
                statusKategori.text = "Kategori sudah penuh, " +
                    DataLokal.KATEGORI_MAKS + " dari " + DataLokal.KATEGORI_MAKS + "."
                return@tombol
            }
            kategoriBaruPilihan.add(nama)
            kotakKategoriBaru[nama] = tambahKotakKategori(nama + " · baru", true)
            kolomKategoriBaru.setText("")
            statusKategori.text = "Kategori $nama siap disimpan bersama agent ini."
        })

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
                        else if (gelap) Color.parseColor("#2A2A2A") else Color.parseColor("#E7DDCB")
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
                val categoryIds = kotakKategori
                    .filterValues { it.isChecked }.keys.toList()
                val kategoriBaru = kategoriBaruPilihan.filter {
                    kotakKategoriBaru[it]?.isChecked == true
                }
                if (desktopTerhubung) {
                    val aksi = JSONObject()
                        .put("aksi", if (existing == null) "agent-tambah" else "agent-ubah")
                        .put("name", nama.trim())
                        .put("role", peran.trim())
                        .put("categoryIds", JSONArray(categoryIds))
                        .put("kategoriBaru", JSONArray(kategoriBaru))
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
                    DataLokal.tambahAgent(
                        data, nama, peran, wajahPilih, warnaPilih,
                        categoryIds, kategoriBaru
                    )
                } else {
                    DataLokal.ubahAgent(
                        data, existing.optInt("id"), nama, peran, wajahPilih, warnaPilih,
                        categoryIds, kategoriBaru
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
                kartuAngka(
                    "Tugas dikerjakan",
                    tugasDaftar().count { it.optString("kolom") == "dikerjakan" }.toString(),
                    ikon = "kanban"
                ),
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

        judulBagian("Butuh perhatian")
        val tugasPerhatian = tugasDaftar().filter {
            it.optString("kolom") == "terhambat" || it.optString("kolom") == "menunggu"
        }
        if (tugasPerhatian.isNotEmpty()) {
            gridKartu(tugasPerhatian.map { kartuTugas(it) })
        }
        val usulanSesi = sesi.filter { it.optString("persetujuan") == "menunggu" }
        if (usulanSesi.isNotEmpty()) {
            gridKartu(usulanSesi.map { x ->
                val k = kartuSesi(x)
                k.addView(pilStatus("Usulan menunggu persetujuan", warnaOranye))
                k.addView(barisTombol(
                    tombol("Setujui", true) { putuskanUsulanSesiAndroid(x, false) },
                    tombol("Tolak") { putuskanUsulanSesiAndroid(x, true) }
                ))
                k
            })
        }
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


    /* ---------- Kanban (1.0.66) ----------
       Papan tugas lima kolom. Di HP kolom tampil berurutan ke
       bawah, kartu dipindah lewat tombol Pindah kolom. Mode
       lokal tersimpan di HP, saat terhubung aksi diteruskan
       ke desktop dan snapshot berikutnya mencerminkan papan. */

    private fun tugasDaftar(): List<JSONObject> =
        daftarJson(snapshot?.optJSONArray("tasks"))

    private fun warnaKolom(kolom: String): Int = when (kolom) {
        "dikerjakan" -> warnaTeal
        "menunggu" -> warnaOranye
        "terhambat" -> warnaAmber
        "selesai" -> warnaHijau
        else -> warnaRedup
    }

    private fun layarKanban() {
        judulBagian("Kanban", "kanban")
        if (menungguSnapshot()) return
        val tugas = tugasDaftar().filter {
            !it.optBoolean("diarsipkan") && !it.optBoolean("perluDibersihkan")
        }
        konten.addView(teks(
            if (modeLokal) "Papan tugas lokal di HP ini. Laporan agent dari desktop memindahkan kartu sesudah pairing."
            else "Papan tugas dari desktop. Perubahan dari HP diteruskan ke desktop.",
            13f, false, warnaRedup
        ))
        konten.addView(tombol("Tambah tugas", true) { formTugas(null) })
        DataLokal.kolomKanban.forEach { (kolomId, label) ->
            val isiKolom = tugas.filter { it.optString("kolom", "belum") == kolomId }
            judulBagian(label + " · " + isiKolom.size)
            if (isiKolom.isEmpty()) {
                konten.addView(teks("Belum ada tugas di kolom ini.", 14f, false, warnaRedup))
            } else {
                gridKartu(isiKolom.map { kartuTugas(it) })
            }
        }
    }

    private fun kartuTugas(t: JSONObject): LinearLayout {
        val k = kartu()
        k.addView(teks(t.optString("judul").ifBlank { "Tugas tanpa judul" }, 16f, true))
        val penanggung = anggotaRiwayat(t.optInt("memberId"))
        if (penanggung != null) {
            k.addView(jarakAtas(
                barisAgent(penanggung, penanggung.optString("name"), penanggung.optString("role")), 10
            ))
        } else {
            k.addView(jarakAtas(namaDanPeran("Belum ditunjuk", "Penanggung jawab"), 10))
        }
        val meta = mutableListOf<String>()
        val tenggat = t.optString("tenggat")
        if (tenggat.isNotBlank()) meta.add("Tenggat " + formatTanggalPendek(tenggat))
        val kategori = kategoriDaftar().firstOrNull { it.optInt("id") == t.optInt("kategoriId") }
        if (kategori != null) meta.add(kategori.optString("name"))
        val proyek = proyekDaftar().firstOrNull { it.optInt("id") == t.optInt("projectId") }
        if (proyek != null) meta.add(proyek.optString("nama"))
        val rencanaJudul = t.optString("rencanaJudul")
        if (rencanaJudul.isNotBlank()) meta.add(rencanaJudul)
        if (t.optInt("antreanUrutan") > 0 && t.optString("kolom") == "belum") {
            meta.add("Antre urutan " + t.optInt("antreanUrutan"))
        }
        if (t.optBoolean("dibatalkan")) meta.add("Dibatalkan Bos")
        if (meta.isNotEmpty()) {
            k.addView(jarakAtas(teks(meta.joinToString(" · "), 12.5f, true, warnaTealAktif), 8))
        }
        val kemajuan = t.optInt("kemajuan").coerceIn(0, 100)
        k.addView(jarakAtas(teks("Kemajuan $kemajuan%", 13f, true), 10))
        val rel = FrameLayout(this)
        val latarRel = GradientDrawable()
        latarRel.setColor(
            Color.argb(36, Color.red(warnaRedup), Color.green(warnaRedup), Color.blue(warnaRedup))
        )
        latarRel.cornerRadius = dp(999).toFloat()
        rel.background = latarRel
        val paramsRel = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(8)
        )
        paramsRel.topMargin = dp(4)
        rel.layoutParams = paramsRel
        val isiBar = View(this)
        val latarIsi = GradientDrawable()
        latarIsi.setColor(warnaKolom(t.optString("kolom")))
        latarIsi.cornerRadius = dp(999).toFloat()
        isiBar.background = latarIsi
        rel.addView(isiBar)
        rel.post {
            isiBar.layoutParams = FrameLayout.LayoutParams(
                (rel.width * kemajuan.coerceIn(2, 100) / 100.0).toInt(), dp(8)
            )
        }
        k.addView(rel)
        val kemajuanTeks = t.optString("kemajuanTeks")
        if (kemajuanTeks.isNotBlank()) {
            k.addView(jarakAtas(teks(kemajuanTeks, 14f, false, warnaRedup), 8))
        }
        if (t.optString("kolom") == "terhambat" && t.optString("hambatan").isNotBlank()) {
            k.addView(jarakAtas(
                teks("Hambatan: " + t.optString("hambatan"), 14f, false, warnaAmber), 8
            ))
        }
        k.addView(pilStatus(
            DataLokal.labelKolom(t.optString("kolom", "belum")),
            warnaKolom(t.optString("kolom"))
        ))
        if (t.optString("kolom") == "menunggu") {
            k.addView(barisTombol(
                tombol("Setujui", true) { putuskanTugasAndroid(t, false) },
                tombol("Minta revisi") { putuskanTugasAndroid(t, true) }
            ))
        }
        k.addView(barisTombol(
            tombol("Pindah kolom", true) { dialogPindahKolom(t) },
            tombol("Usulkan sesi") { formUsulanSesi(t) }
        ))
        k.addView(barisTombol(
            tombol("Ubah") { formTugas(t) },
            tombol("Hapus") { konfirmasiHapusTugas(t) }
        ))
        return k
    }

    private fun dialogPindahKolom(t: JSONObject) {
        val label = DataLokal.kolomKanban.map { it.second }.toTypedArray()
        val terpilih = DataLokal.kolomKanban.indexOfFirst {
            it.first == t.optString("kolom", "belum")
        }.coerceAtLeast(0)
        AlertDialog.Builder(this)
            .setTitle("Pindah kolom: " + t.optString("judul"))
            .setSingleChoiceItems(label, terpilih) { dialog, pilihan ->
                dialog.dismiss()
                pindahTugasAndroid(t, DataLokal.kolomKanban[pilihan].first)
            }
            .setNegativeButton("Batal", null)
            .show()
    }

    private fun pindahTugasAndroid(t: JSONObject, kolom: String) {
        if (kolom == "terhambat" && t.optString("hambatan").isBlank()) {
            formTugas(t, kolomPaksa = kolom)
            return
        }
        if (desktopTerhubung) {
            klien.kirimAksi(JSONObject()
                .put("aksi", "tugas-pindah")
                .put("taskId", t.optInt("id"))
                .put("kolom", kolom)
                .put("hambatan", t.optString("hambatan")))
            statusTeks.text = "Permintaan pindah kolom dikirim ke desktop."
        } else {
            val data = dataLokal ?: return
            val hasil = DataLokal.pindahTugas(data, t.optInt("id"), kolom, "")
            if (hasil.ok) {
                simpanDataLokal()
                snapshot = dataLokal
            }
            statusTeks.text = hasil.pesan
            tampilkan()
        }
    }

    private fun putuskanTugasAndroid(t: JSONObject, revisi: Boolean) {
        if (desktopTerhubung) {
            klien.kirimAksi(JSONObject()
                .put("aksi", "tugas-putuskan")
                .put("taskId", t.optInt("id"))
                .put("keputusan", if (revisi) "revisi" else "setujui"))
            statusTeks.text = "Keputusan tugas dikirim ke desktop."
        } else {
            val data = dataLokal ?: return
            val hasil = DataLokal.putuskanTugas(data, t.optInt("id"), revisi)
            if (hasil.ok) {
                simpanDataLokal()
                snapshot = dataLokal
            }
            statusTeks.text = hasil.pesan
            tampilkan()
        }
    }

    private fun konfirmasiHapusTugas(t: JSONObject) {
        AlertDialog.Builder(this)
            .setTitle("Hapus tugas")
            .setMessage("Tugas " + t.optString("judul") + " dihapus dari papan.")
            .setPositiveButton("Hapus") { _, _ ->
                if (desktopTerhubung) {
                    klien.kirimAksi(JSONObject()
                        .put("aksi", "tugas-hapus")
                        .put("taskId", t.optInt("id")))
                    statusTeks.text = "Permintaan hapus tugas dikirim ke desktop."
                } else {
                    val data = dataLokal ?: return@setPositiveButton
                    val hasil = DataLokal.hapusTugas(data, t.optInt("id"))
                    if (hasil.ok) {
                        simpanDataLokal()
                        snapshot = dataLokal
                    }
                    statusTeks.text = hasil.pesan
                    tampilkan()
                }
            }
            .setNegativeButton("Batal", null)
            .show()
    }

    /* Form tambah dan ubah tugas. Penanggung jawab dan kolom
       dipilih lewat tombol yang membuka daftar pilihan. */
    private fun formTugas(existing: JSONObject?, kolomPaksa: String? = null) {
        val anggotaDaftar = anggotaDaftar()
        var memberPilih: Int? = existing?.optInt("memberId")?.takeIf { it > 0 }
        var kolomPilih = kolomPaksa ?: existing?.optString("kolom", "belum") ?: "belum"
        val gulirForm = ScrollView(this)
        val kolom = LinearLayout(this)
        kolom.orientation = LinearLayout.VERTICAL
        kolom.setPadding(dp(20), dp(8), dp(20), dp(8))
        gulirForm.addView(kolom)
        val kolomJudul = kolomTeksDialog(
            "Judul tugas", existing?.optString("judul") ?: ""
        )
        val kolomTenggat = kolomTeksDialog(
            "Tenggat, contoh 2026-12-20", existing?.optString("tenggat") ?: ""
        )
        val kolomKemajuan = kolomTeksDialog(
            "Kemajuan persen 0 sampai 100",
            (existing?.optInt("kemajuan") ?: 0).toString()
        )
        kolomKemajuan.inputType = InputType.TYPE_CLASS_NUMBER
        val kolomHambatan = kolomTeksDialog(
            "Catatan hambatan, wajib bila Terhambat",
            existing?.optString("hambatan") ?: ""
        )
        val tombolAgent = tombol("", true) {}
        fun segarkanTombolAgent() {
            val m = anggotaDaftar.firstOrNull { it.optInt("id") == memberPilih }
            tombolAgent.text = "Penanggung jawab: " +
                (m?.optString("name") ?: "Belum ditunjuk")
        }
        tombolAgent.setOnClickListener {
            val nama = (listOf("Belum ditunjuk") +
                anggotaDaftar.map { it.optString("name") }).toTypedArray()
            AlertDialog.Builder(this)
                .setTitle("Pilih penanggung jawab")
                .setItems(nama) { _, pilihan ->
                    memberPilih = if (pilihan == 0) null
                        else anggotaDaftar[pilihan - 1].optInt("id")
                    segarkanTombolAgent()
                }
                .show()
        }
        segarkanTombolAgent()
        val tombolKolom = tombol("", true) {}
        fun segarkanTombolKolom() {
            tombolKolom.text = "Kolom: " + DataLokal.labelKolom(kolomPilih)
        }
        tombolKolom.setOnClickListener {
            val label = DataLokal.kolomKanban.map { it.second }.toTypedArray()
            AlertDialog.Builder(this)
                .setTitle("Pilih kolom")
                .setItems(label) { _, pilihan ->
                    kolomPilih = DataLokal.kolomKanban[pilihan].first
                    segarkanTombolKolom()
                }
                .show()
        }
        segarkanTombolKolom()
        kolom.addView(kolomJudul)
        kolom.addView(tombolAgent)
        kolom.addView(tombolKolom)
        kolom.addView(kolomTenggat)
        kolom.addView(kolomKemajuan)
        kolom.addView(kolomHambatan)
        AlertDialog.Builder(this)
            .setTitle(if (existing == null) "Tambah tugas" else "Ubah tugas")
            .setView(gulirForm)
            .setPositiveButton(if (existing == null) "Tambah" else "Simpan") { _, _ ->
                val judul = kolomJudul.text.toString()
                val tenggat = kolomTenggat.text.toString().trim()
                val kemajuan = kolomKemajuan.text.toString().toIntOrNull() ?: 0
                val hambatan = kolomHambatan.text.toString()
                if (desktopTerhubung) {
                    klien.kirimAksi(JSONObject()
                        .put("aksi", if (existing == null) "tugas-tambah" else "tugas-ubah")
                        .put("taskId", existing?.optInt("id") ?: 0)
                        .put("judul", judul)
                        .put("memberId", memberPilih ?: JSONObject.NULL)
                        .put("kolom", kolomPilih)
                        .put("tenggat", tenggat)
                        .put("kemajuan", kemajuan)
                        .put("hambatan", hambatan))
                    statusTeks.text = "Permintaan tugas dikirim ke desktop."
                } else {
                    val data = dataLokal ?: return@setPositiveButton
                    val hasil = if (existing == null) {
                        DataLokal.tambahTugas(
                            data, judul, memberPilih, kolomPilih, tenggat, kemajuan, hambatan
                        )
                    } else {
                        DataLokal.ubahTugas(
                            data, existing.optInt("id"), judul, memberPilih,
                            kolomPilih, tenggat, kemajuan, hambatan
                        )
                    }
                    if (hasil.ok) {
                        simpanDataLokal()
                        snapshot = dataLokal
                    }
                    statusTeks.text = hasil.pesan
                    tampilkan()
                }
            }
            .setNegativeButton("Batal", null)
            .show()
    }

    /* Usulan sesi dari kartu tugas atau halaman Sesi. Usulan
       masuk Menunggu persetujuan, disetujui di halaman Sesi. */
    private fun formUsulanSesi(tugas: JSONObject?) {
        val anggotaDaftar = anggotaDaftar()
        var memberPilih: Int? = tugas?.optInt("memberId")?.takeIf { it > 0 }
        val gulirForm = ScrollView(this)
        val kolom = LinearLayout(this)
        kolom.orientation = LinearLayout.VERTICAL
        kolom.setPadding(dp(20), dp(8), dp(20), dp(8))
        gulirForm.addView(kolom)
        val kolomJudul = kolomTeksDialog(
            "Judul sesi",
            if (tugas != null) "Sesi: " + tugas.optString("judul") else ""
        )
        val kolomTanggal = kolomTeksDialog("Tanggal, contoh 2026-12-20", "")
        val kolomJam = kolomTeksDialog("Jam, contoh 19:30", "")
        val kolomCatatan = kolomTeksDialog("Catatan, boleh kosong", "")
        val tombolAgent = tombol("", true) {}
        fun segarkanTombolAgent() {
            val m = anggotaDaftar.firstOrNull { it.optInt("id") == memberPilih }
            tombolAgent.text = "Penanggung jawab: " +
                (m?.optString("name") ?: "Belum ditunjuk")
        }
        tombolAgent.setOnClickListener {
            val nama = (listOf("Belum ditunjuk") +
                anggotaDaftar.map { it.optString("name") }).toTypedArray()
            AlertDialog.Builder(this)
                .setTitle("Pilih penanggung jawab")
                .setItems(nama) { _, pilihan ->
                    memberPilih = if (pilihan == 0) null
                        else anggotaDaftar[pilihan - 1].optInt("id")
                    segarkanTombolAgent()
                }
                .show()
        }
        segarkanTombolAgent()
        kolom.addView(kolomJudul)
        kolom.addView(kolomTanggal)
        kolom.addView(kolomJam)
        kolom.addView(tombolAgent)
        kolom.addView(kolomCatatan)
        AlertDialog.Builder(this)
            .setTitle("Usulkan sesi")
            .setView(gulirForm)
            .setPositiveButton("Kirim usulan") { _, _ ->
                val judul = kolomJudul.text.toString()
                val tanggal = kolomTanggal.text.toString().trim()
                val jam = kolomJam.text.toString().trim().replace(".", ":")
                val catatan = kolomCatatan.text.toString()
                if (desktopTerhubung) {
                    klien.kirimAksi(JSONObject()
                        .put("aksi", "sesi-usulan")
                        .put("judul", judul)
                        .put("tanggal", tanggal)
                        .put("jam", jam)
                        .put("memberId", memberPilih ?: JSONObject.NULL)
                        .put("catatan", catatan)
                        .put("tugasId", tugas?.optInt("id") ?: JSONObject.NULL))
                    statusTeks.text = "Usulan sesi dikirim ke desktop."
                } else {
                    val data = dataLokal ?: return@setPositiveButton
                    val hasil = DataLokal.usulkanSesi(
                        data, judul, tanggal, jam, memberPilih, catatan,
                        tugas?.optInt("id")
                    )
                    if (hasil.ok) {
                        simpanDataLokal()
                        snapshot = dataLokal
                    }
                    statusTeks.text = hasil.pesan
                    tampilkan()
                }
            }
            .setNegativeButton("Batal", null)
            .show()
    }

    private fun putuskanUsulanSesiAndroid(s: JSONObject, tolak: Boolean) {
        if (desktopTerhubung) {
            klien.kirimAksi(JSONObject()
                .put("aksi", "usulan-putuskan")
                .put("sessionId", s.optInt("id"))
                .put("keputusan", if (tolak) "tolak" else "setujui"))
            statusTeks.text = "Keputusan usulan sesi dikirim ke desktop."
        } else {
            val data = dataLokal ?: return
            val hasil = DataLokal.putuskanUsulanSesi(data, s.optInt("id"), tolak)
            if (hasil.ok) {
                simpanDataLokal()
                snapshot = dataLokal
            }
            statusTeks.text = hasil.pesan
            tampilkan()
        }
    }

    /* ---------- Sesi ---------- */

    private fun layarSesi() {
        judulBagian("Sesi", "sesi")
        if (menungguSnapshot()) return
        konten.addView(tombol("Usulkan sesi", true) { formUsulanSesi(null) })
        val usulan = sesiDaftar().filter { it.optString("persetujuan") == "menunggu" }
        if (usulan.isNotEmpty()) {
            judulBagian("Usulan sesi menunggu persetujuan · " + usulan.size)
            gridKartu(usulan.map { x ->
                val k = kartuSesi(x)
                k.addView(pilStatus("Menunggu persetujuan", warnaOranye))
                k.addView(barisTombol(
                    tombol("Setujui", true) { putuskanUsulanSesiAndroid(x, false) },
                    tombol("Tolak") { putuskanUsulanSesiAndroid(x, true) }
                ))
                k
            })
            judulBagian("Sesi terjadwal")
        }
        val sesi = sesiDaftar().filter {
            it.optString("persetujuan") != "menunggu" &&
                it.optString("persetujuan") != "ditolak"
        }
        /* Kalender mingguan ringkas (1.0.69): sesi minggu ini per
           hari kerja, daftar lengkap tetap di bawahnya. */
        val kalender = java.util.Calendar.getInstance()
        val geserSenin = (kalender.get(java.util.Calendar.DAY_OF_WEEK) + 5) % 7
        kalender.add(java.util.Calendar.DAY_OF_YEAR, -geserSenin)
        val formatKunci = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US)
        val namaHari = listOf("Senin", "Selasa", "Rabu", "Kamis", "Jumat")
        judulBagian("Kalender minggu ini")
        val kartuKalender = kartu()
        for (i in 0 until 5) {
            val hari = kalender.clone() as java.util.Calendar
            hari.add(java.util.Calendar.DAY_OF_YEAR, i)
            val kunci = formatKunci.format(hari.time)
            val sesiHari = sesi.filter { it.optString("tanggal") == kunci }
            kartuKalender.addView(teks(
                namaHari[i] + " " + hari.get(java.util.Calendar.DAY_OF_MONTH) +
                    if (sesiHari.isEmpty()) " · kosong" else "",
                14f, true
            ))
            sesiHari.forEach { x ->
                kartuKalender.addView(teks(
                    x.optString("jam") +
                        (if (x.optString("jamSelesai").isNotEmpty())
                            " sampai " + x.optString("jamSelesai") else "") +
                        " · " + x.optString("judul"),
                    13f, false, warnaRedup
                ))
            }
        }
        konten.addView(kartuKalender)
        judulBagian("Daftar sesi")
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

    /* ---------- Plugin MCP ---------- */

    private fun layarPlugin() {
        judulBagian("Plugin", "plugin")
        if (menungguSnapshot()) return
        val plugin = pluginDaftar()
        if (plugin.isEmpty()) {
            val k = kartu()
            k.addView(teks("Belum ada plugin", 16f, true))
            k.addView(teks(
                if (modeLokal) "Plugin MCP yang terdaftar di desktop akan tampil di sini beserta status, tool, dan agent pemakainya."
                else "Plugin MCP di desktop akan tampil di sini beserta status, tool, dan agent pemakainya.",
                14f, false, warnaRedup
            ))
            konten.addView(k)
            return
        }
        gridKartu(plugin.map { pl ->
            val k = kartu()
            k.addView(teks(pl.optString("name").ifBlank { "Plugin tanpa nama" }, 16f, true))
            val jenis = when (pl.optString("jenis")) {
                "http" -> "Remote HTTP"
                "berkas" -> "Berkas lokal contoh"
                else -> "Lokal stdio"
            }
            k.addView(jarakAtas(teks(jenis, 14f, false, warnaRedup), 6))
            val aktif = pl.optBoolean("enabled")
            val status = when {
                !aktif -> "Nonaktif"
                pl.optString("status") == "terhubung" -> "Terhubung"
                pl.optString("status") == "galat" -> "Gagal terhubung"
                else -> "Mati"
            }
            k.addView(pilStatus(
                status,
                if (status == "Terhubung") warnaHijau else warnaRedup
            ))
            val tools = pl.optJSONArray("tools")
            val namaTool = mutableListOf<String>()
            if (tools != null) {
                for (i in 0 until tools.length()) {
                    val t = tools.optJSONObject(i) ?: continue
                    namaTool.add(
                        t.optString("name") +
                            if (t.optBoolean("pengubah")) " (perlu persetujuan)" else " (membaca)"
                    )
                }
            }
            if (namaTool.isEmpty()) {
                k.addView(teks(
                    "Tool: daftar belum terbaca, hubungkan plugin di desktop.",
                    13f, false, warnaRedup
                ))
            } else {
                val pluginId = pl.optInt("id")
                val terbuka = pluginToolTerbuka.contains(pluginId)
                val ringkas = teks(
                    (if (terbuka) "▾ " else "▸ ") + namaTool.size + " tool",
                    13f, true, warnaRedup
                )
                ringkas.setOnClickListener {
                    if (terbuka) pluginToolTerbuka.remove(pluginId)
                    else pluginToolTerbuka.add(pluginId)
                    tampilkanIsi()
                }
                k.addView(ringkas)
                if (terbuka) {
                    k.addView(teks(
                        namaTool.joinToString(", "),
                        13f, false, warnaRedup
                    ))
                }
            }
            val pemakaiId = pl.optJSONArray("memberIds")
            val pemakai = mutableListOf<String>()
            if (pemakaiId != null) {
                for (i in 0 until pemakaiId.length()) {
                    anggota(pemakaiId.optInt(i, -1))?.let { pemakai.add(it.optString("name")) }
                }
            }
            k.addView(teks(
                if (pemakai.isEmpty()) "Pemakai: belum ada agent terdaftar"
                else "Pemakai: " + pemakai.joinToString(", "),
                13f, false, warnaRedup
            ))
            k
        })
        val persetujuan = daftarJson(snapshot?.optJSONArray("pluginApprovals"))
        if (persetujuan.isNotEmpty()) {
            judulBagian("Menunggu persetujuan tool", "plugin")
            gridKartu(persetujuan.map { x ->
                val k = kartu()
                val namaAgent = anggota(x.optInt("memberId", -1))?.optString("name") ?: "Agent"
                k.addView(teks(
                    namaAgent + " meminta " + x.optString("tool"),
                    16f, true
                ))
                k.addView(jarakAtas(teks(
                    "Plugin " + x.optString("pluginNama") +
                        ". Setujui atau tolak dari kartu persetujuan di desktop.",
                    14f, false, warnaRedup
                ), 6))
                k
            })
        }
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

        val tugasPerKolom = DataLokal.kolomKanban.map { (kolomId, label) ->
            label to tugasDaftar().count { it.optString("kolom", "belum") == kolomId }
        }
        gridKartu(listOf(
            kartuBatang("Tugas per kolom kanban", tugasPerKolom),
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
    /* Poster kartu video dari desktop (1.0.55): pratinjau
       gambar di kartu video Drive dan kartu perlu Drive. */
    /* Pratinjau media berasio asli (1.0.56). Ukuran bitmap
       menentukan lebar dan tinggi tampil dengan batas lebar
       kartu dan tinggi 420dp. Poster vertikal tegak di tengah,
       gambar mendatar lebar, gambar persegi tetap persegi.
       Sisa ruang memakai latar netral. */
    private fun tambahGambarPratinjau(
        kartuPesan: LinearLayout,
        bitmap: android.graphics.Bitmap,
        att: JSONObject,
        keterangan: String,
        dariBos: Boolean = false
    ) {
        val lebarAsli = bitmap.width.takeIf { it > 0 } ?: att.optInt("lebar")
        val tinggiAsli = bitmap.height.takeIf { it > 0 } ?: att.optInt("tinggi")
        if (lebarAsli <= 0 || tinggiAsli <= 0) return
        val rasio = lebarAsli.toFloat() / tinggiAsli.toFloat()
        val lebarKartuAgent = resources.displayMetrics.widthPixels - dp(126)
        val lebarKartuBos = ((resources.displayMetrics.widthPixels - dp(80)) * 0.78f).toInt() - dp(46)
        val lebarMaks = minOf(dp(560), if (dariBos) lebarKartuBos else lebarKartuAgent)
            .coerceAtLeast(dp(160))
        val tinggiMaks = dp(420)
        val lebarTampil = minOf(lebarMaks, (tinggiMaks * rasio).toInt())
            .coerceAtLeast(dp(80))
        val tinggiTampil = minOf(tinggiMaks, (lebarTampil / rasio).toInt())
            .coerceAtLeast(dp(80))
        val tinggiWadah = minOf(tinggiMaks, (lebarMaks / rasio).toInt())
            .coerceAtLeast(tinggiTampil)

        val wadah = FrameLayout(this)
        val latar = GradientDrawable()
        latar.setColor(if (gelap) Color.parseColor("#1A1A1A") else Color.parseColor("#F3ECDD"))
        latar.cornerRadius = dp(10).toFloat()
        wadah.background = latar
        wadah.clipToOutline = true
        val paramsWadah = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, tinggiWadah
        )
        paramsWadah.topMargin = dp(8)
        wadah.layoutParams = paramsWadah

        val gambar = ImageView(this)
        gambar.setImageBitmap(bitmap)
        gambar.scaleType = ImageView.ScaleType.FIT_CENTER
        gambar.adjustViewBounds = false
        gambar.contentDescription = keterangan
        val paramsGambar = FrameLayout.LayoutParams(lebarTampil, tinggiTampil)
        paramsGambar.gravity = Gravity.CENTER
        gambar.layoutParams = paramsGambar
        wadah.addView(gambar)
        kartuPesan.addView(wadah)
    }

    private fun tambahPoster(kartuPesan: LinearLayout, att: JSONObject, nama: String, dariBos: Boolean = false) {
        val poster = att.optString("poster")
        if (!poster.startsWith("data:image/")) return
        try {
            val base64 = poster.substringAfter(";base64,", "")
            val data = Base64.decode(base64, Base64.DEFAULT)
            val bitmap = BitmapFactory.decodeByteArray(data, 0, data.size) ?: return
            tambahGambarPratinjau(kartuPesan, bitmap, att, "Poster $nama", dariBos)
        } catch (e: Throwable) {
            // Poster gagal tampil, kartu video tetap jalan.
        }
    }

    private fun tambahLampiran(kartuPesan: LinearLayout, att: JSONObject?, dariBos: Boolean = false) {
        if (att == null) return
        val nama = att.optString("name").ifBlank { "lampiran" }
        val mime = att.optString("mime")
        val dataUrl = att.optString("dataUrl")
        val url = att.optString("url")
        if (att.optBoolean("perluDrive")) {
            tambahPoster(kartuPesan, att, nama, dariBos)
            val cuplikanPerlu = att.optString("cuplikan")
            if (cuplikanPerlu.isNotBlank()) {
                kartuPesan.addView(teks(cuplikanPerlu, 13f, false, warnaRedup))
            }
            kartuPesan.addView(teks(
                "Berkas $nama ada di ruang akun agent. Tautkan Google Drive di Pengaturan desktop supaya berkas tersimpan sebagai tautan Drive.",
                13f, false, warnaRedup
            ))
            return
        }
        if (dataUrl.isBlank() && url.isBlank()) {
            kartuPesan.addView(teks(
                "Lampiran $nama terlalu besar untuk dikirim ke HP. Buka di desktop untuk menyimpannya.",
                13f, false, warnaRedup
            ))
            return
        }
        val jenis = UnduhanLogika.jenisPratinjau(mime, nama)
        if (jenis == "video") tambahPoster(kartuPesan, att, nama, dariBos)
        if (jenis == "gambar" && dataUrl.isNotBlank()) {
            try {
                val base64 = dataUrl.substringAfter(";base64,", "")
                val data = Base64.decode(base64, Base64.DEFAULT)
                val bitmap = BitmapFactory.decodeByteArray(data, 0, data.size)
                if (bitmap != null) {
                    tambahGambarPratinjau(kartuPesan, bitmap, att, nama, dariBos)
                }
            } catch (e: Throwable) {
                // Pratinjau gagal, tombol simpan tetap jalan.
            }
        } else if (jenis == "teks") {
            val cuplikan = att.optString("cuplikan").ifBlank { att.optString("isiTeks") }
            if (cuplikan.isNotBlank()) {
                kartuPesan.addView(teks(
                    if (cuplikan.length > 2000) cuplikan.take(2000) + "\n…" else cuplikan,
                    13f, false, warnaRedup
                ))
            } else if (dataUrl.isNotBlank()) {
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
        } else if (jenis == "pdf") {
            kartuPesan.addView(teks("Pratinjau PDF dibuka lewat tombol Buka.", 13f, false, warnaRedup))
        } else if (nama.lowercase().endsWith(".zip")) {
            kartuPesan.addView(teks("Arsip ZIP. Simpan atau buka untuk melihat isinya.", 13f, false, warnaRedup))
        }
        val ukuran = att.optLong("size")
        val labelSumber = if (att.optString("sumber") == "drive") "Google Drive · " else ""
        val ekst = nama.substringAfterLast('.', "").uppercase()
        val labelJenis = when {
            jenis == "gambar" -> "Gambar"
            jenis == "video" -> "Video"
            jenis == "pdf" -> "Dokumen PDF"
            ekst == "ZIP" -> "Arsip ZIP"
            ekst.isNotBlank() -> "Dokumen $ekst"
            else -> "Berkas"
        }
        kartuPesan.addView(teks(
            labelSumber + labelJenis + ": " + nama +
                if (ukuran > 0) " (" + UnduhanLogika.formatUkuran(ukuran) + ")" else "",
            13f, true, warnaTeal
        ))
        if (url.startsWith("https://drive.google.com/")) {
            kartuPesan.addView(barisTombol(
                tombol("Simpan di HP", true) { simpanLampiran(att) },
                tombol("Buka") { bukaLampiran(att) },
                tombol("Buka di Google Drive") {
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                    } catch (e: Throwable) {
                        statusTeks.text = "Tautan Drive gagal dibuka."
                    }
                }
            ))
        } else {
            kartuPesan.addView(barisTombol(
                tombol("Simpan di HP", true) { simpanLampiran(att) },
                tombol("Buka") { bukaLampiran(att) },
                tombol("Bagikan") { bagikanLampiran(att) }
            ))
        }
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
       kartu. Pesan Bos rata kanan lebar maksimal sekitar 78
       persen, avatar di sisi kanan kartu, garis warna di tepi
       kanan. Isi tambahan, lampiran, reaksi, dan tombol
       persetujuan ditambahkan pemanggil ke kolom isi. */
    private fun kartuPesanDiskusi(
        pengirim: JSONObject?,
        nama: String,
        peran: String,
        waktu: String,
        isi: String,
        warnaHex: String?,
        dariBos: Boolean = false
    ): Pair<LinearLayout, LinearLayout> {
        val baris = LinearLayout(this)
        baris.orientation = LinearLayout.HORIZONTAL
        baris.gravity = Gravity.TOP
        val paramsBaris = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        paramsBaris.bottomMargin = dp(16)
        baris.layoutParams = paramsBaris
        if (dariBos) {
            // Ruang kosong kiri menahan kartu Bos di kanan.
            val penahan = View(this)
            penahan.layoutParams = LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 22f
            )
            baris.addView(penahan)
        } else {
            baris.addView(avatarDari(pengirim))
        }

        val kartuLuar = LinearLayout(this)
        kartuLuar.orientation = LinearLayout.HORIZONTAL
        val latar = GradientDrawable()
        latar.setColor(warnaPermukaan)
        latar.cornerRadius = dp(16).toFloat()
        kartuLuar.background = latar
        kartuLuar.clipToOutline = true
        val paramsKartu = LinearLayout.LayoutParams(
            0, ViewGroup.LayoutParams.WRAP_CONTENT, if (dariBos) 78f else 1f
        )
        if (dariBos) paramsKartu.rightMargin = dp(10) else paramsKartu.leftMargin = dp(10)
        kartuLuar.layoutParams = paramsKartu

        val garis = View(this)
        garis.setBackgroundColor(warnaDariHex(warnaHex))
        garis.layoutParams = LinearLayout.LayoutParams(dp(4), ViewGroup.LayoutParams.MATCH_PARENT)
        if (!dariBos) kartuLuar.addView(garis)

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
        if (dariBos) kartuLuar.addView(garis)
        baris.addView(kartuLuar)
        if (dariBos) baris.addView(avatarDari(pengirim))
        return Pair(baris, isiKolom)
    }

    /* Strip balasan kutip di dalam kartu pesan. */
    private fun tambahKutipan(isiKolom: LinearLayout, kutipan: String) {
        if (kutipan.isBlank()) return
        val t = teks(kutipan, 12.5f, false, warnaRedup)
        val latar = GradientDrawable()
        latar.setColor(if (gelap) Color.parseColor("#1A1A1A") else Color.parseColor("#F3ECDD"))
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
            latar.setStroke(dp(1), if (gelap) Color.parseColor("#2A2A2A") else Color.parseColor("#E7DDCB"))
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

    /* Tombol pilihan opsi di bawah balasan agent (1.0.82),
       kotak garis putus putus seperti desktop. Klik saat
       terhubung diteruskan ke desktop sebagai aksi pilih-opsi,
       mode lokal menandai pilihan dan mencatat pesan Bos
       lokal. Terpilih ditandai, sisanya nonaktif. */
    private fun tambahOpsiPesan(
        isiKolom: LinearLayout, pesan: JSONObject, konteks: String, memberId: Int?
    ) {
        val daftar = pesan.optJSONArray("opsi") ?: return
        if (daftar.length() < 2) return
        val terpilih = pesan.optInt("opsiTerpilih", -1)
        for (i in 0 until daftar.length()) {
            val teksOpsi = daftar.optString(i)
            if (teksOpsi.isBlank()) continue
            val dipilih = terpilih == i
            val tombolOpsi = teks(
                (if (dipilih) "✓ " else "") + teksOpsi, 14f, dipilih, warnaTeks
            )
            tombolOpsi.gravity = Gravity.CENTER_VERTICAL
            tombolOpsi.minimumHeight = dp(48)
            tombolOpsi.setPadding(dp(16), dp(12), dp(16), dp(12))
            val latar = GradientDrawable()
            latar.cornerRadius = dp(14).toFloat()
            if (dipilih) {
                latar.setColor(if (gelap) Color.parseColor("#0D2B28") else Color.parseColor("#D9EFE9"))
                latar.setStroke(dp(2), warnaTealAktif)
            } else {
                latar.setColor(Color.TRANSPARENT)
                latar.setStroke(
                    dp(2), if (gelap) Color.parseColor("#8F8F8F") else Color.parseColor("#7E8A7D"),
                    dp(6).toFloat(), dp(4).toFloat()
                )
            }
            tombolOpsi.background = latar
            if (terpilih >= 0 && !dipilih) tombolOpsi.alpha = 0.45f
            val params = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            )
            params.topMargin = dp(8)
            tombolOpsi.layoutParams = params
            tombolOpsi.contentDescription = "Pilihan: " + teksOpsi
            if (terpilih < 0) {
                tombolOpsi.isClickable = true
                tombolOpsi.isFocusable = true
                tombolOpsi.setOnClickListener {
                    if (desktopTerhubung) {
                        val aksi = JSONObject()
                            .put("aksi", "pilih-opsi")
                            .put("konteks", konteks)
                            .put("messageId", pesan.optInt("id"))
                            .put("indeks", i)
                        if (memberId != null) aksi.put("memberId", memberId)
                        klien.kirimAksi(aksi)
                    } else {
                        pesan.put("opsiTerpilih", i)
                        dataLokal?.let { data ->
                            if (konteks == "grup") {
                                DataLokal.tambahPesanGrup(data, grupId ?: 1, teksOpsi)
                            } else if (memberId != null) {
                                DataLokal.tambahPesanPribadi(data, memberId, teksOpsi)
                            }
                        }
                        simpanDataLokal()
                        snapshot = dataLokal
                        tampilkan()
                    }
                }
            }
            isiKolom.addView(tombolOpsi)
        }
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
        judulBagian("# " + grup.optString("name"))
        konten.addView(barisTabChatAndroid())
        konten.addView(tombol(
            if (panelAnggotaAndroid) "Sembunyikan panel anggota" else "Tampilkan panel anggota"
        ) {
            panelAnggotaAndroid = !panelAnggotaAndroid
            tampilkan()
        })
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
        konten.addView(teks("Anggota tampil", 13f, true))
        konten.addView(barisFilterKategori())
        val anggotaGrup = DataLokal.idsDariJson(grup.optJSONArray("memberIds"))
            .mapNotNull { anggota(it) }
        val anggotaGrupTampil = agentTampilFilter(anggotaGrup)
        konten.addView(teks(
            if (filterKategoriId == null) {
                anggotaGrup.size.toString() + " anggota"
            } else {
                anggotaGrupTampil.size.toString() + " dari " + anggotaGrup.size +
                    " anggota tampil · " + (kategoriAktif()?.optString("name") ?: "Kategori")
            },
            12f, false, warnaRedup
        ))
        if (anggotaGrupTampil.isEmpty()) {
            konten.addView(jarakAtas(teks(
                "Tidak ada anggota grup pada kategori " +
                    (kategoriAktif()?.optString("name") ?: "") + ".",
                13f, false, warnaRedup
            ), 8))
        } else if (panelAnggotaAndroid) {
            anggotaGrupTampil.forEach { m ->
                val kartuAnggota = kartu()
                kartuAnggota.addView(barisAgent(
                    m, m.optString("name"), m.optString("role")
                ))
                val namaKategori = namaKategoriAgent(m)
                if (namaKategori.isNotEmpty()) {
                    kartuAnggota.addView(jarakAtas(teks(
                        namaKategori.joinToString(" · "), 12f, true, warnaTealAktif
                    ), 8))
                }
                barisStatusKerja(m)?.let { kartuAnggota.addView(it) }
                kartuAnggota.addView(blokKuotaAndroid(m))
                konten.addView(kartuAnggota)
            }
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
                pengirim?.optString("color"),
                dariBos
            )
            tambahKutipan(isiKolom, pesan.optString("kutipan"))
            tambahLampiran(isiKolom, pesan.optJSONObject("attachment"), dariBos)
            pesan.optJSONArray("attachments")?.let { daftar ->
                for (i in 0 until daftar.length()) tambahLampiran(isiKolom, daftar.optJSONObject(i), dariBos)
            }
            tambahReaksi(isiKolom, pesan.optJSONArray("reaksi"))
            if (!dariBos) tambahOpsiPesan(isiKolom, pesan, "grup", null)
            konten.addView(baris)
        }
        indikatorKerjaDaftar(groupId = grupId).forEach { gelembungIndikatorKerja(it) }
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
        konten.addView(barisTabChatAndroid())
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
                pengirim?.optString("color"),
                dari == "bos"
            )
            tambahKutipan(isiKolom, pesan.optString("kutipan"))
            tambahLampiran(isiKolom, pesan.optJSONObject("attachment"), dari == "bos")
            pesan.optJSONArray("attachments")?.let { daftar ->
                for (i in 0 until daftar.length()) tambahLampiran(isiKolom, daftar.optJSONObject(i), dari == "bos")
            }
            tambahReaksi(isiKolom, pesan.optJSONArray("reaksi"))
            if (dari == "agent") tambahOpsiPesan(isiKolom, pesan, "pribadi", memberId)
            konten.addView(baris)
        }
        indikatorKerjaDaftar(konteks = "pribadi", memberId = memberId)
            .forEach { gelembungIndikatorKerja(it) }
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
        paramsBaris.bottomMargin = dp(18)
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
        k.addView(jarakAtas(teks(statusPembaruan, 13f, false, warnaRedup), 12))
        val tokenAda = penyimpanan.ambilTokenGithub().isNotBlank()
        k.addView(jarakAtas(teks(
            if (tokenAda) {
                "Token GitHub tersimpan terenkripsi di HP ini."
            } else {
                "Repo KumpulMuse masih privat. Tanpa token GitHub, cek " +
                    "pembaruan akan gagal. Isi token bila punya, token " +
                    "tersimpan terenkripsi di HP dan tidak ditampilkan lagi."
            },
            13f, false, warnaRedup
        ), 14))
        val kolomToken = EditText(this)
        kolomToken.hint = if (tokenAda) "Token baru untuk mengganti" else "Token GitHub"
        kolomToken.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        k.addView(rapikanKolomForm(kolomToken, 16))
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
        val progres = jarakAtas(teks("", 13f, false, warnaRedup), 12)
        progresTeks = progres
        k.addView(progres)
        if (berkasApkSiap != null) {
            k.addView(jarakAtas(teks(
                "APK siap dipasang: " + berkasApkSiap!!.name,
                13f, true, warnaHijau
            ), 14))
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
        k.addView(jarakAtas(teks(
            "Unduh berkas dari alamat https langsung di aplikasi. Hasilnya " +
                "tersimpan di folder unduhan KumpulMuse di HP ini.",
            13f, false, warnaRedup
        ), 4))
        val kolomUrl = EditText(this)
        kolomUrl.hint = "Alamat https berkas"
        kolomUrl.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
        k.addView(rapikanKolomForm(kolomUrl, 16))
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
            k.addView(jarakAtas(teks(
                "Berkas terakhir: " + berkasTerakhir!!.name,
                13f, true, warnaTeal
            ), 14))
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
                "tetap di desktop.",
            13f, false, warnaRedup
        ), 14))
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
            snapshot = DataLokal.normalisasiKategori(snapshotBaru)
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
