# KumpulMuse 1.0.73

Versi Windows dan Linux untuk pemakaian pribadi. Aplikasi ini menggabungkan beberapa akun Muse dan model API dalam satu grup chat. Mode Relay adalah jalur utama untuk akun Muse dan tidak membutuhkan server hub.

## Pasang di Windows

Untuk pemasangan permanen, unduh `KumpulMuse-1.0.73-windows-x64-setup.exe` lalu jalankan. Pemasangan berjalan per pengguna tanpa hak admin, folder instalasi bisa dipilih, shortcut KumpulMuse dibuat di Desktop dan Start Menu, dan aplikasi terdaftar sebagai KumpulMuse di Settings lalu Apps sehingga bisa dihapus dari sana.

Paket `.zip` hanya untuk menjalankan aplikasi tanpa pemasangan. Paket itu tidak membuat shortcut dan tidak muncul di daftar aplikasi Windows. Menghapusnya cukup dengan menghapus folder hasil ekstrak zip. Data aplikasi tersimpan terpisah di folder data pengguna, hapus folder itu juga bila ingin bersih total.

Windows SmartScreen dapat menampilkan peringatan karena aplikasi belum ditandatangani secara digital. Pilih **More info**, lalu **Run anyway** hanya bila berkasnya berasal dari release repo ini dan namanya sesuai.

## Pasang di Linux

AppImage:

```bash
chmod +x KumpulMuse-1.0.73-linux-x64.AppImage
./KumpulMuse-1.0.73-linux-x64.AppImage
```

Paket deb di Ubuntu:

```bash
sudo apt install ./KumpulMuse-1.0.73-linux-x64.deb
```

Beranda juga menampilkan ringkasan angka, proyek aktif, hambatan, proyek yang menunggu persetujuan Bos, dan laporan terakhir dari agent. Proyek bisa ditambah, diubah, dan dihapus. Status terhambat wajib disertai catatan hambatan. Proyek yang menunggu persetujuan punya tombol Setujui dan Minta revisi, keputusannya tercatat di proyek itu. Laporan bisa ditambah manual, dan balasan agent dari chat pribadi bisa disimpan jadi laporan.

Chat grup dan chat pribadi tampil sebagai papan diskusi. Pesan menjadi kartu lebar bergaris warna agent di kiri, avatar robot di luar kartu, nama tampil dengan peran tepat di bawahnya, dan waktu di kanan kepala kartu. Balasan kutip, reaksi, dan lampiran tampil di dalam kartu, mention nama berwarna. Proyek yang menunggu persetujuan tampil sebagai kartu di feed chat dengan tombol Setujui dan Minta revisi, di desktop dan di Android.

Klik nama agent untuk membuka chat pribadi dengannya. Riwayat chat pribadi tersimpan per agent di perangkat ini, terpisah dari feed Grup Tim. Akun Muse menjawab lewat relay ke jendela akun itu saja, anggota Provider API menjawab lewat chat completions. Sesudah pesan terkirim, status berubah mencari balasan dan balasan agent dipanen dari halaman akunnya ke chat pribadi. Bila pesan sudah terkirim tetapi balasannya belum terpanen, tombol Ambil balasan terakhir mengambilnya tanpa mengirim ulang. Akun yang halamannya masih halaman login ditandai belum login di sidebar dan Beranda.

Ruang akun Muse dimuat satu per satu dengan jeda antar akun. Status tiap akun tampil di sidebar dan Beranda sebagai Belum login, Memuat akun, Terhubung, atau Gangguan jaringan. Akun yang balasannya masuk terverifikasi langsung berstatus Terhubung dengan titik hijau, kartu Memuat akun di panelnya hilang, dan status itu tidak turun lagi oleh peristiwa muat halaman. Saat pesan masih berstatus Still sending di ruang akun, status grup menyebut Mengirim ke agent itu dan relay menunggu sampai terkirim sungguhan sebelum memanen, lalu status berubah Menunggu balasan. Batas kirim yang habis menampilkan tombol Coba lagi yang hanya mengambil balasan, pesan tidak dikirim ulang. Saat koneksi ke Muse terputus atau terlalu lama menjawab, panel akun menampilkan kartu gangguan berisi tombol Muat ulang akun. Aplikasi mencoba lagi otomatis tiga kali dengan jeda yang naik. Sesi login tiap akun tersimpan di partisi persisten masing masing dan tetap ada sesudah aplikasi dibuka lagi. Ganti tema dan membuka chat tidak memuat ulang halaman akun yang sudah login. Sesi hanya dibersihkan saat agent dihapus.

