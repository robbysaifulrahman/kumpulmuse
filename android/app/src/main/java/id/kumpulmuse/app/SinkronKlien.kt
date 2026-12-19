package id.kumpulmuse.app

import android.os.Build
import android.os.Handler
import android.os.Looper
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
 *
 * Dua jalur sambungan sejak 1.0.54. Relay online dipakai
 * lebih dulu bila QR atau sesi tersimpan membawa alamat
 * relay, jadi HP bisa sinkron dari jaringan mana pun.
 * Bila relay tidak terjangkau atau desktop belum masuk
 * ruang relay, sambungan jatuh ke jaringan lokal. Status
 * koneksi menyebut jalur yang sedang dipakai. Server relay
 * hanya meneruskan bingkai terenkripsi, isinya tidak bisa
 * dibaca di sana.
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
        .connectTimeout(8, TimeUnit.SECONDS)
        .build()
    private val penangan = Handler(Looper.getMainLooper())
    private var ws: WebSocket? = null
    private var kunciSesi: ByteArray? = null
    private var sesiTertunda: JSONObject? = null
    private var jalurAktif: String = "jaringan lokal"
    private var saatSiapTertunda: (() -> Unit)? = null
    private var saatGagalTertunda: (() -> Unit)? = null
    private var sudahSiap: Boolean = false
    private var cadanganDipakai: Boolean = false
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
        val relay = muatan.optString("relay")
        val ruangPasangan = muatan.optString("ruangPasangan")
        val kode = muatan.optString("kode")
        val rahasia = Krypto.dariB64(muatan.optString("rahasia"))
        val kunciPublikDesktop = Krypto.dariB64(muatan.optString("kunciPublikDesktop"))
        val privatHp = Krypto.buatKunciPrivat()
        val publikHpB64 = Krypto.b64(Krypto.kunciPublikDariPrivat(privatHp))
        val bersama = Krypto.rahasiaBersama(privatHp, kunciPublikDesktop)
        kunciSesi = Krypto.turunkanKunciSesi(bersama, rahasia, kode)
        sesiTertunda = JSONObject()
            .put("url", url)
            .put("relay", relay)
            .put("kunciSesi", Krypto.b64(kunciSesi!!))
        val kirimPasang: () -> Unit = {
            val pesan = JSONObject()
                .put("jenis", "pasang")
                .put("kode", kode)
                .put("namaPerangkat", namaPerangkat())
                .put("kunciPublikPerangkat", publikHpB64)
                .put("bukti", Krypto.buktiPasang(rahasia, kode, publikHpB64))
            ws?.send(pesan.toString())
        }
        cadanganDipakai = false
        if (relay.isNotBlank() && ruangPasangan.isNotBlank()) {
            buka(relay, "relay online", ruangPasangan, kirimPasang) {
                buka(url, "jaringan lokal", null, kirimPasang, null)
            }
        } else {
            buka(url, "jaringan lokal", null, kirimPasang, null)
        }
    }

    fun sambungUlang(sesi: JSONObject) {
        val url = sesi.optString("url")
        val relay = sesi.optString("relay")
        kunciSesi = Krypto.dariB64(sesi.optString("kunciSesi"))
        sesiTertunda = sesi
        val kirimSambung: () -> Unit = {
            kirimEnkripsi(JSONObject().put("jenis", "sambung"), sesi.optString("deviceId"))
        }
        cadanganDipakai = false
        if (relay.isNotBlank()) {
            val token = Krypto.tokenRuangPerangkat(kunciSesi!!)
            buka(relay, "relay online", token, kirimSambung) {
                buka(url, "jaringan lokal", null, kirimSambung, null)
            }
        } else {
            buka(url, "jaringan lokal", null, kirimSambung, null)
        }
    }

    fun kirimAksi(aksi: JSONObject) {
        if (!terhubung) {
            pendengar.onGalat("Belum terhubung ke desktop. Buka KumpulMuse desktop, lalu sambungkan lagi dari Pengaturan.")
            return
        }
        kirimEnkripsi(aksi.put("jenis", "aksi"), null)
    }

    fun mintaSnapshot() {
        kirimEnkripsi(JSONObject().put("jenis", "minta-snapshot"), null)
    }

    fun putuskan() {
        penangan.removeCallbacksAndMessages(null)
        saatSiapTertunda = null
        saatGagalTertunda = null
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

    private fun jalankanSiap() {
        if (sudahSiap) return
        sudahSiap = true
        penangan.removeCallbacksAndMessages(null)
        val siap = saatSiapTertunda
        saatSiapTertunda = null
        saatGagalTertunda = null
        siap?.invoke()
    }

    private fun jalankanCadangan() {
        if (terhubung || cadanganDipakai) return
        val gagal = saatGagalTertunda ?: return
        cadanganDipakai = true
        saatSiapTertunda = null
        saatGagalTertunda = null
        penangan.removeCallbacksAndMessages(null)
        pendengar.onStatus("Relay online tidak terjangkau. Mencoba jaringan lokal.", false)
        gagal.invoke()
    }

    private fun buka(
        url: String,
        jalur: String,
        ruangToken: String?,
        saatSiap: () -> Unit,
        saatGagal: (() -> Unit)?
    ) {
        putuskan()
        jalurAktif = jalur
        sudahSiap = false
        saatSiapTertunda = saatSiap
        saatGagalTertunda = saatGagal
        pendengar.onStatus(
            if (jalur == "relay online") "Menghubungi desktop lewat relay online."
            else "Menghubungi desktop di jaringan lokal.",
            false
        )
        if (saatGagal != null) {
            // Desktop belum masuk ruang relay atau relay mati:
            // sesudah batas ini jatuh ke jaringan lokal.
            penangan.postDelayed({ jalankanCadangan() }, 12000)
        }
        val permintaan = Request.Builder().url(url).build()
        ws = http.newWebSocket(permintaan, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                if (ruangToken.isNullOrBlank()) {
                    jalankanSiap()
                } else {
                    val gabung = JSONObject()
                        .put("jenis", "gabung")
                        .put("ruang", ruangToken)
                        .put("peran", "hp")
                    webSocket.send(gabung.toString())
                }
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                tanganiPesan(text)
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                val pernahTerhubung = terhubung
                terhubung = false
                if (!pernahTerhubung && saatGagalTertunda != null) {
                    jalankanCadangan()
                } else {
                    pendengar.onStatus("Terputus dari desktop.", false)
                }
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                val pernahTerhubung = terhubung
                terhubung = false
                if (!pernahTerhubung && saatGagalTertunda != null) {
                    jalankanCadangan()
                } else {
                    pendengar.onStatus(
                        if (jalurAktif == "relay online")
                            "Desktop tidak terjangkau lewat relay online. Pastikan KumpulMuse desktop terbuka dan relay-nya terhubung."
                        else
                            "Desktop tidak terjangkau. Pastikan KumpulMuse desktop terbuka dan HP satu Wi-Fi dengan desktop.",
                        false
                    )
                }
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
            "gabung-ok" -> {
                if (bingkai.optBoolean("pasanganAda")) jalankanSiap()
                else pendengar.onStatus(
                    "Terhubung ke relay online, menunggu desktop masuk ruang.",
                    false
                )
            }
            "pasangan-terhubung" -> jalankanSiap()
            "pasangan-putus" -> {
                if (terhubung) {
                    terhubung = false
                    pendengar.onStatus("Desktop keluar dari ruang relay online.", false)
                }
            }
            "galat" -> {
                if (!terhubung && saatGagalTertunda != null) {
                    jalankanCadangan()
                } else {
                    terhubung = false
                    pendengar.onGalat(bingkai.optString("pesan", "Desktop menolak sambungan."))
                }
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
                        penangan.removeCallbacksAndMessages(null)
                        saatGagalTertunda = null
                        val sesi = sesiTertunda ?: JSONObject()
                        sesi.put("deviceId", isi.optString("deviceId"))
                        sesi.put("namaDesktop", isi.optString("namaDesktop", "KumpulMuse desktop"))
                        pendengar.onPasangOk(sesi)
                        pendengar.onStatus(
                            "Terhubung ke " + sesi.optString("namaDesktop") +
                                " lewat " + jalurAktif + ".",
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
