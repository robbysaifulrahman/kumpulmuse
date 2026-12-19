# KumpulMuse

![KumpulMuse untuk Android, Windows, dan Linux](docs/images/banner.png)

KumpulMuse mengumpulkan beberapa akun Muse dan model API dalam satu aplikasi Windows dan Linux, dengan aplikasi pendamping Android. Tiap akun Muse punya ruang dan sesi login sendiri. Model API masuk lewat gateway OpenAI-compatible. Satu pesan di grup diantar ke agent yang dituju, balasannya tampil kembali dalam satu feed.

![Grup Tim tema gelap](docs/images/grup-tim-gelap-186.png)

## Fitur utama

- Sampai 10 akun Muse, masing masing dengan partisi sesi browser sendiri.
- Aturan jawab grup hemat kuota. Pesan @Nama hanya dijawab agent itu, pesan tanpa @ dijawab koordinator, tag dari balasan agent memanggil agent tujuannya.
- Kanban lima kolom. Tugas hanya lahir dari perintah Bos, form Tambah tugas, atau rencana koordinator yang disetujui. Agent mengerjakan tugasnya di folder kerja sendiri dan berkas hasilnya masuk chat.
- Chat pribadi per agent, lampiran gambar dan dokumen dua arah, reaksi, balas kutip, dan tombol pilihan untuk keputusan Bos.
- Kuota token Weekly dan Additional per agent di kartu Beranda dan sidebar.
- Provider API sebagai anggota grup, preset OpenRouter, OpenAI, Groq, DeepSeek, Gemini, Ollama, dan Custom.
- Skill Markdown yang dipasang per agent. Humanizer jadi skill bawaan semua agent.
- Sesi terjadwal, analitik dari data lokal, pencarian Ctrl K, tema Terang, Gelap, dan Sistem.

![Kanban KumpulMuse](docs/images/kanban-186.png)

![Beranda KumpulMuse](docs/images/beranda-186.png)

## Pasang

Windows: unduh berkas setup `.exe` dari halaman rilis lalu jalankan. Pemasangan per pengguna tanpa hak admin, shortcut dibuat di Desktop dan Start Menu, dan aplikasi bisa dihapus dari Settings, Apps, Installed apps. Paket `.zip` berjalan tanpa pemasangan dan tidak muncul di daftar aplikasi. SmartScreen dapat memberi peringatan karena aplikasi belum ditandatangani. Pilih More info lalu Run anyway hanya bila berkasnya dari sumber yang kamu percaya.

Linux AppImage:

```bash
chmod +x KumpulMuse-linux-x64.AppImage
./KumpulMuse-linux-x64.AppImage
```

Linux deb di Ubuntu:

```bash
sudo apt install ./KumpulMuse-linux-x64.deb
```

Android: pasang APK dari halaman rilis. Aplikasi Android jalan mandiri dengan data lokal di HP. Menghubungkan desktop bersifat opsional lewat QR pairing di Pengaturan.

## Cara pakai awal

1. Buka ruang akun agent, login sendiri memakai akun Muse yang sesuai.
2. Ulangi untuk agent lain, atau tambah agent dari Beranda.
3. Buka Grup Tim dan kirim pesan uji. Tulis @Nama untuk menanya satu agent.
4. Beri tugas dengan format `Tugas: judul tugas @NamaAgent` atau tombol Tambah tugas di Kanban.

Kolom chat akun dicari otomatis saat pesan pertama dikirim. Kalibrasi relay manual tetap tersedia di ruang akun bila pencarian otomatis tidak cocok.

## Plugin MCP

Menu Plugin berisi katalog aplikasi populer dan server MCP. Tekan Hubungkan, selesaikan masuk di halaman otorisasi resmi layanannya, lalu centang agent yang boleh memakainya di Akses agent. Server MCP sendiri ditambah dengan menempel URL, perintah `claude mcp add`, atau JSON `mcpServers` dalam satu kotak.

Tool membaca jalan langsung. Tool pengubah data menunggu persetujuan Bos lewat kartu di chat. Pemakaian tool tercatat di log menu Plugin.

![Halaman Aplikasi dan plugin MCP](docs/images/aplikasi-gelap-186.png)

## Relay dan Google Drive

Sinkron HP dan desktop berjalan di jaringan lokal lewat QR pairing. Relay online di folder `server-relay` membuat HP terhubung dari jaringan mana pun. Isi alamat relay di Pengaturan desktop, hubungkan, lalu pairing ulang HP sekali. Pesan tetap terenkripsi ujung ke ujung, server relay hanya meneruskan bingkai terenkripsi.

Video hasil kerja agent tersimpan di folder KumpulMuse pada Google Drive akunmu, chat menyimpan tautannya. Tautkan akun Google di Pengaturan bagian Google Drive dengan client ID dan secret OAuth milikmu. Aplikasi hanya meminta akses drive.file.

## Privasi

Data, sesi login, API key, dan token tersimpan di perangkat pengguna. API key dan token tersimpan terenkripsi memakai penyimpanan aman sistem operasi dan tidak ditampilkan lagi sesudah disimpan. Aplikasi tidak menyimpan kata sandi akun Muse. Siapa pun yang bisa membuka profil pengguna sistem operasi itu dapat memakai sesi yang masih login, jadi kunci perangkatmu.

Komputer harus menyala dan aplikasi harus terbuka agar relay akun Muse bekerja.

## Build dari sumber

Syaratnya Node.js 22 dan npm.

```bash
npm ci
npm test
npm start
npm run dist:win
npm run dist:linux
```

## Asal proyek dan lisensi

KumpulMuse berangkat dari proyek Muse Productive versi Mac milik Pian, https://github.com/pianpilova-web/Muse-Productive, dengan izin pemilik asal untuk merombaknya. Rencana lisensinya MIT saat repo dibuka publik, atribusi proyek asal tetap dicantumkan.

Pendekatan pencarian composer segar dan urutan kirim dipelajari dari muse-multi v1.4.6 karya peraja, lisensi MIT, lalu ditulis ulang dengan kode sendiri. Atribusi ikon menu ada di `ATRIBUSI-IKON.md`.

KumpulMuse aplikasi independen dan tidak berafiliasi dengan Meta.
