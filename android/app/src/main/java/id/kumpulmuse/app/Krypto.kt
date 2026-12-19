package id.kumpulmuse.app

import java.util.Base64
import java.math.BigInteger
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * Kriptografi sinkron KumpulMuse. Rumusnya sama persis dengan
 * desktop di src/sinkron.js: pertukaran X25519, kunci sesi
 * HKDF SHA-256 atas rahasia bersama dicampur rahasia QR dengan
 * garam kode pairing, pesan AES-256-GCM.
 */
object Krypto {
    private val acak = SecureRandom()
    private val P: BigInteger =
        BigInteger.ONE.shiftLeft(255).subtract(BigInteger.valueOf(19))
    private val A24: BigInteger = BigInteger.valueOf(121665)

    fun b64(data: ByteArray): String = Base64.getEncoder().encodeToString(data)
    fun dariB64(teks: String): ByteArray = Base64.getDecoder().decode(teks)

    fun buatKunciPrivat(): ByteArray {
        val kunci = ByteArray(32)
        acak.nextBytes(kunci)
        return kunci
    }

    fun kunciPublikDariPrivat(privat: ByteArray): ByteArray {
        val basis = ByteArray(32)
        basis[0] = 9
        return x25519(privat, basis)
    }

    fun rahasiaBersama(privat: ByteArray, publikLawan: ByteArray): ByteArray =
        x25519(privat, publikLawan)

    /* X25519 tangga Montgomery RFC 7748 dengan BigInteger. */
    fun x25519(scalarMentah: ByteArray, uMentah: ByteArray): ByteArray {
        val k = scalarMentah.copyOf(32)
        k[0] = (k[0].toInt() and 248).toByte()
        k[31] = (k[31].toInt() and 63).toByte()
        k[31] = (k[31].toInt() or 64).toByte()
        val uBytes = uMentah.copyOf(32)
        uBytes[31] = (uBytes[31].toInt() and 127).toByte()
        val x1 = dariLittleEndian(uBytes)
        var x2 = BigInteger.ONE
        var z2 = BigInteger.ZERO
        var x3 = x1
        var z3 = BigInteger.ONE
        var tukar = 0
        for (t in 254 downTo 0) {
            val bit = (k[t / 8].toInt() shr (t % 8)) and 1
            tukar = tukar xor bit
            if (tukar == 1) {
                val tx = x2; x2 = x3; x3 = tx
                val tz = z2; z2 = z3; z3 = tz
            }
            tukar = bit
            val a = x2.add(z2).mod(P)
            val aa = a.multiply(a).mod(P)
            val b = x2.subtract(z2).mod(P)
            val bb = b.multiply(b).mod(P)
            val e = aa.subtract(bb).mod(P)
            val c = x3.add(z3).mod(P)
            val d = x3.subtract(z3).mod(P)
            val da = d.multiply(a).mod(P)
            val cb = c.multiply(b).mod(P)
            x3 = da.add(cb).mod(P).let { it.multiply(it).mod(P) }
            z3 = x1.multiply(da.subtract(cb).mod(P).let { it.multiply(it).mod(P) }).mod(P)
            x2 = aa.multiply(bb).mod(P)
            z2 = e.multiply(aa.add(A24.multiply(e)).mod(P)).mod(P)
        }
        if (tukar == 1) {
            val tx = x2; x2 = x3; x3 = tx
            val tz = z2; z2 = z3; z3 = tz
        }
        val hasil = x2.multiply(z2.modPow(P.subtract(BigInteger.TWO), P)).mod(P)
        return keLittleEndian(hasil)
    }

    private fun dariLittleEndian(data: ByteArray): BigInteger {
        val terbalik = data.reversedArray()
        return BigInteger(1, terbalik)
    }

    private fun keLittleEndian(nilai: BigInteger): ByteArray {
        val mentah = nilai.toByteArray()
        val hasil = ByteArray(32)
        var i = 0
        while (i < 32 && i < mentah.size) {
            hasil[i] = mentah[mentah.size - 1 - i]
            i++
        }
        return hasil
    }

    fun turunkanKunciSesi(bersama: ByteArray, rahasiaQr: ByteArray, kode: String): ByteArray {
        return hkdfSha256(
            bersama + rahasiaQr,
            kode.toByteArray(Charsets.UTF_8),
            "kumpulmuse-sinkron-v1".toByteArray(Charsets.UTF_8),
            32
        )
    }

    fun hkdfSha256(ikm: ByteArray, garam: ByteArray, info: ByteArray, panjang: Int): ByteArray {
        val prk = hmacSha256(if (garam.isEmpty()) ByteArray(32) else garam, ikm)
        var hasil = ByteArray(0)
        var blok = ByteArray(0)
        var penghitung = 1
        while (hasil.size < panjang) {
            blok = hmacSha256(prk, blok + info + byteArrayOf(penghitung.toByte()))
            hasil += blok
            penghitung++
        }
        return hasil.copyOf(panjang)
    }

    fun hmacSha256(kunci: ByteArray, data: ByteArray): ByteArray {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(kunci, "HmacSHA256"))
        return mac.doFinal(data)
    }

    fun buktiPasang(rahasiaQr: ByteArray, kode: String, kunciPublikPerangkatB64: String): String {
        return b64(hmacSha256(rahasiaQr, "$kode.$kunciPublikPerangkatB64".toByteArray(Charsets.UTF_8)))
    }

    /* Bingkai enkripsi: iv 12 byte, data ciphertext dengan tag
     * GCM 16 byte di ekornya, sama dengan desktop. */
    fun enkripsi(kunciSesi: ByteArray, teksPolos: String): Pair<String, String> {
        val iv = ByteArray(12)
        acak.nextBytes(iv)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, SecretKeySpec(kunciSesi, "AES"), GCMParameterSpec(128, iv))
        val data = cipher.doFinal(teksPolos.toByteArray(Charsets.UTF_8))
        return b64(iv) to b64(data)
    }

    fun dekripsi(kunciSesi: ByteArray, ivB64: String, dataB64: String): String {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(
            Cipher.DECRYPT_MODE,
            SecretKeySpec(kunciSesi, "AES"),
            GCMParameterSpec(128, dariB64(ivB64))
        )
        return String(cipher.doFinal(dariB64(dataB64)), Charsets.UTF_8)
    }

    /* Token ruang relay online: HMAC SHA-256 hex, rumus sama
     * persis dengan desktop. Ruang perangkat memakai kunci
     * sesi, jadi server relay tidak bisa menurunkan token
     * dari isi pesan. */
    fun tokenRuangPerangkat(kunciSesi: ByteArray): String {
        return hmacSha256(kunciSesi, "kumpulmuse-relay-ruang-v1".toByteArray(Charsets.UTF_8))
            .joinToString("") { "%02x".format(it) }
    }

    fun sha256Hex(data: ByteArray): String {
        return MessageDigest.getInstance("SHA-256").digest(data)
            .joinToString("") { "%02x".format(it) }
    }
}
