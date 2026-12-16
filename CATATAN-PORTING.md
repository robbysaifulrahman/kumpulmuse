# Catatan porting KumpulMuse 1.0.35

Sumber: pianpilova-web/Muse-Productive commit 4565ec290369669cce7b9c0913b6b2b3c3f85094, aplikasi proyek-mac 1.0.34. Salinan upstream dipertahankan apa adanya. Salinan kerja ada di folder app. Hasil hanya untuk pemakaian pribadi. Tidak ada publish, push, atau distribusi.

## Perubahan

1. package.json dipulihkan dari petunjuk package-lock: Electron 35.7.5 dan electron-builder 26.18.0. Nama aplikasi KumpulMuse, appId id.kumpulmuse.app, versi 1.0.35.
2. Target build Linux AppImage dan deb x64. Target Windows NSIS dan zip x64. Berkas portable dihapus pada 1.0.37. Ikon Windows dibuat dari icon.png menjadi icon.ico.
3. Teks Finder dan macOS pada dialog unduhan serta notifikasi diganti netral per platform. Perilaku window-all-closed lama dipertahankan: Windows dan Linux keluar saat semua jendela ditutup. powerSaveBlocker, dialog Simpan, notifikasi, dan showItemInFolder memakai API Electron lintas platform.
4. Data bawaan diganti menjadi Mate, Nexa, Pepper, Ziggy, Elsa, pemilik Bos, dan Grup Tim. Pesan awal netral. Persona tidak memakai panggilan Beb.
5. Alamat hub bawaan dikosongkan, token bawaan kosong, pemetaan channel khusus Pian dihapus. Slug pemilik menjadi bos dan akun pemilik lokal yang tidak dibel menjadi mate. Mode Relay jalur utama.
6. Tambah akun tanpa hub sekarang membuat akun lokal sampai total 10. Bila hub terisi, alur lama membuat akun di hub tetap dipakai.
7. Suite foto tidak lagi bergantung berkas eksternal Pian. Fixture PNG 1600x1600 dibuat di dalam test dengan asersi persistensi yang sama.
8. Workflow GitHub Actions Windows dan Linux ditambahkan di .github/workflows/build-windows-linux.yml, tanpa push.

## Uji

npm test lulus 13 dari 13 suite: bel, hub, lampiran, mention, panel, foto, reaksi, relay, router, slot, store, titik, unduhan.

Smoke test Linux headless dengan Xvfb dan HOME sementara: aplikasi berjalan 15 detik sampai dihentikan timeout, membuat kumpulmuse-data.json dengan anggota Mate, Nexa, Pepper, Ziggy, Elsa, pemilik Bos, Grup Tim, dan hubUrl kosong. Tidak ada login akun.

## Build

Linux berhasil: AppImage 112734579 byte dan deb 88196288 byte. Isi deb terverifikasi memuat desktop entry dan resources/app.asar. Folder linux-unpacked memuat executable kumpulmuse dan resources/app.asar 386350 byte.

Windows portable dan zip berhasil dari VM Linux: portable exe 83465666 byte dan zip 117001471 byte. Zip terverifikasi memuat KumpulMuse.exe dan resources/app.asar. Executable utama teridentifikasi PE32+ x86-64 Windows.

Installer NSIS gagal dibuat dari VM ini karena Wine tidak tersedia, error spawn wine ENOENT. Berkas setup parsial dihapus dan tidak dikirim. Workflow GitHub Actions disiapkan untuk membuat installer NSIS di runner Windows bila nanti dipilih untuk dipakai. Aplikasi belum ditandatangani, jadi SmartScreen dapat memberi peringatan. signAndEditExecutable dimatikan agar portable dan zip bisa dibangun tanpa Wine, sehingga ikon dan metadata executable Windows mungkin memakai bawaan Electron.

## Belum teruji di mesin pengguna

1. Membuka portable atau zip di Windows, login tiap akun, kalibrasi Relay Grup, kirim pesan grup, unduhan, dan notifikasi.
2. Memasang AppImage atau deb di Ubuntu, login, kalibrasi, dan relay.
3. Mode Hub dengan server sendiri. Hub Pian tidak dihubungi dan token Pian tidak dipakai.
4. Installer NSIS resmi dari runner Windows.

Rename KumpulMuse: nama aplikasi, appId id.kumpulmuse.app, Grup Tim, pemilik Bos, berkas data kumpulmuse-data.json. Berkas .gitattributes memaksa eol=lf supaya checkout Windows tidak mengubah line ending dan mematahkan test yang membaca sumber. Konfigurasi build mematikan npmRebuild dan nodeGypRebuild karena aplikasi tidak memakai modul native, sehingga electron-builder tidak memindai atau membangun ulang dependensi native.

## Gerbang uji lokal sebelum build GitHub

Workflow GitHub hanya dijalankan sesudah gerbang uji lokal lulus di mesin pengembangan. Gerbangnya: npm test penuh, build lokal Linux AppImage dan deb, build lokal Windows zip, lalu smoke test aplikasi hasil paket Linux dengan HOME sementara. Installer NSIS dibuat di runner Windows GitHub Actions karena VM Linux tidak punya Wine, dan konfigurasinya dikunci oleh test installer supaya shortcut Desktop dan Start Menu, nama tampil uninstaller, pemasangan per pengguna, dan pilihan folder instalasi tidak regresi. Perubahan yang belum melewati gerbang ini tidak diupload untuk build, supaya aplikasi siap pakai tidak menumpuk dari perubahan belum teruji.

## 1.0.38 redesign terang bersih dan tiga mode tema

