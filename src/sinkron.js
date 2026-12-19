'use strict';
/*
 * Sinkron perangkat KumpulMuse (1.0.38): HP Android terhubung ke
 * desktop lewat QR code, pola WhatsApp Web. Desktop menjalankan
 * server WebSocket di jaringan lokal. QR berisi alamat server,
 * kode pairing sekali pakai yang kedaluwarsa dalam 5 menit,
 * rahasia pairing, dan kunci publik desktop.
 *
 * Keamanan:
 * - Kode pairing sekali pakai dan kedaluwarsa. Lima percobaan
 *   gagal membatalkan kode itu.
 * - Kunci sesi diturunkan dari pertukaran X25519 antara desktop
 *   dan HP, dicampur rahasia dari QR, lewat HKDF SHA-256.
 * - Semua pesan sesudah pairing terenkripsi AES-256-GCM dengan
 *   kunci sesi itu. Di jaringan hanya terlihat iv dan ciphertext.
 * - Perangkat tidak dikenal ditolak. Perangkat yang dicabut
 *   kehilangan kunci sesinya dan tidak bisa menyambung lagi.
 * - Kunci privat desktop dan kunci sesi perangkat tersimpan di
 *   vault terenkripsi proses main, tidak pernah ke renderer.
 *
 * Jalur sambungan ada dua. Jaringan lokal langsung ke server
 * WebSocket desktop. Relay online (1.0.54) meneruskan bingkai
 * terenkripsi yang sama lewat server relay di folder
 * server-relay, jadi HP bisa menyambung dari jaringan mana
 * pun. Server relay tidak punya kunci sesi dan tidak bisa
 * membaca isi pesan. Token ruang relay diturunkan dari
 * rahasia pairing untuk ruang pasangan, dan dari kunci sesi
 * untuk ruang perangkat yang sudah terpasang.
 *
 * Modul Node murni supaya bisa diuji headless dengan klien tiruan.
 */
const http = require('http');
const crypto = require('crypto');
const os = require('os');

const PORT_BAWAAN = 47832;
const UMUR_KODE_MS = 5 * 60 * 1000;
const MAKS_GAGAL_PASANG = 5;
const MAKS_PAYLOAD = 8 * 1024 * 1024;

/* ---------- Kriptografi ---------- */

const SPKI_X25519 = Buffer.from('302a300506032b656e032100', 'hex');
const PKCS8_X25519 = Buffer.from('302e020100300506032b656e04220420', 'hex');

function kunciPublikMentah(keyObject) {
  const der = keyObject.export({ type: 'spki', format: 'der' });
  return der.subarray(der.length - 32);
}
function imporKunciPublik(mentah) {
  return crypto.createPublicKey({
    key: Buffer.concat([SPKI_X25519, Buffer.from(mentah)]),
    format: 'der', type: 'spki'
  });
}
function imporKunciPrivat(mentah) {
  return crypto.createPrivateKey({
    key: Buffer.concat([PKCS8_X25519, Buffer.from(mentah)]),
    format: 'der', type: 'pkcs8'
  });
}
function buatPasanganKunci() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('x25519');
  const privatDer = privateKey.export({ type: 'pkcs8', format: 'der' });
  return {
    publik: kunciPublikMentah(publicKey),
    privat: privatDer.subarray(privatDer.length - 32)
  };
}
function rahasiaBersama(privatMentah, publikMentahLawan) {
  return crypto.diffieHellman({
    privateKey: imporKunciPrivat(privatMentah),
    publicKey: imporKunciPublik(publikMentahLawan)
  });
}
/* Kunci sesi AES-256: HKDF SHA-256 atas rahasia bersama X25519
 * dicampur rahasia QR, garam kode pairing. Android menurunkan
 * kunci yang sama dengan rumus persis ini. */
