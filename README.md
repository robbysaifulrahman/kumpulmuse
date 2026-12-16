# KumpulMuse

![KumpulMuse untuk Android, Windows, dan Linux](docs/images/banner.png)

KumpulMuse mengumpulkan beberapa akun Muse dan model API dalam satu aplikasi desktop untuk Windows dan Linux. Setiap akun Muse punya ruang dan sesi login sendiri. Model API masuk lewat gateway OpenAI-compatible. Di ruang grup, kamu menulis satu pesan, aplikasi mengantarnya ke anggota yang dituju, lalu balasan tiap anggota tampil kembali dalam satu feed.

Logo KumpulMuse adalah kumpulan tiga robot geometris, robot teal di depan dengan robot oranye dan ungu di belakangnya. Logo yang sama tampil sebagai ikon aplikasi Android, Windows, dan Linux, di sidebar desktop, dan di kepala layar Android. Aset mereknya ada di folder brand.

Versi ini dibuat untuk pemakaian pribadi. Anggota awalnya Mate, Nexa, Pepper, Ziggy, dan Elsa, dengan satu grup bernama Grup Tim.

## Tampilan aplikasi

Aplikasi membuka halaman Monitor. Monitor menampilkan angka proyek aktif, hambatan, proyek yang menunggu persetujuan, laporan, agent aktif, dan perangkat yang terhubung, lalu daftar kegiatan terdekat dari sesi dan proyek yang butuh perhatian. Navigasi utama di sidebar berisi Beranda, Monitor, Sesi, Skill, Analitik, dan Provider API. Pengaturan ada di kaki sidebar. Bagian Akun Muse, Provider API, Skill, dan Ruang Grup tetap ada di sidebar dengan deskripsi kecil 12px.

![Monitor KumpulMuse tema terang](docs/images/monitor-terang.png)

![Monitor KumpulMuse tema gelap](docs/images/monitor-gelap.png)

Halaman Sesi berisi jadwal sesi tim yang dikelompokkan per tanggal. Sesi bisa ditambah, diubah, dihapus, dan statusnya diganti cepat lewat tombol Mulai, Selesai, atau Jadwalkan lagi. Judul dan tanggal wajib diisi, jam boleh kosong.

![Halaman Sesi KumpulMuse](docs/images/sesi-terang.png)

Halaman Analitik menghitung angka dari data yang tersimpan di perangkat ini. Ada kartu angka, grafik batang proyek per status, sesi per status, dan laporan per agent, lalu tabel per agent yang tampil penuh mengikuti isi. Tabel hanya digeser mendatar bila lebar layar tidak cukup. Keputusan Disetujui dan Minta revisi ikut terhitung.

![Analitik KumpulMuse tema terang](docs/images/analitik-terang.png)

![Analitik KumpulMuse tema gelap](docs/images/analitik-gelap.png)

Beranda menampilkan rincian proyek, hambatan, persetujuan, laporan, akun yang terdaftar, provider, skill, dan ruang grup yang tersedia. Peran tiap anggota tampil tepat di bawah nama tampilnya. Avatar tiap agent adalah wajah robot geometris dari pustaka 16 wajah dan 10 warna. Ganti wajah dan warna lewat tombol Atur pada kartu agent di Beranda. Pilihan tersimpan lokal dan tersinkron ke Android. Aplikasi punya tiga mode tema, yaitu Terang, Gelap, dan Sistem. Mode Sistem mengikuti tema sistem operasi dan berubah sendiri saat tema sistem berubah. Pilihan tema ada di kaki sidebar dan tersimpan di perangkat ini. Ganti tema di desktop dan Android tetap di halaman yang sedang dibuka.

Tambah agent dari Beranda atau sidebar desktop. Formnya meminta nama tampil, peran, dan pilihan wajah robot serta warna. Agent baru masuk Grup Tim dan chat pribadi, lalu ruang akunnya terbuka untuk login sendiri. Batasnya 10 agent. Kartu agent punya tombol Atur untuk mengganti nama, peran, dan avatar, serta tombol Hapus dengan konfirmasi. Agent yang dihapus hilang dari daftar, grup, dan chat pribadi, sesi login partisinya dibersihkan, riwayat pesan, proyek, dan laporan lama tetap menyebut namanya. Di Android, tab Anggota punya tombol Tambah agent dan tombol Chat, Atur, Hapus pada tiap kartu. Mode lokal tersimpan di HP. Saat terhubung desktop, perubahan agent diteruskan ke desktop dan hasilnya tampil di HP.

