'use strict';
/* Uji sinkron perangkat: pairing QR sekali pakai, kedaluwarsa,
 * enkripsi ujung ke ujung, sambung ulang, pencabutan, dan
 * penolakan perangkat tidak dikenal. Klien tiruan di sini
 * meniru aplikasi Android persis pada rumus kriptografinya. */
const assert = require('assert');
const net = require('net');
const crypto = require('crypto');
const Sinkron = require('../src/sinkron');

function vaultMemori() {
  const isi = {};
  return {
    ambil: (id) => isi[id] || '',
    simpan: (id, teks) => { isi[id] = teks; },
    hapus: (id) => { delete isi[id]; },
    isi
  };
}

/* Klien WebSocket mentah: handshake HTTP lalu bingkai termasking
 * seperti klien sungguhan. Semua teks mentah yang lewat dicatat
 * supaya uji bisa membuktikan isi pesan tidak terbaca polos. */
class KlienTiruan {
  constructor(port) {
    this.port = port;
    this.pengurai = new Sinkron.PenguraiWs();
    this.antrean = [];
    this.penunggu = [];
    this.mentah = '';
  }
  sambung() {
    return new Promise((resolve, reject) => {
      const kunci = crypto.randomBytes(16).toString('base64');
      this.socket = net.connect(this.port, '127.0.0.1', () => {
        this.socket.write(
          'GET /sinkron HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\n' +
          'Connection: Upgrade\r\nSec-WebSocket-Key: ' + kunci +
          '\r\nSec-WebSocket-Version: 13\r\n\r\n');
      });
      let kepalaSelesai = false;
      let sisaKepala = Buffer.alloc(0);
      this.socket.on('data', (chunk) => {
        this.mentah += chunk.toString('utf8');
        if (!kepalaSelesai) {
          sisaKepala = Buffer.concat([sisaKepala, chunk]);
          const batas = sisaKepala.indexOf('\r\n\r\n');
          if (batas < 0) return;
          assert.ok(sisaKepala.subarray(0, batas).toString().includes('101'), 'upgrade WebSocket diterima');
          kepalaSelesai = true;
          chunk = sisaKepala.subarray(batas + 4);
          resolve();
          if (!chunk.length) return;
        }
        this.pengurai.umpan(chunk).forEach((k) => {
          if (k.jenis !== 'teks') return;
          const pesan = JSON.parse(k.teks);
          const penunggu = this.penunggu.shift();
          if (penunggu) penunggu(pesan);
          else this.antrean.push(pesan);
        });
      });
      this.socket.on('error', reject);
    });
  }
  kirim(objek) {
    const isi = Buffer.from(JSON.stringify(objek), 'utf8');
    const mask = crypto.randomBytes(4);
    let kepala;
    if (isi.length < 126) kepala = Buffer.from([0x81, 0x80 | isi.length]);
    else if (isi.length < 65536) {
      kepala = Buffer.alloc(4);
      kepala[0] = 0x81; kepala[1] = 0x80 | 126; kepala.writeUInt16BE(isi.length, 2);
    } else {
      kepala = Buffer.alloc(10);
      kepala[0] = 0x81; kepala[1] = 0x80 | 127; kepala.writeBigUInt64BE(BigInt(isi.length), 2);
    }
    const termasking = Buffer.from(isi);
    for (let i = 0; i < termasking.length; i++) termasking[i] ^= mask[i % 4];
    this.socket.write(Buffer.concat([kepala, mask, termasking]));
  }
  terima() {
    if (this.antrean.length) return Promise.resolve(this.antrean.shift());
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('pesan tidak datang')), 4000);
      this.penunggu.push((p) => { clearTimeout(timer); resolve(p); });
    });
  }
  tutup() { try { this.socket.destroy(); } catch (err) { /* abaikan */ } }
}

