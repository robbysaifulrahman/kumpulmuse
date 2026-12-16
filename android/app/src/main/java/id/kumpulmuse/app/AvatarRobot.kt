package id.kumpulmuse.app

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.view.View

/**
 * Avatar robot geometris KumpulMuse (Konsep A, 1.0.39).
 * Enam belas wajah yang sama dengan pustaka desktop, digambar
 * Canvas dari bidang avatar pada snapshot sinkron. Wajah dan
 * warna dipilih di desktop, HP hanya menampilkannya.
 */
/* Pustaka wajah dan warna yang sama dengan desktop, dipakai
 * pemilih avatar pada form tambah dan atur agent. */
object PustakaAvatar {
    val WAJAH = listOf(
        "kotak-antena" to "Kotak antena",
        "lingkaran-visor" to "Lingkaran visor",
        "kubah-senyum" to "Kubah senyum",
        "segienam-zigzag" to "Segi enam zigzag",
        "kapsul-cincin" to "Kapsul cincin",
        "kapsul-visor" to "Kapsul visor",
        "berlian-bintang" to "Berlian bintang",
        "segitiga-senyum" to "Segitiga senyum",
        "kotak-visor" to "Kotak visor",
        "lingkaran-antena" to "Lingkaran antena",
        "kubah-visor" to "Kubah visor",
        "segienam-senyum" to "Segi enam senyum",
        "berlian-zigzag" to "Berlian zigzag",
        "segitiga-bintang" to "Segitiga bintang",
        "persegi-telinga" to "Persegi telinga",
        "kapsul-bintang" to "Kapsul bintang"
    )
    val WARNA = listOf(
        "#0e7c86" to "Teal",
        "#e4572e" to "Oranye",
        "#7c4d9e" to "Ungu",
        "#2e9e4f" to "Hijau",
        "#e56b9f" to "Merah muda",
        "#3e7cb1" to "Biru",
        "#d9930d" to "Amber",
        "#c73e3a" to "Merah",
        "#4f5fc0" to "Indigo",
        "#159a8c" to "Toska"
    )
}