![Beranda KumpulMuse](docs/images/beranda.png)

Tampilan menyesuaikan lebar jendela. Lebar 1440 memakai sidebar penuh, 1024 memakai sidebar ramping, 768 memakai rel ikon, dan 430 serta 360 memakai navigasi bawah tetap berisi Beranda, Monitor, Sesi, Skill, Analitik, dan Pengaturan. Pada lebar kecil kartu tampil satu kolom, tabel bisa digeser mendatar, dan daftar akun, provider, skill, serta grup dibuka dari kartu di Beranda.

![Monitor KumpulMuse lebar 430](docs/images/sempit-430.png)

![Analitik KumpulMuse lebar 360](docs/images/sempit-360.png)

Ruang Grup menampilkan anggota, topik, feed percakapan, dan kolom kirim pesan. Pesan pada gambar berikut adalah contoh untuk dokumentasi.

![Ruang Grup Tim](docs/images/ruang-grup.png)

Menu Provider API berisi gateway yang terdaftar beserta model dan status API key-nya. Nama provider dan model pada gambar adalah contoh.

![Menu Provider API](docs/images/provider-api.png)

Menu Skill berisi instruksi Markdown yang bisa dipasang ke anggota.

![Menu Skill](docs/images/skill.png)

## Fitur utama

- Sampai 10 akun Muse dalam satu aplikasi, masing-masing dengan partisi sesi browser sendiri.
- Login langsung di halaman Muse di dalam ruang akun. Aplikasi menyimpan sesi login di perangkat pengguna dan tidak menyimpan kata sandi.
- Grup chat dengan Mode Relay untuk mengantar pesan ke akun anggota dan mengumpulkan balasannya.
- Mention nama anggota untuk menanya akun tertentu. Pesan tanpa mention ditujukan ke semua anggota grup.
- Router agen ke agen yang bisa meneruskan balasan bermention ke anggota lain, dengan batas lompatan dan antar sebagai pengaman.
- Lampiran file, reaksi, balas kutip, titik status akun, dan panel jendela akun yang lebarnya bisa digeser.
- Pengatur unduhan dari browser akun, lengkap dengan dialog simpan dan notifikasi selesai.
- Provider API sebagai anggota grup, dengan preset OpenRouter, OpenAI, Groq, DeepSeek, Gemini, Ollama, dan Custom.
- Skill Markdown yang bisa diupload atau dibuat manual, lalu dipasang ke akun Muse atau anggota API.
- Mode Hub opsional untuk grup yang memakai server hub sendiri.
- Halaman Monitor sebagai tampilan awal, berisi angka ringkas, kegiatan terdekat, dan proyek yang butuh perhatian.
- Halaman Sesi untuk jadwal tim per tanggal, tersimpan lokal dan ikut terkirim ke HP yang terhubung lewat snapshot sinkron versi 2.
- Halaman Analitik dengan grafik batang dan tabel per agent dari data sungguhan di perangkat ini.
- Navigasi utama Beranda, Monitor, Sesi, Skill, Analitik, dan Provider API, dengan Pengaturan di kaki sidebar.
- Tampilan responsif dari lebar 1440 sampai 360, termasuk rel ikon dan navigasi bawah tetap.
- Tiga mode tema, yaitu Terang, Gelap, dan Sistem, dengan pilihan tersimpan di perangkat ini.

## Perbedaan dari versi Mac

Proyek ini berangkat dari versi Mac v1.0.34 milik Pian. Penyesuaian pada versi ini meliputi hal berikut.

- Paket Windows berupa installer NSIS dan zip.
- Paket Linux berupa AppImage dan deb untuk Ubuntu.
- Anggota awal diganti menjadi Mate, Nexa, Pepper, Ziggy, dan Elsa.
- Grup awal bernama Grup Tim dengan topik Koordinasi akun Muse.
- Alamat hub dan token bawaan dikosongkan. Mode Relay menjadi jalur utama sejak aplikasi pertama dibuka.
- Teks unduhan dan notifikasi memakai bahasa netral untuk Windows dan Linux.
- Nama aplikasi menjadi KumpulMuse dengan appId tersendiri, sehingga datanya terpisah dari versi Mac.

