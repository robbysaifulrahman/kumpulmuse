# KumpulMuse v1.0.38

Tampilan aplikasi didesain ulang. Latarnya krem hangat, sidebarnya putih krem dan lebih ramping, kartu akunnya putih membulat dengan bayangan halus, aksennya teal dan oranye. Peran tiap anggota sekarang tampil tepat di bawah nama tampilnya, di kartu akun, daftar sidebar, feed grup, dan popup mention.

Ada tiga mode tema, yaitu Terang, Gelap, dan Sistem. Pilihan tema ada di kaki sidebar dan tersimpan di perangkat ini. Mode Sistem mengikuti tema sistem operasi dan berubah sendiri saat tema sistem berubah. Bawaan awalnya Sistem. Tema Gelap memakai keluarga warna yang sama dengan tema Terang, latarnya gelap hangat dengan aksen teal dan oranye yang sama.

Pembaruan sekarang bisa dicek dari dalam aplikasi. Buka Pengaturan, lalu klik Cek pembaruan. Paket installer Windows dan AppImage Linux bisa mengunduh lalu memasang versi baru sendiri, tanpa uninstall. Paket deb dan zip diberi tahu versi barunya, lalu berkasnya diunduh dari halaman rilis. Repo rilis ini privat, jadi cek pembaruan butuh token GitHub milikmu sendiri. Token diisi sekali di Pengaturan, tersimpan terenkripsi di perangkat ini, dan tidak ditampilkan lagi sesudah disimpan. Sesudah repo rilis dialihkan menjadi publik, pembaruan dalam aplikasi berjalan tanpa token.

Beranda juga menampilkan ringkasan angka, proyek aktif, hambatan, proyek yang menunggu persetujuan Bos, dan laporan terakhir dari agent. Proyek bisa ditambah, diubah, dan dihapus. Status terhambat wajib disertai catatan hambatan. Proyek yang menunggu persetujuan punya tombol Setujui dan Minta revisi, keputusannya tercatat di proyek itu. Laporan bisa ditambah manual, dan balasan agent dari chat pribadi bisa disimpan jadi laporan.

Klik nama agent untuk membuka chat pribadi dengannya. Riwayat chat pribadi tersimpan per agent di perangkat ini, terpisah dari feed Grup Tim. Akun Muse menjawab lewat relay ke jendela akun itu saja, anggota Provider API menjawab lewat chat completions.

Navigasi utama sekarang berisi Beranda, Monitor, Sesi, Skill, Analitik, dan Provider API, dengan Pengaturan tetap di kaki sidebar. Aplikasi membuka halaman Monitor. Monitor menampilkan angka proyek aktif, hambatan, menunggu persetujuan, laporan, agent aktif, dan perangkat terhubung, lalu kegiatan terdekat dari sesi dan proyek yang butuh perhatian. Beranda memegang rincian proyek, laporan, akun, provider, skill, dan grup.

Halaman Sesi berisi jadwal tim yang dikelompokkan per tanggal. Sesi bisa ditambah, diubah, dihapus, dan statusnya diganti cepat. Judul dan tanggal wajib diisi, jam boleh kosong. Halaman Analitik menampilkan kartu angka, grafik batang proyek per status, sesi per status, dan laporan per agent, keputusan Disetujui dan Minta revisi, lalu tabel per agent yang bisa digeser mendatar. Semua angka dihitung dari data di perangkat ini.

Tampilan menyesuaikan lebar jendela. Lebar 1440 memakai sidebar penuh, 1024 memakai sidebar ramping, 768 memakai rel ikon, dan 430 serta 360 memakai navigasi bawah melayang berisi Beranda, Monitor, Sesi, Skill, Analitik, dan Pengaturan. Enam tab sama lebar, pil hover dan pil aktif ukurannya sama untuk semua tab, ikon dan label tetap di tengah pil. Android memakai aturan yang sama untuk pil sentuh dan pil aktif. Pada lebar kecil kartu tampil satu kolom dan target sentuh minimal 44px.

## Android pendamping lewat QR pairing

KumpulMuse punya aplikasi Android pendamping di folder android. HP terhubung ke desktop lewat QR code seperti WhatsApp Web. Buka Pengaturan di desktop bagian Perangkat terhubung, tekan Tampilkan QR pairing, lalu pindai kode itu dari aplikasi Android. HP dan desktop perlu satu jaringan lokal yang sama, misalnya Wi-Fi yang sama.

