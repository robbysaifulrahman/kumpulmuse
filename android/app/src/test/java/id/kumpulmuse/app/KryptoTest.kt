package id.kumpulmuse.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Vektor uji kriptografi Android. X25519 memakai vektor
 * RFC 7748, kunci sesi dan bukti memakai hasil desktop
 * src/sinkron.js untuk masukan yang sama, jadi kedua sisi
 * terbukti menurunkan kunci yang sama.
 */
class KryptoTest {

    private fun dariHex(hex: String): ByteArray =
        hex.chunked(2).map { it.toInt(16).toByte() }.toByteArray()

    private fun keHex(data: ByteArray): String =
        data.joinToString("") { "%02x".format(it) }

    @Test
    fun x25519SesuaiRfc7748() {
        val privatAlice = dariHex("77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a")
        val publikAlice = Krypto.kunciPublikDariPrivat(privatAlice)
        assertEquals(
            "8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a",
            keHex(publikAlice)
        )
        val publikBob = dariHex("de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f")
        val bersama = Krypto.rahasiaBersama(privatAlice, publikBob)
        assertEquals(
            "4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742",
            keHex(bersama)
        )
    }

    @Test
    fun kunciSesiSamaDenganDesktop() {
        val bersama = dariHex("4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742")
        val rahasia = ByteArray(32) { 7 }
        val kunci = Krypto.turunkanKunciSesi(bersama, rahasia, "ABCD1234")
        assertEquals(
            "9f36a6566c17ae7ca4eeb214cbd55828c0e06cc93248307bb13d5360f1f36180",
            keHex(kunci)
        )
        assertEquals(
            "nrGMz/UKaQVr8s62PJjQMAJYEj1spO41f7Se1qnLH1c=",
            Krypto.buktiPasang(rahasia, "ABCD1234", "aGVsbG8=")
        )
    }

    @Test
    fun enkripsiBisaDibukaDesktopDanSebaliknya() {
        val kunci = ByteArray(32) { 3 }
        // Bingkai ini dibuat desktop src/sinkron.js.
        val isi = Krypto.dekripsi(
            kunci,
            "FbVsRsB3abZwOgjG",
            "WFgLdvU/y8U+Mmg1ILScm15TH0Jl9g5JWQOn369m7G0souy2gerP0bXE/YUYkA=="
        )
        assertTrue(isi.contains("\"halo\""))
        val (iv, data) = Krypto.enkripsi(kunci, "{\"jenis\":\"aksi\",\"teks\":\"dari HP\"}")
        assertEquals("{\"jenis\":\"aksi\",\"teks\":\"dari HP\"}", Krypto.dekripsi(kunci, iv, data))
    }
}
