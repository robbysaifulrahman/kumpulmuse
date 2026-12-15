# KumpulMuse v1.0.37

Scrollbar aplikasi sekarang tipis dan menyatu dengan tema gelapnya. Gaya yang sama berlaku di sidebar, area utama, feed grup, modal, daftar mention, dan kolom teks. Track-nya transparan, thumb-nya membulat dan lebih terang saat disentuh kursor atau ditarik, jadi posisi scroll tetap gampang dibaca.

## Berkas yang dilampirkan

Windows:

- `KumpulMuse-1.0.37-windows-x64-setup.exe` untuk pemasangan permanen di Windows. Pemasangan berjalan per pengguna tanpa hak admin, folder instalasi bisa dipilih, shortcut KumpulMuse dibuat di Desktop dan Start Menu, dan aplikasi terdaftar sebagai KumpulMuse di Settings lalu Apps sehingga bisa dihapus dari sana.
- `KumpulMuse-1.0.37-windows-x64.zip` berisi folder aplikasi untuk menjalankan tanpa pemasangan. Paket zip tidak membuat shortcut dan tidak muncul di daftar aplikasi Windows. Ekstrak dulu, lalu jalankan `KumpulMuse.exe` di dalamnya.

Linux:

- `KumpulMuse-1.0.37-linux-x64.AppImage` untuk menjalankan aplikasi langsung. Beri izin eksekusi dulu dengan `chmod +x`, lalu jalankan berkasnya.
- `KumpulMuse-1.0.37-linux-x64.deb` untuk pemasangan di Ubuntu dengan `sudo apt install ./KumpulMuse-1.0.37-linux-x64.deb`.

Berkas `KumpulMuse-1.0.37-SHA256SUMS.txt` berisi checksum untuk memeriksa keutuhan unduhan.

## Catatan

Aplikasi belum ditandatangani secara digital. Windows SmartScreen dapat menampilkan peringatan pada pembukaan pertama. Pilih **More info**, lalu **Run anyway** hanya bila berkasnya berasal dari release ini.

Komputer harus menyala dan aplikasi harus terbuka agar relay bekerja. Provider lokal seperti Ollama juga harus jalan di komputer yang sama. Perubahan tampilan Muse dapat membuat kalibrasi relay perlu diulang.

Rilis ini disiapkan untuk pemakaian pribadi. Proyek asalnya adalah Muse Productive versi Mac milik Pian, dengan lisensi repo asal tertulis UNLICENSED. Jangan membagikan atau menjual rilis ini tanpa izin pemilik proyek asal.
