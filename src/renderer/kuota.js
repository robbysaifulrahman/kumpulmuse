'use strict';
/*
 * Kuota token per agent (1.0.60).
 *
 * Tampilan mengikuti referensi Muse Multi yang dikirim Robby:
 * blok Kuota Token berisi label paket, waktu Sync, bar Weekly
 * dengan persen terpakai dan keterangan reset, bar Additional
 * Permanen dengan persen terpakai dan sisa.
 *
 * Bukti lapangan 1.0.59: kartu tampil benar, angka belum
 * terbaca. Versi lama menebak alamat API penggunaan dan
 * membaca teks halaman chat. Jalur yang terbukti di Muse
 * Multi adalah Server Action fetchSubscriptionAction dari
 * sesi muse.ai yang sudah login, tanpa membuka menu
 * General. Halaman tampilannya ada di Settings, General,
 * Usage. Modul ini memakai Server Action lebih dulu, lalu
 * app.js membuka halaman Settings General Usage di webview
 * tersembunyi terpisah dengan partisi akun yang sama sebagai
 * cadangan. Halaman chat relay tidak berpindah.
 *
 * Angka tidak dikarang: halaman tanpa kuota menghasilkan
 * null, kartu menampilkan sebab ringkas dan tombol Buka
 * halaman kuota.
 */

const JEDA_SEGAR_KUOTA_MS = 60 * 1000;
const JEDA_SESUDAH_BALAS_MS = 15 * 1000;
/* Batas total membaca kuota (1.0.61). Bukti lapangan 1.0.60:
 * kartu menggantung di Membaca kuota. Sesudah batas ini
 * kartu menampilkan gagal dengan sebab dan tombol coba lagi. */
const BATAS_BACA_KUOTA_MS = 30 * 1000;

function denganBatasWaktu(janji, batasMs, pesan) {
  let timer = null;
  const batas = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(pesan || 'Batas waktu habis.')), batasMs);
  });
  return Promise.race([Promise.resolve(janji), batas])
    .finally(() => clearTimeout(timer));
}

/* Jalur halaman kuota yang dicoba di webview tersembunyi.
 * Urutan dari yang paling khusus. Settings, General, Usage
 * adalah letak panel penggunaan di muse.ai. */
const JALUR_HALAMAN_KUOTA = [
  '/settings/general',
  '/settings',
  '/settings/usage',
  '/settings/subscription',
  '/?settings=general',
  '/?settings=usage'
];

/* Id Server Action cadangan dari Muse Multi. Id yang hidup
 * dicari lebih dulu dari berkas skrip halaman, nilai ini
 * hanya dipakai bila pencarian tidak menemukan apa pun. */
const ID_ACTION_CADANGAN = '406cd44441421b58cea8309747129141947de9f499';

function persenSah(nilai) {
  if (nilai == null || nilai === '') return null;
  if (typeof nilai === 'number') {
    if (!Number.isFinite(nilai) || nilai < 0 || nilai > 100) return null;
    return Math.round(nilai * 10) / 10;
  }
  const n = Number(String(nilai == null ? '' : nilai).replace(',', '.'));
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return Math.round(n * 10) / 10;
}

function rapikanTeks(teks) {
  return String(teks || '')
    .replace(/\u00a0/g, ' ')
    .replace(/[•·]/g, ' • ')
    .replace(/[ \t]+/g, ' ');
}

/* Persen bisa tampil sesudah label, sebelum label, memakai
 * koma desimal, kata persen, atau label bahasa Indonesia.
 * Contoh: "Weekly 5% used", "5% used • Weekly limit",
 * "Penggunaan mingguan 5,5 persen digunakan". */
function persenDekatLabel(teks, label) {
  const t = rapikanTeks(teks);
  const pola = [
    new RegExp('(?:' + label + ')[^%\\d]{0,90}?(\\d{1,3}(?:[.,]\\d+)?)\\s*(?:%|persen|percent)', 'i'),
    new RegExp('(\\d{1,3}(?:[.,]\\d+)?)\\s*(?:%|persen|percent)\\s*(?:used|digunakan|terpakai)?[^\\n]{0,50}?(?:' + label + ')', 'i'),
    new RegExp('"(?:' + label + ')"\\s*:\\s*(\\d{1,3}(?:[.,]\\d+)?)', 'i')
  ];
  for (const p of pola) {
    const cocok = t.match(p);
    if (cocok) {
      const persen = persenSah(cocok[1]);
      if (persen != null) return persen;
    }
  }
  return null;
}

