package id.kumpulmuse.app

import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

/**
 * Data lokal HP supaya aplikasi Android bisa dipakai tanpa
 * desktop. Bentuknya sama dengan snapshot sinkron dari desktop,
 * jadi semua layar membaca struktur yang sama. Pairing QR
 * mengganti data ini dengan data desktop. Putus koneksi kembali
 * ke data lokal terakhir yang tersimpan di HP.
 */
object DataLokal {

    private fun anggota(
        id: Int, nama: String, peran: String, warna: String, wajah: String,
        categoryIds: List<Int> = emptyList()
    ): JSONObject = JSONObject()
        .put("id", id)
        .put("name", nama)
        .put("role", peran)
        .put("color", warna)
        .put("kind", "muse")
        .put("categoryIds", JSONArray(categoryIds))
        .put("avatar", JSONObject().put("wajah", wajah).put("warna", warna))

    private fun kategori(id: Int, nama: String): JSONObject =
        JSONObject().put("id", id).put("name", nama)

    fun kategoriAwal(): JSONArray = JSONArray()
        .put(kategori(1, "Media"))
        .put(kategori(2, "Digital Marketing"))
        .put(kategori(3, "Visual dan Produksi"))
        .put(kategori(4, "QC"))
        .put(kategori(5, "Koordinator"))

    private fun tanggalGeser(sekarang: Long, hari: Int): String {
        val kalender = Calendar.getInstance()
        kalender.timeInMillis = sekarang
        kalender.add(Calendar.DAY_OF_YEAR, hari)
        return SimpleDateFormat("yyyy-MM-dd", Locale("id", "ID")).format(kalender.time)
    }

