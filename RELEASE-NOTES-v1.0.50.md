# KumpulMuse v1.0.50

Versi ini memperbaiki balasan chat pribadi di Windows yang tidak masuk padahal agent sudah membalas di ruang akunnya. Linux memakai kode desktop yang sama. Android mengikuti versi yang sama.

Sesudah pesan terkirim, status berubah mencari balasan. Balasan dipanen dari pesan assistant terakhir sesudah pesanmu di halaman akun, ditunggu sampai selesai ditulis, lalu masuk chat pribadi sebagai kartu agent dan tersimpan. Perkenalan persona pada pesan pertama memakai jalur panen yang sama.

Bila pesan sudah terkirim tetapi balasannya belum terpanen, aplikasi menyatakannya terus terang dan menampilkan tombol Ambil balasan terakhir. Tombol itu mengambil balasan dari ruang akun tanpa mengirim ulang.

Akun yang halamannya masih halaman login kini ditandai belum login di sidebar dan Beranda. Buka ruang akunnya dan login dulu sampai halaman chat Muse tampil, lalu kirim lagi.

## Berkas yang dilampirkan

Windows:

- `KumpulMuse-1.0.50-windows-x64-setup.exe` untuk pemasangan permanen di Windows.
- `KumpulMuse-1.0.50-windows-x64.zip` untuk menjalankan tanpa pemasangan.

Linux:

- `KumpulMuse-1.0.50-linux-x64.AppImage` untuk menjalankan aplikasi langsung.
- `KumpulMuse-1.0.50-linux-x64.deb` untuk pemasangan di Ubuntu.

Android:

- `KumpulMuse-1.0.50-android-debug.apk` untuk dipasang menimpa versi sebelumnya di HP.

## Catatan

Aplikasi belum ditandatangani secara digital. Windows SmartScreen dapat menampilkan peringatan pada pembukaan pertama. APK Android masih debug untuk pengujian.

Pemilik proyek asal sudah memberi izin perombakan. Lisensi MIT dan pengalihan repo ke publik menyusul sesudah semuanya aman, repo tetap privat untuk sekarang.

Ikon menu memakai Uicons by Flaticon dengan atribusi di Pengaturan bagian Tentang. Logo dan avatar robot digambar vektor sendiri untuk KumpulMuse.

Pendekatan pencarian composer segar, ketuk tepercaya, urutan kirim tombol dulu, dan panen pesan assistant dipelajari dari muse-multi v1.4.6 karya peraja, lisensi MIT, lalu ditulis ulang dengan kode sendiri untuk KumpulMuse.
