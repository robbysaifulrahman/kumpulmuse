# KumpulMuse v1.0.43

Unduhan berkas sekarang jalan di dalam aplikasi. Berkas dari akun Muse, lampiran chat, dan APK pembaruan Android tidak lagi memaksa pindah ke browser.

Di desktop, klik unduhan blob dan data URL dari webview akun membuka dialog Simpan dengan nama berkas yang benar. Progres unduhan tampil di bilah bawah aplikasi, dan berkas selesai bisa dibuka atau ditampilkan di foldernya dari bilah yang sama. Lampiran di chat bisa dipratinjau langsung: gambar, video, audio, PDF, dan teks tampil di dalam pesan, lengkap dengan tombol Simpan dan Buka.

Di Android, bagian Pengaturan kini punya Pembaruan dan Unduhan. Pembaruan memeriksa rilis terbaru KumpulMuse di GitHub, mengunduh APK di dalam aplikasi dengan bilah progres, lalu tombol Pasang membuka installer sistem. Repo KumpulMuse masih privat, jadi pemeriksaan dan unduhan APK butuh token GitHub yang punya akses ke repo itu. Token diisi sekali di Pengaturan, tersimpan terenkripsi di HP, dan tidak tampil lagi sesudah disimpan. Tanpa token, aplikasi menampilkan pesan yang menjelaskan kebutuhan itu. Pemasangan APK dari aplikasi butuh izin pasang di pengaturan Android, dan aplikasi mengarahkan ke layar izin itu bila belum diberikan.

Bagian Unduhan di Android mengunduh berkas dari alamat https langsung di aplikasi, dengan progres, lalu tombol Buka berkas dan Bagikan. Lampiran yang dikirim desktop lewat sinkron tampil di chat HP: gambar dan teks bisa dilihat langsung, berkas lain bisa disimpan di HP dan dibuka lewat aplikasi lain. Lampiran yang lebih besar dari 8 MB hanya dikirim namanya ke HP, isinya tetap dibuka di desktop.

## Berkas yang dilampirkan

Windows:

- `KumpulMuse-1.0.43-windows-x64-setup.exe` untuk pemasangan permanen di Windows.
- `KumpulMuse-1.0.43-windows-x64.zip` untuk menjalankan tanpa pemasangan.

Linux:

- `KumpulMuse-1.0.43-linux-x64.AppImage` untuk menjalankan aplikasi langsung.
- `KumpulMuse-1.0.43-linux-x64.deb` untuk pemasangan di Ubuntu.

Android:

- `KumpulMuse-1.0.43-android-debug.apk` untuk dipasang menimpa versi sebelumnya di HP. Sesudah terpasang, buka Pengaturan untuk mencoba bagian Pembaruan dan Unduhan.

## Catatan

Aplikasi belum ditandatangani secara digital. Windows SmartScreen dapat menampilkan peringatan pada pembukaan pertama. APK Android masih debug untuk pengujian.

Rilis ini disiapkan untuk pemakaian pribadi. Proyek asalnya adalah Muse Productive versi Mac milik Pian, dengan lisensi repo asal tertulis UNLICENSED. Jangan membagikan atau menjual rilis ini tanpa izin pemilik proyek asal.

Ikon menu memakai Uicons by Flaticon dengan atribusi di Pengaturan bagian Tentang. Avatar robot digambar vektor sendiri untuk KumpulMuse.
