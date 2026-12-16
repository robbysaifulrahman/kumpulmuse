package id.kumpulmuse.app

import org.junit.Assert.assertEquals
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
}
