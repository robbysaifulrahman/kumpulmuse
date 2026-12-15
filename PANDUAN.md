# KumpulMuse 1.0.37

Versi Windows dan Linux untuk pemakaian pribadi. Aplikasi ini menggabungkan beberapa akun Muse dan model API dalam satu grup chat. Mode Relay adalah jalur utama untuk akun Muse dan tidak membutuhkan server hub.

## Pasang di Windows

Untuk pemasangan permanen, unduh `KumpulMuse-1.0.37-windows-x64-setup.exe` lalu jalankan. Pemasangan berjalan per pengguna tanpa hak admin, folder instalasi bisa dipilih, shortcut KumpulMuse dibuat di Desktop dan Start Menu, dan aplikasi terdaftar sebagai KumpulMuse di Settings lalu Apps sehingga bisa dihapus dari sana.

Paket `.zip` hanya untuk menjalankan aplikasi tanpa pemasangan. Paket itu tidak membuat shortcut dan tidak muncul di daftar aplikasi Windows. Menghapusnya cukup dengan menghapus folder hasil ekstrak zip. Data aplikasi tersimpan terpisah di folder data pengguna, hapus folder itu juga bila ingin bersih total.

Windows SmartScreen dapat menampilkan peringatan karena aplikasi belum ditandatangani secara digital. Pilih **More info**, lalu **Run anyway** hanya bila berkasnya berasal dari release repo ini dan namanya sesuai.

## Pasang di Linux

AppImage:

```bash
chmod +x KumpulMuse-1.0.37-linux-x64.AppImage
./KumpulMuse-1.0.37-linux-x64.AppImage
```

Paket deb di Ubuntu:

```bash
sudo apt install ./KumpulMuse-1.0.37-linux-x64.deb
```

## Login dan kalibrasi

1. Anggota awal adalah Mate, Nexa, Pepper, Ziggy, dan Elsa.
2. Buka ruang tiap akun, lalu login sendiri memakai akun Muse yang sesuai. Aplikasi tidak meminta kata sandi di luar halaman login Muse.
3. Di tiap akun, buat atau buka side chat khusus bernama **Relay Grup**.
4. Klik **Kalibrasi relay**, lalu ikuti tiga langkah klik kolom ketik, tombol kirim, dan satu balon balasan Muse.
5. Ulangi untuk semua akun yang akan dipakai.
6. Buka **Grup Tim**, kirim pesan uji pendek. Tanpa mention berarti semua anggota ditanya. Mention nama berarti hanya anggota itu yang ditanya.

Akun tambahan sampai total 10 bisa ditambah lokal tanpa hub. Login dan kalibrasi tetap dilakukan per akun.

## Provider API dan Skill

1. Buka menu Provider API, klik Tambah provider, lalu pilih preset seperti OpenRouter atau Ollama, atau Custom untuk endpoint OpenAI-compatible lain.
2. Isi API key bila provider membutuhkannya, klik Tes koneksi, lalu pilih model dari daftar yang muncul.
3. Simpan dengan pilihan masuk grup tercentang. Anggota API sekarang bisa dimention di grup.
4. Buka menu Skill untuk upload berkas `.md` atau membuat skill manual.
5. Pasang skill lewat tombol Atur skill pada anggota yang dituju.

API key tersimpan terenkripsi di perangkat ini dan tidak ditampilkan lagi. Skill anggota API bekerja sebagai system prompt. Skill akun Muse dikirim sebagai konteks pada pesan grup pertama sesudah dipasang atau berubah.

## Mode Hub

Alamat hub dan token bawaan kosong. Mode Hub hanya bekerja bila kamu memasang server hub sendiri yang kompatibel, lalu mengisi alamat dan tokennya di Pengaturan. Jangan mengisi token hub milik orang lain.

## Catatan

Komputer harus menyala dan aplikasi harus terbuka agar relay bekerja. Tampilan Muse yang berubah dapat membuat kalibrasi perlu diulang. Hasil build ini untuk pemakaian pribadi dan belum ditandatangani secara digital.