Tampilan didesain ulang dari konsep terang bersih. Latar krem hangat, sidebar putih krem ramping, kartu putih membulat, aksen teal dan oranye. Peran selalu tepat di bawah nama tampil di kartu akun, daftar sidebar, feed grup, dan popup mention. Tiga mode tema tersedia, yaitu Terang, Gelap, dan Sistem. Mode Sistem mengikuti prefers-color-scheme dan berubah otomatis saat tema sistem operasi berubah. Pilihan tersimpan di settings.temaMode dengan bawaan Sistem. Semua teks UI dan dokumen melewati Humanizer. Gerbang uji lokal tetap berlaku sebelum build GitHub.

Pembaruan dalam aplikasi memakai electron-updater dengan feed GitHub Releases repo privat kumpulmuse. Token GitHub pengguna disimpan terenkripsi safeStorage di vault yang sama dengan API key, tidak pernah dikembalikan ke renderer, dan tidak ada token tertanam di kode atau paket. Tanpa token, cek pembaruan menampilkan penjelasan kebutuhan token. Installer Windows dan AppImage memasang sendiri. Paket deb dan zip hanya diberi tahu lalu mengunduh manual. Workflow release mengunggah latest.yml dan latest-linux.yml bersama aset lain.

## 1.0.38 Android pendamping dan QR pairing

Fitur jaringan tambahan yang sempat dibangun pada 1.0.38 dihapus atas keputusan Robby, termasuk kartu Pengaturannya, kode klien, paket server, biner pendamping, suite uji, dan tangkapan layarnya. Aplikasi kembali memakai koneksi normal.

Penggantinya adalah Android pendamping dengan sinkron QR pairing seperti WhatsApp Web. Desktop menjalankan server WebSocket di jaringan lokal pada port 47832. Pengaturan bagian Perangkat terhubung menampilkan QR berisi alamat server, kode pairing sekali pakai berumur 5 menit, rahasia pairing, dan kunci publik desktop. Aplikasi Android di folder android memindai QR itu, menurunkan kunci sesi dari pertukaran X25519 dicampur rahasia QR lewat HKDF SHA-256, lalu semua pesan sinkron terenkripsi AES-256-GCM. Perangkat tidak dikenal ditolak, kode kedaluwarsa ditolak, perangkat yang dicabut dari desktop kehilangan kunci sesinya. Sesi pairing di HP tersimpan terenkripsi Android Keystore, kunci privat desktop dan kunci sesi perangkat tersimpan di vault safeStorage desktop.

Snapshot dari renderer desktop membawa proyek, laporan, anggota, grup, pesan grup, dan chat pribadi ke HP. Aksi dari HP, yaitu keputusan persetujuan, kirim pesan grup, dan kirim chat pribadi, diteruskan ke renderer dan dijalankan fungsi yang sama dengan aksi di desktop. Balasan agent kembali ke HP lewat snapshot berikutnya. Batasnya jelas: sinkron tahap ini jalan saat HP dan desktop satu jaringan lokal atau desktop terjangkau dari HP, tanpa server relay cloud.

Aplikasi Android memakai Kotlin, CameraX dan ML Kit untuk memindai QR, OkHttp untuk WebSocket, tema Terang Gelap Sistem, peran di bawah nama tampil, teks Humanizer. Workflow build-android.yml disiapkan untuk membangun APK debug secara manual di GitHub Actions dan belum dijalankan.

## 1.0.38 Monitor, Sesi, Analitik, dan responsif desktop

Navigasi utama sidebar berisi Beranda, Monitor, Sesi, Skill, Analitik, dan Provider API. Pengaturan tetap tombol kaki sidebar. Bagian Akun Muse, Provider API, Skill, dan Ruang Grup tetap di sidebar dengan deskripsi 12px. Monitor jadi tampilan awal saat aplikasi dibuka dan memegang ringkasan serta daftar perhatian. Beranda memegang rincian proyek, laporan, akun, provider, skill, dan grup.

Modul murni baru src/renderer/sesi.js memakai pola UMD yang sama dengan proyek.js. Isinya normalisasiSesi, validasiSesi dengan judul dan tanggal wajib serta format jam HH:MM, sesiTerdekat, labelStatus, grupPerTanggal, dan analitikDari. Sesi tersimpan di state.sessions dengan skema id, judul, tanggal, jam, memberId, status, catatan, dibuatAt, dan diubahAt. Analitik menghitung proyek per status, sesi per status, laporan per agent, keputusan Disetujui dan Minta revisi, dan baris per agent dari state apa adanya.

Snapshot sinkron naik ke versi 2. bangunSnapshot di app.js sekarang membawa sessions dan skills ringkas berisi id, name, description, enabled, source, dan memberIds pemakai skill. Android membaca field itu. Berkas src/sinkron.js dan folder android tidak diubah pada bagian desktop ini.

Responsif diuji dari renderer sebenarnya dengan data contoh pada lebar 1440, 1024, 768, 430, dan 360. Lebar 1440 sidebar penuh, 1024 sidebar ramping, 768 rel ikon, 430 dan 360 navigasi bawah tetap berisi Beranda, Monitor, Sesi, Skill, Analitik, dan Pengaturan. Pada lebar kecil kartu satu kolom, tabel geser mendatar, target sentuh minimal 44px, dan panel jendela agen duduk di bawah isi. Tangkapan layarnya ada di docs/images dengan nama monitor-terang.png, monitor-gelap.png, sesi-terang.png, analitik-terang.png, analitik-gelap.png, sempit-430.png, dan sempit-360.png. Suite uji baru test/sesi.test.js dan test/analitik.test.js terdaftar di skrip test package.json.

## Peta jalan sesudah 1.0.39

