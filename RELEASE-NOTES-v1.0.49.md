# KumpulMuse v1.0.49

Versi ini memperbaiki error chat pribadi di Windows saat akun Muse baru dihubungkan. Linux memakai kode desktop yang sama. Android mengikuti versi yang sama.

Akun yang belum dikalibrasi sekarang dicari kolom chatnya secara otomatis saat pesan pertama dikirim, dari chat pribadi maupun grup. Aplikasi menunggu halaman akun selesai dimuat, membangunkannya, lalu mencari composer yang paling bawah di layar. Setiap pengiriman mencari composer lagi di halaman hidup, mengetuknya, mengisi teks, mengetuk tombol kirim, dan memakai Enter hanya sebagai cadangan terakhir. Balasan ditunggu sampai halaman selesai menjawab, jadi teks streaming tidak dipanen setengah jadi.

Bila kolom chat tetap tidak ditemukan, aplikasi membuka ruang akun itu dan menampilkan pesan yang menyebut langkahnya. Pastikan sudah login dan halaman chat Muse tampil dengan kolom ketiknya, lalu kirim lagi. Pesan teknis lama tidak ditampilkan lagi.

Kalibrasi relay manual tetap tersedia di ruang akun bila pencarian otomatis tidak cocok dengan tampilan Muse.

## Berkas yang dilampirkan

Windows:

- `KumpulMuse-1.0.49-windows-x64-setup.exe` untuk pemasangan permanen di Windows.
- `KumpulMuse-1.0.49-windows-x64.zip` untuk menjalankan tanpa pemasangan.

Linux:

- `KumpulMuse-1.0.49-linux-x64.AppImage` untuk menjalankan aplikasi langsung.
- `KumpulMuse-1.0.49-linux-x64.deb` untuk pemasangan di Ubuntu.

Android:

- `KumpulMuse-1.0.49-android-debug.apk` untuk dipasang menimpa versi sebelumnya di HP.

## Catatan

Aplikasi belum ditandatangani secara digital. Windows SmartScreen dapat menampilkan peringatan pada pembukaan pertama. APK Android masih debug untuk pengujian.

Pemilik proyek asal sudah memberi izin perombakan. Lisensi MIT dan pengalihan repo ke publik menyusul sesudah semuanya aman, repo tetap privat untuk sekarang.

Ikon menu memakai Uicons by Flaticon dengan atribusi di Pengaturan bagian Tentang. Logo dan avatar robot digambar vektor sendiri untuk KumpulMuse.

Pendekatan pencarian composer segar, ketuk tepercaya, dan urutan kirim tombol dulu dipelajari dari muse-multi v1.4.6 karya peraja, lisensi MIT, lalu ditulis ulang dengan kode sendiri untuk KumpulMuse.
