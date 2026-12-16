# KumpulMuse v1.0.47

Agent sekarang bisa ditambah, diubah, dan dihapus. Pengerjaan versi ini fokus di Windows dulu, Linux memakai kode desktop yang sama, Android mengikuti perilaku yang sama.

Di desktop, Beranda dan sidebar punya tombol Tambah agent. Formnya memuat nama tampil, peran, dan pemilih avatar dari pustaka 16 wajah robot dan 10 warna. Agent baru masuk Grup Tim dan chat pribadi, lalu ruang akunnya langsung terbuka untuk login sendiri. Batasnya 10 agent, pesan penuh menyebut 10 dari 10.

Kartu agent di Beranda punya tombol Atur dan Hapus. Atur mengganti nama, peran, dan avatar. Hapus meminta konfirmasi, sesi login partisi akun Muse agent itu dibersihkan, anggota Provider API tetap bisa dihapus dan API key-nya ikut terhapus. Agent yang dihapus hilang dari daftar, grup, dan chat pribadi. Riwayat pesan, proyek, dan laporan lama tetap menyebut namanya.

Di Android, tab Anggota punya tombol Tambah agent dan hitungan agent dari batas 10. Tiap kartu agent punya tombol Chat, Atur, dan Hapus, dengan form nama, peran, pratinjau avatar, grid 16 wajah, dan 10 warna. Mode lokal tersimpan di HP. Saat terhubung desktop, tambah, ubah, dan hapus diteruskan ke desktop, hasil atau penolakannya tampil jelas di HP, dan snapshot berikutnya mencerminkan daftar agent terbaru. Tambah agent dari HP saat Mode Hub terisi ditolak desktop, karena akun hub dibuat dari desktop supaya tokennya bisa disalin.

## Berkas yang dilampirkan

Windows:

- `KumpulMuse-1.0.47-windows-x64-setup.exe` untuk pemasangan permanen di Windows.
- `KumpulMuse-1.0.47-windows-x64.zip` untuk menjalankan tanpa pemasangan.

Linux:

- `KumpulMuse-1.0.47-linux-x64.AppImage` untuk menjalankan aplikasi langsung.
- `KumpulMuse-1.0.47-linux-x64.deb` untuk pemasangan di Ubuntu.

Android:

- `KumpulMuse-1.0.47-android-debug.apk` untuk dipasang menimpa versi sebelumnya di HP.

## Catatan

Aplikasi belum ditandatangani secara digital. Windows SmartScreen dapat menampilkan peringatan pada pembukaan pertama. APK Android masih debug untuk pengujian.

Pemilik proyek asal sudah memberi izin perombakan. Lisensi MIT dan pengalihan repo ke publik menyusul sesudah semuanya aman, repo tetap privat untuk sekarang.

Ikon menu memakai Uicons by Flaticon dengan atribusi di Pengaturan bagian Tentang. Logo dan avatar robot digambar vektor sendiri untuk KumpulMuse.

Komputer harus menyala dan aplikasi harus terbuka agar relay bekerja. Tampilan Muse yang berubah dapat membuat kalibrasi perlu diulang. Hasil build ini untuk pemakaian pribadi dan belum ditandatangani secara digital.

## Peta jalan

Tahap berikutnya adalah server relay terenkripsi ujung ke ujung, supaya HP dan desktop bisa sinkron dari mana saja tanpa satu jaringan lokal. Relay hanya meneruskan pesan terenkripsi, isi percakapan tetap hanya terbaca di HP dan desktop pemiliknya.

Sesudah itu KumpulMuse diproduksi secara luas. Pekerjaannya meliputi repo publik, penandatanganan aplikasi Windows dan Mac, distribusi Android, dan izin pemilik proyek asal, karena lisensi proyek asal UNLICENSED dan pembagian ke publik butuh izin pemiliknya.

Ikon menu memakai Uicons by Flaticon dengan atribusi di Pengaturan bagian Tentang. Rinciannya ada di `ATRIBUSI-IKON.md`.