Tahap berikutnya adalah server relay terenkripsi ujung ke ujung untuk sinkron HP dan desktop dari mana saja. Relay hanya meneruskan pesan terenkripsi. Sesudah itu produksi luas mencakup repo publik, penandatanganan Windows dan Mac, distribusi Android, dan izin pemilik proyek asal karena lisensi UNLICENSED.

## 1.0.39 avatar robot geometris

Avatar agent memakai Konsep A wajah robot geometris. Pustaka di src/renderer/avatar.js berisi 16 wajah vektor SVG dan palet 10 warna. Bawaan Mate kotak antena teal, Nexa lingkaran visor oranye, Pepper kubah senyum ungu, Ziggy segi enam zigzag hijau, Elsa kapsul cincin merah muda. Pemilih wajah dan warna ada di modal Atur akun dan Atur profil Bos. Pilihan tersimpan di bidang avatar anggota, ikut snapshot sinkron versi 3, dan digambar ulang di Android oleh AvatarRobot.kt. Versi lokal ditampilkan dulu ke Robby sebelum build GitHub.

## Perbaikan APK Android 1.0.39

APK debug 1.0.39 rakitan manual ditolak HP dengan pesan paket tampaknya tidak valid. Diagnosisnya, tanda tangan v2 dan v3 lulus, manifest terbaca package id.kumpulmuse.app versionCode 39 versionName 1.0.39, dan dex berisi AvatarRobotView serta MainActivity. Cacatnya ada pada pengemasan ulang. Pustaka native .so tersimpan tanpa kompresi dengan extractNativeLibs false, tetapi posisi datanya tidak sejajar halaman. APK Gradle asli sejajar 16 KB, rakitan manual bergeser ratusan byte dari batas halaman. Android memetakan .so langsung dari APK pada mode itu, jadi pergeseran tersebut cukup untuk membuat pemasangan ditolak.

Perbaikannya, APK dikemas ulang dari isi yang sama dengan tanda tangan lama dibuang, .so disejajarkan 16 KB, resources.arsc tetap sejajar 4 byte, lalu ditandatangani ulang memakai apksigner skema v1, v2, dan v3. Verifikasinya apksigner verify lulus untuk ketiga skema, zipalign -c -p 4 lulus, dan aapt2 membaca versi yang benar.

Kunci debug sekarang tetap di android/keystore/debug.keystore dan folder itu masuk .gitignore, jadi kunci tidak ikut repo. Semua APK debug berikutnya wajib ditandatangani dengan kunci yang sama supaya bisa menimpa versi lama di HP tanpa uninstall. APK Gradle asli pertama memakai sertifikat debug yang berbeda, jadi HP yang masih memegang versi pertama itu perlu uninstall sekali sebelum memasang APK berkunci tetap ini. Sesudah itu pembaruan berikutnya jalan sebagai update biasa.

Cara rakit manual yang benar bila Gradle daemon terblokir di VM: ganti dex atau manifest pada salinan APK, kemas ulang seluruh isi tanpa berkas tanda tangan lama, sejajarkan .so ke 16 KB dan entri tersimpan lain ke 4 byte, tandatangani dengan apksigner memakai kunci tetap di atas, lalu verifikasi dengan apksigner verify dan zipalign -c -p 4 sebelum berkas dikirim.

## Pengaman startup Android 1.0.39

Sesudah APK perbaikan terpasang, aplikasi dilaporkan mental langsung saat dibuka di HP, sebelum pairing dan sebelum pindah tab. Pemeriksaan lokal menunjukkan isi APK 1.0.39 hanya berbeda dari 1.0.38 pada manifest versi, tanda tangan, dan classes2.dex. Sumber daya, pustaka native, font ikon, dan dex pustaka identik. Dex aplikasi berisi 51 kelas termasuk AvatarRobotView, referensi metode startup terbaca sah, dan kompilasi ulang dari sumber yang sama menghasilkan dex berukuran hampir sama. Penyebab pasti crash belum terbukti tanpa logcat dari HP.

Sebagai pengaman, tampilkan() di MainActivity sekarang menangkap Throwable dari pembangunan layar dan menampilkan nama error beserta pesannya sebagai teks di layar, jadi aplikasi tidak mental dan penyebabnya terbaca untuk ditangkap layar. onDraw avatar robot juga dibungkus pengaman yang sama. Dex dikompilasi ulang dengan kotlinc 2.0.20 dan classpath dependensi resmi, di-dex dengan d8 min-api 26, dikemas dengan .so sejajar 16 KB, lalu ditandatangani kunci debug tetap skema v1, v2, dan v3. Versi tetap 1.0.39 supaya bisa menimpa pemasangan sebelumnya.

## Crash startup Android 1.0.39, dex yang hilang

APK pengaman startup tetap mental langsung dengan dialog Android "KumpulMuse terus berhenti", jadi crash terjadi sebelum tampilkan() jalan. Perbandingan daftar kelas semua dex membuktikan penyebabnya. APK Gradle asli dari CI berisi empat dex dan 9.788 kelas. APK rakitan manual hanya berisi tiga dex dan 9.550 kelas. Selisih 249 kelas hilang, termasuk semua kelas R androidx dan aplikasi, kelas anotasi androidx, dan sebagian kelas lifecycle. Satu dex utuh hilang pada rakitan manual pertama, lalu dex terakhir digeser namanya. AppCompatActivity menyentuh kelas R pada super.onCreate, jadi aplikasi jatuh dengan NoClassDefFoundError sebelum layar pertama dibangun. Pengaman di tampilkan() tidak pernah tercapai.

Perbaikannya memakai APK Gradle asli workflow Android sebagai basis. Dex aplikasi hasil kompilasi sumber terbaru menggantikan classes3.dex saja, tiga dex lain tidak disentuh. Daftar kelas hasil akhir identik dengan APK CI, 9.788 kelas, nol hilang. Pengaman startup juga diperluas: sambung ulang sesi dan baca sesi Keystore menangkap Throwable, sesi rusak dihapus dan pengguna pairing ulang lewat QR.