## Android bisa dipakai tanpa desktop

Aplikasi Android di folder android dibuka langsung ke Monitor. Tab Anggota, Monitor, Kanban, Sesi, Skill, Plugin, Analitik, dan Pengaturan semuanya bisa dibuka dengan data lokal di HP: lima agent bawaan beravatar robot, proyek, sesi, skill, dan laporan contoh. Data lokal tersimpan di HP dan selamat dari mulai ulang. Chat grup dan chat pribadi tanpa desktop tersimpan lokal, agent menjawab sesudah desktop terhubung.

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

## Monitor, Kanban, Sesi, dan Analitik

Aplikasi membuka halaman Monitor. Di sana ada angka proyek aktif, hambatan, proyek yang menunggu persetujuan, laporan, agent aktif, dan perangkat yang terhubung. Daftar kegiatan terdekat mengambil sesi yang belum selesai. Daftar butuh perhatian mengambil proyek terhambat dan proyek yang menunggu persetujuan. Tombol Ke Sesi dan Ke Beranda membuka halaman rinciannya.

Navigasi utama berisi Beranda, Monitor, Kanban, Sesi, Skill, Plugin, Analitik, dan Provider API. Pengaturan ada di kaki sidebar. Beranda memegang rincian proyek, laporan, akun, provider, skill, plugin, dan grup.

Halaman Kanban memantau tugas tiap agent terstruktur per rencana dan proyek dalam lima kolom: Belum mulai, Sedang dikerjakan, Menunggu persetujuan, Terhambat, dan Selesai. Kartu ringkas berisi judul, agent, persen, dan status, klik kartu untuk rincian log dan berkas. Saring papan per agent atau proyek, arsipkan tugas selesai, dan bersihkan kartu acak lama dengan tombolnya. Tombol Bersihkan kanban di kepala papan memberi pilihan bersihkan selesai saja, bersihkan semua kartu, dan arsipkan semua dengan konfirmasi jumlah kartu. Tugas berjalan yang dibersihkan dihentikan dan agent diberi tahu berhenti, riwayat laporan tetap tersimpan. Klik Tambah tugas untuk membuat kartu. Di desktop kartu diseret antar kolom. Di Android tombol Pindah kolom membuka pilihan kolom tujuan. Tugas terhambat wajib diisi catatan hambatannya.

Balasan agent yang meminta Bos memilih tampil dengan tombol pilihan garis putus putus di bawah pesan, di chat pribadi dan Grup Tim. Agent menulis blok Pilihan di akhir balasan, tiap pilihan satu baris diawali strip atau nomor, aplikasi mengubahnya jadi tombol dan menyembunyikan daftar mentahnya. Klik tombol mengirim teks pilihan sebagai pesan Bos ke chat yang sama, di grup diarahkan @Nama ke agent pemberi opsi. Opsi terpilih ditandai, tombol lain nonaktif. Di Android tombol pilihan tampil dari snapshot dan kliknya diteruskan ke desktop.

Aturan jawab grup ada di Pengaturan. Bawaan hemat kuota: @Nama hanya agent itu yang menjawab, dua @Nama keduanya menjawab, tanpa @ hanya koordinator Mate. Mate menyebut @Nama berarti agent itu dipanggil dan menjawab di grup dengan konteks panggilanmu, batas dua agent yang dipanggil dalam satu pesan. diskusi manual lewat tombol Diskusi atau menulis diskusi dengan peserta pilihanmu, konteks ringkas relevan saja, agent menjawab sesuai perannya.

