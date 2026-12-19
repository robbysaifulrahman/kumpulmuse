'use strict';
/*
 * Klien relay online desktop KumpulMuse (1.0.54). Desktop
 * menyambung keluar ke server relay (folder server-relay)
 * lewat WebSocket wss atau ws, gabung ruang pairing dan
 * ruang tiap perangkat terpasang, lalu meneruskan bingkai
 * terenkripsi antara relay dan ServerSinkron. Isi pesan
 * tetap terenkripsi ujung ke ujung dengan kunci sesi, relay
 * hanya melihat ciphertext.
 *
 * Klien WebSocket ditulis sendiri di atas net dan tls supaya
 * aplikasi tidak menambah dependensi. Bingkai klien wajib
 * masking menurut RFC 6455.
 */
const net = require('net');
const tls = require('tls');
const crypto = require('crypto');
const { PenguraiWs } = require('./sinkron');

const MAKS_PAYLOAD = 8 * 1024 * 1024;

function bingkaiKlien(teks, opcode) {
  const isi = Buffer.isBuffer(teks) ? teks : Buffer.from(String(teks), 'utf8');
  const op = opcode == null ? 0x81 : opcode;
  const mask = crypto.randomBytes(4);
  let kepala;
  if (isi.length < 126) {
    kepala = Buffer.alloc(2);
    kepala[0] = op; kepala[1] = 0x80 | isi.length;
  } else if (isi.length < 65536) {
    kepala = Buffer.alloc(4);
    kepala[0] = op; kepala[1] = 0x80 | 126; kepala.writeUInt16BE(isi.length, 2);
  } else {
    kepala = Buffer.alloc(10);
    kepala[0] = op; kepala[1] = 0x80 | 127; kepala.writeBigUInt64BE(BigInt(isi.length), 2);
  }
  const tersamar = Buffer.from(isi);
  for (let i = 0; i < tersamar.length; i++) tersamar[i] ^= mask[i % 4];
  return Buffer.concat([kepala, mask, tersamar]);
}

