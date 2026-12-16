# KumpulMuse v1.0.51

Ruang akun Muse sekarang dimuat satu per satu dengan jeda antar akun. Akun yang dibuka naik ke depan antrean. Cara ini mengurangi perebutan koneksi saat aplikasi pertama dibuka.

Status tiap akun tampil di sidebar dan Beranda sebagai Belum login, Memuat akun, Terhubung, atau Gangguan jaringan.

Saat koneksi ke Muse terputus atau terlalu lama menjawab, panel akun menampilkan kartu gangguan berisi tombol Muat ulang akun. Teks error jaringan mentah tidak lagi tampil di panel. Aplikasi mencoba lagi otomatis tiga kali dengan jeda 3, 8, lalu 20 detik. Chat pribadi menampilkan tombol Muat ulang akun yang sama saat gangguannya aktif.

Sesi login tiap akun tersimpan di partisi persisten masing masing dan tetap ada sesudah aplikasi dibuka lagi. Ganti tema, membuka chat, dan membuka ruang akun yang sudah terhubung tidak memuat ulang halamannya. Menyimpan Pengaturan tanpa mengganti alamat Muse juga tidak memuat ulang akun. Sesi hanya dibersihkan saat agent dihapus.

Relay ke akun yang sedang gangguan jaringan berhenti dengan pesan jelas dan menyebut tombol Muat ulang akun.

## Berkas

- `KumpulMuse-1.0.51-windows-x64-setup.exe` untuk pemasangan permanen di Windows.
- `KumpulMuse-1.0.51-windows-x64.zip` untuk menjalankan tanpa pemasangan.
- `KumpulMuse-1.0.51-linux-x64.AppImage` untuk menjalankan aplikasi langsung.
- `KumpulMuse-1.0.51-linux-x64.deb` untuk pemasangan di Ubuntu.
- `KumpulMuse-1.0.51-android-debug.apk` untuk dipasang menimpa versi sebelumnya di HP.

## Catatan

Aplikasi belum ditandatangani secara digital. Windows SmartScreen dapat menampilkan peringatan pada pembukaan pertama. APK Android masih debug untuk pengujian.

Pemilik proyek asal sudah memberi izin perombakan. Lisensi MIT dan pengalihan repo ke publik menyusul sesudah semuanya aman, repo tetap privat untuk sekarang.

Ikon menu memakai Uicons by Flaticon dengan atribusi di Pengaturan bagian Tentang. Logo dan avatar robot digambar vektor sendiri untuk KumpulMuse.

Pendekatan pencarian composer segar, ketuk tepercaya, urutan kirim tombol dulu, dan panen pesan assistant dipelajari dari muse-multi v1.4.6 karya peraja, lisensi MIT, lalu ditulis ulang dengan kode sendiri untuk KumpulMuse.
