# Muse Productive Robby

![Muse Productive Robby untuk Windows dan Linux](docs/images/banner.png)

Muse Productive Robby mengumpulkan beberapa akun Muse dalam satu aplikasi desktop untuk Windows dan Linux. Setiap akun punya ruang dan sesi login sendiri. Di ruang grup, Robby menulis satu pesan, aplikasi mengantarnya ke akun yang dituju lewat Mode Relay, lalu balasan tiap akun tampil kembali dalam satu feed.

Versi ini dibuat untuk pemakaian pribadi Robby. Anggota awalnya Mate, Nexa, Pepper, Ziggy, dan Elsa, dengan satu grup bernama Grup Robby.

## Tampilan aplikasi

Beranda menampilkan akun yang terdaftar dan ruang grup yang tersedia.

![Beranda Muse Productive Robby](docs/images/beranda.png)

Ruang Grup menampilkan anggota, topik, feed percakapan, dan kolom kirim pesan. Pesan pada gambar berikut adalah contoh untuk dokumentasi.

![Ruang Grup Robby](docs/images/ruang-grup.png)

## Fitur utama

- Sampai 10 akun Muse dalam satu aplikasi, masing-masing dengan partisi sesi browser sendiri.
- Login langsung di halaman Muse di dalam ruang akun. Aplikasi menyimpan sesi login di perangkat pengguna dan tidak menyimpan kata sandi.
- Grup chat dengan Mode Relay untuk mengantar pesan ke akun anggota dan mengumpulkan balasannya.
- Mention nama anggota untuk menanya akun tertentu. Pesan tanpa mention ditujukan ke semua anggota grup.
- Router agen ke agen yang bisa meneruskan balasan bermention ke anggota lain, dengan batas lompatan dan antar sebagai pengaman.
- Lampiran file, reaksi, balas kutip, titik status akun, dan panel jendela akun yang lebarnya bisa digeser.
- Pengatur unduhan dari browser akun, lengkap dengan dialog simpan dan notifikasi selesai.
- Mode Hub opsional untuk grup yang memakai server hub sendiri.

## Perbedaan dari versi Mac

Proyek ini berangkat dari Muse Productive versi Mac v1.0.34. Penyesuaian untuk Robby meliputi hal berikut.

- Paket Windows berupa installer NSIS, portable exe, dan zip.
- Paket Linux berupa AppImage dan deb untuk Ubuntu.
- Anggota awal diganti menjadi Mate, Nexa, Pepper, Ziggy, dan Elsa.
- Grup awal bernama Grup Robby dengan topik Koordinasi akun Muse Robby.
- Alamat hub dan token bawaan dikosongkan. Mode Relay menjadi jalur utama sejak aplikasi pertama dibuka.
- Teks unduhan dan notifikasi memakai bahasa netral untuk Windows dan Linux.
- Nama aplikasi menjadi Muse Productive Robby dengan appId tersendiri, sehingga datanya terpisah dari versi Mac.

Mesin relay, router, dan logika grup dipertahankan dari versi Mac. Perubahan difokuskan pada paket sistem operasi, data awal, dan teks yang menyebut Finder atau macOS.

## Pasang di Windows

1. Unduh installer `.exe`, portable `.exe`, atau paket `.zip` dari hasil build.
2. Jalankan installer atau portable langsung. Untuk paket zip, ekstrak dulu lalu jalankan `Muse Productive Robby.exe`.
3. Windows SmartScreen dapat menampilkan peringatan karena aplikasi belum ditandatangani secara digital. Pilih **More info**, lalu **Run anyway** hanya bila berkasnya berasal dari sumber yang Robby percaya.

## Pasang di Linux

AppImage:

```bash
chmod +x Muse-Productive-Robby-1.0.35-linux-x64.AppImage
./Muse-Productive-Robby-1.0.35-linux-x64.AppImage
```

Paket deb di Ubuntu:

```bash
sudo apt install ./Muse-Productive-Robby-1.0.35-linux-x64.deb
```

## Login dan kalibrasi Relay Grup

