# Muse Productive Robby 1.0.35

Versi Windows dan Linux untuk pemakaian pribadi Robby. Aplikasi ini menggabungkan beberapa akun Muse dalam satu grup chat. Mode Relay adalah jalur utama dan tidak membutuhkan server hub.

## Pasang di Windows

1. Unduh berkas portable `.exe`, atau paket `.zip` lalu ekstrak isinya.
2. Jalankan portable langsung, atau jalankan `Muse Productive Robby.exe` dari folder hasil ekstrak zip.
3. Windows SmartScreen dapat menampilkan peringatan karena aplikasi belum ditandatangani secara digital. Pilih **More info**, lalu **Run anyway** hanya bila berkasnya berasal dari release repo ini dan namanya sesuai.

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

## Login dan kalibrasi

1. Anggota awal adalah Mate, Nexa, Pepper, Ziggy, dan Elsa.
2. Buka ruang tiap akun, lalu login sendiri memakai akun Muse yang sesuai. Aplikasi tidak meminta kata sandi di luar halaman login Muse.
3. Di tiap akun, buat atau buka side chat khusus bernama **Relay Grup**.
4. Klik **Kalibrasi relay**, lalu ikuti tiga langkah klik kolom ketik, tombol kirim, dan satu balon balasan Muse.
5. Ulangi untuk semua akun yang akan dipakai.
6. Buka **Grup Robby**, kirim pesan uji pendek. Tanpa mention berarti semua anggota ditanya. Mention nama berarti hanya anggota itu yang ditanya.

Akun tambahan sampai total 10 bisa ditambah lokal tanpa hub. Login dan kalibrasi tetap dilakukan per akun.

## Mode Hub

Alamat hub dan token bawaan kosong. Mode Hub hanya bekerja bila Robby memasang server hub sendiri yang kompatibel, lalu mengisi alamat dan tokennya di Pengaturan. Jangan mengisi token hub milik orang lain.

## Catatan

Komputer harus menyala dan aplikasi harus terbuka agar relay bekerja. Tampilan Muse yang berubah dapat membuat kalibrasi perlu diulang. Hasil build ini untuk pemakaian pribadi dan belum ditandatangani secara digital.