Tugas langsung dikerjakan agent. Tulis Tugas: judul tugas @NamaAgent di Grup Tim atau Tugas untuk NamaAgent: judul tugas. Koordinator mengusulkan rencana lewat baris Rencana tugas: diikuti daftar tugas per agent, satu kartu rencana tampil untuk disetujui Bos sebagai paket, sesudah disetujui kartu anak terbentuk dan berjalan. Mention dan diskusi biasa tidak menjadi tugas. Satu agent mengerjakan satu tugas pada satu waktu, sisanya antre. Tombol Batalkan menghentikan tugas yang sedang berjalan atau antre. Kartu kanban juga punya tombol Jalankan. Form Tambah tugas menerima rincian, pemeriksa, lampiran awal, dan centang Jalankan sekarang.

Pengaturan punya kartu Folder kerja tim. Kolom kosong memakai folder data KumpulMuse bagian tugas. Tiap tugas mendapat subfolder sendiri dan lampiran awal masuk subfolder lampiran-awal. Plugin Berkas lokal terhubung otomatis ke folder kerja tim dan dicentang untuk agent bertugas. Agent menulis berkas hasil di folder tugasnya, akun Muse lewat blok tool dan anggota Provider API lewat function calling.

Kartu bergerak ke Sedang dikerjakan, persen dan log tool terbarui, berkas hasil dipanen masuk chat sebagai lampiran dan tampil pada tab Berkas. Laporan akhir memakai format Tugas, Hasil, Hambatan, dan Langkah berikutnya. Elsa memeriksa hasil bila ditugaskan. Setujui menutup tugas, Minta revisi mengirim perintah kerja ulang ke agent yang sama. Agent belum login, plugin belum terhubung, atau tool ditolak membuat kartu Terhambat dengan tombol perbaikannya.

Agent mengusulkan sesi lewat baris Usulan sesi pada laporannya, contohnya Usulan sesi: Review hasil besok jam 19.30. Tombol Usulkan sesi juga ada pada kartu tugas dan halaman Sesi. Usulan tampil di halaman Sesi sebagai Menunggu persetujuan. Klik Setujui untuk memasukkannya ke jadwal, atau Tolak untuk membatalkannya. Saat waktunya tiba, pengingat tampil di Monitor, notifikasi aplikasi muncul, dan agent penanggung jawab menerima pesan pengingat di chat pribadinya. Sesi manual tetap dibuat lewat tombol Tambah sesi.

Halaman Sesi dipakai untuk jadwal tim. Klik Tambah sesi, isi judul dan tanggal, jam boleh kosong, pilih penanggung jawab dan status, lalu simpan. Sesi tampil berkelompok per tanggal dan urut jam. Status diganti cepat lewat tombol Mulai, Selesai, atau Jadwalkan lagi. Sesi tersimpan di perangkat ini dan ikut terkirim ke HP yang terhubung.

Halaman Analitik menampilkan kartu angka, grafik batang proyek per status, sesi per status, dan laporan per agent, lalu tabel per agent. Semua angka dihitung dari data yang tersimpan di perangkat ini. Bila data belum ada, halaman itu menuliskan keadaan kosongnya.

Jendela sempit menyesuaikan sendiri. Lebar 768 memakai rel ikon di kiri. Lebar 430 dan 360 memakai navigasi bawah tetap berisi Beranda, Monitor, Kanban, Sesi, Skill, Plugin, Analitik, dan Pengaturan. Pada lebar kecil itu, daftar akun, provider, skill, plugin, dan grup dibuka dari kartu di Beranda.

## Relay online

Sinkron HP dan desktop bisa berjalan lewat relay online, jadi HP terhubung dari jaringan mana pun. Server relay ada di folder `server-relay`, siap dipasang di VPS kecil dengan domain dan HTTPS. Panduan pasangnya ada di `server-relay/README.md`.