    /* Data awal lokal: lima agent bawaan, proyek, sesi, skill,
       dan laporan contoh supaya Monitor dan Analitik langsung
       hidup. Semua tersimpan di HP dan bisa diganti data
       desktop sesudah pairing. */
    fun buatAwal(sekarang: Long = System.currentTimeMillis()): JSONObject {
        val members = JSONArray()
            .put(anggota(1, "Mate", "Koordinator", "#0e7c86", "kotak-antena", listOf(5)))
            .put(anggota(2, "Nexa", "Riset & angka", "#e4572e", "lingkaran-visor", listOf(1, 2)))
            .put(anggota(3, "Pepper", "Visual & produksi", "#7c4d9e", "kubah-senyum", listOf(1, 3)))
            .put(anggota(4, "Ziggy", "Naskah & ide", "#2e9e4f", "segienam-zigzag", listOf(1)))
            .put(anggota(5, "Elsa", "QC / tukang cek", "#e56b9f", "kapsul-cincin", listOf(4)))

        val projects = JSONArray()
            .put(
                JSONObject()
                    .put("id", 1).put("nama", "Siapkan ruang kerja tim")
                    .put("memberId", 1).put("status", "berjalan")
                    .put("kemajuan", "Agent dan grup sudah siap di HP ini.")
                    .put("hambatan", "").put("keputusan", "")
                    .put("keputusanAt", JSONObject.NULL)
                    .put("dibuatAt", sekarang).put("diubahAt", sekarang)
            )
            .put(
                JSONObject()
                    .put("id", 2).put("nama", "Tes koneksi desktop")
                    .put("memberId", 2).put("status", "terhambat")
                    .put("kemajuan", "Menunggu desktop untuk pairing QR.")
                    .put("hambatan", "Desktop belum terhubung. Pairing ada di Pengaturan, sifatnya opsional.")
                    .put("keputusan", "").put("keputusanAt", JSONObject.NULL)
                    .put("dibuatAt", sekarang).put("diubahAt", sekarang)
            )
            .put(
                JSONObject()
                    .put("id", 3).put("nama", "Tinjau rencana minggu ini")
                    .put("memberId", 3).put("status", "menunggu")
                    .put("kemajuan", "Rencana awal siap ditinjau Bos.")
                    .put("hambatan", "").put("keputusan", "")
                    .put("keputusanAt", JSONObject.NULL)
                    .put("dibuatAt", sekarang).put("diubahAt", sekarang)
            )

        val reports = JSONArray()
            .put(
                JSONObject()
                    .put("id", 1).put("memberId", 1)
                    .put("nama", "Mate").put("peran", "Koordinator")
                    .put("isi", "Ruang kerja lokal siap. Monitor, Sesi, Skill, dan Analitik bisa dibuka tanpa desktop.")
                    .put("sumber", "lokal").put("ts", sekarang)
            )
            .put(
                JSONObject()
                    .put("id", 2).put("memberId", 5)
                    .put("nama", "Elsa").put("peran", "QC / tukang cek")
                    .put("isi", "Data contoh lokal sudah diperiksa. Pairing desktop tetap opsional di Pengaturan.")
                    .put("sumber", "lokal").put("ts", sekarang - 3600000)
            )

        val sessions = JSONArray()
            .put(
                JSONObject()
                    .put("id", 1).put("judul", "Cek Monitor pagi")
                    .put("tanggal", tanggalGeser(sekarang, 1)).put("jam", "08:00")
                    .put("memberId", 1).put("status", "terjadwal")
                    .put("catatan", "Lihat proyek aktif dan hambatan.")
                    .put("dibuatAt", sekarang).put("diubahAt", sekarang)
            )
            .put(
                JSONObject()
                    .put("id", 2).put("judul", "Riset bahan minggu ini")
                    .put("tanggal", tanggalGeser(sekarang, 2)).put("jam", "10:00")
                    .put("memberId", 2).put("status", "terjadwal")
                    .put("catatan", "Kumpulkan data dan angka pendukung.")
                    .put("dibuatAt", sekarang).put("diubahAt", sekarang)
            )
            .put(
                JSONObject()
                    .put("id", 3).put("judul", "Cek hasil sebelum rilis")
                    .put("tanggal", tanggalGeser(sekarang, 3)).put("jam", "15:30")
                    .put("memberId", 5).put("status", "terjadwal")
                    .put("catatan", "Periksa bukti hasil kerja sebelum disetujui.")
                    .put("dibuatAt", sekarang).put("diubahAt", sekarang)
            )

        val tasks = JSONArray()
            .put(
                JSONObject()
                    .put("id", 1).put("judul", "Susun rencana kerja tim")
                    .put("memberId", 1).put("kolom", "dikerjakan")
                    .put("tenggat", tanggalGeser(sekarang, 2))
                    .put("kemajuan", 40)
                    .put("kemajuanTeks", "Pembagian peran sudah disepakati di grup.")
                    .put("kategoriId", 5).put("projectId", 1)
                    .put("hambatan", "").put("sumber", "lokal")
                    .put("dibuatAt", sekarang).put("diubahAt", sekarang)
            )
            .put(
                JSONObject()
                    .put("id", 2).put("judul", "Riset bahan dan referensi")
                    .put("memberId", 2).put("kolom", "belum")
                    .put("tenggat", tanggalGeser(sekarang, 4))
                    .put("kemajuan", 0).put("kemajuanTeks", "")
                    .put("kategoriId", 1).put("projectId", 1)
                    .put("hambatan", "").put("sumber", "lokal")
                    .put("dibuatAt", sekarang).put("diubahAt", sekarang)
            )
            .put(
                JSONObject()
                    .put("id", 3).put("judul", "Periksa hasil sebelum diserahkan")
                    .put("memberId", 5).put("kolom", "menunggu")
                    .put("tenggat", tanggalGeser(sekarang, 1))
                    .put("kemajuan", 90)
                    .put("kemajuanTeks", "Menunggu keputusan Bos.")
                    .put("kategoriId", 4).put("projectId", 3)
                    .put("hambatan", "").put("sumber", "lokal")
                    .put("dibuatAt", sekarang).put("diubahAt", sekarang)
            )

        val skills = JSONArray()
            .put(
                JSONObject()
                    .put("id", "humanizer").put("name", "Humanizer")
                    .put("description", "Tulis dan rapikan teks supaya terbaca seperti tulisan manusia, tanpa mengubah isi.")
                    .put("enabled", true).put("source", "bawaan").put("bawaan", true)
                    .put("memberIds", JSONArray().put(1).put(2).put(3).put(4).put(5))
            )
            .put(
                JSONObject()
                    .put("id", 1).put("name", "Riset cepat")
                    .put("description", "Kumpulkan data, angka, dan bukti terukur sebelum menyimpulkan.")
                    .put("enabled", true).put("source", "lokal")
                    .put("memberIds", JSONArray().put(2))
            )
            .put(
                JSONObject()
                    .put("id", 2).put("name", "Naskah rapi")
                    .put("description", "Susun ide jadi naskah singkat yang enak dibaca.")
                    .put("enabled", true).put("source", "lokal")
                    .put("memberIds", JSONArray().put(4))
            )
            .put(
                JSONObject()
                    .put("id", 3).put("name", "Cek hasil")
                    .put("description", "Minta bukti hasil kerja dan periksa sebelum menyetujui.")
                    .put("enabled", true).put("source", "lokal")
                    .put("memberIds", JSONArray().put(5))
            )

        val perkenalan = listOf(
            "Halo, aku Mate. Di grup ini aku membantu koordinasi dan tindak lanjut pekerjaanmu.",
            "Halo, aku Nexa. Aku membantu riset, data, dan angka.",
            "Halo, aku Pepper. Aku membantu visual dan produksi.",
            "Halo, aku Ziggy. Aku membantu ide dan naskah.",
            "Halo, aku Elsa. Aku membantu pemeriksaan hasil dan QC."
        )
        val pesanGrupAwal = JSONArray()
        perkenalan.forEachIndexed { indeks, isi ->
            pesanGrupAwal.put(
                JSONObject()
                    .put("id", indeks + 1)
                    .put("senderType", "member")
                    .put("memberId", indeks + 1)
                    .put("body", isi)
                    .put("ts", sekarang - (perkenalan.size - indeks) * 60000L)
            )
        }

        return JSONObject()
            .put("versi", 3)
            .put("lokal", true)
            .put(
                "owner", JSONObject()
                    .put("name", "Bos").put("role", "Pemilik")
                    .put("color", "#3e7cb1")
                    .put(
                        "avatar", JSONObject()
                            .put("wajah", "kotak-visor").put("warna", "#3e7cb1")
                    )
            )
            .put("members", members)
            .put("categories", kategoriAwal())
            .put(
                "groups", JSONArray().put(
                    JSONObject()
                        .put("id", 1).put("name", "Grup Tim")
                        .put("topic", "Koordinasi tim")
                        .put("memberIds", JSONArray().put(1).put(2).put(3).put(4).put(5))
                )
            )
            .put("projects", projects)
            .put("tasks", tasks)
            .put("reports", reports)
            .put("sessions", sessions)
            .put("skills", skills)
            .put("pesanGrup", JSONObject().put("1", pesanGrupAwal))
            .put("privateChats", JSONObject())
    }