function potongSesudah(teks, kataKunci, maks) {
  const pola = new RegExp('(?:' + kataKunci + ')\\s*[:\\-]?\\s*([^\\n•|]{2,' + (maks || 80) + '})', 'i');
  const cocok = rapikanTeks(teks).match(pola);
  if (!cocok) return '';
  return cocok[1].replace(/\s+/g, ' ').trim()
    .split(/\s+(?:additional|tambahan|token tambahan|upgrade|tingkatkan)\b/i)[0]
    .replace(/[.…]+$/, '').trim();
}

function labelPaketDari(teks) {
  const t = rapikanTeks(teks);
  if (/\b(paket\s+gratis|free\s+plan|free\s+tier|plan[:\s]+free|usageRowLabel["']?\s*[:=]\s*["']free)\b/i.test(t)) {
    return 'Paket gratis';
  }
  const namaPaket = '(power|maximum|max|plus|pro|premium|team|enterprise)';
  const berbayar = t.match(new RegExp('\\b' + namaPaket + '\\b[^\\n]{0,24}?\\b(plan|paket|subscription|langganan)\\b', 'i')) ||
    t.match(new RegExp('\\b(plan|paket|subscription|langganan)\\b[^\\n]{0,24}?\\b' + namaPaket + '\\b', 'i')) ||
    t.match(new RegExp('usageRowLabel["\']?\\s*[:=]\\s*["\']' + namaPaket + '\\b', 'i'));
  if (berbayar) {
    const namaMentah = berbayar.slice(1).find((x) => x && new RegExp('^' + namaPaket + '$', 'i').test(x)) || '';
    if (namaMentah) {
      const nama = namaMentah.toLowerCase() === 'maximum' ? 'Maximum' : namaMentah;
      return 'Paket ' + nama.charAt(0).toUpperCase() + nama.slice(1).toLowerCase();
    }
  }
  if (/\bberbayar\b/i.test(t)) return 'Paket berbayar';
  return '';
}

function resetDariTeks(t) {
  let reset = potongSesudah(t,
    'reset\\s+batas\\s+mingguan\\s+diatur\\s+ulang(?:\\s+pada)?|' +
    'weekly\\s+limit\\s+resets?(?:\\s+on)?|batas\\s+mingguan\\s+(?:diatur\\s+ulang|direset|diperbarui)(?:\\s+pada)?|' +
    'reset(?:\\s+batas\\s+mingguan)?(?:\\s+diatur\\s+ulang)?(?:\\s+pada)?|resets?(?:\\s+on)?|' +
    'diatur\\s+ulang(?:\\s+pada)?|diperbarui(?:\\s+pada)?', 90);
  reset = reset.split(/\s+(?:additional|token tambahan)\b/i)[0]
    .split(/\s+\d{1,3}(?:[.,]\d+)?\s*(?:%|persen)/i)[0]
    .replace(/^(pada|di|in|on|tanggal)\s+/i, '').trim();
  if (/^(pada|di|in|on)$/i.test(reset)) reset = '';
  return reset;
}

function sisaDariTeks(t) {
  let sisa = potongSesudah(t, 'sisa|tersisa|remaining|left', 70);
  sisa = sisa.replace(/^[()\s]+/, '').replace(/[)\s]+$/, '').trim();
  if (sisa) return sisa;
  const kurung = t.match(/\(\s*([^)]*(?:left|remaining|tersisa|sisa|tokens?|token)[^)]*)\)/i);
  return kurung ? kurung[1].replace(/\s+/g, ' ').trim() : '';
}

/* Urai teks halaman kuota. Mengembalikan null bila tidak ada
 * satu pun persen Weekly atau Additional yang terbaca. */
function uraiKuotaTeks(teks) {
  const t = rapikanTeks(teks);
  if (!t.trim()) return null;
  const weeklyPersen = persenDekatLabel(t,
    'weekly(?:\\s+limit|\\s+usage)?|mingguan|batas\\s+mingguan|penggunaan\\s+mingguan|weeklyUsedPercent|percentUsed');
  const additionalPersen = persenDekatLabel(t,
    'additional(?:\\s+tokens?)?|token\\s+tambahan|tambahan|permanen|topup|top-up|additionalUsedPercent');
  if (weeklyPersen == null && additionalPersen == null) return null;
  return {
    paket: labelPaketDari(t),
    weekly: weeklyPersen == null ? null : { persen: weeklyPersen, reset: resetDariTeks(t) },
    additional: additionalPersen == null ? null : { persen: additionalPersen, sisa: sisaDariTeks(t) }
  };
}