function turunkanKunciSesi(rahasiaBersamaBuf, rahasiaQr, kode) {
  return Buffer.from(crypto.hkdfSync(
    'sha256',
    Buffer.concat([Buffer.from(rahasiaBersamaBuf), Buffer.from(rahasiaQr)]),
    Buffer.from(String(kode), 'utf8'),
    Buffer.from('kumpulmuse-sinkron-v1', 'utf8'),
    32
  ));
}
function buktiPasang(rahasiaQr, kode, kunciPublikPerangkatB64) {
  return crypto.createHmac('sha256', Buffer.from(rahasiaQr))
    .update(String(kode) + '.' + String(kunciPublikPerangkatB64))
    .digest('base64');
}
function enkripsiPesan(kunciSesi, objek) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', kunciSesi, iv);
  const isi = Buffer.concat([
    cipher.update(Buffer.from(JSON.stringify(objek), 'utf8')),
    cipher.final()
  ]);
  const data = Buffer.concat([isi, cipher.getAuthTag()]);
  return { jenis: 'enkripsi', iv: iv.toString('base64'), data: data.toString('base64') };
}
function dekripsiPesan(kunciSesi, bingkai) {
  const iv = Buffer.from(String(bingkai.iv || ''), 'base64');
  const data = Buffer.from(String(bingkai.data || ''), 'base64');
  if (iv.length !== 12 || data.length < 17) throw new Error('bingkai enkripsi tidak valid');
  const decipher = crypto.createDecipheriv('aes-256-gcm', kunciSesi, iv);
  decipher.setAuthTag(data.subarray(data.length - 16));
  const isi = Buffer.concat([
    decipher.update(data.subarray(0, data.length - 16)),
    decipher.final()
  ]);
  return JSON.parse(isi.toString('utf8'));
}
/* Token ruang relay: HMAC SHA-256 hex. Ruang pasangan memakai
 * rahasia QR, ruang perangkat memakai kunci sesi. Android
 * menurunkan token yang sama dengan rumus persis ini. */
