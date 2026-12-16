# KumpulMuse 1.0.51

Versi Windows dan Linux untuk pemakaian pribadi. Aplikasi ini menggabungkan beberapa akun Muse dan model API dalam satu grup chat. Mode Relay adalah jalur utama untuk akun Muse dan tidak membutuhkan server hub.

## Pasang di Windows

Untuk pemasangan permanen, unduh `KumpulMuse-1.0.51-windows-x64-setup.exe` lalu jalankan. Pemasangan berjalan per pengguna tanpa hak admin, folder instalasi bisa dipilih, shortcut KumpulMuse dibuat di Desktop dan Start Menu, dan aplikasi terdaftar sebagai KumpulMuse di Settings lalu Apps sehingga bisa dihapus dari sana.

Paket `.zip` hanya untuk menjalankan aplikasi tanpa pemasangan. Paket itu tidak membuat shortcut dan tidak muncul di daftar aplikasi Windows. Menghapusnya cukup dengan menghapus folder hasil ekstrak zip. Data aplikasi tersimpan terpisah di folder data pengguna, hapus folder itu juga bila ingin bersih total.

Windows SmartScreen dapat menampilkan peringatan karena aplikasi belum ditandatangani secara digital. Pilih **More info**, lalu **Run anyway** hanya bila berkasnya berasal dari release repo ini dan namanya sesuai.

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

Di Android, buka Pengaturan bagian Pembaruan, lalu tekan Cek pembaruan. Bila versi baru tersedia, tombol Unduh APK pembaruan mengunduh APK di dalam aplikasi dengan bilah progres. Sesudah selesai, tombol Pasang membuka installer sistem. Token GitHub di HP diisi di bagian yang sama, tersimpan terenkripsi, dan tidak tampil lagi sesudah disimpan. Pemasangan pertama dari aplikasi biasanya butuh izin pasang di pengaturan Android. Aplikasi membuka layar izin itu, aktifkan izinkan untuk KumpulMuse, lalu kembali dan tekan Pasang lagi.

## Unduhan dan lampiran

Klik berkas unduhan dari akun Muse di desktop membuka dialog Simpan. Progresnya tampil di bilah bawah aplikasi, dan berkas selesai bisa dibuka dari bilah itu. Lampiran di chat bisa dilihat langsung untuk gambar, video, audio, PDF, dan teks, dengan tombol Simpan dan Buka di bawahnya.

Di Android, Pengaturan bagian Unduhan menerima alamat https berkas. Tekan Unduh berkas, tunggu progresnya selesai, lalu pakai tombol Buka berkas atau Bagikan. Lampiran dari desktop tampil di chat HP, gambar dan teks bisa dilihat langsung, berkas lain disimpan di HP lalu dibuka lewat aplikasi lain.

## Login dan kalibrasi

1. Anggota awal adalah Mate, Nexa, Pepper, Ziggy, dan Elsa.
2. Buka ruang tiap akun, lalu login sendiri memakai akun Muse yang sesuai. Aplikasi tidak meminta kata sandi di luar halaman login Muse.
3. Di tiap akun, buat atau buka side chat khusus bernama **Relay Grup**.
4. Klik **Kalibrasi relay**, lalu ikuti tiga langkah klik kolom ketik, tombol kirim, dan satu balon balasan Muse.
5. Ulangi untuk semua akun yang akan dipakai.
6. Buka **Grup Tim**, kirim pesan uji pendek. Tanpa mention berarti semua anggota ditanya. Mention nama berarti hanya anggota itu yang ditanya.

Akun tambahan sampai total 10 bisa ditambah lokal tanpa hub. Login tetap dilakukan per akun. Akun yang belum dikalibrasi dicari kolom chatnya secara otomatis saat pesan pertama dikirim, selama halaman chat Muse sudah tampil di ruang akunnya. Bila tidak ditemukan, aplikasi membuka ruang akun itu dan menjelaskan langkahnya.

## Monitor, Sesi, dan Analitik

Aplikasi membuka halaman Monitor. Di sana ada angka proyek aktif, hambatan, proyek yang menunggu persetujuan, laporan, agent aktif, dan perangkat yang terhubung. Daftar kegiatan terdekat mengambil sesi yang belum selesai. Daftar butuh perhatian mengambil proyek terhambat dan proyek yang menunggu persetujuan. Tombol Ke Sesi dan Ke Beranda membuka halaman rinciannya.

Navigasi utama berisi Beranda, Monitor, Sesi, Skill, Analitik, dan Provider API. Pengaturan ada di kaki sidebar. Beranda memegang rincian proyek, laporan, akun, provider, skill, dan grup.

Halaman Sesi dipakai untuk jadwal tim. Klik Tambah sesi, isi judul dan tanggal, jam boleh kosong, pilih penanggung jawab dan status, lalu simpan. Sesi tampil berkelompok per tanggal dan urut jam. Status diganti cepat lewat tombol Mulai, Selesai, atau Jadwalkan lagi. Sesi tersimpan di perangkat ini dan ikut terkirim ke HP yang terhubung.