Di desktop, buka Pengaturan bagian Relay online, isi alamat relay contoh `wss://relay.contoh.com/relay`, lalu tekan Hubungkan relay. Status menunjukkan terhubung atau terputus, dan sambungan hidup lagi saat aplikasi dibuka. QR pairing membawa alamat relay ke HP. HP menyambung lewat relay lebih dulu, lalu jatuh ke jaringan lokal bila relay mati atau desktop belum masuk ruang relay. Status koneksi di HP dan daftar perangkat di desktop menyebut jalur yang dipakai.

Pesan tetap terenkripsi ujung ke ujung dengan kunci sesi pairing. Server relay hanya meneruskan bingkai terenkripsi dan tidak bisa membaca isinya. HP yang sudah terpasang sebelum relay ada perlu pairing ulang sekali supaya alamat relay tersimpan di HP.

## Gambar dan video per agent

Pengiriman berjalan paralel per agent. Agent yang sedang menjawab tidak mengunci composer agent lain, antrean hanya berlaku untuk agent yang sama. Media hasil kerja agent yang muncul sesudah teks catatan tetap dipanen masuk chat, statusnya menyebut agent sedang membuat video atau gambar selama pekerjaan berjalan.

Agent yang sedang bekerja tampil sebagai gelembung indikator di chat pribadi dan Grup Tim, lengkap avatar, nama, tiga titik bergerak, dan teks keadaannya. Keadaan berubah mengikuti pekerjaan sungguhan: sedang memikir, sedang mengetik, sedang membuat gambar, sedang membuat video, sedang memeriksa berkas, atau sedang mencari balasan. Sidebar dan kartu Beranda menampilkan teks kecil yang sama dengan titik berdenyut. Banyak agent yang bekerja bersamaan tampil semua sesuai urutan mulai bekerja. Indikator hilang begitu balasan masuk. Batas waktu yang habis mengubahnya jadi pesan gagal yang jelas di chat yang sama. Android menampilkan indikator yang sama dari snapshot desktop, di kartu agent, chat pribadi, dan Grup Tim.

Balasan agent yang sama pada grup dan ronde yang sama hanya masuk satu kali. Panen balasan membawa sidik jari dari teks ternormalisasi, kunci node halaman, dan waktu halaman bila terbaca. Ronde diskusi hanya menerima tanggapan baru sesudah pesan ronde dikirim, balasan awal yang dikutip dalam rangkuman tidak dipanen ulang sebagai pesan baru. Riwayat lama yang sudah dobel dibersihkan saat aplikasi dibuka, satu salinan dipertahankan. Balasan yang sama pada ronde berbeda tetap boleh masuk.

Dropdown menampilkan satu ikon panah di kanan dengan latar polos mengikuti tema, berlaku semua dropdown mode terang dan gelap. Android tidak memakai dropdown Spinner, pilihan di sana memakai pil dan dialog, jadi pola panah berulang tidak ada di Android.

Mode gelap memakai latar hitam pekat dengan kartu abu sangat gelap, teks terang, aksen teal dan oranye tetap, dan batas kartu halus. Android mengikuti warna yang sama.

Chat pribadi dan Grup Tim bisa mengirim gambar ke agent. Di composer, tekan Lampirkan, pilih gambar, lihat pratinjau kecilnya, lalu tekan Kirim. Untuk akun Muse, gambar terunggah ke composer halaman muse.ai akun itu. Untuk anggota Provider API, gambar dikirim sebagai konten gambar OpenAI-compatible. Balasan agent yang berisi gambar tampil sebagai pratinjau di kartu pesan, bisa disimpan dan dibuka, dan tersimpan di riwayat. Gambar yang sama ikut ke HP Android lewat sinkron dengan batas ukuran yang sudah ada.

Video berjalan lewat Google Drive. Video hasil kerja agent dan video yang kamu kirim tersimpan di folder KumpulMuse pada Drive akunmu, di subfolder nama agent pengirimnya, chat hanya menyimpan tautannya. Kartu pesan menyediakan tombol Buka, Simpan, dan Salin tautan. Di Android, tautan Drive bisa dibuka langsung dari chat.

