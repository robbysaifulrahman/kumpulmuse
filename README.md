# KumpulMuse

![KumpulMuse untuk Android, Windows, dan Linux](docs/images/banner.png)

KumpulMuse mengumpulkan beberapa akun Muse dan model API dalam satu aplikasi desktop untuk Windows dan Linux. Setiap akun Muse punya ruang dan sesi login sendiri. Model API masuk lewat gateway OpenAI-compatible. Di ruang grup, kamu menulis satu pesan, aplikasi mengantarnya ke anggota yang dituju, lalu balasan tiap anggota tampil kembali dalam satu feed.

Logo KumpulMuse adalah kumpulan tiga robot geometris, robot teal di depan dengan robot oranye dan ungu di belakangnya. Logo yang sama tampil sebagai ikon aplikasi Android, Windows, dan Linux, di sidebar desktop, dan di kepala layar Android. Aset mereknya ada di folder brand.

Versi ini dibuat untuk pemakaian pribadi. Anggota awalnya Mate, Nexa, Pepper, Ziggy, dan Elsa, dengan satu grup bernama Grup Tim.

## Tampilan aplikasi

Aplikasi membuka halaman Monitor. Monitor menampilkan angka proyek aktif, hambatan, proyek yang menunggu persetujuan, laporan, agent aktif, dan perangkat yang terhubung, lalu daftar kegiatan terdekat dari sesi, proyek yang butuh perhatian, tugas aktif, dan daftar agent. Pencarian Ctrl K ada di bilah atas. Navigasi utama di sidebar berisi Beranda, Monitor, Kanban, Sesi, Skill, Plugin, Analitik, dan Provider API. Pengaturan ada di kaki sidebar. Bagian Akun Muse, Provider API, Skill, dan Ruang Grup tetap ada di sidebar dengan deskripsi kecil 12px.

![Monitor KumpulMuse tema terang](docs/images/monitor-terang.png)

![Monitor KumpulMuse tema gelap](docs/images/monitor-gelap.png)

Halaman Kanban adalah papan tugas tim terstruktur per rencana dan proyek dengan lima kolom: Belum mulai, Sedang dikerjakan, Menunggu persetujuan, Terhambat, dan Selesai. Kartu ringkas berisi judul, agent, persen, dan status. Klik kartu membuka panel detail berisi rincian, log pengerjaan, dan berkas hasil. Saringan agent dan proyek ada di atas papan, tugas selesai bisa diarsipkan, kartu acak lama bisa dibersihkan dengan konfirmasi. Tombol Bersihkan kanban di kepala papan memberi pilihan bersihkan selesai saja, bersihkan semua kartu, dan arsipkan semua, konfirmasi menyebut jumlah kartu, tugas berjalan yang dibersihkan dihentikan dan agent diberi tahu berhenti, riwayat laporan tetap tersimpan. Di desktop kartu diseret antar kolom. Tugas terhambat wajib membawa catatan hambatan. Tugas menunggu persetujuan punya tombol Setujui dan Minta revisi.

![Kanban KumpulMuse](docs/images/kanban-166.png)

Ikon Kanban berbentuk papan tiga kolom berkartu, berbeda dari ikon dashboard Monitor, di sidebar desktop dan tab Android.

![Sidebar dan tab ikon Kanban](docs/images/sidebar-tab-ikon-kanban-167.png)

Aturan jawab grup hemat kuota. Pesan Bos dengan @Nama hanya dijawab agent itu, dua @Nama keduanya menjawab, agent lain diam total dan tidak menerima relay. Tanpa @, hanya koordinator Mate yang menjawab dan membagi tugas. Balasan Mate yang menyebut @Nama memanggil agent itu, agent yang dipanggil menerima konteks panggilan Bos dan menjawab di grup. Rantai panggilan berhenti sesudah dua agent yang dipanggil, agent yang sudah terlibat tidak dipanggil lagi. Ronde diskusi hanya berjalan bila Bos menekan tombol Diskusi atau menulis diskusi, pesertanya dipilih Bos. Agent menjawab sesuai perannya, Pepper riset strategi, Ciora penulis konten, Nexa visual produksi, Elsa pemeriksa, Mate koordinator, Ziggy cadangan sesuai tugas. Pertanyaan di luar peran diteruskan koordinator ke agent yang tepat. Konteks yang dikirim ringkasan relevan saja, laporan singkat format tetap. Pilihan ini ada di Pengaturan bagian Aturan jawab grup dan bisa diubah Bos.