function teksLabel(nilai) {
  return typeof nilai === 'string' ? nilai.replace(/\s+/g, ' ').trim() : '';
}

function persenDariLabel(label) {
  const cocok = teksLabel(label).match(/(\d{1,3}(?:[.,]\d+)?)\s*(?:%|persen|percent)/i);
  return cocok ? persenSah(cocok[1]) : null;
}

/* Objek subscription dari Server Action fetchSubscriptionAction,
 * bentuk yang terbukti di Muse Multi. Varian nama field lain
 * ikut dibaca supaya perubahan kecil di halaman tidak langsung
 * memutus pembacaan. */
function uraiSubscription(sub) {
  if (!sub || typeof sub !== 'object') return null;
  const usage = sub.usage && typeof sub.usage === 'object' ? sub.usage : {};
  let weeklyPersen = persenSah(
    usage.percentUsed != null ? usage.percentUsed
      : usage.usedPercent != null ? usage.usedPercent
        : sub.weeklyUsedPercent);
  if (weeklyPersen == null) weeklyPersen = persenDariLabel(sub.usageRowValueLabel);
  if (weeklyPersen == null) weeklyPersen = persenDariLabel(sub.weeklyLabel);

  let reset = teksLabel(sub.statusSubtitle)
    .replace(/^weekly\s+limit\s+resets?(?:\s+on)?\s+/i, '')
    .replace(/^batas\s+mingguan\s+(?:diatur\s+ulang|diperbarui)(?:\s+pada)?\s+/i, '')
    .replace(/^resets?(?:\s+on)?\s+/i, '')
    .trim();
  const resetsAt = Number(usage.resetsAt || usage.resetAt || sub.resetsAt || 0);
  if (!reset && resetsAt > 0) {
    const d = new Date(resetsAt > 1e12 ? resetsAt : resetsAt * 1000);
    if (!Number.isNaN(d.getTime())) {
      reset = d.getDate() + ' ' + BULAN_SINGKAT[d.getMonth()];
    }
  }
  if (!reset) reset = teksLabel(sub.weeklyResetText);

  let paket = teksLabel(sub.usageRowLabel) ||
    teksLabel(sub.tier && sub.tier.name) ||
    teksLabel(sub.planName) ||
    teksLabel(sub.plan && sub.plan.name);
  if (/^free(\s+plan)?$/i.test(paket)) paket = 'Paket gratis';
  else if (paket && !/^paket\s/i.test(paket) && paket.length <= 24) {
    paket = 'Paket ' + paket.charAt(0).toUpperCase() + paket.slice(1);
  } else if (paket.length > 24) {
    paket = labelPaketDari(paket);
  }

  let additionalPersen = persenSah(sub.additionalUsedPercent);
  let sisa = teksLabel(sub.additionalLeftText);
  const labelTopup = teksLabel(sub.topupRowValueLabel);
  if (labelTopup) {
    if (additionalPersen == null) additionalPersen = persenDariLabel(labelTopup);
    if (!sisa) {
      const kurung = labelTopup.match(/\(\s*([^)]+)\)/);
      sisa = kurung ? kurung[1].trim() : (additionalPersen == null ? labelTopup : '');
    }
  }
  const topupTotal = Number(sub.topupTotal || 0);
  const topupBalance = Number(sub.topupBalance);
  if (additionalPersen == null && topupTotal > 0 && Number.isFinite(topupBalance)) {
    additionalPersen = persenSah(Math.round((1 - (topupBalance / topupTotal)) * 100));
  }

  if (weeklyPersen == null && additionalPersen == null) return null;
  return {
    paket,
    weekly: weeklyPersen == null ? null : { persen: weeklyPersen, reset },
    additional: additionalPersen == null ? null : { persen: additionalPersen, sisa }
  };
}

function cariSubscription(nilai, kedalaman) {
  if (!nilai || typeof nilai !== 'object' || (kedalaman || 0) > 6) return null;
  if (nilai.subscription && typeof nilai.subscription === 'object') {
    const hasil = uraiSubscription(nilai.subscription);
    if (hasil) return hasil;
  }
  const langsung = uraiSubscription(nilai);
  if (langsung && (nilai.usage || nilai.usageRowValueLabel || nilai.topupRowValueLabel)) return langsung;
  for (const isi of Object.values(nilai)) {
    const hasil = cariSubscription(isi, (kedalaman || 0) + 1);
    if (hasil) return hasil;
  }
  return null;
}