Aturan rakit manual berikutnya: basis selalu APK hasil Gradle CI, jumlah dex dan daftar kelas wajib dibandingkan sebelum dan sesudah, mengganti dex aplikasi hanya pada posisi dex aplikasi aslinya. Gradle di VM tetap terhalang daemon yang tidak bisa menerima pesan lewat socket lokal, jadi build resmi Android jalan di GitHub Actions.

## 1.0.40 Android bisa dipakai tanpa desktop

Robby menegaskan tampilan utama Android tidak harus menghubungkan ke desktop dulu, koneksi desktop itu opsi. Aplikasi Android sekarang dibuka langsung ke Monitor dengan enam tab Anggota, Monitor, Sesi, Skill, Analitik, Pengaturan selalu tampil. Gerbang layar pairing di awal dihapus.

DataLokal.kt membuat data awal berbentuk snapshot yang sama dengan desktop: lima agent bawaan beravatar robot dengan peran di bawah nama, tiga proyek contoh berstatus berjalan, terhambat, dan menunggu, tiga sesi contoh bertanggal relatif, tiga skill contoh, dua laporan, Grup Tim berisi pesan perkenalan. Data lokal tersimpan di SharedPreferences HP dan selamat dari mulai ulang. Chat grup dan pribadi tanpa desktop tersimpan lokal sebagai pesan Bos dengan catatan di layar bahwa agent menjawab sesudah desktop terhubung, tanpa balasan pura pura. Keputusan Setujui dan Minta revisi di mode lokal tercatat di data HP mengikuti aturan desktop.

Pengaturan HP memuat bagian Koneksi desktop opsional: pil status Belum terhubung atau Terhubung, tombol Pindai QR pairing, tempel isi QR, sambungkan ulang bila pairing tersimpan, dan tombol Putuskan koneksi. Layar pemindai hanya muncul dari tombol itu, tombol kembali menutup pemindai. Sesudah pairing dan snapshot tiba, data desktop menggantikan data lokal dan aksi diteruskan ke desktop seperti sebelumnya. Putus koneksi atau desktop lepas di tengah jalan kembali ke data lokal terakhir. Pairing gagal atau perangkat dicabut tetap di mode lokal.

Versi naik 1.0.40 di Android versionCode 40 dan desktop. Perilaku desktop tidak berubah. Uji unit baru DataLokalTest memeriksa data awal lengkap, pesan lokal tersimpan tanpa balasan, dan keputusan lokal tercatat.

## 1.0.41 Ikon menu Android digambar vektor

Robby melaporkan ikon Android tidak muncul seperti tampilan Windows dan Linux. Pemeriksaan font subset Android menunjukkan cmap dan glyph sembilan ikon benar dan terender di luar Android, tetapi di perangkat glyph area pakai pribadi dari font ikon tidak tampil, jadi bottom navigation hanya berisi label. Desktop tetap memakai font subset woff2 yang sama dan tampil normal di Chromium.

Perbaikannya, ikon Android digambar sebagai vektor di kode lewat IkonMenuView. Outline tiap glyph Flaticon Uicons Regular Rounded yang sama dengan desktop diubah jadi perintah Path Android, digambar dengan fill even odd dan warna tema. Ikon tampil di bottom navigation, judul layar utama, dan kartu angka Monitor dan Analitik. Font subset Android tidak lagi dimuat aplikasi. Atribusi Uicons by Flaticon tetap di Pengaturan bagian Tentang dan ATRIBUSI-IKON.md.

Verifikasi render path vektor ke gambar menunjukkan sembilan ikon tidak kosong, piksel terisi terukur untuk tiap ikon. Pratinjau bottom navigation berikon tema Terang dan Gelap ada di docs/images/android-ikon-vektor-terang.png dan android-ikon-vektor-gelap.png. Versi naik 1.0.41 di Android versionCode 41 dan desktop.

## 1.0.42 Ganti tema Android tetap di layar yang sama

Robby melaporkan ganti tema Android dari Gelap ke Terang selalu kembali ke menu Monitor. Penyebabnya tombol tema di Pengaturan memanggil recreate() supaya warna berubah. Activity dibuat ulang dari awal, tabAktif kembali ke nilai bawaan Monitor, dan chat grup atau chat pribadi yang sedang terbuka ikut hilang.

Perbaikannya, MainActivity menyimpan keadaan layar di onSaveInstanceState, yaitu tab aktif, chat grup terbuka beserta grupnya, chat pribadi terbuka, draf pesan grup dan pribadi, dan posisi gulir. onCreate memulihkan semuanya sebelum layar dibangun, lalu posisi gulir dipasang kembali sesudah tampilan jadi. Jalur yang sama menolong saat tema sistem berubah sendiri pada mode Sistem. Desktop diperiksa juga, temaPilih di renderer hanya mengganti dataset tema tanpa navigasi atau render ulang halaman, jadi halaman desktop memang tidak berpindah. Suite uji baru test/tema.test.js mengunci kedua perilaku itu.

Versi naik 1.0.42 di Android versionCode 42 dan desktop.

## 1.0.43 Blob dan unduhan dalam aplikasi

Robby bertanya apakah berkas dan APK di dalam aplikasi sudah didukung skema blob supaya tidak bolak balik browser. Desktop sebagian sudah, karena webview Chromium Electron menangani blob dan pengatur unduhan menangkap will-download. Android belum punya penangan unduhan sama sekali. Versi ini melengkapi keduanya.

