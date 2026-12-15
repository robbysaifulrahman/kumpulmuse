# KumpulMuse v1.0.35

Versi Windows dan Linux pertama KumpulMuse. Aplikasi ini mengumpulkan beberapa akun Muse dalam satu grup chat di komputer sendiri. Anggota awalnya Mate, Nexa, Pepper, Ziggy, dan Elsa dalam Grup Tim. Mode Relay menjadi jalur utama, jadi aplikasi bisa langsung dipakai tanpa server hub.

## Berkas yang dilampirkan

Windows:

- `KumpulMuse-1.0.35-win-x64-Setup.exe` untuk memasang aplikasi di Windows.
- `KumpulMuse-1.0.35-windows-x64-portable.exe` untuk menjalankan aplikasi langsung tanpa instalasi.
- `KumpulMuse-1.0.35-windows-x64.zip` berisi folder aplikasi. Ekstrak dulu, lalu jalankan `KumpulMuse.exe` di dalamnya.

Linux:

- `KumpulMuse-1.0.35-linux-x64.AppImage` untuk menjalankan aplikasi langsung. Beri izin eksekusi dulu dengan `chmod +x`, lalu jalankan berkasnya.
- `KumpulMuse-1.0.35-linux-x64.deb` untuk pemasangan di Ubuntu dengan `sudo apt install ./KumpulMuse-1.0.35-linux-x64.deb`.

Berkas `KumpulMuse-1.0.35-SHA256SUMS.txt` berisi checksum untuk memeriksa keutuhan unduhan.

## Sesudah aplikasi terbuka

1. Buka ruang akun Mate dan login sendiri memakai akun Muse yang sesuai.
2. Di akun itu, buat atau buka side chat khusus bernama **Relay Grup**.
3. Kembali ke aplikasi, klik **Kalibrasi relay**, lalu ikuti tiga langkah klik kolom ketik, tombol kirim, dan satu balon balasan Muse.
4. Ulangi login dan kalibrasi untuk Nexa, Pepper, Ziggy, dan Elsa.
5. Buka **Grup Tim** dan kirim pesan uji pendek. Mention nama anggota untuk menanya akun tertentu, atau kirim tanpa mention untuk menanya semua anggota.

## Catatan

Aplikasi belum ditandatangani secara digital. Windows SmartScreen dapat menampilkan peringatan pada pembukaan pertama. Pilih **More info**, lalu **Run anyway** hanya bila berkasnya berasal dari release ini.

Komputer harus menyala dan aplikasi harus terbuka agar relay bekerja. Perubahan tampilan Muse dapat membuat kalibrasi perlu diulang.

Rilis ini disiapkan untuk pemakaian pribadi. Proyek asalnya adalah Muse Productive versi Mac milik Pian, dengan lisensi repo asal tertulis UNLICENSED. Jangan membagikan atau menjual rilis ini tanpa izin pemilik proyek asal.
