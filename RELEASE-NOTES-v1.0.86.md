# KumpulMuse 1.0.86

Saling lempar diskusi dan tugas antar agent sekarang jalan.

Balasan agent mana pun yang menyebut @Nama memicu agent itu menjawab di grup. Lempar balik ke koordinator jalan, lalu kembali lagi ke agent sebelumnya juga jalan, contohnya Mate ke Ciora ke Mate ke Ciora. Agent lain tetap diam dan tidak menerima relay.

Batas rantai enam panggilan dalam satu pesan Bos. Satu agent paling banyak dipanggil dua kali. Pasangan pemanggil dan sasaran dengan isi yang sama tidak diulang, jadi rantai tidak berputar tanpa isi baru.

Uji bel distabilkan dan lulus berulang lokal. Kegagalan workflow GitHub sebelumnya berasal dari berkas uji lama di repo yang belum mengikuti sumber final.