Balasan agent yang meminta Bos memilih tampil dengan tombol pilihan garis putus putus di bawah pesan, di chat pribadi dan Grup Tim. Agent menulis blok Pilihan di akhir balasan, tiap pilihan satu baris diawali strip atau nomor, aplikasi mengubahnya jadi tombol dan menyembunyikan daftar mentahnya. Klik tombol mengirim teks pilihan sebagai pesan Bos ke chat yang sama, di grup diarahkan @Nama ke agent pemberi opsi. Opsi terpilih ditandai, tombol lain nonaktif. Di Android tombol pilihan tampil dari snapshot dan kliknya diteruskan ke desktop.

Tugas hanya lahir dari perintah Bos bentuk Tugas: judul @NamaAgent, tombol Tambah tugas, atau rencana koordinator yang disetujui Bos sebagai satu paket. Koordinator mengusulkan rencana lewat baris Rencana tugas: diikuti daftar tugas per agent. Satu kartu rencana tampil di grup dan kanban, Bos menekan Setujui rencana baru kartu anak terbentuk dan berjalan, Tolak membatalkan semuanya. Potongan kalimat diskusi, laporan, dan pemakaian tool tidak pernah menjadi kartu. Laporan agent hanya memperbarui kartu tugasnya yang sudah ada. Satu agent mengerjakan satu tugas pada satu waktu, tugas berikutnya antre terlihat urutannya, dan tugas yang dibatalkan Bos berhenti dikerjakan.

Agent bisa mengusulkan sesi dari tugasnya, lewat baris Usulan sesi pada laporan atau tombol Usulkan sesi pada kartu tugas dan halaman Sesi. Usulan masuk daftar Menunggu persetujuan di halaman Sesi. Bos menyetujui atau menolaknya. Sesi yang disetujui masuk jadwal dan pengingatnya tampil di Monitor, muncul sebagai notifikasi aplikasi saat waktunya, dan terkirim sebagai pesan pengingat ke chat pribadi agent penanggung jawab. Sesi manual tetap bisa dibuat lewat tombol Tambah sesi.

![Usulan sesi KumpulMuse](docs/images/sesi-usulan-166.png)

Halaman Sesi berisi jadwal sesi tim yang dikelompokkan per tanggal. Sesi bisa ditambah, diubah, dihapus, dan statusnya diganti cepat lewat tombol Mulai, Selesai, atau Jadwalkan lagi. Judul dan tanggal wajib diisi, jam boleh kosong.

![Halaman Sesi KumpulMuse](docs/images/sesi-terang.png)

Halaman Analitik menghitung angka dari data yang tersimpan di perangkat ini. Ada kartu angka, grafik batang proyek per status, sesi per status, dan laporan per agent, lalu tabel per agent yang tampil penuh mengikuti isi. Tabel hanya digeser mendatar bila lebar layar tidak cukup. Keputusan Disetujui dan Minta revisi ikut terhitung.

![Analitik KumpulMuse tema terang](docs/images/analitik-terang.png)

![Analitik KumpulMuse tema gelap](docs/images/analitik-gelap.png)

Beranda menampilkan rincian proyek, hambatan, persetujuan, laporan, akun yang terdaftar, provider, skill, dan ruang grup yang tersedia. Peran tiap anggota tampil tepat di bawah nama tampilnya. Avatar tiap agent adalah wajah robot geometris dari pustaka 16 wajah dan 10 warna. Ganti wajah dan warna lewat tombol Atur pada kartu agent di Beranda. Pilihan tersimpan lokal dan tersinkron ke Android. Aplikasi punya tiga mode tema, yaitu Terang, Gelap, dan Sistem. Mode Sistem mengikuti tema sistem operasi dan berubah sendiri saat tema sistem berubah. Pilihan tema ada di kaki sidebar dan tersimpan di perangkat ini. Ganti tema di desktop dan Android tetap di halaman yang sedang dibuka.