/* Jawaban Server Action berbentuk teks RSC Next.js: baris
 * berawalan indeks lalu JSON. Baris yang memuat subscription
 * diurai, sisanya diabaikan. */
function uraiRscKuota(teks) {
  const t = String(teks || '');
  if (!t.includes('subscription') && !t.includes('percentUsed')) return null;
  for (const barisMentah of t.split(/\r?\n/)) {
    const baris = barisMentah.trim();
    const titikDua = baris.indexOf(':');
    const json = titikDua > 0 && titikDua <= 4 ? baris.slice(titikDua + 1) : baris;
    if (json.charAt(0) !== '{' && json.charAt(0) !== '[') continue;
    try {
      const hasil = cariSubscription(JSON.parse(json), 0);
      if (hasil) return hasil;
    } catch (e) { /* baris RSC lain bukan JSON utuh */ }
  }
  return uraiKuotaTeks(t);
}

/* Cuplikan diagnostik untuk log lokal. Hanya baris yang
 * memuat kata kuota yang disimpan. Alamat email, nomor,
 * token panjang, dan query URL dibuang supaya log aman
 * dikirim Robby untuk diagnosis. */
function sanitasiCuplikanKuota(teks, maks) {
  const batas = maks || 1800;
  const baris = rapikanTeks(teks).split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
    .filter((x) => /weekly|additional|usage|quota|kuota|subscription|langganan|settings|pengaturan|general|umum|plan|paket|reset|never expires|tidak kedaluwarsa|topup|percentUsed/i.test(x));
  let hasil = (baris.length ? baris.join('\n') : rapikanTeks(teks).trim().slice(0, 500))
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/https?:\/\/[^\s)]+/gi, (url) => url.split('?')[0])
    .replace(/\b[0-9a-f]{24,}\b/gi, '[token]')
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, '[token]')
    .replace(/\+?\d[\d\s-]{8,}\d/g, '[nomor]');
  if (hasil.length > batas) hasil = hasil.slice(0, batas) + '...';
  return hasil;
}

function warnaBarKuota(persen) {
  const p = persenSah(persen);
  if (p == null) return 'longgar';
  if (p >= 85) return 'penuh';
  if (p >= 60) return 'menengah';
  return 'longgar';
}

const BULAN_SINGKAT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function formatSyncKuota(ts) {
  const d = new Date(Number(ts) || 0);
  if (Number.isNaN(d.getTime()) || !Number(ts)) return '';
  const jam = String(d.getHours()).padStart(2, '0') + '.' +
    String(d.getMinutes()).padStart(2, '0');
  return d.getDate() + ' ' + BULAN_SINGKAT[d.getMonth()] + ', ' + jam;
}

function formatPersenKuota(persen) {
  const p = persenSah(persen);
  if (p == null) return '';
  return (Number.isInteger(p) ? String(p) : String(p).replace('.', ',')) + '%';
}

/* Cache lokal: kuota lama tetap tampil, penyegaran otomatis
 * dibatasi jeda supaya halaman akun tidak dibebani. */
function perluSegarkanKuota(kuota, sekarang, paksa) {
  if (paksa) return true;
  if (!kuota || !kuota.syncAt) return true;
  return (Number(sekarang) || Date.now()) - Number(kuota.syncAt) >= JEDA_SEGAR_KUOTA_MS;
}

/* Skrip guest di webview akun yang sudah login. Urutannya:
 * teks halaman yang terbuka, lalu Server Action
 * fetchSubscriptionAction. Id action dicari dari berkas
 * skrip halaman, nilai cadangan dipakai terakhir. Hasil
 * dikembalikan sebagai objek rinci supaya app.js bisa
 * menampilkan sebab gagal dan mencatat cuplikan aman. */