function tokenRuangPasangan(rahasiaQr) {
  return crypto.createHmac('sha256', Buffer.from(rahasiaQr))
    .update('kumpulmuse-relay-pasangan-v1').digest('hex');
}
function tokenRuangPerangkat(kunciSesi) {
  return crypto.createHmac('sha256', Buffer.from(kunciSesi))
    .update('kumpulmuse-relay-ruang-v1').digest('hex');
}
function samaAman(a, b) {
  const ba = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

/* ---------- Alamat jaringan lokal ---------- */

function pilihAlamatLan(antarmuka) {
  const daftar = antarmuka || os.networkInterfaces();
  const kandidat = [];
  Object.values(daftar).forEach((entri) => {
    (entri || []).forEach((e) => {
      if (e.family === 'IPv4' && !e.internal) kandidat.push(e.address);
    });
  });
  const privat = kandidat.find((a) =>
    a.startsWith('192.168.') || a.startsWith('10.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(a));
  return privat || kandidat[0] || '127.0.0.1';
}

/* ---------- WebSocket minimal (RFC 6455) ---------- */

function terimaKunciWs(kunciKlien) {
  return crypto.createHash('sha1')
    .update(String(kunciKlien) + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');
}
function bingkaiWs(teks) {
  const isi = Buffer.from(teks, 'utf8');
  let kepala;
  if (isi.length < 126) {
    kepala = Buffer.from([0x81, isi.length]);
  } else if (isi.length < 65536) {
    kepala = Buffer.alloc(4);
    kepala[0] = 0x81; kepala[1] = 126; kepala.writeUInt16BE(isi.length, 2);
  } else {
    kepala = Buffer.alloc(10);
    kepala[0] = 0x81; kepala[1] = 127; kepala.writeBigUInt64BE(BigInt(isi.length), 2);
  }
  return Buffer.concat([kepala, isi]);
}
/* Pengurai bingkai klien: menangani masking, fragmentasi,
 * ping, dan close. Mengembalikan daftar kejadian utuh. */
class PenguraiWs {
  constructor() { this.sisa = Buffer.alloc(0); this.fragmen = []; }
  umpan(chunk) {
    this.sisa = Buffer.concat([this.sisa, chunk]);
    const kejadian = [];
    for (;;) {
      const b = this.sisa;
      if (b.length < 2) break;
      const fin = (b[0] & 0x80) !== 0;
      const opcode = b[0] & 0x0f;
      const masked = (b[1] & 0x80) !== 0;
      let panjang = b[1] & 0x7f;
      let offset = 2;
      if (panjang === 126) {
        if (b.length < offset + 2) break;
        panjang = b.readUInt16BE(offset); offset += 2;
      } else if (panjang === 127) {
        if (b.length < offset + 8) break;
        panjang = Number(b.readBigUInt64BE(offset)); offset += 8;
      }
      if (panjang > MAKS_PAYLOAD) throw new Error('payload terlalu besar');
      let mask = null;
      if (masked) {
        if (b.length < offset + 4) break;
        mask = b.subarray(offset, offset + 4); offset += 4;
      }
      if (b.length < offset + panjang) break;
      let isi = Buffer.from(b.subarray(offset, offset + panjang));
      if (mask) for (let i = 0; i < isi.length; i++) isi[i] ^= mask[i % 4];
      this.sisa = b.subarray(offset + panjang);
      if (opcode === 0x8) kejadian.push({ jenis: 'tutup' });
      else if (opcode === 0x9) kejadian.push({ jenis: 'ping', isi });
      else if (opcode === 0x1 || opcode === 0x0) {
        this.fragmen.push(isi);
        if (fin) {
          kejadian.push({ jenis: 'teks', teks: Buffer.concat(this.fragmen).toString('utf8') });
          this.fragmen = [];
        }
      }
    }
    return kejadian;
  }
}

/* ---------- Server sinkron ---------- */

class ServerSinkron {
  /*
   * opsi:
   * - vault: { ambil(id), simpan(id, teks), hapus(id) }
   * - muatPerangkat(): daftar perangkat tersimpan
   * - simpanPerangkat(daftar)
   * - ambilSnapshot(): objek snapshot untuk HP
   * - onAksi(perangkat, pesan): aksi dari HP untuk renderer
   * - onPerangkatBerubah(): kabar ke renderer
   * - namaDesktop, port, sekarang (untuk uji)
   */
  constructor(opsi) {
    this.opsi = opsi || {};
    this.port = this.opsi.port || PORT_BAWAAN;
    this.vault = this.opsi.vault;
    this.perangkat = (this.opsi.muatPerangkat ? this.opsi.muatPerangkat() : []) || [];
    this.koneksi = new Map(); // deviceId -> { socket, kunciSesi, perangkat }
    this.kodeTertunda = null; // { kode, rahasia, kedaluwarsa, gagal }
    this.server = null;
    this.kunciDesktop = this.muatAtauBuatKunciDesktop();
  }
  sekarang() { return this.opsi.sekarang ? this.opsi.sekarang() : Date.now(); }
  muatAtauBuatKunciDesktop() {
    const tersimpan = this.vault ? this.vault.ambil('sinkron-kunci-desktop') : '';
    if (tersimpan) {
      const privat = Buffer.from(tersimpan, 'base64');
      if (privat.length === 32) {
        const publik = kunciPublikMentah(crypto.createPublicKey(imporKunciPrivat(privat)));
        return { publik, privat };
      }
    }
    const pasangan = buatPasanganKunci();
    if (this.vault) this.vault.simpan('sinkron-kunci-desktop', pasangan.privat.toString('base64'));
    return pasangan;
  }
  alamatLan() { return pilihAlamatLan(this.opsi.antarmuka); }
  urlSinkron() { return 'ws://' + this.alamatLan() + ':' + this.port + '/sinkron'; }

  /* Kode pairing baru membatalkan kode lama yang belum dipakai. */
  buatKodePasang(relay) {
    const kode = crypto.randomBytes(6).toString('base64url').slice(0, 8).toUpperCase();
    const rahasia = crypto.randomBytes(32);
    const kedaluwarsa = this.sekarang() + UMUR_KODE_MS;
    this.kodeTertunda = { kode, rahasia, kedaluwarsa, gagal: 0 };
    const muatan = {
      app: 'kumpulmuse', v: 1,
      url: this.urlSinkron(),
      kode,
      rahasia: rahasia.toString('base64'),
      kunciPublikDesktop: this.kunciDesktop.publik.toString('base64'),
      kedaluwarsa
    };
    let ruangPasangan = '';
    if (relay && relay.alamat) {
      ruangPasangan = tokenRuangPasangan(rahasia);
      muatan.relay = String(relay.alamat);
      muatan.ruangPasangan = ruangPasangan;
    }
    return { muatan, teksQr: JSON.stringify(muatan), kedaluwarsa, ruangPasangan };
  }
  /* Token ruang relay tiap perangkat terpasang, untuk desktop
   * gabung ruangnya di relay. Kunci sesi tetap di vault. */
  tokenRuangPerangkat(deviceId) {
    const kunci = this.kunciSesiPerangkat(deviceId);
    return kunci ? tokenRuangPerangkat(kunci) : '';
  }
  batalkanKodePasang() { this.kodeTertunda = null; }

  daftarPerangkat() {
    return this.perangkat.map((p) => ({
      id: p.id, nama: p.nama, dibuatAt: p.dibuatAt, terakhirAt: p.terakhirAt,
      terhubung: this.koneksi.has(p.id),
      jalur: this.koneksi.has(p.id) ? (this.koneksi.get(p.id).jalur || 'lokal') : ''
    }));
  }
  simpanDaftar() {
    if (this.opsi.simpanPerangkat) this.opsi.simpanPerangkat(this.perangkat);
    if (this.opsi.onPerangkatBerubah) this.opsi.onPerangkatBerubah(this.daftarPerangkat());
  }
  cabutPerangkat(deviceId) {
    const ada = this.perangkat.some((p) => p.id === deviceId);
    this.perangkat = this.perangkat.filter((p) => p.id !== deviceId);
    if (this.vault) this.vault.hapus('sinkron-sesi-' + deviceId);
    const koneksi = this.koneksi.get(deviceId);
    if (koneksi) {
      try { koneksi.tutup(); } catch (err) { /* sudah putus */ }
      this.koneksi.delete(deviceId);
    }
    this.simpanDaftar();
    return ada;
  }
  kunciSesiPerangkat(deviceId) {
    const tersimpan = this.vault ? this.vault.ambil('sinkron-sesi-' + deviceId) : '';
    if (!tersimpan) return null;
    const kunci = Buffer.from(tersimpan, 'base64');
    return kunci.length === 32 ? kunci : null;
  }

  mulai() {
    if (this.server) return Promise.resolve(this.port);
    this.server = http.createServer((req, res) => {
      res.writeHead(426, { 'Content-Type': 'text/plain' });
      res.end('KumpulMuse sinkron: sambungkan lewat WebSocket.');
    });
    this.server.on('upgrade', (req, socket) => this.tanganiUpgrade(req, socket));
    return new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(this.port, '0.0.0.0', () => {
        this.port = this.server.address().port;
        resolve(this.port);
      });
    });
  }
  berhenti() {
    this.koneksi.forEach((k) => { try { k.tutup(); } catch (err) { /* abaikan */ } });
    this.koneksi.clear();
    if (this.server) { this.server.close(); this.server = null; }
  }

  tanganiUpgrade(req, socket) {
    const kunci = req.headers['sec-websocket-key'];
    if (!kunci || !String(req.url || '').startsWith('/sinkron')) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\nConnection: Upgrade\r\n' +
      'Sec-WebSocket-Accept: ' + terimaKunciWs(kunci) + '\r\n\r\n'
    );
    const sesi = {
      pengurai: new PenguraiWs(), perangkat: null, kunciSesi: null, jalur: 'lokal',
      kirim: (teks) => { try { socket.write(bingkaiWs(teks)); } catch (err) { /* putus */ } },
      tutup: () => { try { socket.destroy(); } catch (err) { /* abaikan */ } }
    };
    socket.on('data', (chunk) => {
      let kejadian;
      try { kejadian = sesi.pengurai.umpan(chunk); }
      catch (err) { socket.destroy(); return; }
      kejadian.forEach((k) => {
        if (k.jenis === 'ping') {
          const pong = Buffer.from([0x8a, k.isi.length]);
          socket.write(Buffer.concat([pong, k.isi]));
        } else if (k.jenis === 'tutup') {
          socket.end();
        } else if (k.jenis === 'teks') {
          this.tanganiPesan(sesi, k.teks);
        }
      });
    });
    const lepas = () => {
      if (sesi.perangkat && this.koneksi.get(sesi.perangkat.id) === sesi) {
        this.koneksi.delete(sesi.perangkat.id);
        if (this.opsi.onPerangkatBerubah) this.opsi.onPerangkatBerubah(this.daftarPerangkat());
      }
    };
    socket.on('close', lepas);
    socket.on('error', lepas);
  }

  kirimPolos(sesi, objek) {
    try { sesi.kirim(JSON.stringify(objek)); } catch (err) { /* putus */ }
  }
  kirimEnkripsi(sesi, objek) {
    if (!sesi.kunciSesi) return;
    this.kirimPolos(sesi, enkripsiPesan(sesi.kunciSesi, objek));
  }
  tolak(sesi, pesan) {
    this.kirimPolos(sesi, { jenis: 'galat', pesan });
    try { sesi.tutup(); } catch (err) { /* abaikan */ }
  }

  tanganiPesan(sesi, teks) {
    let pesan;
    try { pesan = JSON.parse(teks); }
    catch (err) { this.tolak(sesi, 'Pesan tidak terbaca.'); return; }
    if (!sesi.perangkat) {
      if (pesan.jenis === 'pasang') this.tanganiPasang(sesi, pesan);
      else if (pesan.jenis === 'enkripsi') this.tanganiSambungUlang(sesi, pesan);
      else this.tolak(sesi, 'Perangkat belum terpasang. Pindai QR di desktop dulu.');
      return;
    }
    if (pesan.jenis !== 'enkripsi') {
      this.tolak(sesi, 'Pesan harus terenkripsi sesudah pairing.');
      return;
    }
    let isi;
    try { isi = dekripsiPesan(sesi.kunciSesi, pesan); }
    catch (err) { this.tolak(sesi, 'Pesan terenkripsi tidak bisa dibuka.'); return; }
    this.tanganiIsi(sesi, isi);
  }

  tanganiPasang(sesi, pesan) {
    const tertunda = this.kodeTertunda;
    const gagal = (teks) => {
      if (tertunda) {
        tertunda.gagal += 1;
        if (tertunda.gagal >= MAKS_GAGAL_PASANG) this.kodeTertunda = null;
      }
      this.tolak(sesi, teks);
    };
    if (!tertunda) { this.tolak(sesi, 'Kode pairing tidak aktif. Buat QR baru di desktop.'); return; }
    if (this.sekarang() > tertunda.kedaluwarsa) {
      this.kodeTertunda = null;
      this.tolak(sesi, 'Kode pairing sudah kedaluwarsa. Buat QR baru di desktop.');
      return;
    }
    if (!samaAman(pesan.kode, tertunda.kode)) { gagal('Kode pairing salah.'); return; }
    const kunciPublikB64 = String(pesan.kunciPublikPerangkat || '');
    const kunciPublik = Buffer.from(kunciPublikB64, 'base64');
    if (kunciPublik.length !== 32) { gagal('Kunci perangkat tidak valid.'); return; }
    const buktiHarus = buktiPasang(tertunda.rahasia, tertunda.kode, kunciPublikB64);
    if (!samaAman(pesan.bukti, buktiHarus)) { gagal('Bukti pairing tidak cocok.'); return; }

    let bersama;
    try { bersama = rahasiaBersama(this.kunciDesktop.privat, kunciPublik); }
    catch (err) { gagal('Pertukaran kunci gagal.'); return; }
    const kunciSesi = turunkanKunciSesi(bersama, tertunda.rahasia, tertunda.kode);
    this.kodeTertunda = null; // sekali pakai
    const perangkat = {
      id: crypto.randomBytes(9).toString('base64url'),
      nama: String(pesan.namaPerangkat || 'HP Android').slice(0, 60),
      kunciPublik: kunciPublikB64,
      dibuatAt: this.sekarang(),
      terakhirAt: this.sekarang()
    };
    this.perangkat.push(perangkat);
    if (this.vault) this.vault.simpan('sinkron-sesi-' + perangkat.id, kunciSesi.toString('base64'));
    this.daftarkanKoneksi(sesi, perangkat, kunciSesi);
    this.simpanDaftar();
    this.kirimEnkripsi(sesi, {
      jenis: 'pasang-ok', deviceId: perangkat.id,
      namaDesktop: this.opsi.namaDesktop || 'KumpulMuse desktop'
    });
    this.kirimSnapshot(sesi);
  }

  tanganiSambungUlang(sesi, pesan) {
    const deviceId = String(pesan.deviceId || '');
    const perangkat = this.perangkat.find((p) => p.id === deviceId);
    const kunciSesi = perangkat ? this.kunciSesiPerangkat(deviceId) : null;
    if (!perangkat || !kunciSesi) {
      this.tolak(sesi, 'Perangkat tidak dikenal atau sudah dicabut. Pindai QR lagi untuk memasang ulang.');
      return;
    }
    let isi;
    try { isi = dekripsiPesan(kunciSesi, pesan); }
    catch (err) { this.tolak(sesi, 'Bukti sambungan tidak bisa dibuka.'); return; }
    if (isi.jenis !== 'sambung') { this.tolak(sesi, 'Pesan sambungan tidak dikenal.'); return; }
    perangkat.terakhirAt = this.sekarang();
    this.daftarkanKoneksi(sesi, perangkat, kunciSesi);
    this.simpanDaftar();
    this.kirimEnkripsi(sesi, {
      jenis: 'sambung-ok', deviceId: perangkat.id,
      namaDesktop: this.opsi.namaDesktop || 'KumpulMuse desktop'
    });
    this.kirimSnapshot(sesi);
  }

  daftarkanKoneksi(sesi, perangkat, kunciSesi) {
    const lama = this.koneksi.get(perangkat.id);
    if (lama && lama !== sesi) { try { lama.tutup(); } catch (err) { /* abaikan */ } }
    sesi.perangkat = perangkat;
    sesi.kunciSesi = kunciSesi;
    this.koneksi.set(perangkat.id, sesi);
  }

  /* Koneksi lewat relay online. Transport relay memberi fungsi
   * kirim teks dan tutup, pesan masuk diteruskan ke terima.
   * Logika pairing, enkripsi, dan snapshot sama persis dengan
   * jalur lokal. */
  tanganiKoneksiRelay(kirim, tutup) {
    const sesi = {
      perangkat: null, kunciSesi: null, jalur: 'relay',
      kirim: (teks) => { try { kirim(teks); } catch (err) { /* putus */ } },
      tutup: () => { try { tutup(); } catch (err) { /* abaikan */ } }
    };
    sesi.terima = (teks) => this.tanganiPesan(sesi, teks);
    sesi.lepas = () => {
      if (sesi.perangkat && this.koneksi.get(sesi.perangkat.id) === sesi) {
        this.koneksi.delete(sesi.perangkat.id);
        if (this.opsi.onPerangkatBerubah) this.opsi.onPerangkatBerubah(this.daftarPerangkat());
      }
    };
    return sesi;
  }

  kirimSnapshot(sesi) {
    const snapshot = this.opsi.ambilSnapshot ? this.opsi.ambilSnapshot() : null;
    if (snapshot) this.kirimEnkripsi(sesi, { jenis: 'snapshot', snapshot });
  }
  siarkanSnapshot() {
    this.koneksi.forEach((sesi) => this.kirimSnapshot(sesi));
  }
  siarkan(objek) {
    this.koneksi.forEach((sesi) => this.kirimEnkripsi(sesi, objek));
  }
  kirimKePerangkat(deviceId, objek) {
    const sesi = this.koneksi.get(deviceId);
    if (!sesi) return false;
    this.kirimEnkripsi(sesi, objek);
    return true;
  }

  tanganiIsi(sesi, isi) {
    if (isi.jenis === 'sambung') {
      // HP menyambung ulang lewat sesi relay desktop yang sama.
      sesi.perangkat.terakhirAt = this.sekarang();
      this.simpanDaftar();
      this.kirimEnkripsi(sesi, {
        jenis: 'sambung-ok', deviceId: sesi.perangkat.id,
        namaDesktop: this.opsi.namaDesktop || 'KumpulMuse desktop'
      });
      this.kirimSnapshot(sesi);
      return;
    }
    if (isi.jenis === 'minta-snapshot') { this.kirimSnapshot(sesi); return; }
    if (isi.jenis === 'aksi' && this.opsi.onAksi) {
      this.opsi.onAksi(
        { id: sesi.perangkat.id, nama: sesi.perangkat.nama },
        isi
      );
      return;
    }
    this.kirimEnkripsi(sesi, { jenis: 'galat', pesan: 'Perintah tidak dikenal.' });
  }
}

module.exports = {
  ServerSinkron, PenguraiWs, bingkaiWs, terimaKunciWs,
  buatPasanganKunci, rahasiaBersama, turunkanKunciSesi,
  buktiPasang, enkripsiPesan, dekripsiPesan, pilihAlamatLan,
  tokenRuangPasangan, tokenRuangPerangkat,
  PORT_BAWAAN, UMUR_KODE_MS
};