    private fun idBerikut(daftar: JSONArray): Int {
        var terbesar = 0
        for (i in 0 until daftar.length()) {
            val id = daftar.optJSONObject(i)?.optInt("id") ?: 0
            if (id > terbesar) terbesar = id
        }
        return terbesar + 1
    }

    /* Pesan grup tanpa desktop tersimpan lokal sebagai pesan Bos.
       Tidak ada balasan pura pura. Catatan di layar menjelaskan
       agent menjawab sesudah desktop terhubung. */
    fun tambahPesanGrup(
        data: JSONObject, groupId: Int, teks: String,
        sekarang: Long = System.currentTimeMillis(),
        lampiran: JSONObject? = null
    ): JSONObject {
        val wadah = data.optJSONObject("pesanGrup") ?: JSONObject().also {
            data.put("pesanGrup", it)
        }
        val kunci = groupId.toString()
        val daftar = wadah.optJSONArray(kunci) ?: JSONArray().also {
            wadah.put(kunci, it)
        }
        daftar.put(
            JSONObject()
                .put("id", idBerikut(daftar))
                .put("senderType", "owner")
                .put("memberId", 0)
                .put("body", teks.trim())
                .put("ts", sekarang)
                .also { if (lampiran != null) it.put("attachment", lampiran) }
        )
        return data
    }

    fun tambahPesanPribadi(
        data: JSONObject, memberId: Int, teks: String,
        sekarang: Long = System.currentTimeMillis(),
        lampiran: JSONObject? = null
    ): JSONObject {
        val wadah = data.optJSONObject("privateChats") ?: JSONObject().also {
            data.put("privateChats", it)
        }
        val kunci = memberId.toString()
        val daftar = wadah.optJSONArray(kunci) ?: JSONArray().also {
            wadah.put(kunci, it)
        }
        daftar.put(
            JSONObject()
                .put("id", idBerikut(daftar))
                .put("dari", "bos")
                .put("isi", teks.trim())
                .put("ts", sekarang)
                .also { if (lampiran != null) it.put("attachment", lampiran) }
        )
        return data
    }

    /* Keputusan lokal mengikuti aturan desktop: setujui atau
       minta revisi membuat proyek berjalan lagi, keputusan dan
       waktunya tercatat. */
    fun putuskan(
        data: JSONObject, projectId: Int, keputusan: String,
        sekarang: Long = System.currentTimeMillis()
    ): JSONObject {
        val proyek = data.optJSONArray("projects") ?: return data
        for (i in 0 until proyek.length()) {
            val p = proyek.optJSONObject(i) ?: continue
            if (p.optInt("id") != projectId) continue
            val revisi = keputusan == "revisi"
            p.put("status", "berjalan")
            p.put("keputusan", if (revisi) "Minta revisi" else "Disetujui")
            p.put("keputusanAt", sekarang)
            p.put(
                "kemajuan",
                if (revisi) "Bos meminta revisi." else "Disetujui Bos, proyek jalan lagi."
            )
            p.put("diubahAt", sekarang)
        }
        return data
    }

    /* ---------- Kategori filter agent (1.0.63) ---------- */

    const val KATEGORI_NAMA_MAKS = 40
    const val KATEGORI_MAKS = 30

    data class HasilKategori(val ok: Boolean, val pesan: String, val id: Int = 0)

    private fun kategoriDariPeran(agent: JSONObject): List<Int> {
        val peran = agent.optString("role").lowercase(Locale("id", "ID"))
        val nama = agent.optString("name").lowercase(Locale("id", "ID"))
        val hasil = mutableListOf<Int>()
        fun tambah(id: Int) { if (!hasil.contains(id)) hasil.add(id) }
        if (Regex("koordinator|coordinator|pemimpin|lead").containsMatchIn(peran)) tambah(5)
        if (Regex("qc|quality|tukang cek|pemeriksa|review").containsMatchIn(peran)) tambah(4)
        if (Regex("visual|produksi|desain|design|video|gambar").containsMatchIn(peran)) tambah(3)
        if (Regex("marketing|pemasaran|iklan|ads|promosi|seo|affiliate|afiliat").containsMatchIn(peran)) tambah(2)
        if (Regex("media|konten|naskah|ide|riset|data|angka|editor|penulis").containsMatchIn(peran)) tambah(1)
        if (hasil.isEmpty() && nama == "pepper") tambah(3)
        if (hasil.isEmpty() && nama == "elsa") tambah(4)
        if (hasil.isEmpty() && nama == "mate") tambah(5)
        return hasil
    }