Filter agent ada di Beranda sebagai pil Semua dan tiap kategori dengan jumlah agent. Contoh awalnya Media, Digital Marketing, Visual dan Produksi, QC, dan Koordinator. Tombol Atur kategori dipakai untuk menambah kategori, mengganti namanya, dan menghapusnya. Satu agent bisa masuk beberapa kategori lewat centang pada form Tambah agent, Atur agent, dan Provider API. Kategori baru bisa ditulis langsung pada form itu. Filter yang sama menyaring sidebar Akun Muse dan Provider API. Kepala Grup Tim punya pilihan Tampil untuk menyaring anggota yang terlihat. Anggota grup dan tujuan kirim pesan tidak berubah. Menghapus kategori hanya melepas label dari agent, agentnya tetap ada.

Tambah agent dari Beranda atau sidebar desktop. Formnya meminta nama tampil, peran, kategori, dan pilihan wajah robot serta warna. Agent baru masuk Grup Tim dan chat pribadi, lalu ruang akunnya terbuka untuk login sendiri. Batasnya 10 agent. Kartu agent punya tombol Atur untuk mengganti nama, peran, dan avatar, serta tombol Hapus dengan konfirmasi. Agent yang dihapus hilang dari daftar, grup, dan chat pribadi, sesi login partisinya dibersihkan, riwayat pesan, proyek, dan laporan lama tetap menyebut namanya. Di Android, tab Anggota punya tombol Tambah agent dan tombol Chat, Atur, Hapus pada tiap kartu. Mode lokal tersimpan di HP. Saat terhubung desktop, perubahan agent diteruskan ke desktop dan hasilnya tampil di HP.

![Beranda KumpulMuse](docs/images/beranda.png)

Tampilan menyesuaikan lebar jendela. Lebar 1440 memakai sidebar penuh, 1024 memakai sidebar ramping, 768 memakai rel ikon, dan 430 serta 360 memakai navigasi bawah tetap berisi Beranda, Monitor, Kanban, Sesi, Skill, Plugin, Analitik, dan Pengaturan. Pada lebar kecil kartu tampil satu kolom, tabel bisa digeser mendatar, dan daftar akun, provider, skill, serta grup dibuka dari kartu di Beranda.

![Monitor KumpulMuse lebar 430](docs/images/sempit-430.png)

![Analitik KumpulMuse lebar 360](docs/images/sempit-360.png)

Ruang Grup menampilkan anggota, topik, feed percakapan, dan kolom kirim pesan. Pesan pada gambar berikut adalah contoh untuk dokumentasi.

![Ruang Grup Tim](docs/images/ruang-grup.png)

Menu Provider API berisi gateway yang terdaftar beserta model dan status API key-nya. Nama provider dan model pada gambar adalah contoh.

![Menu Provider API](docs/images/provider-api.png)

Menu Skill berisi instruksi Markdown yang bisa dipasang ke anggota.

![Menu Skill](docs/images/skill.png)

Menu Plugin membuka halaman Aplikasi populer seperti Apps MausBot: pencarian Cari aplikasi, pil kategori, bagian Disarankan untukmu dan Model context protocol, logo dan deskripsi singkat tiap aplikasi, tombol Hubungkan, dan Akses agent untuk memilih agent yang boleh memakainya. Aplikasi yang meminta masuk membuka halaman otorisasi resmi layanannya di browser dan menampilkan kartu Selesaikan masuk di browser dengan tombol Batal. Server tanpa pendaftaran klien otomatis, contohnya GitHub, menampilkan kolom token akses pribadi. Google Drive memakai tautan akun Google yang sudah ada di Pengaturan. Tambah plugin memakai satu kotak tempel untuk URL MCP, perintah claude mcp add, atau JSON mcpServers. Katalog mengisi lebar jendela, tiga kolom pada lebar 1600 ke atas dan dua kolom di bawahnya.

![Aplikasi populer](docs/images/aplikasi-gelap-175.png)

Tugas langsung dikerjakan agent. Tulis `Tugas: judul tugas @NamaAgent` di Grup Tim, setujui rencana koordinator, atau tekan Jalankan pada kartu kanban. Agent menerima perintah kerja berisi tugas, peran, folder tugas, dan tool berizin, lalu menulis berkas hasil di subfolder tugasnya. Berkas hasil dipanen masuk chat sebagai lampiran dan tampil pada tab Berkas. Kartu kanban menunjukkan kemajuan, log tool, berkas hasil, dan hambatan beserta tombol perbaikannya.