1. Buka ruang akun Mate, lalu login sendiri memakai akun Muse yang sesuai.
2. Di akun itu, buat atau buka side chat khusus bernama **Relay Grup**. Chat ini dipakai khusus untuk pesan relay grup.
3. Kembali ke aplikasi, klik **Kalibrasi relay**, lalu ikuti tiga langkahnya: klik kolom ketik, klik tombol kirim, dan klik satu balon balasan Muse.
4. Ulangi login dan kalibrasi untuk Nexa, Pepper, Ziggy, dan Elsa.
5. Buka **Grup Robby** dan kirim pesan uji pendek.

Kalibrasi menyimpan selector elemen chat untuk tiap akun. Teks balon percakapan tidak disimpan sebagai bagian dari kalibrasi.

## Cara pakai grup

Tulis pesan di composer Grup Robby, lalu tekan Enter atau klik **Kirim**. Aplikasi mengantar pesan ke chat Relay Grup tiap akun yang dituju dan menunggu balasannya. Balasan yang berhasil dibaca tampil di feed dengan nama anggota pengirimnya.

Mention mengatur siapa yang ditanya:

- `@Nexa` menanya Nexa saja.
- `@Nexa @Pepper` menanya dua akun itu.
- `@all` atau `@semua` menanya semua anggota.
- Pesan tanpa mention menanya semua anggota grup.

Tombol **Router** mengaktifkan penerusan balasan bermention antar anggota. Router mati secara bawaan. Nyalakan hanya bila Robby memang ingin balasan satu anggota diteruskan ke anggota lain secara berantai.

## Mode Hub opsional

Alamat hub dan token pada versi ini kosong. Mode Hub bekerja sesudah Robby memasang server hub sendiri yang kompatibel, lalu mengisi alamat dan tokennya di Pengaturan.

Selama Mode Hub menyala di satu grup, feed grup membaca dan menulis ke hub. Relay tetap dipakai untuk membangunkan akun anggota supaya mereka membaca konteks grup dan membalas di hub. Grup yang Mode Hubnya mati memakai relay biasa.

Jangan mengisi token hub milik orang lain. Token hub adalah kredensial server, simpan hanya di pengaturan aplikasi pada perangkat Robby.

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

`dist:win` membuat installer NSIS dan portable exe. `dist:linux` membuat AppImage dan deb. Hasil build masuk ke folder `dist/`.

Repo ini juga punya workflow GitHub Actions di `.github/workflows/build-windows-linux.yml`. Workflow itu memakai pemicu manual `workflow_dispatch`, jadi build berjalan sesudah dijalankan dari tab Actions. Hasilnya tersedia sebagai artefak Windows dan Linux pada run tersebut.

## Batas yang perlu diketahui

- Komputer harus menyala dan aplikasi harus terbuka agar relay bekerja.
- Relay membaca tampilan chat Muse. Perubahan tampilan Muse dapat membuat kalibrasi perlu diulang.
- Balasan akun membutuhkan waktu. Anggota yang belum menjawab dalam batas waktu akan dicatat di feed, lalu ronde tetap lanjut.
- Aplikasi belum ditandatangani secara digital. SmartScreen di Windows dapat menampilkan peringatan pada pembukaan pertama.
- Sesi login tersimpan di perangkat pengguna. Siapa pun yang bisa membuka aplikasi dan profil pengguna sistem operasi itu dapat memakai sesi yang masih login.
- Mode Hub membutuhkan server sendiri. Tanpa server itu, pakai Mode Relay.

## Asal proyek dan pemakaian

Muse Productive Robby adalah port Windows dan Linux dari proyek Muse Productive versi Mac milik Pian, yang tersedia di https://github.com/pianpilova-web/Muse-Productive. Lisensi repo asal tertulis UNLICENSED. Versi Robby ini disiapkan untuk pemakaian pribadi, jadi jangan membagikan atau menjualnya tanpa izin pemilik proyek asal.

Aplikasi ini independen dan tidak berafiliasi dengan Meta. Nama Muse merujuk pada layanan akun yang dibuka pengguna di dalam aplikasi.
