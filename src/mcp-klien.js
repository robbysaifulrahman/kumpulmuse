'use strict';
/*
 * Klien MCP KumpulMuse (1.0.68), tahap 1. Hidup di proses
 * main supaya proses plugin lokal dan rahasia variabel
 * lingkungan tidak pernah masuk renderer.
 *
 * Dua jalur: stdio menjalankan perintah plugin sebagai proses
 * anak, HTTP memanggil endpoint MCP remote. Keduanya bicara
 * JSON-RPC 2.0: initialize, notifications/initialized,
 * tools/list, tools/call. Batas waktu dan pesan galat Bahasa
 * Indonesia di semua jalur.
 */
const { spawn } = require('child_process');
const PluginMcp = require('./renderer/plugin-mcp');

const VERSI_PROTOKOL = '2024-11-05';
const BATAS_SAMBUNG = 30000;
const BATAS_PANGGIL = 60000;

function galatSambung(plugin, sebab) {
  const nama = (plugin && plugin.name) || 'plugin';
  return new Error('Plugin "' + nama + '" gagal terhubung. ' + sebab);
}

class KlienStdio {
  constructor(plugin, env, opsi) {
    this.plugin = plugin;
    this.env = env || {};
    this.opsi = opsi || {};
    this.proses = null;
    this.berikutId = 1;
    this.menunggu = new Map();
    this.sisa = '';
    this.stderrEkor = '';
    this.serverInfo = '';
  }

  perintahDanArgumen() {
    if (this.plugin.jenis === 'berkas') {
      return {
        perintah: this.opsi.execPath || process.execPath,
        argumen: [this.opsi.scriptBerkas, this.plugin.folder],
        envTambahan: { ELECTRON_RUN_AS_NODE: '1' }
      };
    }
    return {
      perintah: this.plugin.perintah,
      argumen: PluginMcp.parseArgumen(this.plugin.argumen),
      envTambahan: {}
    };
  }

  async sambung() {
    if (this.proses) return;
    const { perintah, argumen, envTambahan } = this.perintahDanArgumen();
    const spawnImpl = this.opsi.spawnImpl || spawn;
    let proses;
    try {
      proses = spawnImpl(perintah, argumen, {
        env: Object.assign({}, process.env, envTambahan, this.env),
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true
      });
    } catch (err) {
      throw galatSambung(this.plugin, 'Perintah "' + perintah + '" tidak bisa dijalankan: ' + err.message);
    }
    this.proses = proses;
    proses.stdout.setEncoding('utf8');
    proses.stdout.on('data', (potong) => this.terima(potong));
    if (proses.stderr) {
      proses.stderr.setEncoding('utf8');
      proses.stderr.on('data', (potong) => {
        this.stderrEkor = (this.stderrEkor + potong).slice(-1000);
      });
    }
    proses.on('error', (err) => {
      this.gagalkanSemua(galatSambung(this.plugin,
        'Perintah "' + perintah + '" tidak ditemukan atau tidak bisa dijalankan. Periksa perintah dan argumennya. (' + err.message + ')'));
      this.proses = null;
    });
    proses.on('exit', (kode) => {
      if (this.menunggu.size) {
        const ekor = this.stderrEkor.trim().split('\n').pop() || '';
        this.gagalkanSemua(galatSambung(this.plugin,
          'Proses plugin berhenti (kode ' + kode + ').' + (ekor ? ' Pesan terakhirnya: ' + ekor.slice(0, 200) : '')));
      }
      this.proses = null;
    });
    const hasil = await this.minta('initialize', {
      protocolVersion: VERSI_PROTOKOL,
      capabilities: {},
      clientInfo: { name: 'KumpulMuse', version: '1.0.82' }
    }, BATAS_SAMBUNG);
    this.serverInfo = hasil && hasil.serverInfo
      ? [hasil.serverInfo.name, hasil.serverInfo.version].filter(Boolean).join(' ')
      : '';
    this.kirim({ jsonrpc: '2.0', method: 'notifications/initialized' });
  }

  terima(potong) {
    this.sisa += potong;
    let pisah = this.sisa.indexOf('\n');
    while (pisah >= 0) {
      const baris = this.sisa.slice(0, pisah).trim();
      this.sisa = this.sisa.slice(pisah + 1);
      pisah = this.sisa.indexOf('\n');
      if (!baris) continue;
      let pesan = null;
      try { pesan = JSON.parse(baris); } catch (err) { continue; }
      if (pesan.id == null || !this.menunggu.has(pesan.id)) continue;
      const penunggu = this.menunggu.get(pesan.id);
      this.menunggu.delete(pesan.id);
      clearTimeout(penunggu.timer);
      if (pesan.error) {
        penunggu.tolak(new Error('Plugin "' + this.plugin.name + '" menolak: ' +
          String((pesan.error && pesan.error.message) || 'galat tidak dikenal')));
      } else {
        penunggu.selesai(pesan.result);
      }
    }
  }