![Kartu tugas berjalan](docs/images/kanban-eksekusi-176.png)

![Berkas hasil di chat](docs/images/chat-berkas-hasil-176.png)

## Fitur utama

- Sampai 10 akun Muse dalam satu aplikasi, masing-masing dengan partisi sesi browser sendiri.
- Login langsung di halaman Muse di dalam ruang akun. Aplikasi menyimpan sesi login di perangkat pengguna dan tidak menyimpan kata sandi.
- Grup chat dengan Mode Relay untuk mengantar pesan ke akun anggota dan mengumpulkan balasannya.
- Mention nama anggota untuk menanya akun tertentu. Pesan tanpa mention ditujukan ke semua anggota grup.
- Router agen ke agen yang bisa meneruskan balasan bermention ke anggota lain, dengan batas lompatan dan antar sebagai pengaman.
- Lampiran file, reaksi, balas kutip, titik status akun, dan panel jendela akun yang lebarnya bisa digeser.
- Filter kategori agent yang bisa ditambah, diganti nama, dan dihapus, dengan pil jumlah agent di Beranda, pilihan saring di sidebar dan Grup Tim, serta pil yang sama di Android.
- Kuota token per agent di kartu Beranda: label paket, waktu Sync, bar Weekly dan Additional Permanen yang dibaca dari sesi akun agent itu sendiri lewat Server Action langganan muse.ai, dengan halaman Settings General Usage di webview tersembunyi sebagai cadangan, ringkasan Weekly di sidebar, dan blok yang sama di Android lewat snapshot.
- Pengatur unduhan dari browser akun, lengkap dengan dialog simpan dan notifikasi selesai.
- Provider API sebagai anggota grup, dengan preset OpenRouter, OpenAI, Groq, DeepSeek, Gemini, Ollama, dan Custom.
- Skill Markdown yang bisa diupload atau dibuat manual, lalu dipasang ke akun Muse atau anggota API.
- Plugin MCP tahap 1: plugin lokal stdio, plugin remote HTTP, dan plugin berkas lokal contoh, dengan izin per agent, persetujuan Bos untuk tool pengubah data, dan log pemakaian tool.
- Mode Hub opsional untuk grup yang memakai server hub sendiri.
- Halaman Monitor sebagai tampilan awal, berisi angka ringkas, kegiatan terdekat, dan proyek yang butuh perhatian.
- Halaman Kanban lima kolom dengan kartu tugas yang bisa diseret dan dijalankan langsung oleh agent penanggung jawab, folder kerja tim di Pengaturan, subfolder per tugas, lampiran awal, panen berkas hasil ke chat dan tab Berkas, pemeriksaan Elsa, revisi ke agent yang sama, dan kartu hambatan dengan tombol perbaikan.
- Halaman Sesi untuk jadwal tim per tanggal, usulan sesi agent menunggu persetujuan, dan pengingat sesi. Data tersimpan lokal dan ikut terkirim ke HP yang terhubung lewat snapshot sinkron.
- Halaman Analitik dengan grafik batang dan tabel per agent dari data sungguhan di perangkat ini.
- Navigasi utama Beranda, Monitor, Sesi, Skill, Plugin, Analitik, dan Provider API, dengan Pengaturan di kaki sidebar.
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

Untuk pemasangan permanen, unduh berkas `KumpulMuse-1.0.73-windows-x64-setup.exe` lalu jalankan. Pemasangan berjalan per pengguna tanpa hak admin, folder instalasi bisa dipilih, shortcut KumpulMuse dibuat di Desktop dan Start Menu, dan aplikasi terdaftar sebagai KumpulMuse di Settings lalu Apps sehingga bisa dihapus dari sana.

Paket `.zip` hanya untuk menjalankan aplikasi tanpa pemasangan. Paket itu tidak membuat shortcut dan tidak muncul di daftar aplikasi Windows. Menghapusnya cukup dengan menghapus folder hasil ekstrak zip. Data aplikasi tersimpan terpisah di folder data pengguna, hapus folder itu juga bila ingin bersih total.

Windows SmartScreen dapat menampilkan peringatan karena aplikasi belum ditandatangani secara digital. Pilih **More info**, lalu **Run anyway** hanya bila berkasnya berasal dari sumber yang kamu percaya.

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

## Provider API