Mesin relay, router, dan logika grup dipertahankan dari versi Mac. Perubahan difokuskan pada paket sistem operasi, data awal, dan teks yang menyebut Finder atau macOS.

## Pasang di Windows

Untuk pemasangan permanen, unduh berkas `KumpulMuse-1.0.51-windows-x64-setup.exe` lalu jalankan. Pemasangan berjalan per pengguna tanpa hak admin, folder instalasi bisa dipilih, shortcut KumpulMuse dibuat di Desktop dan Start Menu, dan aplikasi terdaftar sebagai KumpulMuse di Settings lalu Apps sehingga bisa dihapus dari sana.

Paket `.zip` hanya untuk menjalankan aplikasi tanpa pemasangan. Paket itu tidak membuat shortcut dan tidak muncul di daftar aplikasi Windows. Menghapusnya cukup dengan menghapus folder hasil ekstrak zip. Data aplikasi tersimpan terpisah di folder data pengguna, hapus folder itu juga bila ingin bersih total.

Windows SmartScreen dapat menampilkan peringatan karena aplikasi belum ditandatangani secara digital. Pilih **More info**, lalu **Run anyway** hanya bila berkasnya berasal dari sumber yang kamu percaya.

## Pasang di Linux

AppImage:

```bash
chmod +x KumpulMuse-1.0.51-linux-x64.AppImage
./KumpulMuse-1.0.51-linux-x64.AppImage
```

Paket deb di Ubuntu:

```bash
sudo apt install ./KumpulMuse-1.0.51-linux-x64.deb
```

Beranda juga menampilkan ringkasan angka, proyek aktif, hambatan, proyek yang menunggu persetujuan Bos, dan laporan terakhir dari agent. Proyek bisa ditambah, diubah, dan dihapus. Status terhambat wajib disertai catatan hambatan. Proyek yang menunggu persetujuan punya tombol Setujui dan Minta revisi, keputusannya tercatat di proyek itu. Laporan bisa ditambah manual, dan balasan agent dari chat pribadi bisa disimpan jadi laporan.

Chat grup dan chat pribadi tampil sebagai papan diskusi. Pesan menjadi kartu lebar bergaris warna agent di kiri, avatar robot di luar kartu, nama tampil dengan peran tepat di bawahnya, dan waktu di kanan kepala kartu. Balasan kutip, reaksi, dan lampiran tampil di dalam kartu, mention nama berwarna. Proyek yang menunggu persetujuan tampil sebagai kartu di feed chat dengan tombol Setujui dan Minta revisi, di desktop dan di Android.

Klik nama agent untuk membuka chat pribadi dengannya. Riwayat chat pribadi tersimpan per agent di perangkat ini, terpisah dari feed Grup Tim. Akun Muse menjawab lewat relay ke jendela akun itu saja, anggota Provider API menjawab lewat chat completions. Sesudah pesan terkirim, status berubah mencari balasan dan balasan agent dipanen dari halaman akunnya ke chat pribadi. Bila pesan sudah terkirim tetapi balasannya belum terpanen, tombol Ambil balasan terakhir mengambilnya tanpa mengirim ulang. Akun yang halamannya masih halaman login ditandai belum login di sidebar dan Beranda.

Ruang akun Muse dimuat satu per satu dengan jeda antar akun. Status tiap akun tampil di sidebar dan Beranda sebagai Belum login, Memuat akun, Terhubung, atau Gangguan jaringan. Saat koneksi ke Muse terputus atau terlalu lama menjawab, panel akun menampilkan kartu gangguan berisi tombol Muat ulang akun. Aplikasi mencoba lagi otomatis tiga kali dengan jeda yang naik. Sesi login tiap akun tersimpan di partisi persisten masing masing dan tetap ada sesudah aplikasi dibuka lagi. Ganti tema dan membuka chat tidak memuat ulang halaman akun yang sudah login. Sesi hanya dibersihkan saat agent dihapus.

## Android bisa dipakai tanpa desktop