Desktop: pengatur unduhan kini juga dipasang di jendela utama, jadi unduhan blob dan data URL dari renderer sendiri ikut dialog Simpan. Nama berkas ditentukan logika murni di src/unduhan.js, usulan halaman menang, nama tanpa ekstensi ditambah ekstensi dari mime, blob dan data tanpa nama menjadi unduhan plus ekstensi mime. Status unduhan disiarkan ke renderer lewat kanal unduhan:status dan tampil sebagai bilah bawah aplikasi berisi progres persen atau ukuran, tombol Buka berkas dan Tampilkan di folder saat selesai, pesan saat gagal. Lampiran chat dirender satu komponen: gambar, video, audio, PDF, dan teks tampil di dalam pesan, chip nama dan ukuran, tombol Simpan dan Buka. Simpan lampiran data URL lewat IPC berkas:simpan-data dengan dialog Simpan, lampiran https diambil jadi blob lalu anchor download supaya pengatur unduhan aplikasi yang bekerja. Snapshot sinkron kini membawa lampiran pesan grup, dataUrl hanya bila panjangnya paling besar 8 MB, di atas itu HP menerima nama dan jenis saja.

Android: berkas baru Unduhan.kt berisi logika nama berkas, jenis pratinjau, format ukuran, persen, banding versi, parse rilis GitHub, dan PengelolaUnduhan. Unduhan https jalan di utas latar dengan pengalihan manual paling banyak enam, progres tiap potongan, berkas gagal dihapus. Token GitHub hanya dikirim ke host api.github.com, pengalihan ke penyimpanan aset berjalan tanpa token. Berkas tersimpan di folder unduhan khusus aplikasi, nama sama diberi akhiran angka. Tombol Buka berkas dan Bagikan memakai FileProvider. Pengaturan mendapat bagian Pembaruan dan Unduhan. Pembaruan memeriksa rilis terbaru repo kumpulmuse lewat GitHub API, memilih aset APK, mengunduhnya dengan progres, dan tombol Pasang membuka installer sistem lewat FileProvider. Repo masih privat, jadi token GitHub opsional disimpan terenkripsi Keystore di PenyimpananAman dan tidak pernah ditampilkan lagi. Tanpa token, jawaban 401, 403, atau 404 ditampilkan sebagai pesan kebutuhan token. Izin REQUEST_INSTALL_PACKAGES dinyatakan di manifest hanya untuk tombol Pasang, dan pengguna diarahkan ke pengaturan izin pasang bila belum diizinkan. Lampiran dari desktop tampil di chat HP, gambar dan teks dipratinjau, berkas lain disimpan lalu dibuka atau dibagikan.

Rakit APK manual perlu bedah manifest dan resources karena Gradle di VM tetap terhalang daemon socket. Skrip bedah menambah entri xml/file_paths dengan id 0x7f0f0001 ke resources.arsc, elemen uses-permission dan provider FileProvider ke manifest biner, versionCode 43 dan versionName 1.0.43. Basis tetap APK hasil Gradle CI lewat rakitan 1.0.42, dex aplikasi diganti pada posisi classes3.dex, tiga dex lain utuh, pustaka native sejajar 16 KB, kunci debug tetap, apksigner dan zipalign lulus. Pratinjau Pengaturan Pembaruan dan Unduhan tema Terang dan Gelap ada di docs/images/android-pembaruan-terang.png dan android-pembaruan-gelap.png, gambar tampilan mengikuti layout aplikasi, bukan tangkapan HP.

Versi naik 1.0.43 di Android versionCode 43 dan desktop.

## 1.0.44 Logo kumpulan robot dan jarak tombol Pengaturan Android

Robby memilih logo Konsep B kumpulan robot dari tiga konsep yang ditampilkan. Logo digambar vektor sendiri, sumbernya disimpan sebagai aset merek di brand/logo-kumpulmuse.svg dan brand/logo-kumpulmuse.png. Mockup konsep A dan C dihapus dari folder proyek.

Pemasangan logo: Android ikon adaptif foreground mipmap semua densitas dengan background warna krem #FAF3E7, ikon legacy dan ikon bulat mdpi sampai xxxhdpi, manifest menunjuk @mipmap/ic_launcher dan @mipmap/ic_launcher_round. Windows build/icon.ico multi ukuran 16 sampai 256 untuk installer NSIS dan jendela. Linux build/icons berisi png 16 sampai 512 dan build/icon.png 1024, konfigurasi electron-builder linux menunjuk build/icons. Di dalam aplikasi, logo tampil di sidebar desktop menggantikan huruf K, favicon renderer, kepala layar Android, dan bagian Tentang Pengaturan Android dari aset logo.png. Banner README dibuat ulang memakai logo B.

Dari tangkapan layar HP Robby versi 1.0.43 halaman Pengaturan, tombol Simpan token dan Hapus token dempet menumpuk tombol Cek pembaruan, dan pil tema Terang menumpuk kartu Tentang. Perbaikannya, semua tombol Android punya tinggi minimum 48dp, padding vertikal 10dp, dan margin vertikal 6dp. Baris tombol berbagi lebar sama rata dengan jarak 10dp antar tombol dan margin vertikal baris 6dp. Baris pil tema berbagi lebar sama rata dengan margin bawah 14dp sebelum kartu Tentang. Layout pratinjau diuji pada lebar 360 dan 430.

Versi naik 1.0.44 di Android versionCode 44 dan desktop.

## 1.0.45 Chat grup papan diskusi

Robby meminta tampilan chat grup diperbarui agar kesannya terasa beda. Tiga konsep ditampilkan, Robby memilih Konsep B papan diskusi.

