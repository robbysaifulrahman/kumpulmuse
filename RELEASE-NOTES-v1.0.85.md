# KumpulMuse v1.0.85

Versi ini memperbaiki tombol Tambah tugas di Kanban yang tidak bisa diklik.

## Tombol Tambah tugas

Panel akun tersembunyi yang dibangunkan relay menempel di tepi kanan layar supaya halaman Muse di dalamnya tetap tergambar. Webview di dalam panel itu tetap menerima klik, jadi klik pada tombol Tambah tugas dan area kanan Kanban tertelan panel yang nyaris tidak terlihat.

Sekarang panel akun yang tidak terbuka tidak menerima klik sama sekali, termasuk seluruh webview di dalamnya. Relay tetap membangunkan webview seperti sebelumnya. Panel yang dibuka lewat Buka ruang akun tetap bisa diklik dan dipakai login.

## Berkas

- `KumpulMuse-1.0.85-windows-x64-setup.exe` untuk pemasangan permanen di Windows.
- `KumpulMuse-1.0.85-windows-x64.zip` untuk menjalankan tanpa pemasangan.
- `KumpulMuse-1.0.85-linux-x64.AppImage` untuk menjalankan aplikasi langsung.
- `KumpulMuse-1.0.85-linux-x64.deb` untuk pemasangan di Ubuntu.
- `KumpulMuse-1.0.85-android-debug.apk` untuk dipasang menimpa versi sebelumnya di HP.
- Folder `server-relay` untuk dipasang di VPS.

## Catatan

Aplikasi belum ditandatangani secara digital. Windows SmartScreen dapat menampilkan peringatan pada pembukaan pertama. APK Android masih debug untuk pengujian.

Pemilik proyek asal sudah memberi izin perombakan. Lisensi MIT dan pengalihan repo ke publik menyusul sesudah semuanya aman, repo tetap privat untuk sekarang.
