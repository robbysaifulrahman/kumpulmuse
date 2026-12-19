'use strict';
/*
 * Logika MURNI pengatur unduhan browser akun (1.0.35).
 *
 * Node murni (tanpa Electron) — pola yang sama seperti store.js —
 * supaya bisa diuji headless lewat test/unduhan.test.js. Proses
 * utama (main.js) memakai fungsi-fungsi di sini untuk:
 *  - membersihkan nama berkas usulan server sebelum ditawarkan
 *    ke dialog Simpan macOS,
 *  - memetakan nama partisi webview (persist:mp-akun-<id>) ke id
 *    akun pemilik sesi (partisi lain -> null = bukan sesi akun),
 *  - memutuskan entri menu konteks webview tamu dari params
 *    Electron (mediaType/srcURL/linkURL/selectionText/isEditable)
 *    sebagai daftar KUNCI; main.js yang menerjemahkan kunci ke
 *    MenuItem berlabel + aksi.
 *
 * Berkas ini TIDAK tahu dialog/Menu/Notification — semua efek
 * samping Electron hidup di main.js.
 */

/* Nama berkas aman buat dialog Simpan + sistem berkas macOS:
 * buang pemisah jalur + karakter kontrol, rapikan titik/spasi di
 * tepi, batasi panjang, dan beri nama bawaan bila kosong. */
function bersihkanNamaBerkas(nama) {
  let s = String(nama == null ? '' : nama);
  // Buang komponen jalur apa pun (server nakal bisa mengusulkan
  // "../../x" — dialog Simpan hanya boleh menerima nama polos).
  s = s.split(/[\\/]/).pop() || '';
  // Karakter kontrol + karakter terlarang di nama berkas macOS.
  s = s.replace(/[\u0000-\u001f\u007f:]/g, '_');
  s = s.replace(/\s+/g, ' ').trim();
  s = s.replace(/^\.+/, '').trim();
  if (s.length > 120) {
    const titik = s.lastIndexOf('.');
    const ekst = titik > 0 ? s.slice(titik).slice(0, 12) : '';
    s = s.slice(0, 120 - ekst.length) + ekst;
  }
  return s || 'unduhan';
}

/* Nama berkas cadangan dari URL bila server tidak mengusulkan
 * nama (getFilename kosong): ambil segmen terakhir jalur URL,
 * dekode persen, lalu bersihkan seperti biasa. */
function namaBerkasDariUrl(url) {
  let s = '';
  try {
    const u = new URL(String(url || ''));
    const seg = u.pathname.split('/').filter(Boolean).pop() || '';
    try { s = decodeURIComponent(seg); } catch (err) { s = seg; }
  } catch (err) { s = ''; }
  return bersihkanNamaBerkas(s);
}

/* Partisi sesi akun berbentuk persis "persist:mp-akun-<id>".
 * Kembalikan <id> (bisa id bawaan "luna" dsb. atau id slot);
 * partisi lain (sesi bawaan "", partisi asing) -> null. */
function idAkunDariPartisi(partition) {
  const m = /^persist:mp-akun-([A-Za-z0-9_-]+)$/.exec(String(partition || ''));
  return m ? m[1] : null;
}

/* Keputusan entri menu konteks webview tamu. params = objek
 * context-menu Electron (atau bentuk tiruannya di uji). Hasil:
 * daftar kunci berurutan tampil; pemisah ditulis sebagai
 * 'pemisah'. Kuncinya:
 *   simpan-gambar   -> "Simpan Gambar sebagai…"
 *   salin-gambar    -> "Salin Gambar"
 *   simpan-video    -> "Simpan Video sebagai…"
 *   simpan-audio    -> "Simpan Audio sebagai…"
 *   simpan-tautan   -> "Simpan Tautan sebagai…"
 *   salin-tautan    -> "Salin Alamat Tautan"
 *   salin-teks      -> "Salin" (pilihan teks)
 *   potong/salin-tempel/… entri edit standar untuk kolom isian.
 * Menu sengaja ramping: hanya simpan/salin yang relevan dengan
 * konteks klik — bukan menu pengembang penuh. */
function entriMenuKonteks(params) {
  const p = params || {};
  const entri = [];
  const media = String(p.mediaType || 'none');
  const adaTautan = !!p.linkURL;
  if (media === 'image' && p.srcURL) {
    entri.push('simpan-gambar', 'salin-gambar');
  } else if (media === 'video' && p.srcURL) {
    entri.push('simpan-video');
  } else if (media === 'audio' && p.srcURL) {
    entri.push('simpan-audio');
  }
  if (adaTautan) {
    if (entri.length) entri.push('pemisah');
    entri.push('simpan-tautan', 'salin-tautan');
  }
  if (p.isEditable) {
    if (entri.length) entri.push('pemisah');
    entri.push('potong', 'salin-edit', 'tempel');
  } else if (String(p.selectionText || '').trim()) {
    if (entri.length) entri.push('pemisah');
    entri.push('salin-teks');
  }
  return entri;
}