Desktop: chat grup relay, hub, dan chat pribadi memakai kartu pesan lebar bergaris warna agent di kiri lewat variabel --warna-agent, avatar robot 40px di luar kartu, nama tampil dengan peran tepat di bawahnya, waktu di kanan kepala kartu. Mention nama di badan pesan berwarna lewat sorotMentionTeks, termasuk di segmen non URL hubLinkify. Balasan kutip, reaksi pil, dan lampiran pratinjau tetap di dalam kartu. Proyek berstatus menunggu tampil sebagai kartu persetujuan di akhir feed grup dan di chat pribadi penanggung jawabnya, tombol Setujui dan Minta revisi memanggil putuskanProyek yang sama, lalu feed yang sedang terbuka dirender ulang sesudah keputusan. Composer, popup mention, dan menu pesan tidak berubah jalur.

Android: kartuPesanDiskusi menggambar baris avatar robot di luar kartu dan kartu lebar dengan garis warna agent 4dp di kiri, kepala kartu nama dan peran dengan waktu di kanan, badan pesan dengan mention berwarna lewat SpannableString. tambahKutipan, tambahReaksi, dan tambahLampiran mengisi kolom isi kartu yang sama. tambahKartuPersetujuan menampilkan proyek menunggu di chat grup dan chat pribadi penanggung jawabnya, tombol Setujui dan Minta revisi memakai barisTombol berbagi lebar sama rata sehingga terlihat penuh pada lebar 360 dan 430. Pil navigasi bawah dan pemulihan keadaan layar saat ganti tema tidak berubah.

Mockup konsep A dan C dihapus, mockup B dihapus sesudah terpasang dan tangkapan layar ruang grup diperbarui dari aplikasi sebenarnya. Suite uji baru test/chat.test.js mengunci kartu papan diskusi di desktop dan Android. Versi naik 1.0.45 di Android versionCode 45 dan desktop.

## 1.0.46 Jarak tampilan Android

Dari tangkapan layar HP Robby versi 1.0.45 chat grup tema Gelap, tombol Kembali berupa teks kecil mepet di tengah, tombol besar Grup Tim duplikat dengan judul layar dan dempet kartu Mode lokal serta kartu pesan pertama, jarak antar kartu sempit, kepala aplikasi dempet teks di bawahnya.

Perbaikannya: kepala layar logo judul subjudul diberi jarak vertikal jelas, tombol Kembali dihapus, back sistem kembali ke tab sebelumnya, pemilih grup hanya tampil bila grup lebih dari satu lewat pilPilihGrup, judul nama ganda di chat pribadi dihapus, jarak antar kartu pesan dan kartu Mode lokal 16dp, composer barisComposer kotak membulat dengan tombol lampiran dan kirim berikon 48dp serta placeholder menyebut nama tujuan, isi kartu diberi jarak atas lewat jarakAtas. Audit jarak mencakup Anggota, Monitor, Sesi, Skill, Analitik, Pengaturan, chat grup, dan chat pribadi. Desktop jarak kartu pesan naik ke 16px. Suite chat.test.js mengunci tombol kembali pil, pemilih grup bersyarat, dan jarak 16.

Versi naik 1.0.46 di Android versionCode 46 dan desktop.

## Urutan fokus pengerjaan

Keputusan Robby pada 16 Desember 2026: pengerjaan fokus di Windows dulu, Linux dan Android mengikuti perilaku Windows. Fitur baru dirapikan dan diuji di desktop Windows lebih dulu, tangkapan layar Beranda Windows dan form terkait menjadi bukti utama. Linux memakai kode desktop yang sama. Android dibangun mengikuti perilaku yang sama dalam versi yang sama sebisanya.

## 1.0.47 Tambah, ubah, hapus agent

Desktop Windows menjadi fokus versi ini. Beranda dan sidebar punya tombol Tambah agent yang selalu tampil. Formnya memuat nama tampil, peran, dan pemilih avatar 16 wajah robot dan 10 warna. Agent baru masuk Grup Tim dan chat pribadi, lalu ruang akunnya langsung terbuka untuk login sendiri. Batasnya 10 agent, pesan penuh menyebut 10 dari 10 dan menyarankan menghapus agent yang tidak dipakai. Kartu agent Beranda punya tombol Atur dan Hapus. Hapus agent meminta konfirmasi, sesi login partisi akun Muse agent itu dibersihkan lewat proses main, anggota Provider API tetap bisa dihapus dan API key-nya ikut terhapus. Agent yang dihapus pindah ke archivedMembers, riwayat pesan grup, proyek, sesi, dan laporan lama tetap menyebut namanya. Id agent tidak dipakai ulang.

Aturan agent ada di modul murni src/renderer/agent.js dan diuji headless oleh test/agent.test.js. Perubahan agent desktop masuk snapshot sinkron, termasuk archivedMembers, jadi HP yang terhubung menerima daftar terbaru.

Android mengikuti perilaku yang sama. Tab Anggota punya tombol Tambah agent dan hitungan agent dari batas 10. Tiap kartu agent punya tombol Chat, Atur, dan Hapus. Form agent memuat nama, peran, pratinjau avatar, grid 16 wajah, dan 10 warna. Mode lokal menyimpan agent di HP dan memasukkannya ke Grup Tim. Saat terhubung desktop, tambah, ubah, dan hapus diteruskan sebagai aksi sinkron, desktop yang memutuskan, hasil atau penolakannya dikirim balik ke HP dan tampil jelas, snapshot berikutnya mencerminkan daftar agent terbaru. Tambah agent dari HP saat Mode Hub terisi ditolak desktop dengan pesan jelas, karena akun hub dibuat dari desktop supaya tokennya bisa disalin sekali tampil.

Versi naik 1.0.47 di Android versionCode 47 dan desktop. Linux mengikuti dari kode desktop yang sama.

