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