async function utama() {
  const vault = vaultMemori();
  let daftarTersimpan = [];
  const aksiMasuk = [];
  let waktu = 1700000000000;
  const server = new Sinkron.ServerSinkron({
    vault,
    port: 0,
    sekarang: () => waktu,
    muatPerangkat: () => daftarTersimpan,
    simpanPerangkat: (d) => { daftarTersimpan = d; },
    ambilSnapshot: () => ({
      projects: [{ id: 1, nama: 'Proyek rahasia sinkron', status: 'menunggu' }],
      reports: []
    }),
    onAksi: (perangkat, pesan) => aksiMasuk.push({ perangkat, pesan })
  });
  const port = await server.mulai();
  assert.ok(port > 0, 'server sinkron jalan di port bebas');

  /* QR berisi alamat, kode, rahasia, kunci publik desktop. */
  const qr = server.buatKodePasang();
  const muatan = JSON.parse(qr.teksQr);
  assert.strictEqual(muatan.app, 'kumpulmuse');
  assert.ok(muatan.url.startsWith('ws://'), 'QR berisi alamat WebSocket');
  assert.ok(muatan.kode.length >= 8, 'QR berisi kode pairing');
  assert.strictEqual(Buffer.from(muatan.rahasia, 'base64').length, 32, 'rahasia QR 32 byte');
  assert.strictEqual(Buffer.from(muatan.kunciPublikDesktop, 'base64').length, 32, 'kunci publik desktop 32 byte');
  assert.strictEqual(muatan.kedaluwarsa - waktu, Sinkron.UMUR_KODE_MS, 'kode berlaku 5 menit');

  /* Perangkat tidak dikenal ditolak sebelum pairing. */
  const asing = new KlienTiruan(port);
  await asing.sambung();
  asing.kirim({ jenis: 'aksi', aksi: 'kirim-grup', teks: 'halo' });
  const tolakAsing = await asing.terima();
  assert.strictEqual(tolakAsing.jenis, 'galat', 'perangkat tidak dikenal ditolak');
  asing.tutup();

  /* Kode salah ditolak, kode benar tetap bisa dipakai sesudahnya. */
  const pasanganHp = Sinkron.buatPasanganKunci();
  const kunciPublikHpB64 = pasanganHp.publik.toString('base64');
  const salah = new KlienTiruan(port);
  await salah.sambung();
  salah.kirim({
    jenis: 'pasang', kode: 'SALAH123', namaPerangkat: 'HP uji',
    kunciPublikPerangkat: kunciPublikHpB64,
    bukti: Sinkron.buktiPasang(Buffer.from(muatan.rahasia, 'base64'), 'SALAH123', kunciPublikHpB64)
  });
  assert.strictEqual((await salah.terima()).jenis, 'galat', 'kode pairing salah ditolak');
  salah.tutup();

  /* Pairing benar: kunci sesi sama di kedua sisi, snapshot
   * datang terenkripsi dan tidak terbaca polos di jaringan. */
  const hp = new KlienTiruan(port);
  await hp.sambung();
  hp.kirim({
    jenis: 'pasang', kode: muatan.kode, namaPerangkat: 'HP uji',
    kunciPublikPerangkat: kunciPublikHpB64,
    bukti: Sinkron.buktiPasang(Buffer.from(muatan.rahasia, 'base64'), muatan.kode, kunciPublikHpB64)
  });
  const bersamaHp = Sinkron.rahasiaBersama(
    pasanganHp.privat, Buffer.from(muatan.kunciPublikDesktop, 'base64'));
  const kunciSesiHp = Sinkron.turunkanKunciSesi(
    bersamaHp, Buffer.from(muatan.rahasia, 'base64'), muatan.kode);
  const pasangOkBingkai = await hp.terima();
  assert.strictEqual(pasangOkBingkai.jenis, 'enkripsi', 'balasan pairing terenkripsi');
  const pasangOk = Sinkron.dekripsiPesan(kunciSesiHp, pasangOkBingkai);
  assert.strictEqual(pasangOk.jenis, 'pasang-ok');
  assert.ok(pasangOk.deviceId, 'desktop memberi id perangkat');
  const snapshotBingkai = await hp.terima();
  const snapshot = Sinkron.dekripsiPesan(kunciSesiHp, snapshotBingkai);
  assert.strictEqual(snapshot.jenis, 'snapshot');
  assert.strictEqual(snapshot.snapshot.projects[0].nama, 'Proyek rahasia sinkron');
  assert.ok(!hp.mentah.includes('Proyek rahasia sinkron'),
    'isi snapshot tidak terbaca polos di jaringan');
  assert.strictEqual(server.daftarPerangkat().length, 1, 'perangkat tercatat');
  assert.strictEqual(server.daftarPerangkat()[0].terhubung, true, 'perangkat terhubung');

  /* Kode yang sama tidak bisa dipakai dua kali. */
  const ulangan = new KlienTiruan(port);
  await ulangan.sambung();
  ulangan.kirim({
    jenis: 'pasang', kode: muatan.kode, namaPerangkat: 'HP kedua',
    kunciPublikPerangkat: kunciPublikHpB64,
    bukti: Sinkron.buktiPasang(Buffer.from(muatan.rahasia, 'base64'), muatan.kode, kunciPublikHpB64)
  });
  assert.strictEqual((await ulangan.terima()).jenis, 'galat', 'kode pairing sekali pakai');
  ulangan.tutup();

  /* Aksi dari HP diteruskan, pesan polos sesudah pairing ditolak. */
  hp.kirim(Object.assign(
    Sinkron.enkripsiPesan(kunciSesiHp, { jenis: 'aksi', aksi: 'putuskan', projectId: 1, keputusan: 'setujui' }),
    {}));
  await new Promise((r) => setTimeout(r, 150));
  assert.strictEqual(aksiMasuk.length, 1, 'aksi HP diteruskan ke desktop');
  assert.strictEqual(aksiMasuk[0].pesan.aksi, 'putuskan');
  hp.kirim({ jenis: 'aksi', aksi: 'kirim-grup', teks: 'polos' });
  assert.strictEqual((await hp.terima()).jenis, 'galat', 'pesan polos sesudah pairing ditolak');
  hp.tutup();
  await new Promise((r) => setTimeout(r, 100));

  /* Sambung ulang dengan kunci sesi tersimpan, tanpa QR lagi. */
  const hp2 = new KlienTiruan(port);
  await hp2.sambung();
  hp2.kirim(Object.assign(
    Sinkron.enkripsiPesan(kunciSesiHp, { jenis: 'sambung' }),
    { deviceId: pasangOk.deviceId }));
  const sambungOk = Sinkron.dekripsiPesan(kunciSesiHp, await hp2.terima());
  assert.strictEqual(sambungOk.jenis, 'sambung-ok', 'sambung ulang diterima');
  const snapshot2 = Sinkron.dekripsiPesan(kunciSesiHp, await hp2.terima());
  assert.strictEqual(snapshot2.jenis, 'snapshot', 'snapshot dikirim lagi sesudah sambung ulang');
  hp2.tutup();
  await new Promise((r) => setTimeout(r, 100));

  /* Sesudah dicabut, kunci sesi lama tidak berlaku lagi. */
  assert.strictEqual(server.cabutPerangkat(pasangOk.deviceId), true, 'perangkat dicabut');
  assert.strictEqual(server.daftarPerangkat().length, 0, 'daftar perangkat kosong');
  const hp3 = new KlienTiruan(port);
  await hp3.sambung();
  hp3.kirim(Object.assign(
    Sinkron.enkripsiPesan(kunciSesiHp, { jenis: 'sambung' }),
    { deviceId: pasangOk.deviceId }));
  assert.strictEqual((await hp3.terima()).jenis, 'galat', 'perangkat dicabut ditolak');
  hp3.tutup();

  /* Kode kedaluwarsa ditolak. */
  const qr2 = server.buatKodePasang();
  const muatan2 = JSON.parse(qr2.teksQr);
  waktu += Sinkron.UMUR_KODE_MS + 1000;
  const hp4 = new KlienTiruan(port);
  await hp4.sambung();
  hp4.kirim({
    jenis: 'pasang', kode: muatan2.kode, namaPerangkat: 'HP telat',
    kunciPublikPerangkat: kunciPublikHpB64,
    bukti: Sinkron.buktiPasang(Buffer.from(muatan2.rahasia, 'base64'), muatan2.kode, kunciPublikHpB64)
  });
  const tolakTelat = await hp4.terima();
  assert.strictEqual(tolakTelat.jenis, 'galat', 'kode kedaluwarsa ditolak');
  assert.ok(tolakTelat.pesan.includes('kedaluwarsa'), 'pesan kedaluwarsa jelas');
  hp4.tutup();

  /* Kunci privat desktop tersimpan di vault, tidak di daftar
   * perangkat yang tampil ke renderer. */
  assert.ok(vault.isi['sinkron-kunci-desktop'], 'kunci privat desktop di vault');
  assert.ok(!JSON.stringify(daftarTersimpan).includes(vault.isi['sinkron-kunci-desktop']),
    'kunci privat tidak masuk daftar perangkat');

  server.berhenti();
  console.log('SEMUA TES SINKRON LOLOS: QR berisi alamat kode rahasia dan kunci publik, kode sekali pakai dan kedaluwarsa 5 menit, perangkat asing dan kode salah ditolak, snapshot terenkripsi AES-256-GCM tidak terbaca polos, aksi HP diteruskan, sambung ulang tanpa QR, perangkat dicabut ditolak.');
}

utama().catch((err) => {
  console.error('TES SINKRON GAGAL:', err && err.stack || err);
  process.exit(1);
});