function normalisasiAlamatRelay(alamat) {
  let teks = String(alamat || '').trim();
  if (!teks) return '';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(teks) && !/^wss?:\/\//i.test(teks)) return '';
  if (!/^wss?:\/\//i.test(teks)) teks = 'wss://' + teks;
  let url;
  try { url = new URL(teks); } catch (err) { return ''; }
  if (url.protocol !== 'ws:' && url.protocol !== 'wss:') return '';
  if (!url.hostname) return '';
  if (!url.pathname || url.pathname === '/') url.pathname = '/relay';
  url.search = '';
  url.hash = '';
  return url.toString().replace(/\/$/, '');
}

/* Satu sambungan WebSocket ke relay untuk satu ruang. */
class KlienRuangRelay {
  constructor(opsi) {
    this.alamat = opsi.alamat;
    this.ruang = opsi.ruang;
    this.peran = opsi.peran || 'desktop';
    this.onPesan = opsi.onPesan || (() => {});
    this.onPasangan = opsi.onPasangan || (() => {});
    this.onPutus = opsi.onPutus || (() => {});
    this.socket = null;
    this.terbuka = false;
    this.pasanganAda = false;
    this.ditutupSendiri = false;
  }
  sambung() {
    const url = new URL(this.alamat);
    const aman = url.protocol === 'wss:';
    const port = Number(url.port || (aman ? 443 : 80));
    const jalur = (url.pathname || '/relay') + (url.search || '');
    const kunci = crypto.randomBytes(16).toString('base64');
    const pengurai = new PenguraiWs();
    let kepalaSelesai = false;
    let sisaKepala = Buffer.alloc(0);
    const socket = aman
      ? tls.connect({ host: url.hostname, port, servername: url.hostname })
      : net.connect({ host: url.hostname, port });
    this.socket = socket;
    const siap = () => {
      socket.write(
        'GET ' + jalur + ' HTTP/1.1\r\n' +
        'Host: ' + url.host + '\r\n' +
        'Upgrade: websocket\r\nConnection: Upgrade\r\n' +
        'Sec-WebSocket-Key: ' + kunci + '\r\n' +
        'Sec-WebSocket-Version: 13\r\n\r\n'
      );
    };
    if (aman) socket.once('secureConnect', siap);
    else socket.once('connect', siap);
    socket.on('data', (chunk) => {
      if (!kepalaSelesai) {
        sisaKepala = Buffer.concat([sisaKepala, chunk]);
        const batas = sisaKepala.indexOf('\r\n\r\n');
        if (batas < 0) return;
        const kepala = sisaKepala.subarray(0, batas).toString('utf8');
        if (!/^HTTP\/1\.1 101/.test(kepala)) {
          this.gagal(new Error('Relay menolak sambungan WebSocket.'));
          return;
        }
        kepalaSelesai = true;
        this.terbuka = true;
        this.kirimMentah(JSON.stringify({
          jenis: 'gabung', ruang: this.ruang, peran: this.peran
        }));
        chunk = sisaKepala.subarray(batas + 4);
        sisaKepala = Buffer.alloc(0);
        if (!chunk.length) return;
      }
      let kejadian;
      try { kejadian = pengurai.umpan(chunk); }
      catch (err) { this.gagal(err); return; }
      kejadian.forEach((k) => {
        if (k.jenis === 'ping') {
          try { socket.write(bingkaiKlien(k.isi, 0x8a)); } catch (err) { /* putus */ }
        } else if (k.jenis === 'tutup') {
          this.putus();
        } else if (k.jenis === 'teks') {
          this.tanganiTeks(k.teks);
        }
      });
    });
    socket.on('error', (err) => this.gagal(err));
    socket.on('close', () => this.putus());
  }
  tanganiTeks(teks) {
    let pesan = null;
    try { pesan = JSON.parse(teks); } catch (err) { pesan = null; }
    if (pesan && pesan.jenis === 'gabung-ok') {
      this.pasanganAda = !!pesan.pasanganAda;
      this.onPasangan(this.pasanganAda);
      return;
    }
    if (pesan && pesan.jenis === 'pasangan-terhubung') {
      this.pasanganAda = true;
      this.onPasangan(true);
      return;
    }
    if (pesan && pesan.jenis === 'pasangan-putus') {
      this.pasanganAda = false;
      this.onPasangan(false);
      return;
    }
    if (pesan && pesan.jenis === 'galat') {
      this.gagal(new Error(String(pesan.pesan || 'Relay menolak sambungan.')));
      return;
    }
    this.onPesan(teks);
  }
  kirimMentah(teks) {
    if (!this.socket || this.socket.destroyed) return;
    try { this.socket.write(bingkaiKlien(teks)); } catch (err) { /* putus */ }
  }
  kirim(teks) {
    if (this.terbuka) this.kirimMentah(teks);
  }
  gagal(err) {
    if (this.ditutupSendiri) return;
    this.ditutupSendiri = true;
    this.terbuka = false;
    try { if (this.socket) this.socket.destroy(); } catch (e) { /* abaikan */ }
    this.onPutus(err);
  }
  putus() {
    if (this.ditutupSendiri) return;
    this.ditutupSendiri = true;
    this.terbuka = false;
    this.onPutus(null);
  }
  tutup() {
    this.ditutupSendiri = true;
    this.terbuka = false;
    try { if (this.socket) this.socket.destroy(); } catch (err) { /* abaikan */ }
  }
}

/*
 * Manajer relay desktop: satu sambungan ruang per perangkat
 * terpasang, ditambah ruang pasangan saat QR pairing aktif.
 * Sambungan yang putus dicoba lagi dengan jeda membesar
 * selama relay dihidupkan pengguna.
 */
class ManajerRelayDesktop {
  constructor(opsi) {
    this.serverSinkron = opsi.serverSinkron;
    this.onStatus = opsi.onStatus || (() => {});
    this.alamat = '';
    this.aktif = false;
    this.terhubung = false;
    this.pesan = '';
    this.ruangAktif = new Map(); // token -> { klien, sesi, jenisRuang, deviceId }
    this.timerSambungUlang = null;
    this.jedaSambungUlang = 5000;
  }
  status() {
    return {
      alamat: this.alamat,
      aktif: this.aktif,
      terhubung: this.terhubung,
      pesan: this.pesan,
      ruang: this.ruangAktif.size
    };
  }
  kabari() { this.onStatus(this.status()); }

  hubungkan(alamat) {
    const bersih = normalisasiAlamatRelay(alamat);
    if (!bersih) throw new Error('Alamat relay tidak terbaca. Contoh: wss://relay.contoh.com/relay');
    this.putuskan();
    this.alamat = bersih;
    this.aktif = true;
    this.pesan = 'Menghubungi relay.';
    this.segarkanRuang();
    this.kabari();
    return this.status();
  }
  putuskan() {
    this.aktif = false;
    this.terhubung = false;
    if (this.timerSambungUlang) { clearTimeout(this.timerSambungUlang); this.timerSambungUlang = null; }
    this.ruangAktif.forEach((isi) => {
      if (isi.sesi) isi.sesi.lepas();
      isi.klien.tutup();
    });
    this.ruangAktif.clear();
    this.pesan = this.alamat ? 'Relay diputuskan.' : '';
    this.kabari();
    return this.status();
  }
  /* Ruang yang perlu digabung sekarang: tiap perangkat
   * terpasang, plus ruang pasangan bila QR aktif. */
  ruangDibutuhkan() {
    const daftar = [];
    (this.serverSinkron.perangkat || []).forEach((p) => {
      const token = this.serverSinkron.tokenRuangPerangkat(p.id);
      if (token) daftar.push({ token, jenisRuang: 'perangkat', deviceId: p.id });
    });
    if (this.ruangPasangan) {
      daftar.push({ token: this.ruangPasangan, jenisRuang: 'pasangan', deviceId: '' });
    }
    return daftar;
  }
  bukaRuangPasangan(token) {
    this.ruangPasangan = token || '';
    if (this.aktif) this.segarkanRuang();
  }
  tutupRuangPasangan() {
    this.ruangPasangan = '';
    if (this.aktif) this.segarkanRuang();
  }
  segarkanRuang() {
    if (!this.aktif || !this.alamat) return;
    const dibutuhkan = this.ruangDibutuhkan();
    const tokenDibutuhkan = new Set(dibutuhkan.map((r) => r.token));
    Array.from(this.ruangAktif.entries()).forEach(([token, isi]) => {
      if (!tokenDibutuhkan.has(token)) {
        if (isi.sesi) isi.sesi.lepas();
        isi.klien.tutup();
        this.ruangAktif.delete(token);
      }
    });
    dibutuhkan.forEach((r) => {
      if (!this.ruangAktif.has(r.token)) this.gabungRuang(r);
    });
    if (!dibutuhkan.length) {
      // Belum ada perangkat dan QR belum aktif: tetap uji
      // alamat relay dengan ruang pasangan sementara supaya
      // status terhubung terbaca jujur.
      const tokenUji = crypto.createHash('sha256')
        .update('kumpulmuse-relay-uji:' + this.alamat).digest('hex');
      if (!this.ruangAktif.has(tokenUji)) {
        this.gabungRuang({ token: tokenUji, jenisRuang: 'uji', deviceId: '' });
      }
    }
  }
  gabungRuang(r) {
    const isi = { klien: null, sesi: null, jenisRuang: r.jenisRuang, deviceId: r.deviceId };
    const klien = new KlienRuangRelay({
      alamat: this.alamat,
      ruang: r.token,
      peran: 'desktop',
      onPesan: (teks) => { if (isi.sesi) isi.sesi.terima(teks); },
      onPasangan: () => {
        this.terhubung = true;
        this.pesan = 'Terhubung ke relay.';
        this.jedaSambungUlang = 5000;
        this.kabari();
      },
      onPutus: (err) => {
        if (isi.sesi) isi.sesi.lepas();
        this.ruangAktif.delete(r.token);
        if (!this.aktif) return;
        const masihAda = Array.from(this.ruangAktif.values())
          .some((x) => x.klien.terbuka);
        this.terhubung = masihAda;
        this.pesan = err
          ? 'Relay terputus: ' + String(err.message || err) + ' Mencoba lagi.'
          : 'Relay terputus. Mencoba lagi.';
        this.kabari();
        this.jadwalkanSambungUlang();
      }
    });
    isi.klien = klien;
    isi.sesi = this.serverSinkron.tanganiKoneksiRelay(
      (teks) => klien.kirim(teks),
      () => klien.tutup()
    );
    this.ruangAktif.set(r.token, isi);
    klien.sambung();
  }
  jadwalkanSambungUlang() {
    if (this.timerSambungUlang || !this.aktif) return;
    const jeda = this.jedaSambungUlang;
    this.jedaSambungUlang = Math.min(60000, this.jedaSambungUlang * 2);
    this.timerSambungUlang = setTimeout(() => {
      this.timerSambungUlang = null;
      this.segarkanRuang();
    }, jeda);
    if (this.timerSambungUlang.unref) this.timerSambungUlang.unref();
  }
}

module.exports = { KlienRuangRelay, ManajerRelayDesktop, normalisasiAlamatRelay, bingkaiKlien };