    /* Data lokal lama belum punya categories. Contoh awal dibuat
       sekali dan agent lama diberi label dari perannya. Daftar
       kosong sesudah itu dihormati. */
    fun normalisasiKategori(data: JSONObject): JSONObject {
        val pertamaKali = data.optJSONArray("categories") == null
        if (pertamaKali) {
            data.put("categories", kategoriAwal())
        } else {
            val bersih = JSONArray()
            val idTerpakai = mutableSetOf<Int>()
            val namaTerpakai = mutableSetOf<String>()
            val lama = data.optJSONArray("categories")
            if (lama != null) {
                for (i in 0 until lama.length()) {
                    if (bersih.length() >= KATEGORI_MAKS) break
                    val k = lama.optJSONObject(i) ?: continue
                    val id = k.optInt("id")
                    val nama = k.optString("name").trim().take(KATEGORI_NAMA_MAKS)
                    val kunci = nama.lowercase(Locale("id", "ID"))
                    if (id <= 0 || nama.isBlank() || idTerpakai.contains(id) ||
                        namaTerpakai.contains(kunci)) continue
                    bersih.put(kategori(id, nama))
                    idTerpakai.add(id)
                    namaTerpakai.add(kunci)
                }
            }
            data.put("categories", bersih)
        }
        listOf("members", "archivedMembers").forEach { kunci ->
            val daftarAgent = data.optJSONArray(kunci) ?: return@forEach
            for (i in 0 until daftarAgent.length()) {
                val m = daftarAgent.optJSONObject(i) ?: continue
                val ids = if (m.optJSONArray("categoryIds") == null) {
                    if (pertamaKali) kategoriDariPeran(m) else emptyList()
                } else {
                    idsKategoriValid(data, idsDariJson(m.optJSONArray("categoryIds")))
                }
                m.put("categoryIds", JSONArray(ids))
            }
        }
        return data
    }

    fun idsDariJson(array: JSONArray?): List<Int> {
        if (array == null) return emptyList()
        return (0 until array.length()).map { array.optInt(it) }.filter { it > 0 }
    }

    fun idsKategoriValid(data: JSONObject, ids: List<Int>): List<Int> {
        val ada = mutableSetOf<Int>()
        val categories = data.optJSONArray("categories")
        if (categories != null) {
            for (i in 0 until categories.length()) {
                categories.optJSONObject(i)?.optInt("id")?.let { ada.add(it) }
            }
        }
        return ids.filter { ada.contains(it) }.distinct()
    }

    private fun kategoriByNama(data: JSONObject, nama: String): JSONObject? {
        val kunci = nama.trim().lowercase(Locale("id", "ID"))
        val categories = data.optJSONArray("categories") ?: return null
        for (i in 0 until categories.length()) {
            val k = categories.optJSONObject(i) ?: continue
            if (k.optString("name").trim().lowercase(Locale("id", "ID")) == kunci) return k
        }
        return null
    }

    private fun validasiNamaKategori(
        data: JSONObject, nama: String, kecualiId: Int = 0
    ): HasilKategori {
        val bersih = nama.trim()
        if (bersih.isBlank()) return HasilKategori(false, "Nama kategori wajib diisi.")
        if (bersih.length > KATEGORI_NAMA_MAKS) {
            return HasilKategori(
                false,
                "Nama kategori paling banyak $KATEGORI_NAMA_MAKS karakter."
            )
        }
        val sama = kategoriByNama(data, bersih)
        if (sama != null && sama.optInt("id") != kecualiId) {
            return HasilKategori(false, "Kategori \"${sama.optString("name")}\" sudah ada.")
        }
        return HasilKategori(true, bersih)
    }

    fun tambahKategori(data: JSONObject, nama: String): HasilKategori {
        normalisasiKategori(data)
        val categories = daftar(data, "categories")
        val v = validasiNamaKategori(data, nama)
        if (!v.ok) return v
        if (categories.length() >= KATEGORI_MAKS) {
            return HasilKategori(
                false,
                "Kategori sudah penuh, $KATEGORI_MAKS dari $KATEGORI_MAKS. " +
                    "Hapus kategori yang tidak dipakai dulu bila mau menambah."
            )
        }
        val id = idBerikut(categories)
        categories.put(kategori(id, v.pesan))
        return HasilKategori(true, "Kategori ${v.pesan} ditambah.", id)
    }

    fun ubahKategori(data: JSONObject, id: Int, nama: String): HasilKategori {
        normalisasiKategori(data)
        val categories = daftar(data, "categories")
        var target: JSONObject? = null
        for (i in 0 until categories.length()) {
            val k = categories.optJSONObject(i) ?: continue
            if (k.optInt("id") == id) target = k
        }
        val kategori = target
            ?: return HasilKategori(false, "Kategori tidak ditemukan. Daftar mungkin sudah berubah.")
        val v = validasiNamaKategori(data, nama, id)
        if (!v.ok) return v
        kategori.put("name", v.pesan)
        return HasilKategori(true, "Nama kategori menjadi ${v.pesan}.", id)
    }

