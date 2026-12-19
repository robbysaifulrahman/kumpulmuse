# KumpulMuse v1.0.84

Versi ini memasang skill Humanizer ke semua agent dan memperbaiki putaran tool Provider API.

## Humanizer untuk semua agent

Humanizer kini skill bawaan aplikasi. Agent yang sudah ada dan agent baru langsung memakainya, akun Muse maupun anggota Provider API. Isinya ringkasan operasional Humanizer 4.0.0: tanpa dash panjang, langsung ke inti, ritme alami, tanpa inflasi dan bahasa iklan, format seperlunya, tanpa sisa chatbot, dan hormat pada konteks pembaca.

Akun Muse menerima Humanizer sebagai konteks di awal pesan relay pertama sesudah versi ini dibuka, lalu hanya dikirim ulang bila skill berubah. Anggota Provider API menerimanya sebagai system prompt pada tiap panggilan.

Menu Skill menampilkan Humanizer dengan tanda Bawaan dan daftar agent pemakainya. Lepas Humanizer dari satu agent lewat tombol Atur skill pada agent itu. Pilihan lepas itu dihormati sesudahnya, aplikasi tidak memasangnya lagi sendiri. Centang lagi di tempat yang sama bila mau memasangnya kembali.

## Putaran tool Provider API

Batas putaran tool anggota Provider API naik dari empat menjadi dua belas panggilan tool sungguhan. Balasan provider tanpa tool tidak ikut dihitung. Sesudah berkas hasil tertulis, agent diminta menulis laporan akhir tanpa memanggil tool lagi, jadi laporan tidak tertahan di tengah jalan. Bila batas tetap tercapai, aplikasi menyusun laporan sementara dari hasil tool terakhir dengan format Tugas, Hasil, Hambatan, Langkah berikutnya.

Hasil tool di chat pribadi tampil sebagai catatan sistem ringkas. Hasil tool tidak lagi tampil sebagai pesan Bos. Isi penuhnya tetap dikirim ke agent.

Pesan batas tool hanya tampil sekali per tugas. Sesudah itu tugas berhenti dengan laporan sementara, hasil tool atau pesan yang sama tidak memicu putaran baru.

Rantai rencana jalan berurutan. Tugas selesai atau laporan sementara agent pertama meneruskan tugas berikutnya ke agent sasaran sesuai rencana, berkas hasil agent pertama menjadi bahan agent berikutnya, dan kartu kanbannya bergerak ke Sedang dikerjakan.

## Berkas

- `KumpulMuse-1.0.84-windows-x64-setup.exe` untuk pemasangan permanen di Windows.
- `KumpulMuse-1.0.84-windows-x64.zip` untuk menjalankan tanpa pemasangan.
- `KumpulMuse-1.0.84-linux-x64.AppImage` untuk menjalankan aplikasi langsung.
- `KumpulMuse-1.0.84-linux-x64.deb` untuk pemasangan di Ubuntu.
- `KumpulMuse-1.0.84-android-debug.apk` untuk dipasang menimpa versi sebelumnya di HP.
- Folder `server-relay` untuk dipasang di VPS.

## Catatan

Aplikasi belum ditandatangani secara digital. Windows SmartScreen dapat menampilkan peringatan pada pembukaan pertama. APK Android masih debug untuk pengujian.

Pemilik proyek asal sudah memberi izin perombakan. Lisensi MIT dan pengalihan repo ke publik menyusul sesudah semuanya aman, repo tetap privat untuk sekarang.