  gagalkanSemua(err) {
    this.menunggu.forEach((penunggu) => {
      clearTimeout(penunggu.timer);
      penunggu.tolak(err);
    });
    this.menunggu.clear();
  }

  kirim(pesan) {
    if (!this.proses || !this.proses.stdin.writable) {
      throw galatSambung(this.plugin, 'Proses plugin tidak berjalan.');
    }
    this.proses.stdin.write(JSON.stringify(pesan) + '\n');
  }

  minta(method, params, batasMs) {
    const id = this.berikutId;
    this.berikutId += 1;
    return new Promise((selesai, tolak) => {
      const timer = setTimeout(() => {
        this.menunggu.delete(id);
        tolak(galatSambung(this.plugin,
          'Tidak ada jawaban dalam ' + Math.round((batasMs || BATAS_SAMBUNG) / 1000) + ' detik untuk ' + method + '.'));
      }, batasMs || BATAS_SAMBUNG);
      this.menunggu.set(id, { selesai, tolak, timer });
      try {
        this.kirim({ jsonrpc: '2.0', id, method, params: params || {} });
      } catch (err) {
        clearTimeout(timer);
        this.menunggu.delete(id);
        tolak(err);
      }
    });
  }

  async daftarTool() {
    await this.sambung();
    const hasil = await this.minta('tools/list', {}, BATAS_SAMBUNG);
    return (hasil && Array.isArray(hasil.tools) ? hasil.tools : [])
      .map(PluginMcp.normalisasiTool).filter(Boolean);
  }

  async panggil(nama, argumen) {
    await this.sambung();
    return this.minta('tools/call', { name: nama, arguments: argumen || {} }, BATAS_PANGGIL);
  }

  putuskan() {
    this.gagalkanSemua(galatSambung(this.plugin, 'Sambungan plugin diputus.'));
    if (this.proses) {
      try { this.proses.stdin.end(); } catch (err) { /* sudah mati */ }
      try { this.proses.kill(); } catch (err) { /* sudah mati */ }
      this.proses = null;
    }
  }
}

class KlienHttp {
  constructor(plugin, env, opsi) {
    this.plugin = plugin;
    this.env = env || {};
    this.opsi = opsi || {};
    this.berikutId = 1;
    this.sesiId = '';
    this.sudahSambung = false;
    this.serverInfo = '';
  }

  header() {
    const h = {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': VERSI_PROTOKOL
    };
    if (this.sesiId) h['mcp-session-id'] = this.sesiId;
    /* Variabel lingkungan plugin remote yang namanya diawali
     * HEADER_ menjadi header HTTP, mis. HEADER_AUTHORIZATION.
     * Nilainya rahasia vault, tidak pernah ke renderer. */
    Object.keys(this.env).forEach((kunci) => {
      if (kunci.startsWith('HEADER_')) {
        h[kunci.slice(7).toLowerCase().replace(/_/g, '-')] = this.env[kunci];
      }
    });
    return h;
  }

