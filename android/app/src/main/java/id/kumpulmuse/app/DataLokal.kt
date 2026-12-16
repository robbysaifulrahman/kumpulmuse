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
        id: Int, nama: String, peran: String, warna: String, wajah: String
    ): JSONObject = JSONObject()
        .put("id", id)
        .put("name", nama)
        .put("role", peran)
        .put("color", warna)
        .put("kind", "muse")
        .put("avatar", JSONObject().put("wajah", wajah).put("warna", warna))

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
            .put(anggota(1, "Mate", "Koordinator", "#0e7c86", "kotak-antena"))
            .put(anggota(2, "Nexa", "Riset & angka", "#e4572e", "lingkaran-visor"))
            .put(anggota(3, "Pepper", "Visual & produksi", "#7c4d9e", "kubah-senyum"))
            .put(anggota(4, "Ziggy", "Naskah & ide", "#2e9e4f", "segienam-zigzag"))
            .put(anggota(5, "Elsa", "QC / tukang cek", "#e56b9f", "kapsul-cincin"))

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

        val skills = JSONArray()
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
            .put(
                "groups", JSONArray().put(
                    JSONObject()
                        .put("id", 1).put("name", "Grup Tim")
                        .put("topic", "Koordinasi tim")
                        .put("memberIds", JSONArray().put(1).put(2).put(3).put(4).put(5))
                )
            )
            .put("projects", projects)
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
        wajah: String, warna: String
    ): HasilAgent {
        val v = validasiAgent(nama, peran, wajah, warna)
        if (!v.ok) return v
        val members = daftar(data, "members")
        if (members.length() >= MAKS_ANGGOTA) return HasilAgent(false, pesanPenuh())
        val id = idAgentBerikut(data)
        val agent = anggota(
            id, nama.trim(),
            peran.trim().ifBlank { "Anggota" },
            warna.lowercase(), wajah
        )
        members.put(agent)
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
        wajah: String, warna: String
    ): HasilAgent {
        val v = validasiAgent(nama, peran, wajah, warna)
        if (!v.ok) return v
        val members = daftar(data, "members")
        for (i in 0 until members.length()) {
            val m = members.optJSONObject(i) ?: continue
            if (m.optInt("id") != id) continue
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
}
