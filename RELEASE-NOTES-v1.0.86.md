# KumpulMuse 1.0.86

Saling lempar diskusi dan tugas antar agent sekarang jalan.

Fungsinya: agent yang sedang menjawab bisa meneruskan pekerjaan ke agent lain dengan menyebut @Nama di balasannya. Aplikasi membaca sebutan itu, lalu mengirim konteks panggilan ke agent tujuan supaya agent itu menjawab di grup yang sama. Lempar balik ke koordinator jalan, lalu kembali lagi ke agent sebelumnya juga jalan. Agent lain tetap diam dan tidak menerima relay, jadi kuota tidak terpakai untuk agent yang tidak dipanggil.

Batas rantai enam panggilan dalam satu pesan Bos. Satu agent paling banyak dipanggil dua kali. Pasangan pemanggil dan sasaran dengan isi yang sama tidak diulang, jadi rantai agent ke agent tidak berputar tanpa isi baru.

Versi ini juga membawa Humanizer sebagai skill bawaan semua agent, putaran tool Provider API yang lebih panjang, laporan agent diteruskan ke agent berikutnya dengan berkas hasilnya, tombol Tambah tugas yang bisa diklik, README ringkas dengan gambar tampilan sekarang, dan lisensi MIT.