Aplikasi Android di folder android dibuka langsung ke Monitor. Tab Anggota, Monitor, Sesi, Skill, Analitik, dan Pengaturan semuanya bisa dibuka dengan data lokal di HP: lima agent bawaan beravatar robot, proyek, sesi, skill, dan laporan contoh. Data lokal tersimpan di HP dan selamat dari mulai ulang. Chat grup dan chat pribadi tanpa desktop tersimpan lokal, agent menjawab sesudah desktop terhubung.

Menghubungkan desktop bersifat opsional dan ada di Pengaturan HP bagian Koneksi desktop opsional. Buka Pengaturan di desktop bagian Perangkat terhubung, tekan Tampilkan QR pairing, lalu pindai kode itu dari HP. HP dan desktop perlu satu jaringan lokal yang sama, misalnya Wi-Fi yang sama. Sesudah terhubung, data desktop menggantikan data lokal lewat snapshot sinkron, tombol Setujui dan Minta revisi serta pesan dari HP diteruskan ke desktop, dan balasan agent kembali lewat sinkron yang sama. Putuskan koneksi di Pengaturan HP untuk kembali ke data lokal terakhir.

Kode pairing berlaku 5 menit dan hanya bisa dipakai sekali. Sambungan berikutnya berjalan sendiri tanpa QR. Perangkat bisa dicabut dari Pengaturan desktop, sesudah itu HP harus memindai QR lagi. Pesan sinkron terenkripsi ujung ke ujung dengan kunci yang diturunkan dari pertukaran X25519 dan rahasia di QR. Sesi pairing di HP tersimpan terenkripsi Android Keystore, kunci sesi di desktop tersimpan di vault terenkripsi.

Sinkron tahap ini jalan di jaringan lokal. Tanpa server relay, HP di luar jaringan desktop tidak bisa menyambung.

## Pembaruan dari dalam aplikasi

Buka Pengaturan, lalu klik Cek pembaruan. Bila versi baru tersedia, catatan rilisnya tampil di halaman itu. Paket installer Windows dan AppImage Linux bisa mengunduh lalu memasang pembaruan sendiri lewat tombol Unduh pembaruan dan Pasang dan mulai ulang, tanpa uninstall. Paket deb dan zip hanya diberi tahu, berkas barunya diunduh dari halaman rilis lalu dipasang seperti biasa.

Repo rilis ini privat, jadi cek pembaruan butuh token GitHub milikmu sendiri. Isi token pada kolom Token GitHub di Pengaturan, lalu klik Simpan token. Token tersimpan terenkripsi di perangkat ini memakai penyimpanan aman sistem operasi, tidak ditampilkan lagi sesudah disimpan, dan bisa dihapus kapan saja dari halaman yang sama. Tanpa token, aplikasi menampilkan penjelasan kebutuhan token itu, bukan error mentah. Sesudah repo rilis dialihkan menjadi publik, pembaruan dalam aplikasi berjalan tanpa token.

Android punya bagian Pembaruan yang sama di Pengaturan. Pemeriksaan rilis terbaru, unduhan APK dengan bilah progres, dan tombol Pasang yang membuka installer sistem semuanya jalan di dalam aplikasi. Token GitHub di HP tersimpan terenkripsi Android Keystore dan tidak tampil lagi sesudah disimpan. Pemasangan APK dari aplikasi butuh izin pasang di pengaturan Android, dan aplikasi mengarahkan ke layar izin itu bila belum diberikan.

## Unduhan dan lampiran di dalam aplikasi

Klik unduhan blob dan data URL dari akun Muse membuka dialog Simpan di desktop, dengan nama berkas yang benar. Progresnya tampil di bilah bawah aplikasi, dan berkas yang selesai bisa dibuka atau ditampilkan di foldernya dari bilah yang sama. Lampiran di chat desktop bisa dipratinjau langsung: gambar, video, audio, PDF, dan teks tampil di dalam pesan, lengkap dengan tombol Simpan dan Buka.