Halaman Analitik menampilkan kartu angka, grafik batang proyek per status, sesi per status, dan laporan per agent, lalu tabel per agent. Semua angka dihitung dari data yang tersimpan di perangkat ini. Bila data belum ada, halaman itu menuliskan keadaan kosongnya.

Jendela sempit menyesuaikan sendiri. Lebar 768 memakai rel ikon di kiri. Lebar 430 dan 360 memakai navigasi bawah tetap berisi Beranda, Monitor, Sesi, Skill, Analitik, dan Pengaturan. Pada lebar kecil itu, daftar akun, provider, skill, dan grup dibuka dari kartu di Beranda.

## Provider API dan Skill

1. Buka menu Provider API, klik Tambah provider, lalu pilih preset seperti OpenRouter atau Ollama, atau Custom untuk endpoint OpenAI-compatible lain.
2. Isi API key bila provider membutuhkannya, klik Tes koneksi, lalu pilih model dari daftar yang muncul.
3. Simpan dengan pilihan masuk grup tercentang. Anggota API sekarang bisa dimention di grup.
4. Buka menu Skill untuk upload berkas `.md` atau membuat skill manual.
5. Pasang skill lewat tombol Atur skill pada anggota yang dituju.

API key tersimpan terenkripsi di perangkat ini dan tidak ditampilkan lagi. Skill anggota API bekerja sebagai system prompt. Skill akun Muse dikirim sebagai konteks pada pesan grup pertama sesudah dipasang atau berubah.

## Tema tampilan

Pilihan tema ada di kaki sidebar. Ada tiga mode, yaitu Terang, Gelap, dan Sistem. Mode Sistem mengikuti tema sistem operasi dan berubah sendiri saat tema sistem berubah. Pilihanmu tersimpan dan tetap dipakai saat aplikasi dibuka lagi. Bawaan awalnya Sistem. Ganti tema tetap di halaman yang sedang kamu buka, di desktop dan di Android. Di HP, tab, chat yang terbuka, draf pesan, dan posisi gulir ikut dipertahankan.

## Mode Hub

Alamat hub dan token bawaan kosong. Mode Hub hanya bekerja bila kamu memasang server hub sendiri yang kompatibel, lalu mengisi alamat dan tokennya di Pengaturan. Jangan mengisi token hub milik orang lain.

## Catatan

Komputer harus menyala dan aplikasi harus terbuka agar relay bekerja. Tampilan Muse yang berubah dapat membuat kalibrasi perlu diulang. Hasil build ini untuk pemakaian pribadi dan belum ditandatangani secara digital.

## Peta jalan

Tahap berikutnya adalah server relay terenkripsi ujung ke ujung, supaya HP dan desktop bisa sinkron dari mana saja tanpa satu jaringan lokal. Relay hanya meneruskan pesan terenkripsi, isi percakapan tetap hanya terbaca di HP dan desktop pemiliknya.

Sesudah itu KumpulMuse diproduksi secara luas. Pekerjaannya meliputi repo publik, penandatanganan aplikasi Windows dan Mac, distribusi Android, dan izin pemilik proyek asal, karena lisensi proyek asal UNLICENSED dan pembagian ke publik butuh izin pemiliknya.

Ikon menu memakai Uicons by Flaticon dengan atribusi di Pengaturan bagian Tentang. Rinciannya ada di `ATRIBUSI-IKON.md`.

## Tambah, ubah, hapus agent

Tambah agent dari Beranda atau sidebar desktop. Formnya meminta nama tampil, peran, dan pilihan wajah robot serta warna. Agent baru masuk Grup Tim dan chat pribadi, lalu ruang akunnya terbuka untuk login sendiri. Batasnya 10 agent. Kartu agent punya tombol Atur untuk mengganti nama, peran, dan avatar, serta tombol Hapus dengan konfirmasi. Agent yang dihapus hilang dari daftar, grup, dan chat pribadi, sesi login partisinya dibersihkan, riwayat pesan, proyek, dan laporan lama tetap menyebut namanya. Di Android, tab Anggota punya tombol Tambah agent dan tombol Chat, Atur, Hapus pada tiap kartu. Mode lokal tersimpan di HP. Saat terhubung desktop, perubahan agent diteruskan ke desktop dan hasilnya tampil di HP.

## Avatar robot

Avatar agent memakai wajah robot geometris. Ada 16 wajah dan 10 warna kepala. Untuk menggantinya, buka kartu agent di Beranda, klik Atur, lalu pilih wajah dan warna pada pemilih avatar. Pilihan tersimpan di perangkat ini dan tersinkron ke HP Android. Agent baru dan anggota Provider API mendapat wajah bawaan dan bisa diganti dengan cara yang sama.

Pendekatan pencarian composer segar, ketuk tepercaya, dan urutan kirim tombol dulu dipelajari dari muse-multi v1.4.6 karya peraja, lisensi MIT, lalu ditulis ulang dengan kode sendiri untuk KumpulMuse.