    /* Menghapus kategori hanya melepas label dari agent. */
    fun hapusKategori(data: JSONObject, id: Int): HasilKategori {
        normalisasiKategori(data)
        val categories = daftar(data, "categories")
        var nama = ""
        val sisa = JSONArray()
        for (i in 0 until categories.length()) {
            val k = categories.optJSONObject(i) ?: continue
            if (k.optInt("id") == id) nama = k.optString("name") else sisa.put(k)
        }
        if (nama.isBlank()) {
            return HasilKategori(false, "Kategori tidak ditemukan. Daftar mungkin sudah berubah.")
        }
        data.put("categories", sisa)
        listOf("members", "archivedMembers").forEach { kunci ->
            val daftarAgent = data.optJSONArray(kunci) ?: return@forEach
            for (i in 0 until daftarAgent.length()) {
                val m = daftarAgent.optJSONObject(i) ?: continue
                m.put(
                    "categoryIds",
                    JSONArray(idsDariJson(m.optJSONArray("categoryIds")).filter { it != id })
                )
            }
        }
        return HasilKategori(true, "Kategori $nama dihapus. Agentnya tetap ada.", id)
    }

    fun siapkanKategoriPilihan(
        data: JSONObject, ids: List<Int>, namaBaru: List<String>
    ): HasilKategori {
        normalisasiKategori(data)
        val categories = daftar(data, "categories")
        val baruBersih = mutableListOf<String>()
        for (nama in namaBaru) {
            if (nama.isBlank() || kategoriByNama(data, nama) != null) continue
            if (baruBersih.any {
                    it.lowercase(Locale("id", "ID")) ==
                        nama.trim().lowercase(Locale("id", "ID"))
                }) continue
            val v = validasiNamaKategori(data, nama)
            if (!v.ok) return v
            baruBersih.add(v.pesan)
        }
        if (categories.length() + baruBersih.size > KATEGORI_MAKS) {
            return HasilKategori(
                false,
                "Kategori sudah penuh, $KATEGORI_MAKS dari $KATEGORI_MAKS. " +
                    "Hapus kategori yang tidak dipakai dulu bila mau menambah."
            )
        }
        val hasilIds = idsKategoriValid(data, ids).toMutableList()
        baruBersih.forEach { nama ->
            val tambah = tambahKategori(data, nama)
            if (!tambah.ok) return tambah
            if (!hasilIds.contains(tambah.id)) hasilIds.add(tambah.id)
        }
        namaBaru.forEach { nama ->
            kategoriByNama(data, nama)?.optInt("id")?.let {
                if (!hasilIds.contains(it)) hasilIds.add(it)
            }
        }
        return HasilKategori(true, hasilIds.joinToString(","))
    }

    fun agentDalamKategori(agent: JSONObject, kategoriId: Int?): Boolean {
        if (kategoriId == null || kategoriId == 0) return true
        return idsDariJson(agent.optJSONArray("categoryIds")).contains(kategoriId)
    }

    /* ---------- Tambah, ubah, hapus agent (1.0.47) ---------- */

    const val MAKS_ANGGOTA = 10

    data class HasilAgent(val ok: Boolean, val pesan: String, val id: Int = 0)

    private fun validasiAgent(
        nama: String, peran: String, wajah: String, warna: String
    ): HasilAgent {
        val n = nama.trim()
        val r = peran.trim()
        if (n.isEmpty()) return HasilAgent(false, "Nama agent wajib diisi.")
        if (n.length > 40) return HasilAgent(false, "Nama agent paling banyak 40 karakter.")
        if (r.length > 60) return HasilAgent(false, "Peran agent paling banyak 60 karakter.")
        if (PustakaAvatar.WAJAH.none { it.first == wajah }) {
            return HasilAgent(false, "Wajah robot tidak dikenal.")
        }
        if (PustakaAvatar.WARNA.none { it.first.equals(warna, true) }) {
            return HasilAgent(false, "Warna avatar tidak dikenal.")
        }
        return HasilAgent(true, "")
    }

    private fun daftar(data: JSONObject, kunci: String): JSONArray {
        var arr = data.optJSONArray(kunci)
        if (arr == null) {
            arr = JSONArray()
            data.put(kunci, arr)
        }
        return arr
    }

