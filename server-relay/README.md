# Relay online KumpulMuse

Relay ini meneruskan sinkron antara KumpulMuse desktop dan HP Android lewat internet. HP bisa terhubung dari jaringan mana pun, tidak perlu satu Wi-Fi dengan desktop.

Pesan desktop dan HP terenkripsi ujung ke ujung dengan kunci sesi pairing. Relay hanya melihat token ruang, peran desktop atau HP, ukuran bingkai, dan waktu sambung. Isi chat, snapshot, dan gambar tidak bisa dibaca di server relay. Relay tidak menyimpan apa pun ke disk.

## Kebutuhan

- VPS kecil, kelas 1 vCPU dan 512 MB sampai 1 GB RAM sudah cukup untuk pemakaian pribadi.
- Domain atau subdomain, contoh `relay.contoh.com`, diarahkan ke VPS.
- Node.js 18 atau lebih baru.
- Reverse proxy HTTPS, contohnya Caddy atau nginx, supaya alamat relay menjadi `wss://relay.contoh.com/relay`.

Biaya perkiraan: VPS kelas kecil umumnya sekitar US$4 sampai US$6 per bulan, atau sekitar Rp50 ribu sampai Rp100 ribu per bulan di penyedia lokal. Domain sekitar Rp150 ribu sampai Rp250 ribu per tahun bila belum punya. Trafik relay kecil karena isinya snapshot dan pesan teks terenkripsi, gambar lampiran dibatasi ukuran snapshot yang sudah ada.

## Pasang di VPS

Salin folder `server-relay` ke VPS, lalu jalankan:

```bash
cd server-relay
node relay.js
```

Relay jalan di port 47833. Cek dari VPS yang sama:

```bash
curl http://127.0.0.1:47833/sehat
```

Jawaban sehat berbentuk JSON dengan `ok: true`, jumlah ruang, dan jumlah koneksi.

Supaya relay hidup lagi sesudah VPS mulai ulang, jalankan sebagai layanan systemd. Contoh berkas `/etc/systemd/system/kumpulmuse-relay.service`:

```ini
[Unit]
Description=Relay online KumpulMuse
After=network.target

[Service]
WorkingDirectory=/opt/kumpulmuse-relay
ExecStart=/usr/bin/node relay.js
Environment=PORT=47833
Restart=on-failure
User=www-data

[Install]
WantedBy=multi-user.target
```

Aktifkan dengan:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now kumpulmuse-relay
sudo systemctl status kumpulmuse-relay
```

Sesuaikan `WorkingDirectory` dan jalur Node dengan VPS kamu.

## Domain dan HTTPS

Alamat relay yang dimasukkan ke aplikasi berbentuk `wss://relay.contoh.com/relay`. Huruf s pada wss berarti sambungan terenkripsi TLS, sama seperti https. Relay sendiri bicara WebSocket biasa di port lokal, reverse proxy yang mengurus sertifikat HTTPS.

Contoh Caddy, sertifikat HTTPS dibuat otomatis:

```text
relay.contoh.com {
    reverse_proxy 127.0.0.1:47833
}
```

Contoh nginx:

```nginx
server {
    listen 443 ssl;
    server_name relay.contoh.com;

    ssl_certificate /etc/letsencrypt/live/relay.contoh.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/relay.contoh.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:47833;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_read_timeout 3600s;
    }
}
```

Port 47833 tidak perlu dibuka ke internet bila reverse proxy jalan di VPS yang sama. Cukup port 80 dan 443 yang terbuka.

## Variabel lingkungan

- `PORT`, port relay. Bawaan 47833.
- `HOST`, alamat dengar. Bawaan 0.0.0.0. Isi 127.0.0.1 bila hanya reverse proxy lokal yang boleh masuk.
- `MAKS_PESAN_BYTE`, batas ukuran satu bingkai. Bawaan 8388608, yaitu 8 MB.
- `MAKS_RUANG`, batas jumlah ruang aktif. Bawaan 1000.
- `MAKS_KONEKSI`, batas jumlah koneksi. Bawaan 4000.

## Sambungkan aplikasi

1. Di KumpulMuse desktop, buka Pengaturan bagian Relay online.
2. Isi alamat relay, contoh `wss://relay.contoh.com/relay`, lalu tekan Hubungkan relay.
3. Status berubah terhubung. Alamat tersimpan dan sambungan hidup lagi saat aplikasi dibuka.
4. Tekan Tampilkan QR pairing di bagian Perangkat terhubung, lalu pindai dari HP. QR membawa alamat relay, jadi HP langsung tahu jalurnya.
5. HP yang sudah terpasang sebelum relay ada perlu pairing ulang sekali supaya alamat relay tersimpan di HP.

Bila relay mati atau desktop belum masuk ruang relay, HP jatuh ke sinkron jaringan lokal. Status koneksi di HP menyebut jalur yang dipakai, relay online atau jaringan lokal.

## Catatan keamanan

Token ruang diturunkan dari rahasia pairing dan kunci sesi, jadi pihak lain tidak bisa menebak ruang kamu dari alamat relay saja. Pairing tetap dilindungi kode sekali pakai, bukti HMAC, dan pertukaran kunci X25519 seperti jalur lokal. Relay yang disusupi pihak lain tetap tidak bisa membaca isi pesan, paling jauh bisa memutus atau menahan bingkai. Jaga VPS dan domain tetap aman seperti server pribadi lain.
