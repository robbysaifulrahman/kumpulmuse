package id.kumpulmuse.app

import android.os.Build
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/**
 * Klien sinkron ke desktop. Pairing memakai muatan QR dari
 * desktop, sesudah itu semua pesan terenkripsi kunci sesi.
 * Sambung ulang memakai kunci sesi tersimpan, tanpa QR lagi.
 */
class SinkronKlien(
    private val pendengar: Pendengar
) {
    interface Pendengar {
        fun onStatus(teks: String, terhubung: Boolean)
        fun onSnapshot(snapshot: JSONObject)
        fun onPasangOk(sesi: JSONObject)
        fun onGalat(pesan: String)
        fun onHasilAksi(ok: Boolean, pesan: String)
    }

    private val http = OkHttpClient.Builder()
        .pingInterval(20, TimeUnit.SECONDS)
        .build()
    private var ws: WebSocket? = null
    private var kunciSesi: ByteArray? = null
    private var sesiTertunda: JSONObject? = null
    var terhubung: Boolean = false
        private set

    fun pasangDariQr(teksQr: String) {
        val muatan = try {
            JSONObject(teksQr)
        } catch (e: Exception) {
            pendengar.onGalat("Kode QR tidak terbaca sebagai QR pairing KumpulMuse.")
            return
        }
        if (muatan.optString("app") != "kumpulmuse") {
            pendengar.onGalat("Kode QR ini bukan QR pairing KumpulMuse.")
            return
        }
        val url = muatan.optString("url")
        val kode = muatan.optString("kode")
        val rahasia = Krypto.dariB64(muatan.optString("rahasia"))
        val kunciPublikDesktop = Krypto.dariB64(muatan.optString("kunciPublikDesktop"))
        val privatHp = Krypto.buatKunciPrivat()
        val publikHpB64 = Krypto.b64(Krypto.kunciPublikDariPrivat(privatHp))
        val bersama = Krypto.rahasiaBersama(privatHp, kunciPublikDesktop)
        kunciSesi = Krypto.turunkanKunciSesi(bersama, rahasia, kode)
        sesiTertunda = JSONObject()
            .put("url", url)
            .put("kunciSesi", Krypto.b64(kunciSesi!!))
        buka(url) {
            val pesan = JSONObject()
                .put("jenis", "pasang")
                .put("kode", kode)
                .put("namaPerangkat", namaPerangkat())
                .put("kunciPublikPerangkat", publikHpB64)
                .put("bukti", Krypto.buktiPasang(rahasia, kode, publikHpB64))
            ws?.send(pesan.toString())
        }
    }

    fun sambungUlang(sesi: JSONObject) {
        val url = sesi.optString("url")
        kunciSesi = Krypto.dariB64(sesi.optString("kunciSesi"))
        sesiTertunda = sesi
        buka(url) {
            kirimEnkripsi(JSONObject().put("jenis", "sambung"), sesi.optString("deviceId"))
        }
    }

    fun kirimAksi(aksi: JSONObject) {
        if (!terhubung) {
            pendengar.onGalat("Belum terhubung ke desktop. Pastikan HP dan desktop satu jaringan lokal.")
            return
        }
        kirimEnkripsi(aksi.put("jenis", "aksi"), null)
    }

    fun mintaSnapshot() {
        kirimEnkripsi(JSONObject().put("jenis", "minta-snapshot"), null)
    }

    fun putuskan() {
        ws?.close(1000, "ditutup pengguna")
        ws = null
        terhubung = false
    }

    private fun namaPerangkat(): String {
        val model = Build.MODEL ?: "HP Android"
        return if (model.isBlank()) "HP Android" else model
    }

    private fun kirimEnkripsi(objek: JSONObject, deviceId: String?) {
        val kunci = kunciSesi ?: return
        val (iv, data) = Krypto.enkripsi(kunci, objek.toString())
        val bingkai = JSONObject()
            .put("jenis", "enkripsi")
            .put("iv", iv)
            .put("data", data)
        if (!deviceId.isNullOrBlank()) bingkai.put("deviceId", deviceId)
        ws?.send(bingkai.toString())
    }

    private fun buka(url: String, saatTerbuka: () -> Unit) {
        putuskan()
        pendengar.onStatus("Menghubungi desktop di jaringan lokal.", false)
        val permintaan = Request.Builder().url(url).build()
        ws = http.newWebSocket(permintaan, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                saatTerbuka()
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                tanganiPesan(text)
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                terhubung = false
                pendengar.onStatus("Terputus dari desktop.", false)
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                terhubung = false
                pendengar.onStatus(
                    "Desktop tidak terjangkau. Pastikan KumpulMuse desktop terbuka dan HP satu Wi-Fi dengan desktop.",
                    false
                )
            }
        })
    }

    private fun tanganiPesan(teks: String) {
        val bingkai = try {
            JSONObject(teks)
        } catch (e: Exception) {
            return
        }
        when (bingkai.optString("jenis")) {
            "galat" -> {
                terhubung = false
                pendengar.onGalat(bingkai.optString("pesan", "Desktop menolak sambungan."))
            }
            "enkripsi" -> {
                val kunci = kunciSesi ?: return
                val isi = try {
                    JSONObject(Krypto.dekripsi(kunci, bingkai.optString("iv"), bingkai.optString("data")))
                } catch (e: Exception) {
                    pendengar.onGalat("Pesan dari desktop tidak bisa dibuka.")
                    return
                }
                when (isi.optString("jenis")) {
                    "pasang-ok", "sambung-ok" -> {
                        terhubung = true
                        val sesi = sesiTertunda ?: JSONObject()
                        sesi.put("deviceId", isi.optString("deviceId"))
                        sesi.put("namaDesktop", isi.optString("namaDesktop", "KumpulMuse desktop"))
                        pendengar.onPasangOk(sesi)
                        pendengar.onStatus(
                            "Terhubung ke " + sesi.optString("namaDesktop") + ".",
                            true
                        )
                    }
                    "snapshot" -> {
                        val snapshot = isi.optJSONObject("snapshot")
                        if (snapshot != null) pendengar.onSnapshot(snapshot)
                    }
                    "hasil-aksi" -> pendengar.onHasilAksi(
                        isi.optBoolean("ok"),
                        isi.optString("pesan", "Desktop selesai memproses permintaan.")
                    )
                    "galat" -> pendengar.onGalat(isi.optString("pesan", "Desktop memberi galat."))
                }
            }
        }
    }
}