Untuk menautkan akun Google, buka Pengaturan bagian Google Drive. Aplikasi membutuhkan client ID dan client secret milikmu dari Google Cloud. Buka Google Cloud Console, buat proyek, aktifkan Google Drive API, lalu buat kredensial OAuth client ID jenis Desktop app. Tempel client ID dan secret-nya di Pengaturan, tekan Simpan kredensial, lalu Tautkan akun Google. Login berjalan di browser sistem lewat alur resmi Google. Kredensial dan token tersimpan terenkripsi lokal. Aplikasi hanya meminta akses drive.file, jadi aplikasi hanya menyentuh berkas yang dibuatnya sendiri. Tautan video bisa dibuka siapa pun yang memegang tautan itu. Tombol Putuskan tautan menghapus token dari perangkat ini.

Dokumen bisa dikirim dua arah per agent dari chat pribadi dan Grup Tim. Composer menerima PDF, Markdown, TXT, Word, Excel, PowerPoint, CSV, JSON, dan ZIP. Chip sebelum kirim menyebut jenis, nama, dan ukuran berkas, dengan tombol hapus. Dokumen sampai 25 MB dicoba sebagai lampiran langsung ke composer akun Muse tujuan. Dokumen di atas batas lampiran lokal sekitar 6 MB tersimpan di Google Drive folder KumpulMuse, di subfolder agent tujuan pada chat pribadi atau folder Bos pada Grup Tim, lalu tautannya masuk chat. Di atas 25 MB agent menerima tautan Drive di teks pesan. Dokumen hasil kerja agent dipanen kembali masuk chat pribadi dan grup sebagai lampiran atau tautan Drive subfolder agent pengirim. PDF tampil sebagai pratinjau di kartu desktop, Markdown dan teks tampil cuplikan, ZIP tampil chip arsip, semuanya dengan tombol Simpan dan Buka. Anggota Provider API menerima isi Markdown, TXT, CSV, dan JSON sebagai konteks teks. PDF, ZIP, dan dokumen kantor memberi pesan batas yang jelas beserta tautan Drive bila berkasnya sudah di Drive. Android menampilkan chip dokumen, cuplikan teks, tombol Simpan di HP, Buka, dan Buka di Google Drive.

Kartu video dari agent tampil dengan posternya sebagai pratinjau. Pratinjau gambar dan poster video mengikuti rasio asli berkasnya. Video vertikal tampil tegak di tengah kartu, gambar mendatar tampil lebar, dan gambar persegi tetap persegi. Bila akun belum tertaut, kartu pesan mengajak menautkan Google Drive di Pengaturan dan menyediakan tombol Buka ruang akun. Videonya tetap bisa dibuka di ruang akun agent.

## Panel ruang akun

Panel ruang akun muse.ai tersembunyi secara bawaan dan area chat memakai lebar penuh. Tekan Buka ruang akun pada agent untuk membuka panel samping satu akun, lalu Tutup untuk menyembunyikannya lagi. Webview akun tetap hidup di latar untuk relay walau panel tertutup. Pilihan Tampilkan panel akun selalu ada di Pengaturan bagian Panel akun, bawaan mati.

## Kuota token per agent

Kartu agent di Beranda menampilkan blok Kuota Token berisi label paket, waktu Sync, bar Weekly dengan persen terpakai dan keterangan reset, serta bar Additional Permanen dengan persen terpakai dan sisa. Sidebar menampilkan ringkasan Weekly di bawah peran dan status.

Angka dibaca dari sesi muse.ai agent itu sendiri lewat Server Action langganan yang sama dengan panel Settings, General, Usage. Jalur itu gagal, aplikasi membuka halaman Settings General Usage di webview tersembunyi terpisah dengan sesi akun yang sama. Halaman chat relay tidak berpindah. Kuota tersimpan lokal per agent dan diperbarui saat aplikasi dibuka sesudah akun Terhubung, lewat tombol Perbarui kuota di kartu, dan sesudah balasan agent masuk.