function skripBacaKuota() {
  return `(async () => {
    const hasil = { sumber: '', jalur: location.pathname || '/', status: 0, teks: '', sebab: '' };
    const teksHalaman = () => {
      try { return String(document.body && document.body.innerText || ''); } catch (e) { return ''; }
    };
    const adaKuota = (t) => /(weekly|additional|mingguan|tambahan)[^%]{0,100}?\\d{1,3}(?:[.,]\\d+)?\\s*(?:%|persen)/i.test(t) ||
      /\\d{1,3}(?:[.,]\\d+)?\\s*(?:%|persen)[^\\n]{0,60}?(weekly|additional|mingguan|tambahan)/i.test(t);
    const awal = teksHalaman();
    if (adaKuota(awal)) {
      hasil.sumber = 'halaman-terbuka';
      hasil.teks = awal.slice(0, 12000);
      return hasil;
    }
    let actionId = window.__kmSubActionId || '';
    if (!actionId) {
      const skrip = document.querySelectorAll('script[src*="/_next/static/"]');
      for (const el of skrip) {
        try {
          const jawab = await fetch(el.src, { cache: 'force-cache', credentials: 'include' });
          if (!jawab.ok) continue;
          const isi = await jawab.text();
          const cocok = isi.match(/["']([0-9a-f]{40,42})["'][^;\\n]{0,160}"fetchSubscriptionAction"/) ||
            isi.match(/"fetchSubscriptionAction"[^;\\n]{0,160}["']([0-9a-f]{40,42})["']/);
          if (cocok && cocok[1]) { actionId = cocok[1]; break; }
        } catch (e) {}
      }
      if (!actionId) actionId = ${JSON.stringify(ID_ACTION_CADANGAN)};
      window.__kmSubActionId = actionId;
    }
    try {
      const kendali = new AbortController();
      const timer = setTimeout(() => kendali.abort(), 12000);
      const jawab = await fetch('/', {
        method: 'POST',
        credentials: 'include',
        signal: kendali.signal,
        headers: {
          'Accept': 'text/x-component',
          'Content-Type': 'text/plain;charset=UTF-8',
          'Next-Action': actionId
        },
        body: JSON.stringify([{ includeAgreement: false }])
      });
      clearTimeout(timer);
      hasil.status = jawab.status;
      hasil.sumber = 'fetchSubscriptionAction';
      hasil.jalur = '/ (Next-Action fetchSubscriptionAction)';
      const isi = await jawab.text();
      hasil.teks = isi.slice(0, 30000);
      if (!jawab.ok) hasil.sebab = 'Server Action menjawab HTTP ' + jawab.status + '.';
      else if (!/subscription|percentUsed/i.test(isi)) {
        hasil.sebab = 'Jawaban Server Action tidak memuat data langganan.';
      }
      return hasil;
    } catch (e) {
      hasil.sumber = 'fetchSubscriptionAction';
      hasil.jalur = '/ (Next-Action fetchSubscriptionAction)';
      hasil.sebab = 'Server Action tidak menjawab: ' + String(e && e.message || e).slice(0, 120);
      hasil.teks = awal.slice(0, 6000);
      return hasil;
    }
  })()`;
}

/* Skrip guest di webview tersembunyi halaman kuota. Menu
 * profil, Settings atau Pengaturan, lalu General atau Umum
 * ditekan bila tampil, kemudian teks halaman dibaca berulang
 * sampai panel Usage muncul atau batas waktu habis. */
function skripBacaHalamanKuota() {
  return `(async () => {
    const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
    const teksHalaman = () => {
      try { return String(document.body && document.body.innerText || ''); } catch (e) { return ''; }
    };
    const adaKuota = (t) => /(weekly|additional|mingguan|tambahan)[^%]{0,100}?\\d{1,3}(?:[.,]\\d+)?\\s*(?:%|persen)/i.test(t) ||
      /\\d{1,3}(?:[.,]\\d+)?\\s*(?:%|persen)[^\\n]{0,60}?(weekly|additional|mingguan|tambahan)/i.test(t);
    const terlihat = (el) => {
      try {
        const r = el.getBoundingClientRect();
        const gaya = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && gaya.visibility !== 'hidden' && gaya.display !== 'none';
      } catch (e) { return false; }
    };
    const tekanTeks = (pola) => {
      const calon = document.querySelectorAll('button, a, [role="button"], [role="menuitem"], [role="tab"]');
      for (const el of calon) {
        const label = String(el.getAttribute('aria-label') || el.innerText || el.textContent || '').trim();
        if (pola.test(label) && terlihat(el)) { el.click(); return label; }
      }
      return '';
    };
    const langkah = [];
    for (let putaran = 0; putaran < 24; putaran++) {
      const teks = teksHalaman();
      if (adaKuota(teks)) {
        return { sumber: 'halaman-kuota', jalur: location.pathname + location.search,
          status: 200, teks: teks.slice(0, 16000), sebab: '', langkah };
      }
      if (/sign in|log in|masuk dengan|login/i.test(teks) && !/message|pesan/i.test(teks)) {
        return { sumber: 'halaman-kuota', jalur: location.pathname + location.search,
          status: 401, teks: teks.slice(0, 6000),
          sebab: 'Akun belum login di ruang akun ini.', langkah };
      }
      let ditekan = '';
      if (putaran === 1) ditekan = tekanTeks(/^(settings|pengaturan)$/i);
      if (!ditekan && putaran === 2) ditekan = tekanTeks(/^(general|umum)$/i);
      if (!ditekan && putaran === 3) ditekan = tekanTeks(/^(usage|penggunaan|subscription|langganan)$/i);
      if (!ditekan && putaran === 0) {
        ditekan = tekanTeks(/^(menu|profile|profil|account|akun|settings|pengaturan)$/i);
      }
      if (ditekan) langkah.push(ditekan);
      await tidur(450);
    }
    const teks = teksHalaman();
    return { sumber: 'halaman-kuota', jalur: location.pathname + location.search,
      status: 0, teks: teks.slice(0, 16000),
      sebab: 'Panel Usage belum tampil di halaman Settings General.', langkah };
  })()`;
}

