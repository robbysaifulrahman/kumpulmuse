'use strict';
/*
 * Folder kerja tim KumpulMuse (1.0.76), sisi proses utama.
 * Bawaan folder data aplikasi bagian tugas. Pengaturan bisa
 * menunjuk folder lain. Tiap tugas punya subfolder sendiri,
 * lampiran awal masuk subfolder lampiran-awal, berkas hasil
 * dipanen dari subfolder tugas.
 */
const fs = require('fs');
const path = require('path');
const EksekusiTugas = require('./renderer/eksekusi');

const MAKS_LAMPIRAN_CHAT = 6 * 1024 * 1024;
const MAKS_BERKAS_PANEN = 100;
const MIME = {
  md: 'text/markdown', txt: 'text/plain', csv: 'text/csv', json: 'application/json',
  pdf: 'application/pdf', zip: 'application/zip',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', svg: 'image/svg+xml', mp4: 'video/mp4', webm: 'video/webm',
  mp3: 'audio/mpeg', wav: 'audio/wav', html: 'text/html'
};

function folderTim(userData, pengaturan) {
  const isi = String(pengaturan || '').trim();
  if (!isi) return path.join(userData, 'tugas');
  return path.isAbsolute(isi) ? path.resolve(isi) : path.resolve(userData, isi);
}
function namaAman(nama) {
  const bersih = path.basename(String(nama || 'lampiran'))
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/^\.+/, '')
    .trim();
  return bersih || 'lampiran';
}
function jalurDalam(akar, relatif) {
  const tujuan = path.resolve(akar, String(relatif || '.'));
  if (tujuan !== akar && !tujuan.startsWith(akar + path.sep)) {
    throw new Error('Jalur folder tugas keluar dari folder kerja tim.');
  }
  return tujuan;
}
function mimeDariNama(nama) {
  const ekst = (String(nama || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
  return MIME[ekst] || 'application/octet-stream';
}
function daftarBerkas(akar, folder, batas) {
  const hasil = [];
  const jalan = (kini) => {
    if (hasil.length >= (batas || MAKS_BERKAS_PANEN)) return;
    let entri = [];
    try { entri = fs.readdirSync(kini, { withFileTypes: true }); } catch (err) { return; }
    entri.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entri) {
      if (hasil.length >= (batas || MAKS_BERKAS_PANEN)) return;
      const penuh = path.join(kini, e.name);
      if (e.isDirectory()) { jalan(penuh); continue; }
      if (!e.isFile()) continue;
      let stat = null;
      try { stat = fs.statSync(penuh); } catch (err) { continue; }
      hasil.push({
        nama: e.name,
        relatif: path.relative(akar, penuh).split(path.sep).join('/'),
        relRelatif: path.relative(folder, penuh).split(path.sep).join('/'),
        ukuran: stat.size,
        size: stat.size,
        diubahAt: Math.round(stat.mtimeMs),
        mime: mimeDariNama(e.name),
        jalur: penuh
      });
    }
  };
  jalan(folder);
  return hasil;
}
function lampiranDariBerkas(b) {
  const att = {
    name: b.nama,
    mime: b.mime,
    size: b.ukuran,
    jenis: 'dokumen',
    sumber: 'folder-tugas',
    jalur: b.jalur,
    relatif: b.relatif
  };
  if (b.ukuran <= MAKS_LAMPIRAN_CHAT) {
    try {
      const isi = fs.readFileSync(b.jalur);
      att.dataUrl = 'data:' + b.mime + ';base64,' + isi.toString('base64');
      if (/^text\/|application\/json/.test(b.mime)) {
        att.isiTeks = isi.toString('utf8').slice(0, 120000);
        att.cuplikan = att.isiTeks.slice(0, 4000);
      }
    } catch (err) { /* metadata tetap tampil */ }
  }
  return att;
}

function siapkanFolderTugas(pilihan) {
  const o = pilihan || {};
  const tim = folderTim(o.userData, o.folderKerjaTim);
  const relatif = EksekusiTugas.namaFolderTugas({ id: o.tugasId, judul: o.judul });
  const folder = jalurDalam(tim, relatif);
  fs.mkdirSync(path.join(folder, 'lampiran-awal'), { recursive: true });
  const tersimpan = [];
  (o.lampiran || []).forEach((att) => {
    if (!att || typeof att !== 'object') return;
    const nama = namaAman(att.name || att.nama);
    const tujuan = path.join(folder, 'lampiran-awal', nama);
    const cocok = /^data:[^;,]*;base64,([\s\S]*)$/.exec(String(att.dataUrl || ''));
    if (cocok) {
      fs.writeFileSync(tujuan, Buffer.from(cocok[1], 'base64'));
    } else if (typeof att.isiTeks === 'string' && att.isiTeks) {
      fs.writeFileSync(tujuan, att.isiTeks, 'utf8');
    } else if (typeof att.cuplikan === 'string' && att.cuplikan) {
      fs.writeFileSync(tujuan, att.cuplikan, 'utf8');
    } else {
      return;
    }
    tersimpan.push(nama);
  });
  return {
    folderTim: tim,
    folderTugas: folder,
    relatif,
    lampiranTersimpan: tersimpan,
    berkasAwal: daftarBerkas(tim, folder)
  };
}

function panenFolderTugas(pilihan) {
  const o = pilihan || {};
  const tim = folderTim(o.userData, o.folderKerjaTim);
  const relatif = EksekusiTugas.jalurBersih(o.relatif);
  if (!relatif) throw new Error('Folder tugas belum disiapkan.');
  const folder = jalurDalam(tim, relatif);
  const semua = daftarBerkas(tim, folder);
  const hasil = EksekusiTugas.berkasHasilBaru(o.berkasAwal || [], semua);
  return {
    folderTim: tim,
    folderTugas: folder,
    relatif,
    berkas: semua,
    hasil: hasil.map((b) => Object.assign({}, b, { lampiran: lampiranDariBerkas(b) }))
  };
}

module.exports = {
  folderTim, namaAman, jalurDalam, mimeDariNama,
  daftarBerkas, siapkanFolderTugas, panenFolderTugas
};