Tombol Perbarui kuota menampilkan status membaca dengan batas 30 detik, lalu waktu sync saat berhasil atau sebab ringkas saat gagal. Batas habis, kartu menampilkan gagal dan tombol Perbarui kuota untuk mencoba lagi. Kegagalan mencatat cuplikan aman ke kuota.log di folder data. Alamat email, token panjang, dan query URL dibuang dari catatan itu. Tombol Buka halaman kuota membuka ruang akun agent langsung ke Settings General Usage. Anggota Provider API menampilkan keterangan pemakaian mengikuti provider. Kartu agent di Android menampilkan blok kuota dari snapshot desktop.

## Filter kategori agent

Beranda punya pil Semua dan tiap kategori dengan jumlah agent. Contoh awalnya Media, Digital Marketing, Visual dan Produksi, QC, dan Koordinator. Klik satu pil untuk melihat agent pada kategori itu saja. Pilihan yang sama ada di sidebar, jadi daftar Akun Muse dan Provider API ikut tersaring. Kepala Grup Tim punya pilihan Tampil untuk menyaring anggota yang terlihat di kepala grup. Filter ini hanya mengatur tampilan. Anggota grup dan tujuan kirim pesan tetap sama.

Tekan Atur kategori di Beranda untuk menambah kategori, mengganti namanya, dan menghapusnya. Satu agent bisa masuk beberapa kategori. Centang kategorinya pada form Tambah agent, Atur agent, atau Provider API. Kategori baru bisa ditulis pada kolom kategori baru di form itu, lalu tekan Tambah kategori dan simpan formnya. Menghapus kategori hanya melepas label dari agent. Agent, grup, dan riwayatnya tetap ada.

Di Android, tab Anggota punya pil filter dan tombol Atur kategori yang sama. Form Tambah agent dan Atur agent punya centang kategori serta kolom kategori baru. Grup Tim Android punya bagian Anggota tampil dengan pil filter yang sama. Mode lokal tersimpan di HP. Saat terhubung, perubahan kategori dan kategori agent diteruskan ke desktop, lalu hasilnya kembali lewat snapshot.

## Provider API dan Skill

1. Buka menu Provider API, klik Tambah provider, lalu pilih preset seperti OpenRouter atau Ollama, atau Custom untuk endpoint OpenAI-compatible lain.
2. Isi API key bila provider membutuhkannya, klik Tes koneksi, lalu pilih nama model dari daftar yang muncul. Aplikasi menyimpan id modelnya untuk dikirim ke provider. Provider lama yang modelnya masih nama tampil diperbaiki ke id yang cocok saat Tes koneksi, lalu klik Simpan.
3. Simpan dengan pilihan masuk grup tercentang. Anggota API sekarang bisa dimention di grup.
4. Buka menu Skill untuk upload berkas `.md` atau membuat skill manual.
5. Pasang skill lewat tombol Atur skill pada anggota yang dituju.

API key tersimpan terenkripsi di perangkat ini dan tidak ditampilkan lagi. Skill anggota API bekerja sebagai system prompt. Skill akun Muse dikirim sebagai konteks pada pesan grup pertama sesudah dipasang atau berubah.

Humanizer terpasang bawaan ke semua agent sejak 1.0.84, termasuk agent baru dan anggota Provider API. Lepas dari satu agent lewat Atur skill pada agent itu. Pilihan lepas itu dihormati sesudahnya.

Kolom form dan dropdown memakai jarak label yang lega, tinggi kolom yang konsisten, dan panah dropdown yang berjarak dari tepi kanan pada tema Gelap dan Terang.

## Plugin MCP