Buka menu Provider API di sidebar, lalu klik Tambah provider. Pilih preset, isi nama tampil dan base URL, tempel API key bila provider membutuhkannya, kemudian klik Tes koneksi. Aplikasi mengambil daftar model dari endpoint `/models`. Pilihan menampilkan nama ramah model, sedangkan nilai yang tersimpan dan dikirim ke provider adalah id modelnya. Id model juga bisa diketik manual. Bila provider lama menyimpan nama tampil sebagai model, Tes koneksi mencocokkannya dengan daftar model dan menggantinya ke id yang tepat, lalu kamu klik Simpan.

Preset yang tersedia:

- OpenRouter, OpenAI, Groq, DeepSeek, dan Gemini
- Ollama di `http://localhost:11434/v1`
- Custom untuk endpoint OpenAI-compatible lain

Centang pilihan masuk grup supaya provider langsung menjadi anggota grup tujuan. Sesudah itu anggota API bisa dimention seperti anggota lain. Pesan tanpa mention juga menanya anggota API yang aktif. Balasan anggota API yang menmention anggota lain diteruskan router bila router grup menyala.

API key disimpan terenkripsi memakai penyimpanan aman sistem operasi dan tidak ditampilkan lagi sesudah disimpan. Bila enkripsi sistem tidak tersedia di perangkat itu, status provider menyebutkannya dengan jelas. Panggilan ke provider berjalan dari proses utama aplikasi dengan batas waktu 120 detik. Error provider tampil sebagai catatan sistem di feed grup.

## Skill Markdown

Buka menu Skill untuk upload berkas `.md` atau membuat skill manual lewat editor. Nama dan deskripsi dibaca dari frontmatter `name` dan `description` bila ada. Tanpa frontmatter, nama diambil dari judul pertama atau nama berkas. Batas isi satu skill adalah 200 KB.

Pasang skill ke anggota lewat tombol Atur skill di kartu anggota, halaman Provider API, atau ruang akun. Satu anggota bisa memakai beberapa skill. Skill yang nonaktif tidak ikut dikirim.

Humanizer adalah skill bawaan sejak 1.0.84. Semua agent memakainya, akun Muse maupun anggota Provider API, termasuk agent baru. Lepas dari satu agent lewat tombol Atur skill pada agent itu, pilihan lepas itu dihormati sesudahnya.

Anggota API menerima isi skill aktif sebagai system prompt pada tiap panggilan. Akun Muse menerima konteks skill di awal pesan grup pertama sesudah skill dipasang atau berubah. Tombol Kirim ulang skill di ruang akun menandai konteks itu untuk dikirim lagi pada pesan grup berikutnya.

Kolom form dan dropdown memakai jarak label yang lega, tinggi kolom yang konsisten, dan panah dropdown yang berjarak dari tepi kanan pada tema Gelap dan Terang.

## Plugin MCP

Buka menu Plugin. Halaman Aplikasi berisi pencarian, pil kategori, bagian Disarankan untukmu, dan bagian Model context protocol. Tekan Hubungkan pada aplikasi. Server yang mendukung OAuth membuka halaman otorisasi resmi di browser, sesudah kamu menyetujui plugin terhubung sendiri. Server tanpa pendaftaran klien otomatis, contohnya GitHub, menampilkan petunjuk dan kolom token akses pribadi, token tersimpan terenkripsi dan dipakai sebagai header Authorization. Lalu buka Akses agent untuk mencentang agent yang boleh memakainya. Google Drive memakai tautan akun Google yang sudah ada di Pengaturan. Tambah plugin menempel URL MCP, perintah `claude mcp add`, atau blok JSON `mcpServers` dalam satu kotak, aplikasi mengurai dan langsung mengetes sambungannya. Form rinci tetap ada lewat Edit details. Variabel lingkungan tersimpan terenkripsi di perangkat ini dan tidak ditampilkan lagi sesudah disimpan. Untuk plugin remote, variabel berawalan HEADER_ menjadi header HTTP.

Tekan Tes koneksi pada form atau Hubungkan pada kartu plugin untuk mengambil daftar tool. Centang plugin yang boleh dipakai agent pada form Tambah agent atau Atur agent. Agent akun Muse menerima daftar tool berizin sebagai konteks tugas dan meminta tool lewat blok kode tool berisi JSON. Anggota Provider API menerima tool sebagai function calling bila provider mendukungnya, dengan format teks yang sama sebagai cadangan.

