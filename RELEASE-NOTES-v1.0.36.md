# KumpulMuse v1.0.36

Versi ini menambah Provider API dan Skill Markdown. Model dari gateway OpenAI-compatible sekarang bisa ikut jadi anggota grup bersama akun Muse, dan tiap anggota bisa dipasangi instruksi skill sendiri.

## Yang baru

Provider API:

- Menu Provider API di sidebar dan Beranda, dengan preset 9Router lokal, OpenRouter, OpenAI, Groq, DeepSeek, Gemini, Ollama lokal, dan Custom.
- Form nama tampil, base URL, API key, dan model. Tombol Tes koneksi mengambil daftar model dari endpoint `/models`.
- Provider bisa ditambah, diedit, dihapus, diaktifkan, dinonaktifkan, dan dimasukkan sebagai anggota grup.
- Anggota API menjawab mention, ikut ditanya pada pesan tanpa mention, dan balasannya diteruskan router agen ke agen bila router grup menyala.
- API key disimpan terenkripsi memakai penyimpanan aman sistem operasi. Aplikasi tidak menampilkan key lagi sesudah disimpan.

Skill Markdown:

- Menu Skill untuk upload berkas `.md` atau membuat skill manual lewat editor teks.
- Nama dan deskripsi dibaca dari frontmatter `name` dan `description` bila ada.
- Skill bisa dipasang ke akun Muse atau anggota API, lebih dari satu skill per anggota, dengan tombol edit, aktif atau nonaktif, lihat isi, dan hapus.
- Anggota API menerima isi skill sebagai system prompt. Akun Muse menerima konteks skill di awal pesan grup pertama sesudah skill dipasang atau berubah, dan konteks itu bisa dikirim ulang dari ruang akun.

Workflow rilis sekarang membaca versi dari `package.json`, jadi tag, judul, catatan rilis, dan nama berkas checksum mengikuti versi aplikasi.

## Berkas yang dilampirkan

Windows:

- `KumpulMuse-1.0.36-windows-x64-setup.exe` untuk memasang aplikasi di Windows.
- `KumpulMuse-1.0.36-windows-x64-portable.exe` untuk menjalankan aplikasi langsung tanpa instalasi.
- `KumpulMuse-1.0.36-windows-x64.zip` berisi folder aplikasi. Ekstrak dulu, lalu jalankan `KumpulMuse.exe` di dalamnya.

Linux:

- `KumpulMuse-1.0.36-linux-x64.AppImage` untuk menjalankan aplikasi langsung. Beri izin eksekusi dulu dengan `chmod +x`, lalu jalankan berkasnya.
- `KumpulMuse-1.0.36-linux-x64.deb` untuk pemasangan di Ubuntu dengan `sudo apt install ./KumpulMuse-1.0.36-linux-x64.deb`.

Berkas `KumpulMuse-1.0.36-SHA256SUMS.txt` berisi checksum untuk memeriksa keutuhan unduhan.

## Catatan

Aplikasi belum ditandatangani secara digital. Windows SmartScreen dapat menampilkan peringatan pada pembukaan pertama. Pilih **More info**, lalu **Run anyway** hanya bila berkasnya berasal dari release ini.

Komputer harus menyala dan aplikasi harus terbuka agar relay bekerja. Provider lokal seperti 9Router dan Ollama juga harus jalan di komputer yang sama. Perubahan tampilan Muse dapat membuat kalibrasi relay perlu diulang.

Rilis ini disiapkan untuk pemakaian pribadi. Proyek asalnya adalah Muse Productive versi Mac milik Pian, dengan lisensi repo asal tertulis UNLICENSED. Jangan membagikan atau menjual rilis ini tanpa izin pemilik proyek asal.
