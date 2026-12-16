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