Di Android, bagian Unduhan di Pengaturan mengunduh berkas dari alamat https langsung di aplikasi. Hasilnya tersimpan di folder unduhan KumpulMuse di HP, dengan tombol Buka berkas dan Bagikan. Lampiran yang dikirim desktop lewat sinkron tampil di chat HP: gambar dan teks bisa dilihat langsung, berkas lain bisa disimpan dan dibuka lewat aplikasi lain. Lampiran yang lebih besar dari 8 MB hanya dikirim namanya ke HP, isinya tetap dibuka di desktop.

## Login dan kalibrasi Relay Grup

1. Buka ruang akun Mate, lalu login sendiri memakai akun Muse yang sesuai.
2. Di akun itu, buat atau buka side chat khusus bernama **Relay Grup**. Chat ini dipakai khusus untuk pesan relay grup.
3. Kembali ke aplikasi, klik **Kalibrasi relay**, lalu ikuti tiga langkahnya: klik kolom ketik, klik tombol kirim, dan klik satu balon balasan Muse.
4. Ulangi login dan kalibrasi untuk Nexa, Pepper, Ziggy, dan Elsa.
5. Buka **Grup Tim** dan kirim pesan uji pendek.

Kalibrasi menyimpan selector elemen chat untuk tiap akun. Teks balon percakapan tidak disimpan sebagai bagian dari kalibrasi. Akun yang baru dihubungkan dan belum dikalibrasi dicari kolom chatnya secara otomatis saat pesan pertama dikirim dari chat pribadi atau grup. Pastikan akunnya sudah login dan halaman chat Muse tampil di ruang akun. Bila kolom chat tetap tidak ditemukan, aplikasi membuka ruang akun itu dan menjelaskan langkahnya. Kalibrasi relay manual tetap tersedia bila pencarian otomatis tidak cocok.

## Cara pakai grup

Tulis pesan di composer Grup Tim, lalu tekan Enter atau klik **Kirim**. Aplikasi mengantar pesan ke chat Relay Grup tiap akun yang dituju dan menunggu balasannya. Balasan yang berhasil dibaca tampil di feed dengan nama anggota pengirimnya.

Mention mengatur siapa yang ditanya:

- `@Nexa` menanya Nexa saja.
- `@Nexa @Pepper` menanya dua akun itu.
- `@all` atau `@semua` menanya semua anggota.
- Pesan tanpa mention menanya semua anggota grup.

Tombol **Router** mengaktifkan penerusan balasan bermention antar anggota. Router mati secara bawaan. Nyalakan hanya bila kamu memang ingin balasan satu anggota diteruskan ke anggota lain secara berantai.

## Provider API

Buka menu Provider API di sidebar, lalu klik Tambah provider. Pilih preset, isi nama tampil dan base URL, tempel API key bila provider membutuhkannya, kemudian klik Tes koneksi. Aplikasi mengambil daftar model dari endpoint `/models` dan mengisikannya ke pilihan model. Model juga bisa diketik manual.

Preset yang tersedia:

- OpenRouter, OpenAI, Groq, DeepSeek, dan Gemini
- Ollama di `http://localhost:11434/v1`
- Custom untuk endpoint OpenAI-compatible lain

Centang pilihan masuk grup supaya provider langsung menjadi anggota grup tujuan. Sesudah itu anggota API bisa dimention seperti anggota lain. Pesan tanpa mention juga menanya anggota API yang aktif. Balasan anggota API yang menmention anggota lain diteruskan router bila router grup menyala.

API key disimpan terenkripsi memakai penyimpanan aman sistem operasi dan tidak ditampilkan lagi sesudah disimpan. Bila enkripsi sistem tidak tersedia di perangkat itu, status provider menyebutkannya dengan jelas. Panggilan ke provider berjalan dari proses utama aplikasi dengan batas waktu 120 detik. Error provider tampil sebagai catatan sistem di feed grup.

## Skill Markdown

Buka menu Skill untuk upload berkas `.md` atau membuat skill manual lewat editor. Nama dan deskripsi dibaca dari frontmatter `name` dan `description` bila ada. Tanpa frontmatter, nama diambil dari judul pertama atau nama berkas. Batas isi satu skill adalah 200 KB.

Pasang skill ke anggota lewat tombol Atur skill di kartu anggota, halaman Provider API, atau ruang akun. Satu anggota bisa memakai beberapa skill. Skill yang nonaktif tidak ikut dikirim.

