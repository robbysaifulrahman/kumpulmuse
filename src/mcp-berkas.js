'use strict';
/*
 * Server MCP contoh KumpulMuse (1.0.68): berkas lokal.
 * Jalan sebagai proses stdio terpisah, menerima JSON-RPC 2.0
 * satu baris per pesan. Folder yang diizinkan diberikan
 * sebagai argumen pertama. Semua jalur tool dikunci di dalam
 * folder itu, jalur keluar folder ditolak.
 *
 * Tool: daftar_folder dan baca_berkas membaca, tulis_berkas
 * mengubah data sehingga meminta persetujuan Bos di aplikasi.
 */
const fs = require('fs');
const path = require('path');

const FOLDER = path.resolve(process.argv[2] || process.cwd());
const MAKS_BACA = 256 * 1024;
const MAKS_DAFTAR = 200;

const TOOLS = [
  {
    name: 'daftar_folder',
    description: 'Daftar isi folder di dalam folder yang diizinkan.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Jalur relatif dari folder yang diizinkan. Kosong berarti folder utama.' }
      }
    },
    annotations: { readOnlyHint: true }
  },
  {
    name: 'baca_berkas',
    description: 'Baca isi berkas teks di dalam folder yang diizinkan, maksimal 256 KB.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Jalur relatif berkas dari folder yang diizinkan.' }
      },
      required: ['path']
    },
    annotations: { readOnlyHint: true }
  },
  {
    name: 'tulis_berkas',
    description: 'Tulis atau timpa berkas teks di dalam folder yang diizinkan.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Jalur relatif berkas dari folder yang diizinkan.' },
        isi: { type: 'string', description: 'Isi teks yang ditulis.' }
      },
      required: ['path', 'isi']
    },
    annotations: { readOnlyHint: false, destructiveHint: true }
  }
];

function jalurAman(relatif) {
  const bersih = String(relatif == null ? '' : relatif).trim();
  const tujuan = path.resolve(FOLDER, bersih || '.');
  if (tujuan !== FOLDER && !tujuan.startsWith(FOLDER + path.sep)) {
    throw new Error('Jalur "' + bersih + '" keluar dari folder yang diizinkan.');
  }
  return tujuan;
}

function hasilTeks(teks, isError) {
  return { content: [{ type: 'text', text: String(teks) }], isError: !!isError };
}

function panggilTool(nama, argumen) {
  const args = argumen && typeof argumen === 'object' ? argumen : {};
  if (nama === 'daftar_folder') {
    const tujuan = jalurAman(args.path);
    const entri = fs.readdirSync(tujuan, { withFileTypes: true }).slice(0, MAKS_DAFTAR);
    const baris = entri.map((e) => {
      let ukuran = '';
      if (e.isFile()) {
        try { ukuran = ' (' + fs.statSync(path.join(tujuan, e.name)).size + ' byte)'; } catch (err) { ukuran = ''; }
      }
      return (e.isDirectory() ? '[folder] ' : '[berkas] ') + e.name + ukuran;
    });
    return hasilTeks(baris.length ? baris.join('\n') : 'Folder kosong.');
  }
  if (nama === 'baca_berkas') {
    const tujuan = jalurAman(args.path);
    const stat = fs.statSync(tujuan);
    if (!stat.isFile()) throw new Error('Jalur itu bukan berkas.');
    if (stat.size > MAKS_BACA) {
      throw new Error('Berkas berukuran ' + stat.size + ' byte, batas baca ' + MAKS_BACA + ' byte.');
    }
    return hasilTeks(fs.readFileSync(tujuan, 'utf8'));
  }
  if (nama === 'tulis_berkas') {
    const tujuan = jalurAman(args.path);
    if (tujuan === FOLDER) throw new Error('Nama berkas wajib diisi.');
    fs.mkdirSync(path.dirname(tujuan), { recursive: true });
    fs.writeFileSync(tujuan, String(args.isi == null ? '' : args.isi), 'utf8');
    return hasilTeks('Berkas ' + path.relative(FOLDER, tujuan) + ' tertulis.');
  }
  throw new Error('Tool "' + nama + '" tidak dikenal.');
}

function tangani(pesan) {
  if (!pesan || typeof pesan !== 'object') return null;
  const { id, method, params } = pesan;
  const balas = (result) => ({ jsonrpc: '2.0', id, result });
  const galat = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
  if (method === 'initialize') {
    return balas({
      protocolVersion: (params && params.protocolVersion) || '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'kumpulmuse-berkas', version: '1.0.68' }
    });
  }
  if (method === 'notifications/initialized' || method === 'notifications/cancelled') return null;
  if (method === 'ping') return balas({});
  if (method === 'tools/list') return balas({ tools: TOOLS });
  if (method === 'tools/call') {
    try {
      return balas(panggilTool(params && params.name, params && params.arguments));
    } catch (err) {
      return balas(hasilTeks(err.message || String(err), true));
    }
  }
  if (id == null) return null;
  return galat(-32601, 'Method ' + method + ' tidak didukung server berkas lokal.');
}

let sisa = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (potong) => {
  sisa += potong;
  let pisah = sisa.indexOf('\n');
  while (pisah >= 0) {
    const baris = sisa.slice(0, pisah).trim();
    sisa = sisa.slice(pisah + 1);
    pisah = sisa.indexOf('\n');
    if (!baris) continue;
    let pesan = null;
    try { pesan = JSON.parse(baris); } catch (err) { continue; }
    const jawaban = tangani(pesan);
    if (jawaban) process.stdout.write(JSON.stringify(jawaban) + '\n');
  }
});