1. Buka menu Plugin. Cari aplikasi atau pilih pil kategori, tekan Hubungkan, selesaikan masuk di browser bila diminta, lalu buka Akses agent untuk mencentang agent yang boleh memakainya. Tambah plugin menempel URL MCP, perintah claude mcp add, atau blok JSON mcpServers dalam satu kotak.
2. Sambungan langsung dites dan daftar tool diambil. Server OAuth membuka halaman otorisasi resmi di browser sistem, sesudah kamu menyetujui plugin terhubung sendiri. Server tanpa pendaftaran klien otomatis, contohnya GitHub, menampilkan kolom token akses pribadi. Buat token di layanan itu, tempel pada kartu plugin, tekan Simpan token dan hubungkan. Token tersimpan terenkripsi dan dipakai sebagai header Authorization.
3. Form rinci ada lewat Edit details untuk perintah, argumen, alamat, folder, dan variabel lingkungan KEY=VALUE.
4. Centang plugin yang boleh dipakai agent pada form Tambah agent atau Atur agent.
5. Beri tugas ke agent seperti biasa. Tool membaca jalan langsung. Tool pengubah data menampilkan kartu persetujuan di chat dan kanban, klik Setujui untuk menjalankannya atau Tolak untuk membatalkannya.

Variabel lingkungan tersimpan terenkripsi di perangkat ini dan tidak ditampilkan lagi. Log pemakaian tool ada di bagian bawah menu Plugin.

## Tema tampilan

Pilihan tema ada di kaki sidebar. Ada tiga mode, yaitu Terang, Gelap, dan Sistem. Mode Sistem mengikuti tema sistem operasi dan berubah sendiri saat tema sistem berubah. Pilihanmu tersimpan dan tetap dipakai saat aplikasi dibuka lagi. Bawaan awalnya Sistem. Ganti tema tetap di halaman yang sedang kamu buka, di desktop dan di Android. Di HP, tab, chat yang terbuka, draf pesan, dan posisi gulir ikut dipertahankan.

## Mode Hub

Alamat hub dan token bawaan kosong. Mode Hub hanya bekerja bila kamu memasang server hub sendiri yang kompatibel, lalu mengisi alamat dan tokennya di Pengaturan. Jangan mengisi token hub milik orang lain.

## Catatan

Komputer harus menyala dan aplikasi harus terbuka agar relay bekerja. Tampilan Muse yang berubah dapat membuat kalibrasi perlu diulang. Hasil build ini untuk pemakaian pribadi dan belum ditandatangani secara digital.

## Peta jalan

Tahap berikutnya adalah server relay terenkripsi ujung ke ujung, supaya HP dan desktop bisa sinkron dari mana saja tanpa satu jaringan lokal. Relay hanya meneruskan pesan terenkripsi, isi percakapan tetap hanya terbaca di HP dan desktop pemiliknya.

Sesudah itu KumpulMuse diproduksi secara luas. Pekerjaannya meliputi repo publik, penandatanganan aplikasi Windows dan Mac, distribusi Android, dan izin pemilik proyek asal, karena lisensi proyek asal UNLICENSED dan pembagian ke publik butuh izin pemiliknya.

Atribusi ikon menu ada di `ATRIBUSI-IKON.md`.

## Tambah, ubah, hapus agent

Tambah agent dari Beranda atau sidebar desktop. Formnya meminta nama tampil, peran, kategori, dan pilihan wajah robot serta warna. Agent baru masuk Grup Tim dan chat pribadi, lalu ruang akunnya terbuka untuk login sendiri. Batasnya 10 agent. Kartu agent punya tombol Atur untuk mengganti nama, peran, dan avatar, serta tombol Hapus dengan konfirmasi. Agent yang dihapus hilang dari daftar, grup, dan chat pribadi, sesi login partisinya dibersihkan, riwayat pesan, proyek, dan laporan lama tetap menyebut namanya. Di Android, tab Anggota punya tombol Tambah agent dan tombol Chat, Atur, Hapus pada tiap kartu. Mode lokal tersimpan di HP. Saat terhubung desktop, perubahan agent diteruskan ke desktop dan hasilnya tampil di HP.

## Avatar robot

Avatar agent memakai wajah robot geometris. Ada 16 wajah dan 10 warna kepala. Untuk menggantinya, buka kartu agent di Beranda, klik Atur, lalu pilih wajah dan warna pada pemilih avatar. Pilihan tersimpan di perangkat ini dan tersinkron ke HP Android. Agent baru dan anggota Provider API mendapat wajah bawaan dan bisa diganti dengan cara yang sama.

