# Catatan porting Muse Productive Robby 1.0.35

Sumber: pianpilova-web/Muse-Productive commit 4565ec290369669cce7b9c0913b6b2b3c3f85094, aplikasi proyek-mac 1.0.34. Salinan upstream dipertahankan apa adanya. Salinan kerja ada di folder app. Hasil hanya untuk pemakaian pribadi Robby. Tidak ada publish, push, atau distribusi.

## Perubahan

1. package.json dipulihkan dari petunjuk package-lock: Electron 35.7.5 dan electron-builder 26.18.0. Nama aplikasi Muse Productive Robby, appId id.robby.museproductive, versi 1.0.35.
2. Target build Linux AppImage dan deb x64. Target Windows NSIS, portable, dan zip x64. Ikon Windows dibuat dari icon.png menjadi icon.ico.
3. Teks Finder dan macOS pada dialog unduhan serta notifikasi diganti netral per platform. Perilaku window-all-closed lama dipertahankan: Windows dan Linux keluar saat semua jendela ditutup. powerSaveBlocker, dialog Simpan, notifikasi, dan showItemInFolder memakai API Electron lintas platform.
4. Data bawaan diganti menjadi Mate, Nexa, Pepper, Ziggy, Elsa, pemilik Robby, dan Grup Robby. Pesan awal netral. Persona tidak memakai panggilan Beb.
5. Alamat hub bawaan dikosongkan, token bawaan kosong, pemetaan channel khusus Pian dihapus. Slug pemilik menjadi robby dan akun pemilik lokal yang tidak dibel menjadi mate. Mode Relay jalur utama.
6. Tambah akun tanpa hub sekarang membuat akun lokal sampai total 10. Bila hub Robby terisi, alur lama membuat akun di hub tetap dipakai.
7. Suite foto tidak lagi bergantung berkas eksternal Pian. Fixture PNG 1600x1600 dibuat di dalam test dengan asersi persistensi yang sama.
8. Workflow GitHub Actions Windows dan Linux ditambahkan di .github/workflows/build-windows-linux.yml, tanpa push.

## Uji

npm test lulus 13 dari 13 suite: bel, hub, lampiran, mention, panel, foto, reaksi, relay, router, slot, store, titik, unduhan.

Smoke test Linux headless dengan Xvfb dan HOME sementara: aplikasi berjalan 15 detik sampai dihentikan timeout, membuat muse-productive-data.json dengan anggota Mate, Nexa, Pepper, Ziggy, Elsa, pemilik Robby, Grup Robby, dan hubUrl kosong. Tidak ada login akun.

## Build

Linux berhasil: AppImage 112734579 byte dan deb 88196288 byte. Isi deb terverifikasi memuat desktop entry dan resources/app.asar. Folder linux-unpacked memuat executable muse-productive-robby dan resources/app.asar 386350 byte.

Windows portable dan zip berhasil dari VM Linux: portable exe 83465666 byte dan zip 117001471 byte. Zip terverifikasi memuat Muse Productive Robby.exe dan resources/app.asar. Executable utama teridentifikasi PE32+ x86-64 Windows.

Installer NSIS gagal dibuat dari VM ini karena Wine tidak tersedia, error spawn wine ENOENT. Berkas setup parsial dihapus dan tidak dikirim. Workflow GitHub Actions disiapkan untuk membuat installer NSIS di runner Windows bila Robby nanti memilih memakainya. Aplikasi belum ditandatangani, jadi SmartScreen dapat memberi peringatan. signAndEditExecutable dimatikan agar portable dan zip bisa dibangun tanpa Wine, sehingga ikon dan metadata executable Windows mungkin memakai bawaan Electron.

## Belum teruji di mesin Robby

1. Membuka portable atau zip di Windows Robby, login tiap akun, kalibrasi Relay Grup, kirim pesan grup, unduhan, dan notifikasi.
2. Memasang AppImage atau deb di Ubuntu Robby, login, kalibrasi, dan relay.
3. Mode Hub dengan server Robby sendiri. Hub Pian tidak dihubungi dan token Pian tidak dipakai.
4. Installer NSIS resmi dari runner Windows.