class AvatarRobotView(
    context: Context,
    private val wajah: String,
    private val warnaHex: String
) : View(context) {

    private val cat = Paint(Paint.ANTI_ALIAS_FLAG)

    private data class Rupa(
        val bentuk: String, val mata: String,
        val mulut: String, val aksesori: String
    )

    private fun rupa(): Rupa = when (wajah) {
        "lingkaran-visor" -> Rupa("lingkaran", "visor", "senyum", "telinga")
        "kubah-senyum" -> Rupa("kubah", "garis", "senyum", "antena")
        "segienam-zigzag" -> Rupa("segienam", "titik", "zigzag", "zigzag-antena")
        "kapsul-cincin" -> Rupa("kapsul", "kedip", "senyum", "cincin")
        "kapsul-visor" -> Rupa("kapsul", "visor", "datar", "telinga")
        "berlian-bintang" -> Rupa("berlian", "bintang", "senyum", "tidak-ada")
        "segitiga-senyum" -> Rupa("segitiga", "titik", "senyum", "antena")
        "kotak-visor" -> Rupa("kotak", "visor", "datar", "telinga")
        "lingkaran-antena" -> Rupa("lingkaran", "titik", "senyum", "antena")
        "kubah-visor" -> Rupa("kubah", "visor", "senyum", "tidak-ada")
        "segienam-senyum" -> Rupa("segienam", "garis", "senyum", "telinga")
        "berlian-zigzag" -> Rupa("berlian", "titik", "zigzag", "antena")
        "segitiga-bintang" -> Rupa("segitiga", "bintang", "datar", "tidak-ada")
        "persegi-telinga" -> Rupa("persegi", "titik", "datar", "telinga")
        "kapsul-bintang" -> Rupa("kapsul", "bintang", "senyum", "antena")
        else -> Rupa("kotak", "titik", "senyum", "antena")
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        try {
            gambar(canvas)
        } catch (abaikan: Throwable) {
            // Avatar gagal digambar tidak boleh menjatuhkan layar.
        }
    }

    private fun gambar(canvas: Canvas) {
        val skala = minOf(width, height) / 64f
        canvas.save()
        canvas.scale(skala, skala)
        val warna = try {
            Color.parseColor(warnaHex)
        } catch (e: Exception) {
            Color.parseColor("#0E7C86")
        }
        val gelap = Color.rgb(
            (Color.red(warna) * 0.72f).toInt(),
            (Color.green(warna) * 0.72f).toInt(),
            (Color.blue(warna) * 0.72f).toInt()
        )
        val r = rupa()
        aksesori(canvas, r.aksesori, warna, gelap)
        kepala(canvas, r.bentuk, warna)
        layar(canvas, r.bentuk)
        mata(canvas, r.mata)
        if (r.mata != "visor") {
            cat.style = Paint.Style.FILL
            cat.color = Color.argb(190, 244, 167, 185)
            canvas.drawCircle(21f, 41f, 2.7f, cat)
            canvas.drawCircle(43f, 41f, 2.7f, cat)
        }
        mulut(canvas, r.mulut, r.mata)
        canvas.restore()
    }

    private fun isi(warna: Int) {
        cat.style = Paint.Style.FILL
        cat.color = warna
    }

    private fun garis(warna: Int, lebar: Float) {
        cat.style = Paint.Style.STROKE
        cat.color = warna
        cat.strokeWidth = lebar
        cat.strokeCap = Paint.Cap.ROUND
        cat.strokeJoin = Paint.Join.ROUND
    }

    private fun poligon(canvas: Canvas, titik: List<Pair<Float, Float>>) {
        val jalur = Path()
        titik.forEachIndexed { i, (x, y) ->
            if (i == 0) jalur.moveTo(x, y) else jalur.lineTo(x, y)
        }
        jalur.close()
        canvas.drawPath(jalur, cat)
    }

    private fun kepala(canvas: Canvas, bentuk: String, warna: Int) {
        isi(warna)
        when (bentuk) {
            "lingkaran" -> canvas.drawCircle(32f, 36f, 21f, cat)
            "kubah" -> {
                val jalur = Path()
                jalur.moveTo(13f, 54f)
                jalur.lineTo(13f, 34f)
                jalur.arcTo(RectF(13f, 15f, 51f, 53f), 180f, 180f)
                jalur.lineTo(51f, 54f)
                jalur.close()
                canvas.drawPath(jalur, cat)
            }
            "segienam" -> poligon(
                canvas,
                listOf(32f to 13f, 51f to 24f, 51f to 46f, 32f to 57f, 13f to 46f, 13f to 24f)
            )
            "kapsul" -> canvas.drawRoundRect(RectF(15f, 13f, 49f, 57f), 17f, 17f, cat)
            "berlian" -> poligon(
                canvas,
                listOf(32f to 11f, 52f to 32f, 32f to 57f, 12f to 32f)
            )
            "segitiga" -> poligon(
                canvas,
                listOf(32f to 12f, 54f to 57f, 10f to 57f)
            )
            "persegi" -> canvas.drawRoundRect(RectF(16f, 11f, 48f, 57f), 9f, 9f, cat)
            else -> canvas.drawRoundRect(RectF(12f, 16f, 52f, 56f), 13f, 13f, cat)
        }
    }

    private fun layar(canvas: Canvas, bentuk: String) {
        isi(Color.parseColor("#FFF7EA"))
        when (bentuk) {
            "berlian" -> poligon(
                canvas,
                listOf(32f to 22f, 44f to 34f, 32f to 49f, 20f to 34f)
            )
            "segitiga" -> poligon(canvas, listOf(32f to 25f, 45f to 50f, 19f to 50f))
            "segienam" -> poligon(
                canvas,
                listOf(32f to 21f, 45f to 28f, 45f to 43f, 32f to 50f, 19f to 43f, 19f to 28f)
            )
            "lingkaran" -> canvas.drawCircle(32f, 37f, 14.5f, cat)
            "kubah" -> {
                val jalur = Path()
                jalur.moveTo(19f, 51f)
                jalur.lineTo(19f, 36f)
                jalur.arcTo(RectF(19f, 23f, 45f, 49f), 180f, 180f)
                jalur.lineTo(45f, 51f)
                jalur.close()
                canvas.drawPath(jalur, cat)
            }
            "kapsul", "persegi" ->
                canvas.drawRoundRect(RectF(20f, 20f, 44f, 51f), 11f, 11f, cat)
            else -> canvas.drawRoundRect(RectF(18f, 23f, 46f, 50f), 10f, 10f, cat)
        }
    }

    private fun mata(canvas: Canvas, jenis: String) {
        val tinta = Color.parseColor("#26303A")
        when (jenis) {
            "visor" -> {
                isi(Color.parseColor("#2B2118"))
                canvas.drawRoundRect(RectF(19f, 29f, 45f, 42f), 6.5f, 6.5f, cat)
                isi(Color.parseColor("#FFD166"))
                canvas.drawCircle(26.5f, 35.5f, 2.6f, cat)
                canvas.drawCircle(37.5f, 35.5f, 2.6f, cat)
            }
            "garis" -> {
                garis(tinta, 2.6f)
                val kiri = Path()
                kiri.moveTo(21f, 35f)
                kiri.quadTo(25f, 30.5f, 29f, 35f)
                canvas.drawPath(kiri, cat)
                val kanan = Path()
                kanan.moveTo(35f, 35f)
                kanan.quadTo(39f, 30.5f, 43f, 35f)
                canvas.drawPath(kanan, cat)
            }
            "bintang" -> {
                isi(tinta)
                listOf(25f, 39f).forEach { cx ->
                    val jalur = Path()
                    for (i in 0 until 10) {
                        val sudut = Math.PI / 5 * i - Math.PI / 2
                        val jari = if (i % 2 == 0) 4.6f else 1.9f
                        val x = cx + (Math.cos(sudut) * jari).toFloat()
                        val y = 35f + (Math.sin(sudut) * jari).toFloat()
                        if (i == 0) jalur.moveTo(x, y) else jalur.lineTo(x, y)
                    }
                    jalur.close()
                    canvas.drawPath(jalur, cat)
                }
            }
            "kedip" -> {
                garis(tinta, 2.4f)
                canvas.drawLine(20.5f, 34.5f, 24.5f, 31.9f, cat)
                canvas.drawLine(20.5f, 34.5f, 24.5f, 35.9f, cat)
                isi(tinta)
                canvas.drawCircle(39f, 34f, 2.7f, cat)
            }
            else -> {
                isi(tinta)
                canvas.drawCircle(25f, 34f, 2.8f, cat)
                canvas.drawCircle(39f, 34f, 2.8f, cat)
                isi(Color.WHITE)
                canvas.drawCircle(26f, 33f, 0.9f, cat)
                canvas.drawCircle(40f, 33f, 0.9f, cat)
            }
        }
    }

    private fun mulut(canvas: Canvas, jenis: String, mata: String) {
        val tinta = Color.parseColor("#26303A")
        val y = if (mata == "visor") 47f else 43f
        garis(tinta, 2.6f)
        when (jenis) {
            "zigzag" -> {
                val jalur = Path()
                jalur.moveTo(24f, y)
                jalur.lineTo(28f, y - 3.4f)
                jalur.lineTo(32f, y)
                jalur.lineTo(36f, y - 3.4f)
                jalur.lineTo(40f, y)
                canvas.drawPath(jalur, cat)
            }
            "datar" -> canvas.drawLine(26f, y, 38f, y, cat)
            else -> {
                val jalur = Path()
                jalur.moveTo(25f, y - 2f)
                jalur.quadTo(32f, y + 4f, 39f, y - 2f)
                canvas.drawPath(jalur, cat)
            }
        }
    }

    private fun aksesori(canvas: Canvas, jenis: String, warna: Int, gelap: Int) {
        when (jenis) {
            "antena" -> {
                garis(gelap, 3f)
                canvas.drawLine(32f, 16f, 32f, 8f, cat)
                isi(Color.parseColor("#F2A03D"))
                canvas.drawCircle(32f, 6f, 3.6f, cat)
            }
            "zigzag-antena" -> {
                garis(Color.parseColor("#2E9E4F"), 3f)
                val jalur = Path()
                jalur.moveTo(32f, 14f)
                jalur.lineTo(37f, 9f)
                jalur.lineTo(31f, 8f)
                jalur.lineTo(36f, 3f)
                canvas.drawPath(jalur, cat)
            }
            "cincin" -> {
                garis(warna, 3.4f)
                canvas.drawCircle(32f, 8f, 4f, cat)
            }
            "telinga" -> {
                isi(gelap)
                canvas.drawRoundRect(RectF(6f, 30f, 12f, 43f), 3f, 3f, cat)
                canvas.drawRoundRect(RectF(52f, 30f, 58f, 43f), 3f, 3f, cat)
            }
        }
    }
}