Pendekatan pencarian composer segar, ketuk tepercaya, dan urutan kirim tombol dulu dipelajari dari muse-multi v1.4.6 karya peraja, lisensi MIT, lalu ditulis ulang dengan kode sendiri untuk KumpulMuse.

## Tampilan presisi ala Discord

Susunan desktop memakai rel ikon sempit di kiri untuk Beranda, Monitor, Kanban, Sesi, Skill, Plugin, Analitik, Provider API, dan Pengaturan, lengkap dengan lencana angka tugas aktif, usulan sesi, persetujuan menunggu, dan pesan belum dibaca. Kolom kedua berisi pencarian, daftar belum dibaca, pin, kategori, agent, grup, mention, draf, dan tersimpan, dengan profil Bos di bawahnya.

Grup dan chat pribadi punya tab Chat, Kanban, Berkas, dan Laporan di kepalanya. Panel anggota berkuota tampil di kanan grup dan bisa ditutup lewat tombol Anggota. Pil anggota di bawah topik hanya tampil saat panel kanan tertutup. Baris agent di kolom kedua memuat nama, peran, status, dan kuota Weekly dalam dua baris. Pesan tampil rapat dengan avatar sejajar, nama, peran, dan waktu kecil. Pesan Bos tetap di kanan.

Tekan Ctrl K untuk pencarian global agent, grup, pesan, tugas kanban, dan berkas. Hasilnya terkelompok, panah atas bawah memilih, Enter membuka. Klik ikon pin di daftar untuk mempin chat, klik kanan daftar untuk menandai belum dibaca, klik kanan pesan untuk menyimpan pesan. Draf composer tersimpan sendiri per chat untuk teks yang belum dikirim. Di katalog Aplikasi, aplikasi terhubung menampilkan jumlah toolnya saja dan daftar lengkapnya terbuka saat jumlah itu ditekan. Sesudah pesan terkirim composer kosong, dan membuka grup atau chat pribadi langsung menaruh kursor di kotak teks. Mention ke Bos masuk daftar Mention.

Bilah atas memuat nama KumpulMuse di kiri, pencarian global di tengah dengan petunjuk Ctrl K, dan menu titik tiga di kanan. Menu itu berisi Pengaturan, Daftar chat, Notifikasi, Zoom dengan tombol kecil besar dan reset, serta Ganti akun Bos.

Kepala Grup Tim menampilkan Atur topik, Anggota, Buka ruang akun, dan menu titik tiga dalam satu baris. Atur profil Bos, Suara, Router, Hub, saring anggota tampil, dan pilihan agent ruang akun ada di menu titik tiga itu. Judul grup dan jumlah anggota tampil satu baris, tab Chat, Kanban, Berkas, dan Laporan ada di bawahnya dengan jarak yang lega. Chat pribadi memakai pola yang sama, simpan laporan dan muat ulang akun ada di menu titik tiganya. Pada jendela sempit tombol kepala menyusut jadi ikon.

Menu Sesi tampil sebagai kalender mingguan. Kalender mini bulan ada di kolom kiri halaman, hari ini ditandai oranye, kisi jam hari kerja menampilkan sesi sebagai blok pada jamnya, garis oranye menandai waktu sekarang. Tombol Hari ini kembali ke minggu berjalan, tombol Sesi baru membuka modal. Daftar sesi tetap ada sebagai tab Daftar.

Modal Sesi baru dan usulan sesi memuat Judul, Peserta agent pilihan, Tanggal, Mulai, Selesai, Ulangi, Tampil sebagai, dan Rincian, dengan tombol Batal dan Kirim.

Tema Gelap memakai latar hitam pekat, tema Terang memakai krem, tema Sistem mengikuti perangkat. Android memakai navigasi bawah berlencana, daftar agent layar pertama, chat layar penuh bertab, dan panel anggota dari tombol di kepala grup.