Sesudah terhubung, Beranda di HP menampilkan proyek aktif, hambatan, menunggu persetujuan dengan tombol Setujui dan Minta revisi, dan laporan. Snapshot sinkron naik ke versi 2 dan membawa sesi serta daftar ringkas skill beserta pemakainya. Tab Grup dan Chat pribadi tersinkron dari desktop. Pesan dari HP diteruskan desktop ke agent yang dituju, balasannya kembali ke HP lewat sinkron yang sama.

Kode pairing berlaku 5 menit dan hanya bisa dipakai sekali. Sambungan berikutnya berjalan sendiri tanpa QR. Perangkat bisa dicabut dari Pengaturan desktop, sesudah itu HP harus memindai QR lagi. Pesan sinkron terenkripsi ujung ke ujung dengan kunci yang diturunkan dari pertukaran X25519 dan rahasia di QR. Sesi pairing di HP tersimpan terenkripsi Android Keystore, kunci sesi di desktop tersimpan di vault terenkripsi.

Sinkron tahap ini jalan di jaringan lokal. Tanpa server relay, HP di luar jaringan desktop tidak bisa menyambung.

## Berkas yang dilampirkan

Windows:

- `KumpulMuse-1.0.38-windows-x64-setup.exe` untuk pemasangan permanen di Windows. Pemasangan berjalan per pengguna tanpa hak admin, folder instalasi bisa dipilih, shortcut KumpulMuse dibuat di Desktop dan Start Menu, dan aplikasi terdaftar sebagai KumpulMuse di Settings lalu Apps sehingga bisa dihapus dari sana.
- `KumpulMuse-1.0.38-windows-x64.zip` berisi folder aplikasi untuk menjalankan tanpa pemasangan. Paket zip tidak membuat shortcut dan tidak muncul di daftar aplikasi Windows. Ekstrak dulu, lalu jalankan `KumpulMuse.exe` di dalamnya.

Linux:

- `KumpulMuse-1.0.38-linux-x64.AppImage` untuk menjalankan aplikasi langsung. Beri izin eksekusi dulu dengan `chmod +x`, lalu jalankan berkasnya.
- `KumpulMuse-1.0.38-linux-x64.deb` untuk pemasangan di Ubuntu dengan `sudo apt install ./KumpulMuse-1.0.38-linux-x64.deb`.

Android:

- APK debug KumpulMuse Android dibangun dari folder android. Pasang di HP, lalu hubungkan lewat QR pairing di Pengaturan desktop.

Berkas `KumpulMuse-1.0.38-SHA256SUMS.txt` berisi checksum untuk memeriksa keutuhan unduhan. Berkas `latest.yml` dan `latest-linux.yml` adalah metadata pembaruan untuk electron-updater.

## Catatan

Aplikasi belum ditandatangani secara digital. Windows SmartScreen dapat menampilkan peringatan pada pembukaan pertama. Pilih **More info**, lalu **Run anyway** hanya bila berkasnya berasal dari release ini.

Komputer harus menyala dan aplikasi harus terbuka agar relay bekerja. Provider lokal seperti Ollama juga harus jalan di komputer yang sama. Perubahan tampilan Muse dapat membuat kalibrasi relay perlu diulang.

Rilis ini disiapkan untuk pemakaian pribadi. Proyek asalnya adalah Muse Productive versi Mac milik Pian, dengan lisensi repo asal tertulis UNLICENSED. Jangan membagikan atau menjual rilis ini tanpa izin pemilik proyek asal.

## Peta jalan

Tahap berikutnya adalah server relay terenkripsi ujung ke ujung, supaya HP dan desktop bisa sinkron dari mana saja tanpa satu jaringan lokal. Relay hanya meneruskan pesan terenkripsi, isi percakapan tetap hanya terbaca di HP dan desktop pemiliknya.

Sesudah itu KumpulMuse diproduksi secara luas. Pekerjaannya meliputi repo publik, penandatanganan aplikasi Windows dan Mac, distribusi Android, dan izin pemilik proyek asal, karena lisensi proyek asal UNLICENSED dan pembagian ke publik butuh izin pemiliknya.

Ikon menu memakai Uicons by Flaticon dengan atribusi di Pengaturan bagian Tentang. Rinciannya ada di `ATRIBUSI-IKON.md`.
