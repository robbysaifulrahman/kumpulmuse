# KumpulMuse v1.0.80

Versi ini memperbaiki panggilan antar agent di Grup Tim. Bos menulis @mate panggil agent elsa, Mate menjawab @Elsa dipanggil Bos, sekarang Elsa benar-benar menerima panggilan itu dan menjawab di grup.

## Panggilan berantai

Balasan koordinator Mate yang menyebut @Nama meneruskan panggilan ke agent tersebut, lengkap dengan konteks pesan Bos. Agent yang dipanggil menjawab di grup sesuai perannya, agent lain tetap diam dan tidak menerima relay.

Agent yang dipanggil boleh memanggil satu agent berikutnya. Rantai berhenti sesudah dua agent yang dipanggil dalam satu pesan Bos, dan agent yang sudah terlibat tidak dipanggil lagi.

Bos menyebut dua @Nama sekaligus, keduanya menjawab.

## Berkas

- `KumpulMuse-1.0.80-windows-x64-setup.exe` untuk pemasangan permanen di Windows.
- `KumpulMuse-1.0.80-windows-x64.zip` untuk menjalankan tanpa pemasangan.
- `KumpulMuse-1.0.80-linux-x64.AppImage` untuk menjalankan aplikasi langsung.
- `KumpulMuse-1.0.80-linux-x64.deb` untuk pemasangan di Ubuntu.
- `KumpulMuse-1.0.80-android-debug.apk` untuk dipasang menimpa versi sebelumnya di HP.
- Folder `server-relay` untuk dipasang di VPS.

## Catatan

Aplikasi belum ditandatangani secara digital. Windows SmartScreen dapat menampilkan peringatan pada pembukaan pertama. APK Android masih debug untuk pengujian.

Pemilik proyek asal sudah memberi izin perombakan. Lisensi MIT dan pengalihan repo ke publik menyusul sesudah semuanya aman, repo tetap privat untuk sekarang.