  async kirimHttp(pesan, batasMs) {
    const fetchImpl = this.opsi.fetchImpl || fetch;
    const pengendali = new AbortController();
    const timer = setTimeout(() => pengendali.abort(), batasMs || BATAS_SAMBUNG);
    let resp;
    try {
      resp = await fetchImpl(this.plugin.alamat, {
        method: 'POST',
        headers: this.header(),
        body: JSON.stringify(pesan),
        signal: pengendali.signal
      });
    } catch (err) {
      clearTimeout(timer);
      if (err && err.name === 'AbortError') {
        throw galatSambung(this.plugin,
          'Tidak ada jawaban dalam ' + Math.round((batasMs || BATAS_SAMBUNG) / 1000) + ' detik.');
      }
      throw galatSambung(this.plugin, 'Alamat tidak terjangkau: ' + err.message);
    }
    clearTimeout(timer);
    const sesi = resp.headers && typeof resp.headers.get === 'function'
      ? resp.headers.get('mcp-session-id') : '';
    if (sesi) this.sesiId = sesi;
    const teks = await resp.text();
    if (!resp.ok) {
      const err = galatSambung(this.plugin,
        'Server menjawab HTTP ' + resp.status + (teks ? ': ' + teks.slice(0, 200) : '.'));
      /* Perlu masuk: 401 dan 403 berarti server meminta
       * OAuth. Tantangan WWW-Authenticate membawa alamat
       * metadata protected resource dan scope. Alamat
       * metadata itu dibaca proses main, tidak pernah
       * dibuka di browser (1.0.79). */
      if (resp.status === 401 || resp.status === 403) {
        err.perluMasuk = true;
        const tantangan = resp.headers && typeof resp.headers.get === 'function'
          ? String(resp.headers.get('www-authenticate') || '') : '';
        const cocok = /resource_metadata="?([^",\s]+)"?/.exec(tantangan);
        const cocokScope = /scope="([^"]+)"/.exec(tantangan);
        err.tantanganOauth = {
          resourceMetadata: cocok ? cocok[1] : '',
          scope: cocokScope ? cocokScope[1] : ''
        };
        err.message = 'Plugin "' + this.plugin.name + '" perlu masuk dulu.';
      }
      throw err;
    }
    if (!teks.trim()) return null;
    const jenisIsi = resp.headers && typeof resp.headers.get === 'function'
      ? String(resp.headers.get('content-type') || '') : '';
    if (jenisIsi.includes('text/event-stream') || teks.trimStart().startsWith('event:') ||
        teks.trimStart().startsWith('data:')) {
      const barisData = teks.split(/\r?\n/)
        .filter((b) => b.startsWith('data:'))
        .map((b) => b.slice(5).trim())
        .filter((b) => b && b !== '[DONE]');
      for (const baris of barisData.reverse()) {
        try {
          const pesanBalas = JSON.parse(baris);
          if (pesanBalas && (pesanBalas.result !== undefined || pesanBalas.error)) return pesanBalas;
        } catch (err) { /* baris bukan JSON, lewati */ }
      }
      return null;
    }
    try {
      return JSON.parse(teks);
    } catch (err) {
      throw galatSambung(this.plugin, 'Balasan server tidak terbaca sebagai JSON.');
    }
  }

  async minta(method, params, batasMs) {
    const id = this.berikutId;
    this.berikutId += 1;
    const balas = await this.kirimHttp(
      { jsonrpc: '2.0', id, method, params: params || {} }, batasMs);
    if (!balas) {
      throw galatSambung(this.plugin, 'Server tidak membalas ' + method + '.');
    }
    if (balas.error) {
      throw new Error('Plugin "' + this.plugin.name + '" menolak: ' +
        String((balas.error && balas.error.message) || 'galat tidak dikenal'));
    }
    return balas.result;
  }

  async sambung() {
    if (this.sudahSambung) return;
    const hasil = await this.minta('initialize', {
      protocolVersion: VERSI_PROTOKOL,
      capabilities: {},
      clientInfo: { name: 'KumpulMuse', version: '1.0.82' }
    }, BATAS_SAMBUNG);
    this.serverInfo = hasil && hasil.serverInfo
      ? [hasil.serverInfo.name, hasil.serverInfo.version].filter(Boolean).join(' ')
      : '';
    try {
      await this.kirimHttp({ jsonrpc: '2.0', method: 'notifications/initialized' }, BATAS_SAMBUNG);
    } catch (err) { /* notifikasi tidak wajib dibalas server */ }
    this.sudahSambung = true;
  }

  async daftarTool() {
    await this.sambung();
    const hasil = await this.minta('tools/list', {}, BATAS_SAMBUNG);
    return (hasil && Array.isArray(hasil.tools) ? hasil.tools : [])
      .map(PluginMcp.normalisasiTool).filter(Boolean);
  }

  async panggil(nama, argumen) {
    await this.sambung();
    return this.minta('tools/call', { name: nama, arguments: argumen || {} }, BATAS_PANGGIL);
  }

  putuskan() {
    this.sudahSambung = false;
    this.sesiId = '';
  }
}

/* Manajer sambungan per plugin. Konfigurasi berubah berarti
 * sambungan lama diputus dan dibuat ulang. */
class ManajerPlugin {
  constructor(opsi) {
    this.opsi = opsi || {};
    this.klien = new Map();
  }

  kunci(plugin, env) {
    return [plugin.id, plugin.jenis, plugin.perintah, plugin.argumen,
      plugin.alamat, plugin.folder, JSON.stringify(env || {})].join('|');
  }

  ambilKlien(plugin, env) {
    const kunci = this.kunci(plugin, env);
    const lama = this.klien.get(Number(plugin.id));
    if (lama && lama.kunci === kunci) return lama.klien;
    if (lama) lama.klien.putuskan();
    const klien = plugin.jenis === 'http'
      ? new KlienHttp(plugin, env, this.opsi)
      : new KlienStdio(plugin, env, this.opsi);
    this.klien.set(Number(plugin.id), { kunci, klien });
    return klien;
  }

  async hubungkan(plugin, env) {
    const klien = this.ambilKlien(plugin, env);
    try {
      const tools = await klien.daftarTool();
      return { tools, serverInfo: klien.serverInfo || '' };
    } catch (err) {
      this.putuskan(plugin.id);
      throw err;
    }
  }

  async panggil(plugin, env, nama, argumen) {
    const klien = this.ambilKlien(plugin, env);
    const hasil = await klien.panggil(nama, argumen);
    return { hasil, serverInfo: klien.serverInfo || '' };
  }

  putuskan(pluginId) {
    const entri = this.klien.get(Number(pluginId));
    if (entri) {
      entri.klien.putuskan();
      this.klien.delete(Number(pluginId));
    }
  }

  putuskanSemua() {
    Array.from(this.klien.keys()).forEach((id) => this.putuskan(id));
  }
}

module.exports = {
  KlienStdio, KlienHttp, ManajerPlugin,
  VERSI_PROTOKOL, BATAS_SAMBUNG, BATAS_PANGGIL
};