/* ---------- Blob, data URL, dan progres (1.0.43) ---------- */

/* Skema URL unduhan. Blob dan data URL dibuat halaman webview
 * sendiri, misalnya tombol unduh lampiran Muse yang merakit
 * berkas di memori. Keduanya tidak punya nama berkas di URL,
 * jadi nama harus datang dari usulan halaman atau mime. */
function jenisSkemaUnduhan(url) {
  const s = String(url || '').trim().toLowerCase();
  if (s.startsWith('blob:')) return 'blob';
  if (s.startsWith('data:')) return 'data';
  if (s.startsWith('https:')) return 'https';
  if (s.startsWith('http:')) return 'http';
  if (s.startsWith('file:')) return 'file';
  return 'lain';
}

const EKSTENSI_MIME = {
  'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif',
  'image/webp': '.webp', 'image/svg+xml': '.svg',
  'video/mp4': '.mp4', 'video/webm': '.webm',
  'audio/mpeg': '.mp3', 'audio/wav': '.wav', 'audio/ogg': '.ogg',
  'application/pdf': '.pdf', 'text/plain': '.txt',
  'text/markdown': '.md', 'text/csv': '.csv', 'application/json': '.json',
  'application/zip': '.zip',
  'application/vnd.android.package-archive': '.apk'
};

function ekstensiDariMime(mime) {
  const m = String(mime || '').split(';')[0].trim().toLowerCase();
  return EKSTENSI_MIME[m] || '';
}

/* Mime dari data URL, kosong bila bukan data URL. */
function mimeDariDataUrl(url) {
  const m = /^data:([^;,]*)/i.exec(String(url || ''));
  return m ? m[1].toLowerCase() : '';
}

/* Nama berkas akhir untuk dialog Simpan. Urutan sumber:
 * usulan halaman, segmen URL, lalu nama bawaan beresktensi
 * mime. Nama blob mentah berbentuk UUID tanpa ekstensi
 * diganti nama bawaan supaya berkas hasil simpan langsung
 * dikenali sistem. */
function namaBerkasUnduhan(isi) {
  const d = isi || {};
  const mime = d.mime || mimeDariDataUrl(d.url);
  const usulan = bersihkanNamaBerkas(d.nama || '');
  if (usulan !== 'unduhan') {
    if (/\.[A-Za-z0-9]{1,12}$/.test(usulan)) return usulan;
    const ekst = ekstensiDariMime(mime);
    return ekst ? usulan + ekst : usulan;
  }
  const skema = jenisSkemaUnduhan(d.url);
  if (skema === 'https' || skema === 'http' || skema === 'file') {
    const dariUrl = namaBerkasDariUrl(d.url);
    if (dariUrl !== 'unduhan') return dariUrl;
  }
  return 'unduhan' + ekstensiDariMime(mime);
}

/* Progres unduhan untuk tampilan di aplikasi. Total nol atau
 * tidak diketahui menghasilkan persen null, tampilannya cukup
 * ukuran yang sudah diterima. */
function formatProgresUnduhan(diterima, total) {
  const d = Math.max(0, Number(diterima) || 0);
  const t = Math.max(0, Number(total) || 0);
  return {
    diterima: d,
    total: t,
    persen: t > 0 ? Math.min(100, Math.round((d / t) * 100)) : null
  };
}

function formatUkuranBerkas(byte) {
  const n = Math.max(0, Number(byte) || 0);
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1).replace('.', ',') + ' KB';
  if (n < 1024 * 1024 * 1024) return (n / (1024 * 1024)).toFixed(1).replace('.', ',') + ' MB';
  return (n / (1024 * 1024 * 1024)).toFixed(2).replace('.', ',') + ' GB';
}

/* Jenis pratinjau lampiran di dalam aplikasi. Gambar, video,
 * audio, PDF, dan teks bisa tampil langsung. Sisanya chip
 * berkas dengan tombol simpan dan buka. */
function jenisPratinjauLampiran(mime, nama) {
  const m = String(mime || '').split(';')[0].trim().toLowerCase();
  const ekst = (String(nama || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
  if (m.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ekst)) return 'gambar';
  if (m.startsWith('video/') || ['mp4', 'webm', 'mov'].includes(ekst)) return 'video';
  if (m.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a'].includes(ekst)) return 'audio';
  if (m === 'application/pdf' || ekst === 'pdf') return 'pdf';
  if (m.startsWith('text/') || m === 'application/json' ||
      ['txt', 'md', 'csv', 'json', 'log'].includes(ekst)) return 'teks';
  return 'berkas';
}

module.exports = {
  bersihkanNamaBerkas, namaBerkasDariUrl, idAkunDariPartisi, entriMenuKonteks,
  jenisSkemaUnduhan, ekstensiDariMime, mimeDariDataUrl, namaBerkasUnduhan,
  formatProgresUnduhan, formatUkuranBerkas, jenisPratinjauLampiran
};