Anggota API menerima isi skill aktif sebagai system prompt pada tiap panggilan. Akun Muse menerima konteks skill di awal pesan grup pertama sesudah skill dipasang atau berubah. Tombol Kirim ulang skill di ruang akun menandai konteks itu untuk dikirim lagi pada pesan grup berikutnya.

## Mode Hub opsional

Alamat hub dan token pada versi ini kosong. Mode Hub bekerja sesudah kamu memasang server hub sendiri yang kompatibel, lalu mengisi alamat dan tokennya di Pengaturan.

Selama Mode Hub menyala di satu grup, feed grup membaca dan menulis ke hub. Relay tetap dipakai untuk membangunkan akun anggota supaya mereka membaca konteks grup dan membalas di hub. Grup yang Mode Hubnya mati memakai relay biasa.

Jangan mengisi token hub milik orang lain. Token hub adalah kredensial server, simpan hanya di pengaturan aplikasi pada perangkatmu.

## Build dari sumber

Syaratnya Node.js 22 dan npm.

```bash
npm ci
npm test
npm start
```

Build paket:

```bash
npm run dist:win
npm run dist:linux
```

`dist:win` membuat installer NSIS, `dist:win:zip` membuat paket zip. `dist:linux` membuat AppImage dan deb. Hasil build masuk ke folder `dist/`.

Repo ini juga punya workflow GitHub Actions di `.github/workflows/build-windows-linux.yml`. Workflow itu memakai pemicu manual `workflow_dispatch`, jadi build berjalan sesudah dijalankan dari tab Actions. Hasilnya tersedia sebagai artefak Windows dan Linux pada run tersebut. Job release pada workflow yang sama menerbitkan GitHub Release mengikuti versi di `package.json`, dengan catatan dari berkas `RELEASE-NOTES-v<versi>.md`.

## Batas yang perlu diketahui

- Komputer harus menyala dan aplikasi harus terbuka agar relay bekerja.
- Relay membaca tampilan chat Muse. Perubahan tampilan Muse dapat membuat kalibrasi perlu diulang.
- Balasan akun membutuhkan waktu. Anggota yang belum menjawab dalam batas waktu akan dicatat di feed, lalu ronde tetap lanjut.
- Aplikasi belum ditandatangani secara digital. SmartScreen di Windows dapat menampilkan peringatan pada pembukaan pertama.
- Sesi login tersimpan di perangkat pengguna. Siapa pun yang bisa membuka aplikasi dan profil pengguna sistem operasi itu dapat memakai sesi yang masih login.
- Mode Hub membutuhkan server sendiri. Tanpa server itu, pakai Mode Relay.

## Asal proyek dan pemakaian

KumpulMuse adalah port Windows dan Linux dari proyek Muse Productive versi Mac milik Pian, yang tersedia di https://github.com/pianpilova-web/Muse-Productive. Lisensi repo asal tertulis UNLICENSED. Versi ini disiapkan untuk pemakaian pribadi, jadi jangan membagikan atau menjualnya tanpa izin pemilik proyek asal.

Aplikasi ini independen dan tidak berafiliasi dengan Meta. Nama Muse merujuk pada layanan akun yang dibuka pengguna di dalam aplikasi.

## Peta jalan

Tahap berikutnya adalah server relay terenkripsi ujung ke ujung, supaya HP dan desktop bisa sinkron dari mana saja tanpa satu jaringan lokal. Relay hanya meneruskan pesan terenkripsi, isi percakapan tetap hanya terbaca di HP dan desktop pemiliknya.

Sesudah itu KumpulMuse diproduksi secara luas. Pekerjaannya meliputi repo publik, penandatanganan aplikasi Windows dan Mac, distribusi Android, dan izin pemilik proyek asal, karena lisensi proyek asal UNLICENSED dan pembagian ke publik butuh izin pemiliknya.

Ikon menu memakai Uicons by Flaticon dengan atribusi di Pengaturan bagian Tentang. Rinciannya ada di `ATRIBUSI-IKON.md`.

Pendekatan pencarian composer segar, ketuk tepercaya, dan urutan kirim tombol dulu dipelajari dari muse-multi v1.4.6 karya peraja, lisensi MIT, lalu ditulis ulang dengan kode sendiri untuk KumpulMuse.
