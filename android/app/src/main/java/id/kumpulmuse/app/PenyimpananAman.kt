package id.kumpulmuse.app

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Penyimpanan sesi pairing terenkripsi kunci Android Keystore.
 * Isinya alamat desktop, id perangkat, dan kunci sesi sinkron.
 * Kunci Keystore tidak pernah keluar dari perangkat.
 */
class PenyimpananAman(context: Context) {
    private val prefs = context.getSharedPreferences("kumpulmuse-sinkron", Context.MODE_PRIVATE)

    private fun kunciKeystore(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore")
        ks.load(null)
        (ks.getEntry(ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(
                ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        )
        return generator.generateKey()
    }

    fun simpanSesi(json: String) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, kunciKeystore())
        val data = cipher.doFinal(json.toByteArray(Charsets.UTF_8))
        prefs.edit()
            .putString("sesi-iv", Krypto.b64(cipher.iv))
            .putString("sesi-data", Krypto.b64(data))
            .apply()
    }

    fun ambilSesi(): String? {
        val iv = prefs.getString("sesi-iv", null) ?: return null
        val data = prefs.getString("sesi-data", null) ?: return null
        return try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(
                Cipher.DECRYPT_MODE,
                kunciKeystore(),
                GCMParameterSpec(128, Krypto.dariB64(iv))
            )
            String(cipher.doFinal(Krypto.dariB64(data)), Charsets.UTF_8)
        } catch (e: Throwable) {
            // Kunci Keystore lama yang tidak terbaca dianggap
            // belum pairing, bukan alasan aplikasi mental.
            null
        }
    }

    fun hapusSesi() {
        prefs.edit().remove("sesi-iv").remove("sesi-data").apply()
    }

    /* Token GitHub untuk cek pembaruan repo privat. Disimpan
       terenkripsi kunci Keystore yang sama, tidak pernah
       ditampilkan lagi sesudah disimpan. */
    fun simpanTokenGithub(token: String) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, kunciKeystore())
        val data = cipher.doFinal(token.toByteArray(Charsets.UTF_8))
        prefs.edit()
            .putString("token-iv", Krypto.b64(cipher.iv))
            .putString("token-data", Krypto.b64(data))
            .apply()
    }

    fun ambilTokenGithub(): String {
        val iv = prefs.getString("token-iv", null) ?: return ""
        val data = prefs.getString("token-data", null) ?: return ""
        return try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(
                Cipher.DECRYPT_MODE,
                kunciKeystore(),
                GCMParameterSpec(128, Krypto.dariB64(iv))
            )
            String(cipher.doFinal(Krypto.dariB64(data)), Charsets.UTF_8)
        } catch (e: Throwable) {
            ""
        }
    }

    fun hapusTokenGithub() {
        prefs.edit().remove("token-iv").remove("token-data").apply()
    }

    /* Data lokal HP, bentuk snapshot yang sama dengan desktop.
       Isinya data contoh dan pesan yang ditulis pengguna di HP,
       tanpa rahasia, jadi cukup SharedPreferences biasa. */
    fun simpanDataLokal(json: String) {
        prefs.edit().putString("data-lokal", json).apply()
    }

    fun ambilDataLokal(): String? = prefs.getString("data-lokal", null)

    var temaMode: String
        get() = prefs.getString("tema-mode", "sistem") ?: "sistem"
        set(nilai) = prefs.edit().putString("tema-mode", nilai).apply()

    companion object {
        private const val ALIAS = "kumpulmuse-sinkron-sesi"
    }
}
