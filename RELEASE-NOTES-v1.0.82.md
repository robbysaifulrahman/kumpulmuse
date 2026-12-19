# KumpulMuse v1.0.82

Versi ini menambahkan tombol pilihan pada balasan agent dan tombol Bersihkan kanban di kepala papan.

## Pilihan opsi di chat

Balasan agent yang meminta Bos memilih sekarang tampil dengan tombol pilihan di bawah pesan, di chat pribadi dan Grup Tim. Tombolnya berbentuk kotak garis putus putus bertumpuk, sama seperti pilihan pada Muse.

Agent menulis blok Pilihan di akhir balasan, tiap pilihan satu baris diawali strip atau nomor. Aplikasi mengurai blok itu menjadi tombol dan menyembunyikan daftar mentahnya dari teks pesan. Format ini diajarkan ke agent lewat konteks grup, chat pribadi, perintah kerja, dan system prompt Provider API, jadi akun Muse dan anggota Provider API sama sama bisa memberi pilihan.

Klik tombol mengirim teks pilihan itu sebagai pesan Bos ke chat yang sama. Di grup, teks pilihan diarahkan ke agent pemberi opsi dengan @Nama supaya aturan jawab grup tetap berlaku dan agent lain diam. Opsi terpilih ditandai centang, tombol lain nonaktif sesudah dipilih. Di Android tombol pilihan tampil dari snapshot, kliknya diteruskan ke desktop sebagai aksi pilih opsi. Mode lokal HP menandai pilihan dan mencatat pesan Bos lokal.

## Bersihkan kanban

Kepala papan Kanban punya tombol Bersihkan kanban dengan tiga pilihan. Bersihkan selesai saja menghapus kartu selesai. Bersihkan semua kartu menghapus seluruh kartu. Arsipkan semua memasukkan seluruh kartu ke arsip, bisa ditampilkan lagi lewat centang Tampilkan arsip.

Konfirmasi menyebut jumlah kartu tiap pilihan. Tugas berjalan yang ikut dibersihkan dihentikan dan agent diberi tahu berhenti lewat chat pribadi. Riwayat laporan tetap tersimpan.

Panah dropdown saringan Semua agent dan Semua proyek sekarang berjarak lega dari teks dan tepi kolom. Centang Tampilkan arsip sejajar tengah dengan teksnya dalam satu baris setinggi kolom saringan. Dropdown filter grup memakai jarak panah yang sama.

## Berkas

- `KumpulMuse-1.0.82-windows-x64-setup.exe` untuk pemasangan permanen di Windows.
- `KumpulMuse-1.0.82-windows-x64.zip` untuk menjalankan tanpa pemasangan.
- `KumpulMuse-1.0.82-linux-x64.AppImage` untuk menjalankan aplikasi langsung.
- `KumpulMuse-1.0.82-linux-x64.deb` untuk pemasangan di Ubuntu.
- `KumpulMuse-1.0.82-android-debug.apk` untuk dipasang menimpa versi sebelumnya di HP.
- Folder `server-relay` untuk dipasang di VPS.

## Catatan

Aplikasi belum ditandatangani secara digital. Windows SmartScreen dapat menampilkan peringatan pada pembukaan pertama. APK Android masih debug untuk pengujian.

Pemilik proyek asal sudah memberi izin perombakan. Lisensi MIT dan pengalihan repo ke publik menyusul sesudah semuanya aman, repo tetap privat untuk sekarang.
