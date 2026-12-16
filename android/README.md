# KumpulMuse Android

Aplikasi pendamping KumpulMuse desktop. HP terhubung lewat QR pairing seperti WhatsApp Web, lalu Beranda, grup, dan chat pribadi tersinkron dari desktop.

## Cara menghubungkan

1. Buka KumpulMuse di desktop. HP dan desktop perlu satu jaringan lokal yang sama, misalnya Wi-Fi yang sama.
2. Di desktop masuk Pengaturan bagian Perangkat terhubung, lalu tekan Tampilkan QR pairing.
3. Di HP buka aplikasi ini, ketuk Pindai QR pairing, arahkan kamera ke kode di desktop.
4. Sesudah terhubung, Beranda menampilkan proyek aktif, hambatan, menunggu persetujuan, dan laporan. Tab Grup dan Chat mengirim pesan lewat desktop ke agent yang dituju.

Kode pairing berlaku 5 menit dan hanya bisa dipakai sekali. Sambungan berikutnya berjalan sendiri tanpa QR. Perangkat bisa dicabut dari Pengaturan desktop, sesudah itu HP harus memindai QR lagi.

## Keamanan

Pesan sinkron terenkripsi ujung ke ujung. Kunci sesi diturunkan dari pertukaran X25519 antara HP dan desktop, dicampur rahasia dari QR. Sesi pairing tersimpan terenkripsi Android Keystore di HP.

Sinkron tahap ini jalan di jaringan lokal. Relay internet untuk sinkron dari mana saja adalah tahap berikutnya, lihat peta jalan di README utama.

## Membangun APK debug

Butuh JDK 17 dan Android SDK platform 34.

```bash
cd android
./gradlew testDebugUnitTest assembleDebug
```

APK debug ada di app/build/outputs/apk/debug/app-debug.apk. Workflow GitHub Actions build-android.yml membangun APK yang sama secara manual dari tab Actions.