function hasilDariGuest(mentah, sekarang) {
  const isi = mentah && typeof mentah === 'object'
    ? mentah
    : { sumber: 'halaman-terbuka', jalur: '', status: 0, teks: String(mentah || ''), sebab: '' };
  const teks = String(isi.teks || '');
  const kuota = uraiRscKuota(teks) || uraiKuotaTeks(teks);
  if (kuota) kuota.syncAt = Number(sekarang) || Date.now();
  return {
    kuota: kuota || null,
    sumber: String(isi.sumber || ''),
    jalur: String(isi.jalur || ''),
    status: Number(isi.status) || 0,
    sebab: kuota ? '' : String(isi.sebab || 'Data kuota belum ditemukan di halaman akun.'),
    langkah: Array.isArray(isi.langkah) ? isi.langkah.slice(0, 6).map(String) : [],
    cuplikan: sanitasiCuplikanKuota(teks)
  };
}

async function bacaKuotaWebviewRinci(webview, sekarang, skrip) {
  if (!webview || typeof webview.executeJavaScript !== 'function') {
    return {
      kuota: null, sumber: '', jalur: '', status: 0,
      sebab: 'Ruang akun belum termuat.', langkah: [], cuplikan: ''
    };
  }
  try {
    const mentah = await webview.executeJavaScript(skrip || skripBacaKuota());
    return hasilDariGuest(mentah, sekarang);
  } catch (e) {
    return {
      kuota: null, sumber: '', jalur: '', status: 0,
      sebab: 'Halaman akun belum bisa dibaca: ' + String(e && e.message || e).slice(0, 120),
      langkah: [], cuplikan: ''
    };
  }
}

async function bacaKuotaWebview(webview, sekarang) {
  const hasil = await bacaKuotaWebviewRinci(webview, sekarang);
  return hasil.kuota;
}

/* Bentuk aman untuk snapshot Android dan cache lokal. */
function normalisasiKuota(kuota) {
  if (!kuota || typeof kuota !== 'object') return null;
  const weeklyPersen = kuota.weekly ? persenSah(kuota.weekly.persen) : null;
  const additionalPersen = kuota.additional ? persenSah(kuota.additional.persen) : null;
  if (weeklyPersen == null && additionalPersen == null) return null;
  return {
    paket: String(kuota.paket || '').slice(0, 40),
    syncAt: Number(kuota.syncAt) || 0,
    weekly: weeklyPersen == null ? null : {
      persen: weeklyPersen,
      reset: String(kuota.weekly.reset || '').slice(0, 120)
    },
    additional: additionalPersen == null ? null : {
      persen: additionalPersen,
      sisa: String(kuota.additional.sisa || '').slice(0, 80)
    }
  };
}

const KuotaToken = {
  JEDA_SEGAR_KUOTA_MS,
  JEDA_SESUDAH_BALAS_MS,
  BATAS_BACA_KUOTA_MS,
  denganBatasWaktu,
  JALUR_HALAMAN_KUOTA,
  ID_ACTION_CADANGAN,
  uraiKuotaTeks,
  uraiSubscription,
  uraiRscKuota,
  sanitasiCuplikanKuota,
  warnaBarKuota,
  formatSyncKuota,
  formatPersenKuota,
  perluSegarkanKuota,
  skripBacaKuota,
  skripBacaHalamanKuota,
  hasilDariGuest,
  bacaKuotaWebviewRinci,
  bacaKuotaWebview,
  normalisasiKuota
};

if (typeof module !== 'undefined' && module.exports) module.exports = KuotaToken;
if (typeof window !== 'undefined') window.KuotaToken = KuotaToken;