Tool membaca jalan langsung dan hasilnya dikirim balik ke chat agent itu. Tool pengubah data menunggu persetujuan Bos lewat kartu di chat. Pemakaian tool tercatat di log menu Plugin dan log tugas yang sedang berjalan, tool tidak menjadi kartu kanban sendiri.

## Tampilan presisi ala Discord

Susunan desktop memakai rel ikon sempit di kiri untuk Beranda, Monitor, Kanban, Sesi, Skill, Plugin, Analitik, Provider API, dan Pengaturan, lengkap dengan lencana angka tugas aktif, usulan sesi, persetujuan menunggu, dan pesan belum dibaca. Kolom kedua berisi pencarian, daftar belum dibaca, pin, kategori, agent, grup, mention, draf, dan tersimpan, dengan profil Bos di bawahnya.

Grup dan chat pribadi punya tab Chat, Kanban, Berkas, dan Laporan di kepalanya. Panel anggota berkuota tampil di kanan grup dan bisa ditutup lewat tombol Anggota. Pil anggota di bawah topik hanya tampil saat panel kanan tertutup. Baris agent di kolom kedua memuat nama, peran, status, dan kuota Weekly dalam dua baris. Pesan tampil rapat dengan avatar sejajar, nama, peran, dan waktu kecil. Pesan Bos tetap di kanan.

Tekan Ctrl K untuk pencarian global agent, grup, pesan, tugas kanban, dan berkas. Hasilnya terkelompok, panah atas bawah memilih, Enter membuka. Klik ikon pin di daftar untuk mempin chat, klik kanan daftar untuk menandai belum dibaca, klik kanan pesan untuk menyimpan pesan. Draf composer tersimpan sendiri per chat untuk teks yang belum dikirim. Di katalog Aplikasi, aplikasi terhubung menampilkan jumlah toolnya saja dan daftar lengkapnya terbuka saat jumlah itu ditekan. Sesudah pesan terkirim composer kosong, dan membuka grup atau chat pribadi langsung menaruh kursor di kotak teks. Mention ke Bos masuk daftar Mention.

Bilah atas memuat nama KumpulMuse di kiri, pencarian global di tengah dengan petunjuk Ctrl K, dan menu titik tiga di kanan. Menu itu berisi Pengaturan, Daftar chat, Notifikasi, Zoom dengan tombol kecil besar dan reset, serta Ganti akun Bos.

Kepala Grup Tim menampilkan Atur topik, Anggota, Buka ruang akun, dan menu titik tiga dalam satu baris. Atur profil Bos, Suara, Router, Hub, saring anggota tampil, dan pilihan agent ruang akun ada di menu titik tiga itu. Judul grup dan jumlah anggota tampil satu baris, tab Chat, Kanban, Berkas, dan Laporan ada di bawahnya dengan jarak yang lega. Chat pribadi memakai pola yang sama, simpan laporan dan muat ulang akun ada di menu titik tiganya. Pada jendela sempit tombol kepala menyusut jadi ikon.

Menu Sesi tampil sebagai kalender mingguan. Kalender mini bulan ada di kolom kiri halaman, hari ini ditandai oranye, kisi jam hari kerja menampilkan sesi sebagai blok pada jamnya, garis oranye menandai waktu sekarang. Tombol Hari ini kembali ke minggu berjalan, tombol Sesi baru membuka modal. Daftar sesi tetap ada sebagai tab Daftar.

Modal Sesi baru dan usulan sesi memuat Judul, Peserta agent pilihan, Tanggal, Mulai, Selesai, Ulangi, Tampil sebagai, dan Rincian, dengan tombol Batal dan Kirim.

Tema Gelap memakai latar hitam pekat, tema Terang memakai krem, tema Sistem mengikuti perangkat. Android memakai navigasi bawah berlencana, daftar agent layar pertama, chat layar penuh bertab, dan panel anggota dari tombol di kepala grup.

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

Atribusi ikon menu ada di `ATRIBUSI-IKON.md`.

Pendekatan pencarian composer segar, ketuk tepercaya, dan urutan kirim tombol dulu dipelajari dari muse-multi v1.4.6 karya peraja, lisensi MIT, lalu ditulis ulang dengan kode sendiri untuk KumpulMuse.