## 1.0.48 Jarak form dan tabel Windows

Dari tangkapan layar Robby versi 1.0.47, dropdown Belum ditentukan terlalu mepet, bagian Tes koneksi dengan checkbox Provider aktif dan Tambahkan sebagai anggota grup terlalu mepet, dan tabel Per agent di Analitik terpotong karena scroll.

Perbaikannya fokus Windows dulu. Semua select desktop punya tinggi minimal 44px, padding 11px 14px dengan ruang kanan 44px, dan panah chevron sendiri berjarak 14px dari tepi kanan, warna panah menyesuaikan tema Terang dan Gelap. Input dan textarea form ikut tinggi minimal 44px. Form Provider API mengelompokkan baris Tes koneksi dan daftar checkbox, jarak baris tes 16px di atas dan 14px di bawah, daftar checkbox berjarak 10px antar baris, tiap label checkbox tinggi minimal 44px dengan padding 10px 12px dan target klik label penuh. Pola yang sama berlaku checkbox skill, persona, dan hub.

Tabel Per agent terpotong karena anak halaman Analitik menyusut di kolom flex halaman, lalu wadah tabel membuat scroll vertikal sendiri. Anak halaman Analitik, Monitor, dan Sesi sekarang tidak menyusut. Wadah tabel tinggi mengikuti isi, tanpa batas tinggi, scroll mendatar hanya bila lebar layar tidak cukup. Tangkapan layar renderer sebenarnya ada di docs/images/windows-dropdown-148.png, windows-provider-form-148.png, windows-provider-form-148-gelap.png, dan windows-analitik-tabel-148.png. Pemeriksaan DOM tabel mencatat tinggi klien dan tinggi scroll sama sama 350px dengan lima baris agent, jadi tidak ada scroll vertikal tersembunyi.

Android tidak punya dropdown, checkbox form, atau tabel scroll dengan pola yang sama. Tabel Per agent Android sudah tampil sebagai kartu mengikuti isi di halaman yang digulir. APK 1.0.48 dirakit dari basis 1.0.47 dengan versi manifest dinaikkan, kunci debug tetap.

Versi naik 1.0.48 di Android versionCode 48 dan desktop. Linux mengikuti dari kode desktop yang sama.

## 1.0.49 Kalibrasi otomatis akun baru

Dari tangkapan layar Robby di Windows 1.0.48: akun Muse Pepper baru dihubungkan, belum pernah kalibrasi, chat pribadi menampilkan "Pesan pribadi gagal: Cannot read properties of null (reading 'input')". Penyebabnya calibOf mengembalikan null untuk akun tanpa kalibrasi, lalu sendMessage membaca calib.input. Chat grup terlindungi gerbang kalibrasi di composer, chat pribadi tidak.

Perbaikannya fokus Windows dulu. Relay punya calibSiap, temukanKalibrasi, dan pesanComposerTidakDitemukan. Semua fungsi relay memeriksa kalibrasi sebelum membaca selector, jadi calib null tidak pernah melempar TypeError teknis. Skrip penemuan composer mencari textarea, contenteditable, role textbox, dan placeholder pesan di halaman muse.ai, tombol kirim di dekat composer, dan elemen balasan, lalu mengembalikan selector uniknya. App punya siapkanRelay sebagai satu jalur persiapan chat pribadi, grup, diskusi, dan rantai router: kalibrasi tersimpan dipanaskan sampai composer muncul, kalibrasi yang belum ada atau basi dicari otomatis dan disimpan, kegagalan membuka ruang akun dan melempar error manusiawi yang menyebut langkahnya. Composer grup tidak lagi terkunci untuk anggota belum terkalibrasi, kolom chatnya dicari otomatis saat pesan dikirim. Kalibrasi manual tetap tersedia.

Uji regresi test/relay-siap.test.js membuktikan calib null aman di seluruh jalur relay, error manusiawi, penemuan menunggu composer muncul, halaman belum siap menghasilkan null jujur, skrip penemuan bekerja di dokumen palsu, dan kalibrasi otomatis langsung bisa mengirim lewat sendWithRetry.

Versi naik 1.0.49 di Android versionCode 49 dan desktop. Linux mengikuti dari kode desktop yang sama.

Perbandingan muse-multi v1.4.6, repo publik peraja berlisensi MIT, menunjukkan relay yang jalan tanpa kalibrasi sama sekali. Composer dicari segar pada tiap operasi dari textarea dan contenteditable yang terlihat, dipilih yang paling bawah. Halaman dibangunkannya dengan sinyal fokus dan visibilitas, composer diketuk native sebelum diisi, tombol kirim diketuk native lebih dulu, klik skrip dan Enter jadi cadangan, balasan dipanen dari pemilih data-message-role assistant dan ditunggu sampai indikator menjawab hilang dan teksnya stabil. KumpulMuse menerapkan pendekatan itu dengan kode sendiri: cariComposer segar sebagai cadangan selector kalibrasi di semua skrip, ketukNative lewat sendInputEvent, urutan kirim tombol dulu, bangunkan halaman saat menyiapkan dan menunggu balasan, penjaga sedangMenjawab sebelum panen diterima, dan beda pesan belum login dari composer tidak ditemukan. Atribusi muse-multi dan lisensi MIT dicatat di README, PANDUAN, dan catatan rilis.

## 1.0.50 Panen balasan chat pribadi

Dari tangkapan layar Robby di Windows 1.0.49: pesan halo terkirim ke Pepper dan Pepper membalas di panel ruang akun kanan bawah, tetapi balasan tidak masuk chat pribadi dan status tetap Mencari kolom chat Muse Pepper. Panel Mate di atasnya menampilkan halaman login Muse.

