package id.kumpulmuse.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Data lokal Android: aplikasi harus hidup tanpa pairing.
 * Data awal berisi lima agent beravatar, proyek, sesi, skill,
 * dan laporan. Pesan lokal tersimpan tanpa balasan pura pura,
 * keputusan lokal tercatat.
 */
class DataLokalTest {

    @Test
    fun dataAwalLengkapTanpaDesktop() {
        val data = DataLokal.buatAwal(1_700_000_000_000)
        val members = data.getJSONArray("members")
        assertEquals(5, members.length())
        assertEquals("Mate", members.getJSONObject(0).getString("name"))
        assertEquals("Koordinator", members.getJSONObject(0).getString("role"))
        assertEquals(
            "kotak-antena",
            members.getJSONObject(0).getJSONObject("avatar").getString("wajah")
        )
        assertEquals("Elsa", members.getJSONObject(4).getString("name"))
        assertEquals(3, data.getJSONArray("projects").length())
        assertEquals(3, data.getJSONArray("sessions").length())
        assertEquals(3, data.getJSONArray("skills").length())
        assertEquals(2, data.getJSONArray("reports").length())
        assertEquals(1, data.getJSONArray("groups").length())
        assertEquals(
            5,
            data.getJSONObject("pesanGrup").getJSONArray("1").length()
        )
        assertTrue(data.getBoolean("lokal"))
    }

    @Test
    fun pesanLokalTersimpanTanpaBalasan() {
        val data = DataLokal.buatAwal(1_700_000_000_000)
        DataLokal.tambahPesanGrup(data, 1, "Halo tim", 1_700_000_100_000)
        val grup = data.getJSONObject("pesanGrup").getJSONArray("1")
        assertEquals(6, grup.length())
        val terakhir = grup.getJSONObject(5)
        assertEquals("owner", terakhir.getString("senderType"))
        assertEquals("Halo tim", terakhir.getString("body"))

        DataLokal.tambahPesanPribadi(data, 1, "Tolong cek ini", 1_700_000_200_000)
        val pribadi = data.getJSONObject("privateChats").getJSONArray("1")
        assertEquals(1, pribadi.length())
        assertEquals("bos", pribadi.getJSONObject(0).getString("dari"))
        assertEquals("Tolong cek ini", pribadi.getJSONObject(0).getString("isi"))
    }

    @Test
    fun keputusanLokalTercatat() {
        val data = DataLokal.buatAwal(1_700_000_000_000)
        DataLokal.putuskan(data, 3, "setujui", 1_700_000_300_000)
        val proyek = data.getJSONArray("projects").getJSONObject(2)
        assertEquals("berjalan", proyek.getString("status"))
        assertEquals("Disetujui", proyek.getString("keputusan"))
        assertEquals(1_700_000_300_000, proyek.getLong("keputusanAt"))
    }

    @Test
    fun tambahUbahHapusAgentLokal() {
        val data = DataLokal.buatAwal(1_700_000_000_000)
        val tambah = DataLokal.tambahAgent(
            data, "Bima", "Data", "berlian-bintang", "#3e7cb1"
        )
        assertTrue(tambah.ok)
        assertEquals(6, tambah.id)
        assertEquals(6, data.getJSONArray("members").length())
        val grupIds = data.getJSONArray("groups")
            .getJSONObject(0).getJSONArray("memberIds")
        assertEquals(6, grupIds.length())
        assertEquals(6, grupIds.getInt(5))

        val ubah = DataLokal.ubahAgent(
            data, 6, "Bima Baru", "Analisis", "kapsul-bintang", "#c73e3a"
        )
        assertTrue(ubah.ok)
        val bima = data.getJSONArray("members").getJSONObject(5)
        assertEquals("Bima Baru", bima.getString("name"))
        assertEquals(
            "kapsul-bintang",
            bima.getJSONObject("avatar").getString("wajah")
        )

        DataLokal.tambahPesanPribadi(data, 6, "Halo", 1_700_000_100_000)
        val hapus = DataLokal.hapusAgent(data, 6, 1_700_000_200_000)
        assertTrue(hapus.ok)
        assertEquals(5, data.getJSONArray("members").length())
        assertEquals(
            5,
            data.getJSONArray("groups").getJSONObject(0)
                .getJSONArray("memberIds").length()
        )
        assertFalse(data.getJSONObject("privateChats").has("6"))
        val arsip = data.getJSONArray("archivedMembers")
        assertEquals(1, arsip.length())
        assertEquals("Bima Baru", arsip.getJSONObject(0).getString("name"))

        val lagi = DataLokal.tambahAgent(
            data, "Tania", "Desain", "kubah-visor", "#159a8c"
        )
        assertTrue(lagi.ok)
        assertEquals(7, lagi.id)
    }

    @Test
    fun hapusAgentRiwayatLamaTetapTerbaca() {
        val data = DataLokal.buatAwal(1_700_000_000_000)
        val hapus = DataLokal.hapusAgent(data, 1, 1_700_000_100_000)
        assertTrue(hapus.ok)
        assertEquals(4, data.getJSONArray("members").length())
        assertEquals(
            "Mate",
            data.getJSONArray("archivedMembers")
                .getJSONObject(0).getString("name")
        )
        val proyekMate = data.getJSONArray("projects").getJSONObject(0)
        assertEquals(1, proyekMate.getInt("memberId"))
        assertEquals("Mate", proyekMate.getString("namaAgent"))
        val laporanMate = data.getJSONArray("reports").getJSONObject(0)
        assertEquals("Mate", laporanMate.getString("nama"))
    }

    @Test
    fun batasSepuluhAgentDanValidasi() {
        val data = DataLokal.buatAwal(1_700_000_000_000)
        assertFalse(
            DataLokal.tambahAgent(data, "", "Data", "kubah-visor", "#159a8c").ok
        )
        assertFalse(
            DataLokal.tambahAgent(
                data, "Bima", "Data", "wajah-aneh", "#159a8c"
            ).ok
        )
        for (i in 6..10) {
            val hasil = DataLokal.tambahAgent(
                data, "Agent $i", "Anggota", "kubah-visor", "#159a8c"
            )
            assertTrue(hasil.ok)
        }
        assertEquals(10, data.getJSONArray("members").length())
        val tolak = DataLokal.tambahAgent(
            data, "Satu Lagi", "Anggota", "kubah-visor", "#159a8c"
        )
        assertFalse(tolak.ok)
        assertTrue(tolak.pesan.contains("10 dari 10"))
    }
}