    /* Id agent tidak pernah dipakai ulang, agent terarsip ikut
       dihitung supaya riwayat lama tidak tertukar. */
    private fun idAgentBerikut(data: JSONObject): Int {
        var terbesar = 0
        listOf("members", "archivedMembers").forEach { kunci ->
            val arr = data.optJSONArray(kunci)
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val id = arr.optJSONObject(i)?.optInt("id") ?: 0
                    if (id > terbesar) terbesar = id
                }
            }
        }
        return terbesar + 1
    }

    fun pesanPenuh(): String =
        "Agent sudah penuh, $MAKS_ANGGOTA dari $MAKS_ANGGOTA. " +
            "Hapus agent yang tidak dipakai dulu bila mau menambah."

    fun tambahAgent(
        data: JSONObject, nama: String, peran: String,
        wajah: String, warna: String,
        categoryIds: List<Int> = emptyList(),
        kategoriBaru: List<String> = emptyList()
    ): HasilAgent {
        val v = validasiAgent(nama, peran, wajah, warna)
        if (!v.ok) return v
        val members = daftar(data, "members")
        if (members.length() >= MAKS_ANGGOTA) return HasilAgent(false, pesanPenuh())
        val pilihan = siapkanKategoriPilihan(data, categoryIds, kategoriBaru)
        if (!pilihan.ok) return HasilAgent(false, pilihan.pesan)
        val idsKategori = pilihan.pesan.split(",")
            .mapNotNull { it.toIntOrNull() }
        val id = idAgentBerikut(data)
        val agent = anggota(
            id, nama.trim(),
            peran.trim().ifBlank { "Anggota" },
            warna.lowercase(), wajah, idsKategori
        )
        members.put(agent)
        /* Humanizer bawaan (1.0.84) ikut terpasang ke agent baru. */
        val skills = daftar(data, "skills")
        var humanizer: JSONObject? = null
        for (i in 0 until skills.length()) {
            val sk = skills.optJSONObject(i) ?: continue
            if (sk.optString("id") == "humanizer") humanizer = sk
        }
        if (humanizer == null) {
            humanizer = JSONObject()
                .put("id", "humanizer").put("name", "Humanizer")
                .put("description", "Tulis dan rapikan teks supaya terbaca seperti tulisan manusia, tanpa mengubah isi.")
                .put("enabled", true).put("source", "bawaan").put("bawaan", true)
                .put("memberIds", JSONArray())
            skills.put(humanizer)
        }
        val pemakai = humanizer!!.optJSONArray("memberIds") ?: JSONArray()
        pemakai.put(id)
        humanizer!!.put("memberIds", pemakai)
        val groups = daftar(data, "groups")
        for (i in 0 until groups.length()) {
            val g = groups.optJSONObject(i) ?: continue
            var ids = g.optJSONArray("memberIds")
            if (ids == null) {
                ids = JSONArray()
                g.put("memberIds", ids)
            }
            var sudah = false
            for (j in 0 until ids.length()) if (ids.optInt(j) == id) sudah = true
            if (!sudah) ids.put(id)
        }
        return HasilAgent(true, "Agent ${nama.trim()} ditambah.", id)
    }

    fun ubahAgent(
        data: JSONObject, id: Int, nama: String, peran: String,
        wajah: String, warna: String,
        categoryIds: List<Int>? = null,
        kategoriBaru: List<String> = emptyList()
    ): HasilAgent {
        val v = validasiAgent(nama, peran, wajah, warna)
        if (!v.ok) return v
        val members = daftar(data, "members")
        for (i in 0 until members.length()) {
            val m = members.optJSONObject(i) ?: continue
            if (m.optInt("id") != id) continue
            val pilihan = siapkanKategoriPilihan(
                data,
                categoryIds ?: idsDariJson(m.optJSONArray("categoryIds")),
                kategoriBaru
            )
            if (!pilihan.ok) return HasilAgent(false, pilihan.pesan)
            m.put(
                "categoryIds",
                JSONArray(pilihan.pesan.split(",").mapNotNull { it.toIntOrNull() })
            )
            m.put("name", nama.trim())
            m.put("role", peran.trim().ifBlank { "Anggota" })
            m.put("color", warna.lowercase())
            m.put(
                "avatar", JSONObject()
                    .put("wajah", wajah).put("warna", warna.lowercase())
            )
            return HasilAgent(true, "Agent ${nama.trim()} diperbarui.", id)
        }
        return HasilAgent(false, "Agent tidak ditemukan. Daftar mungkin sudah berubah.")
    }

    private fun saringId(arr: JSONArray?, id: Int): JSONArray {
        val hasil = JSONArray()
        if (arr != null) {
            for (i in 0 until arr.length()) {
                val nilai = arr.opt(i)
                if (nilai is Number && nilai.toInt() == id) continue
                hasil.put(nilai)
            }
        }
        return hasil
    }

    private fun capRiwayat(data: JSONObject, kunci: String, agent: JSONObject) {
        val arr = data.optJSONArray(kunci) ?: return
        for (i in 0 until arr.length()) {
            val x = arr.optJSONObject(i) ?: continue
            if (x.optInt("memberId") != agent.optInt("id")) continue
            if (x.optString("namaAgent").isBlank()) x.put("namaAgent", agent.optString("name"))
            if (x.optString("peranAgent").isBlank()) x.put("peranAgent", agent.optString("role"))
            if (x.optString("nama").isBlank()) x.put("nama", agent.optString("name"))
            if (x.optString("peran").isBlank()) x.put("peran", agent.optString("role"))
        }
    }

    /* Agent yang dihapus pindah ke archivedMembers. Riwayat
       pesan, proyek, sesi, dan laporan lama tetap menyebut
       namanya. Grup, chat pribadi, dan pemakai skill tidak
       lagi memuatnya. */
    fun hapusAgent(
        data: JSONObject, id: Int,
        sekarang: Long = System.currentTimeMillis()
    ): HasilAgent {
        val members = daftar(data, "members")
        var agent: JSONObject? = null
        val sisa = JSONArray()
        for (i in 0 until members.length()) {
            val m = members.optJSONObject(i) ?: continue
            if (m.optInt("id") == id) agent = m else sisa.put(m)
        }
        val terhapus = agent
            ?: return HasilAgent(false, "Agent tidak ditemukan. Daftar mungkin sudah berubah.")
        data.put("members", sisa)
        val arsipLama = daftar(data, "archivedMembers")
        val arsip = JSONArray()
        for (i in 0 until arsipLama.length()) {
            val m = arsipLama.optJSONObject(i) ?: continue
            if (m.optInt("id") != id) arsip.put(m)
        }
        arsip.put(
            JSONObject()
                .put("id", terhapus.optInt("id"))
                .put("name", terhapus.optString("name"))
                .put("role", terhapus.optString("role"))
                .put("color", terhapus.optString("color"))
                .put("kind", terhapus.optString("kind", "muse"))
                .put("categoryIds", terhapus.optJSONArray("categoryIds") ?: JSONArray())
                .put("avatar", terhapus.optJSONObject("avatar") ?: JSONObject())
                .put("dihapusAt", sekarang)
        )
        data.put("archivedMembers", arsip)
        val groups = daftar(data, "groups")
        for (i in 0 until groups.length()) {
            val g = groups.optJSONObject(i) ?: continue
            g.put("memberIds", saringId(g.optJSONArray("memberIds"), id))
        }
        data.optJSONObject("privateChats")?.remove(id.toString())
        val skills = data.optJSONArray("skills")
        if (skills != null) {
            for (i in 0 until skills.length()) {
                val sk = skills.optJSONObject(i) ?: continue
                if (sk.optJSONArray("memberIds") != null) {
                    sk.put("memberIds", saringId(sk.optJSONArray("memberIds"), id))
                }
            }
        }
        capRiwayat(data, "projects", terhapus)
        capRiwayat(data, "sessions", terhapus)
        capRiwayat(data, "reports", terhapus)
        return HasilAgent(true, "Agent ${terhapus.optString("name")} dihapus.", id)
    }
    /* ---------- Kanban dan sesi otomatis lokal (1.0.66) ----------
       Mode lokal tersimpan di HP. Saat terhubung, aksi yang
       sama diteruskan ke desktop lewat kirimAksi. */

    data class HasilTugas(val ok: Boolean, val pesan: String)

    val kolomKanban = listOf(
        "belum" to "Belum mulai",
        "dikerjakan" to "Sedang dikerjakan",
        "menunggu" to "Menunggu persetujuan",
        "terhambat" to "Terhambat",
        "selesai" to "Selesai"
    )

    fun labelKolom(kolom: String): String =
        kolomKanban.firstOrNull { it.first == kolom }?.second ?: "Belum mulai"

    private fun daftarTugas(data: JSONObject): JSONArray {
        var daftar = data.optJSONArray("tasks")
        if (daftar == null) {
            daftar = JSONArray()
            data.put("tasks", daftar)
        }
        return daftar
    }

    fun tambahTugas(
        data: JSONObject, judul: String, memberId: Int?, kolom: String,
        tenggat: String, kemajuan: Int, hambatan: String
    ): HasilTugas {
        if (judul.isBlank()) return HasilTugas(false, "Judul tugas perlu diisi.")
        if (kolom == "terhambat" && hambatan.isBlank()) {
            return HasilTugas(false, "Catatan hambatan perlu diisi.")
        }
        val daftar = daftarTugas(data)
        val sekarang = System.currentTimeMillis()
        daftar.put(
            JSONObject()
                .put("id", idBerikut(daftar))
                .put("judul", judul.trim())
                .put("memberId", memberId ?: JSONObject.NULL)
                .put("kolom", if (kolomKanban.any { it.first == kolom }) kolom else "belum")
                .put("tenggat", tenggat)
                .put("kemajuan", if (kolom == "selesai") 100 else kemajuan.coerceIn(0, 100))
                .put("kemajuanTeks", "")
                .put("hambatan", hambatan.trim())
                .put("sumber", "hp")
                .put("dibuatAt", sekarang).put("diubahAt", sekarang)
        )
        return HasilTugas(true, "Tugas tersimpan di HP ini.")
    }

    fun ubahTugas(
        data: JSONObject, id: Int, judul: String, memberId: Int?,
        kolom: String, tenggat: String, kemajuan: Int, hambatan: String
    ): HasilTugas {
        if (judul.isBlank()) return HasilTugas(false, "Judul tugas perlu diisi.")
        if (kolom == "terhambat" && hambatan.isBlank()) {
            return HasilTugas(false, "Catatan hambatan perlu diisi.")
        }
        val daftar = daftarTugas(data)
        for (i in 0 until daftar.length()) {
            val t = daftar.optJSONObject(i) ?: continue
            if (t.optInt("id") != id) continue
            t.put("judul", judul.trim())
            t.put("memberId", memberId ?: JSONObject.NULL)
            t.put("kolom", if (kolomKanban.any { it.first == kolom }) kolom else "belum")
            t.put("tenggat", tenggat)
            t.put("kemajuan", if (kolom == "selesai") 100 else kemajuan.coerceIn(0, 100))
            t.put("hambatan", hambatan.trim())
            t.put("diubahAt", System.currentTimeMillis())
            return HasilTugas(true, "Tugas diperbarui di HP ini.")
        }
        return HasilTugas(false, "Tugas tidak ditemukan.")
    }

    fun hapusTugas(data: JSONObject, id: Int): HasilTugas {
        val daftar = daftarTugas(data)
        val baru = JSONArray()
        var ketemu = false
        for (i in 0 until daftar.length()) {
            val t = daftar.optJSONObject(i) ?: continue
            if (t.optInt("id") == id) ketemu = true else baru.put(t)
        }
        if (!ketemu) return HasilTugas(false, "Tugas tidak ditemukan.")
        data.put("tasks", baru)
        return HasilTugas(true, "Tugas dihapus dari HP ini.")
    }

    fun pindahTugas(data: JSONObject, id: Int, kolom: String, hambatan: String): HasilTugas {
        if (kolomKanban.none { it.first == kolom }) {
            return HasilTugas(false, "Kolom tujuan tidak dikenal.")
        }
        val daftar = daftarTugas(data)
        for (i in 0 until daftar.length()) {
            val t = daftar.optJSONObject(i) ?: continue
            if (t.optInt("id") != id) continue
            val catatan = hambatan.ifBlank { t.optString("hambatan") }
            if (kolom == "terhambat" && catatan.isBlank()) {
                return HasilTugas(false, "Catatan hambatan perlu diisi.")
            }
            t.put("kolom", kolom)
            if (kolom == "terhambat") t.put("hambatan", catatan)
            if (kolom == "selesai") t.put("kemajuan", 100)
            if (kolom == "belum" && t.optInt("kemajuan") >= 100) t.put("kemajuan", 0)
            t.put("diubahAt", System.currentTimeMillis())
            return HasilTugas(true, "Tugas pindah ke " + labelKolom(kolom) + ".")
        }
        return HasilTugas(false, "Tugas tidak ditemukan.")
    }

    fun putuskanTugas(data: JSONObject, id: Int, revisi: Boolean): HasilTugas {
        val daftar = daftarTugas(data)
        for (i in 0 until daftar.length()) {
            val t = daftar.optJSONObject(i) ?: continue
            if (t.optInt("id") != id) continue
            t.put("kolom", if (revisi) "dikerjakan" else "selesai")
            t.put("kemajuan", if (revisi) minOf(t.optInt("kemajuan"), 90) else 100)
            t.put("keputusan", if (revisi) "Minta revisi" else "Disetujui")
            t.put("keputusanAt", System.currentTimeMillis())
            t.put("diubahAt", System.currentTimeMillis())
            return HasilTugas(true, "Keputusan tugas tersimpan di HP ini.")
        }
        return HasilTugas(false, "Tugas tidak ditemukan.")
    }

    fun usulkanSesi(
        data: JSONObject, judul: String, tanggal: String, jam: String,
        memberId: Int?, catatan: String, tugasId: Int?
    ): HasilTugas {
        if (judul.isBlank()) return HasilTugas(false, "Judul sesi perlu diisi.")
        if (tanggal.isBlank()) return HasilTugas(false, "Tanggal sesi perlu diisi.")
        var daftar = data.optJSONArray("sessions")
        if (daftar == null) {
            daftar = JSONArray()
            data.put("sessions", daftar)
        }
        val sekarang = System.currentTimeMillis()
        daftar.put(
            JSONObject()
                .put("id", idBerikut(daftar))
                .put("judul", judul.trim())
                .put("tanggal", tanggal)
                .put("jam", jam)
                .put("memberId", memberId ?: JSONObject.NULL)
                .put("status", "terjadwal")
                .put("catatan", catatan.trim())
                .put("persetujuan", "menunggu")
                .put("sumber", "hp")
                .put("tugasId", tugasId ?: JSONObject.NULL)
                .put("dibuatAt", sekarang).put("diubahAt", sekarang)
        )
        return HasilTugas(true, "Usulan sesi masuk daftar menunggu persetujuan.")
    }

    fun putuskanUsulanSesi(data: JSONObject, id: Int, tolak: Boolean): HasilTugas {
        val daftar = data.optJSONArray("sessions") ?: return HasilTugas(false, "Sesi tidak ditemukan.")
        for (i in 0 until daftar.length()) {
            val s = daftar.optJSONObject(i) ?: continue
            if (s.optInt("id") != id) continue
            s.put("persetujuan", if (tolak) "ditolak" else "disetujui")
            if (!tolak) s.put("status", "terjadwal")
            s.put("diubahAt", System.currentTimeMillis())
            return HasilTugas(true, if (tolak) "Usulan sesi ditolak." else "Usulan sesi disetujui.")
        }
        return HasilTugas(false, "Sesi tidak ditemukan.")
    }

}