Penyebabnya dua. Penungguan balasan perkenalan persona di chat pribadi dan grup tidak membawa snapshot baris sebelum kirim, jadi hanya pembaca jangkar yang bekerja. Kalibrasi otomatis 1.0.49 menyimpan jalur posisi unik node balasan lama sebagai pemilih balasan, padahal balasan baru adalah node sibling baru yang tidak cocok dengan jalur itu.

Perbaikannya fokus Windows dulu. Kalibrasi otomatis menyimpan pemilih balasan generik. Relay punya panenAssistant yang mengumpulkan pesan assistant dari pemilih peran assistant di DOM hidup tiap polling, mencari kemunculan terakhir pesan yang baru dikirim, dan mengambil assistant terakhir sesudahnya. Cara ini mengikuti panen muse-multi v1.4.6 karya peraja, lisensi MIT, ditulis ulang dengan kode sendiri. waitReply memakai jalur assistant langsung di samping beda himpunan dan pembaca jangkar, kandidat wajib sesudah kiriman atau berbeda dari baseline, stabil dua polling, dan halaman tidak sedang menjawab. Halaman dibangunkan tiap dua polling.

Chat pribadi mengubah status menjadi Mencari balasan sesudah kirim terbukti, termasuk tahap perkenalan persona yang kini membawa snapshot sebelum kirim. Bila panen gagal sesudah kirim terbukti, keadaan tertunda disimpan di privatePending dan kartu Ambil balasan terakhir memanen ulang tanpa mengirim ulang. Perkenalan yang tertunda menyimpan pesan antre, pesan itu menyusul sesudah balasannya terambil. Balasan yang masuk tersimpan sebagai kartu agent, tombol Simpan balasan terakhir jadi laporan membaca kartu itu.

Keadaan login dibaca dari halaman hidup tiap akun Muse, termasuk yang belum dikalibrasi. Akun di halaman login ditandai titik merah dan teks belum login di sidebar dan Beranda, relay ke akun itu memberi pesan login dulu. Kolom email dan nomor HP di halaman login tidak lagi bisa terpilih sebagai composer.

Uji test/panen.test.js memakai webview tiruan berstruktur muse.ai: pemilih balasan generik, balasan lama tidak terambil ulang, balasan assistant baru terpanen utuh sesudah streaming, status mencari balasan, halaman login terbaca belum login.

Versi naik 1.0.50 di Android versionCode 50 dan desktop. Linux mengikuti dari kode desktop yang sama.

## 1.0.51 Pemuatan ruang akun berurutan

Dari tangkapan layar Robby di Windows 1.0.50: panel Mate dan Nexa menampilkan teks mentah AsyncSocketException SSL connect timed out, Pepper kembali ke halaman login padahal sebelumnya sudah login dan membalas. Titik Mate dan Nexa merah, Pepper, Ziggy, dan Elsa abu.

Penyebabnya ada di pemuatan awal. Akun terkalibrasi dibuat lalu uji dirinya berjalan paralel saat aplikasi dibuka, sehingga beberapa webview meminta halaman Muse pada saat yang sama. Aplikasi belum punya pendengar did-fail-load dan belum mengenali halaman berisi teks error jaringan, jadi error mentah tampil apa adanya lalu statusnya dibaca sebagai belum login. Simpan Pengaturan juga memuat ulang semua webview walau alamat Muse tidak berubah. Pepper terlihat kembali ke login sesudah halaman akunnya dimuat ulang di tengah gangguan jaringan. Partisi sesi Pepper sendiri tetap persisten dan tidak dibersihkan kode.

Perbandingannya dengan muse-multi v1.4.6 karya peraja, lisensi MIT: aplikasi Android itu memakai profil WebView terpisah per akun dan membuka akun yang dipilih dari kartu akun, sehingga sesi tiap akun terisolasi. KumpulMuse mempertahankan partisi persisten Electron per akun, lalu mengubah pemuatan desktopnya menjadi antrean satu per satu dengan jeda 1,2 detik antar akun. Akun yang dibuka pengguna naik ke depan antrean. Modul murni src/renderer/akun-muat.js memegang antrean, klasifikasi error, jeda percobaan ulang, nama partisi, dan label status.

Error did-fail-load pada frame utama dan halaman berisi teks AsyncSocketException atau SSL timeout menjadi status Gangguan jaringan. Panel akun menutup teks mentah dengan kartu Bahasa Indonesia berisi tombol Muat ulang akun. Percobaan otomatis berjalan tiga kali dengan jeda 3, 8, lalu 20 detik. Chat pribadi menampilkan tombol Muat ulang akun yang sama saat gangguannya aktif. Relay ke akun gangguan berhenti dengan pesan jelas dan menyebut tombol muat ulang.

Status akun kini membedakan Belum login, Memuat akun, Terhubung, dan Gangguan jaringan di titik serta teks sidebar dan kartu Beranda. Ganti tema, membuka chat, dan membuka ruang akun yang sudah terhubung tidak memuat ulang halamannya. Menyimpan Pengaturan tanpa mengganti alamat Muse juga tidak memuat ulang akun. Alamat yang benar benar diganti dimuat berurutan. Sesi login hanya dibersihkan saat agent dihapus.

Uji test/akun-muat.test.js membuktikan antrean berurutan dengan jeda, prioritas akun yang dibuka, dedupe, agent terhapus keluar antrean, error SSL dan teks AsyncSocketException menjadi gangguan jaringan, percobaan ulang terbatas, label status, partisi persisten sesudah mulai ulang tiruan, kartu muat ulang, serta tema dan buka chat tanpa muat ulang.

Versi naik 1.0.51 di Android versionCode 51 dan desktop. Linux mengikuti dari kode desktop yang sama.
