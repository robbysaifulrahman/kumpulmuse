'use strict';
/*
 * Relay online KumpulMuse (1.0.54). Server WebSocket kecil
 * tanpa dependensi dan tanpa database. Tugasnya satu:
 * meneruskan bingkai terenkripsi ujung ke ujung antara
 * desktop dan HP yang berada di ruang pairing yang sama.
 * Server tidak punya kunci sesi, jadi isi pesan tidak bisa
 * dibaca di sini. Yang terlihat server hanya token ruang,
 * peran, ukuran bingkai, dan waktu sambung.
 *
 * Protokol:
 * - Klien menyambung ke ws://host:port/relay atau
 *   wss://domain/relay lewat reverse proxy HTTPS.
 * - Pesan pertama wajib gabung:
 *   {"jenis":"gabung","ruang":"<64 hex>","peran":"desktop"|"hp"}
 *   Token ruang diturunkan klien dari rahasia pairing atau
 *   kunci sesi, server hanya mencocokkan token yang sama.
 * - Server membalas {"jenis":"gabung-ok","pasanganAda":bool}
 *   lalu {"jenis":"pasangan-terhubung"} saat lawan masuk
 *   ruang dan {"jenis":"pasangan-putus"} saat lawan keluar.
 * - Sesudah gabung, semua bingkai teks diteruskan apa adanya
 *   ke lawan di ruang yang sama. Bingkai untuk ruang tanpa
 *   lawan dibuang.
 * - Satu ruang memegang paling banyak satu desktop dan satu
 *   HP. Sambungan baru dengan peran sama menggantikan yang
 *   lama.
 *
 * Batas: ukuran pesan, jumlah ruang, jumlah koneksi, dan
 * heartbeat ping. Log hanya mencatat sambung, putus, dan
 * jumlah ruang. Isi pesan dan token utuh tidak pernah masuk
 * log.
 */
const http = require('http');
const crypto = require('crypto');

const PORT_BAWAAN = 47833;
const MAKS_PESAN_BAWAAN = 8 * 1024 * 1024;
const MAKS_RUANG_BAWAAN = 1000;
const MAKS_KONEKSI_BAWAAN = 4000;
const JEDA_PING_MS = 30000;
const BATAS_DIAM_MS = 90000;

function terimaKunciWs(kunciKlien) {
  return crypto.createHash('sha1')
    .update(String(kunciKlien) + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');
}
function bingkaiWs(teks, opcode) {
  const isi = Buffer.isBuffer(teks) ? teks : Buffer.from(String(teks), 'utf8');
  const op = opcode == null ? 0x81 : opcode;
  let kepala;
  if (isi.length < 126) {
    kepala = Buffer.from([op, isi.length]);
  } else if (isi.length < 65536) {
    kepala = Buffer.alloc(4);
    kepala[0] = op; kepala[1] = 126; kepala.writeUInt16BE(isi.length, 2);
  } else {
    kepala = Buffer.alloc(10);
    kepala[0] = op; kepala[1] = 127; kepala.writeBigUInt64BE(BigInt(isi.length), 2);
  }
  return Buffer.concat([kepala, isi]);
}
class PenguraiWs {
  constructor(maksPayload) {
    this.sisa = Buffer.alloc(0);
    this.fragmen = [];
    this.maksPayload = maksPayload || MAKS_PESAN_BAWAAN;
  }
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
      if (panjang > this.maksPayload) throw new Error('payload terlalu besar');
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
      else if (opcode === 0xa) kejadian.push({ jenis: 'pong' });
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

class ServerRelay {
  constructor(opsi) {
    const o = opsi || {};
    this.port = o.port == null ? PORT_BAWAAN : o.port;
    this.host = o.host || '0.0.0.0';
    this.maksPesan = o.maksPesan || MAKS_PESAN_BAWAAN;
    this.maksRuang = o.maksRuang || MAKS_RUANG_BAWAAN;
    this.maksKoneksi = o.maksKoneksi || MAKS_KONEKSI_BAWAAN;
    this.jedaPingMs = o.jedaPingMs || JEDA_PING_MS;
    this.batasDiamMs = o.batasDiamMs || BATAS_DIAM_MS;
    this.log = o.log || ((teks) => console.log(teks));
    this.ruang = new Map(); // token -> { desktop: sesi|null, hp: sesi|null }
    this.koneksi = new Set();
    this.server = null;
    this.timerPing = null;
    this.statistik = { diteruskan: 0, byteDiteruskan: 0, ditolak: 0 };
  }

  mulai() {
    if (this.server) return Promise.resolve(this.port);
    this.server = http.createServer((req, res) => {
      if (String(req.url || '').startsWith('/sehat')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          ok: true, layanan: 'kumpulmuse-relay',
          ruang: this.ruang.size, koneksi: this.koneksi.size
        }));
        return;
      }
      res.writeHead(426, { 'Content-Type': 'text/plain' });
      res.end('KumpulMuse relay: sambungkan lewat WebSocket ke /relay.');
    });
    this.server.on('upgrade', (req, socket) => this.tanganiUpgrade(req, socket));
    this.timerPing = setInterval(() => this.denyut(), this.jedaPingMs);
    if (this.timerPing.unref) this.timerPing.unref();
    return new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(this.port, this.host, () => {
        this.port = this.server.address().port;
        this.log('Relay KumpulMuse jalan di port ' + this.port + '.');
        resolve(this.port);
      });
    });
  }
  berhenti() {
    if (this.timerPing) { clearInterval(this.timerPing); this.timerPing = null; }
    this.koneksi.forEach((sesi) => { try { sesi.socket.destroy(); } catch (err) { /* abaikan */ } });
    this.koneksi.clear();
    this.ruang.clear();
    if (this.server) { this.server.close(); this.server = null; }
  }
  denyut() {
    const kini = Date.now();
    this.koneksi.forEach((sesi) => {
      if (kini - sesi.terakhirAktif > this.batasDiamMs) {
        try { sesi.socket.destroy(); } catch (err) { /* abaikan */ }
        return;
      }
      try { sesi.socket.write(bingkaiWs(Buffer.alloc(0), 0x89)); } catch (err) { /* putus */ }
    });
  }

  tanganiUpgrade(req, socket) {
    const kunci = req.headers['sec-websocket-key'];
    if (!kunci || !String(req.url || '').startsWith('/relay')) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }
    if (this.koneksi.size >= this.maksKoneksi) {
      socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');
      socket.destroy();
      this.statistik.ditolak += 1;
      return;
    }
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\nConnection: Upgrade\r\n' +
      'Sec-WebSocket-Accept: ' + terimaKunciWs(kunci) + '\r\n\r\n'
    );
    const sesi = {
      socket,
      pengurai: new PenguraiWs(this.maksPesan),
      ruang: null,
      peran: null,
      terakhirAktif: Date.now()
    };
    this.koneksi.add(sesi);
    socket.on('data', (chunk) => {
      sesi.terakhirAktif = Date.now();
      let kejadian;
      try { kejadian = sesi.pengurai.umpan(chunk); }
      catch (err) { socket.destroy(); return; }
      kejadian.forEach((k) => {
        if (k.jenis === 'ping') {
          try { socket.write(bingkaiWs(k.isi, 0x8a)); } catch (err) { /* putus */ }
        } else if (k.jenis === 'tutup') {
          try { socket.end(); } catch (err) { /* abaikan */ }
        } else if (k.jenis === 'teks') {
          this.tanganiTeks(sesi, k.teks);
        }
      });
    });
    const lepas = () => this.lepasSesi(sesi);
    socket.on('close', lepas);
    socket.on('error', lepas);
  }

  kirim(sesi, objek) {
    try { sesi.socket.write(bingkaiWs(JSON.stringify(objek))); } catch (err) { /* putus */ }
  }
  tolak(sesi, pesan) {
    this.statistik.ditolak += 1;
    this.kirim(sesi, { jenis: 'galat', pesan });
    try { sesi.socket.end(); } catch (err) { /* abaikan */ }
  }
  lawan(sesi) {
    if (!sesi.ruang) return null;
    const isi = this.ruang.get(sesi.ruang);
    if (!isi) return null;
    return sesi.peran === 'desktop' ? isi.hp : isi.desktop;
  }

  tanganiTeks(sesi, teks) {
    if (!sesi.ruang) {
      let pesan;
      try { pesan = JSON.parse(teks); }
      catch (err) { this.tolak(sesi, 'Pesan gabung tidak terbaca.'); return; }
      if (!pesan || pesan.jenis !== 'gabung') {
        this.tolak(sesi, 'Pesan pertama wajib gabung ruang.');
        return;
      }
      const token = String(pesan.ruang || '');
      const peran = String(pesan.peran || '');
      if (!/^[0-9a-f]{64}$/.test(token)) {
        this.tolak(sesi, 'Token ruang tidak valid.');
        return;
      }
      if (peran !== 'desktop' && peran !== 'hp') {
        this.tolak(sesi, 'Peran tidak dikenal.');
        return;
      }
      let isi = this.ruang.get(token);
      if (!isi) {
        if (this.ruang.size >= this.maksRuang) {
          this.tolak(sesi, 'Relay penuh. Coba lagi nanti.');
          return;
        }
        isi = { desktop: null, hp: null };
        this.ruang.set(token, isi);
      }
      const lama = isi[peran];
      if (lama && lama !== sesi) {
        try { lama.socket.destroy(); } catch (err) { /* abaikan */ }
      }
      sesi.ruang = token;
      sesi.peran = peran;
      isi[peran] = sesi;
      const lawan = this.lawan(sesi);
      this.kirim(sesi, { jenis: 'gabung-ok', pasanganAda: !!lawan });
      if (lawan) this.kirim(lawan, { jenis: 'pasangan-terhubung' });
      this.log('Gabung ' + peran + ', ruang aktif ' + this.ruang.size +
        ', koneksi ' + this.koneksi.size + '.');
      return;
    }
    const lawan = this.lawan(sesi);
    if (!lawan) return; // lawan belum masuk, bingkai dibuang
    try {
      lawan.socket.write(bingkaiWs(teks));
      this.statistik.diteruskan += 1;
      this.statistik.byteDiteruskan += Buffer.byteLength(teks, 'utf8');
    } catch (err) { /* lawan putus di tengah jalan */ }
  }

  lepasSesi(sesi) {
    if (!this.koneksi.has(sesi)) return;
    this.koneksi.delete(sesi);
    if (sesi.ruang) {
      const isi = this.ruang.get(sesi.ruang);
      if (isi && isi[sesi.peran] === sesi) {
        isi[sesi.peran] = null;
        const lawan = sesi.peran === 'desktop' ? isi.hp : isi.desktop;
        if (lawan) this.kirim(lawan, { jenis: 'pasangan-putus' });
        if (!isi.desktop && !isi.hp) this.ruang.delete(sesi.ruang);
      }
      this.log('Putus ' + (sesi.peran || 'belum gabung') + ', ruang aktif ' +
        this.ruang.size + ', koneksi ' + this.koneksi.size + '.');
    }
  }
}

if (require.main === module) {
  const relay = new ServerRelay({
    port: Number(process.env.PORT || PORT_BAWAAN),
    host: process.env.HOST || '0.0.0.0',
    maksPesan: Number(process.env.MAKS_PESAN_BYTE || MAKS_PESAN_BAWAAN),
    maksRuang: Number(process.env.MAKS_RUANG || MAKS_RUANG_BAWAAN),
    maksKoneksi: Number(process.env.MAKS_KONEKSI || MAKS_KONEKSI_BAWAAN)
  });
  relay.mulai().catch((err) => {
    console.error('Relay gagal jalan:', err && err.message);
    process.exit(1);
  });
  const berhenti = () => { relay.berhenti(); process.exit(0); };
  process.on('SIGINT', berhenti);
  process.on('SIGTERM', berhenti);
}

module.exports = { ServerRelay, PenguraiWs, bingkaiWs, terimaKunciWs, PORT_BAWAAN };
