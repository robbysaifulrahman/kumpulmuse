'use strict';
/*
 * Pemuatan ruang akun (1.0.51).
 *
 * Bukti lapangan Windows 1.0.50: panel Mate dan Nexa berisi
 * teks mentah AsyncSocketException SSL timeout, Pepper kembali
 * ke halaman login. Kode lama membuat webview akun terkalibrasi
 * lalu menjalankan uji diri semuanya paralel saat aplikasi
 * dibuka. Tidak ada pendengar did-fail-load, jadi halaman error
 * jaringan tampil apa adanya dan statusnya dibaca sebagai belum
 * login. Simpan Pengaturan juga memuat ulang semua webview walau
 * alamat Muse tidak berubah.
 *
 * Modul ini memegang aturan murninya: antrean muat satu per satu,
 * klasifikasi error jaringan, jeda percobaan ulang, nama partisi
 * persisten, dan label status akun. app.js memasang aturan ini ke
 * elemen webview. Sesi login tidak dibersihkan di sini.
 */

const JEDA_ANTAR_AKUN_MS = 1200;
const JEDA_PERCOBAAN_ULANG_MS = [3000, 8000, 20000];
const BATAS_MUAT_AKUN_MS = 25000;

function partisiAkun(memberId) {
  return 'persist:mp-akun-' + memberId;
}

function jedaPercobaanUlang(percobaan) {
  const n = Number(percobaan);
  if (!Number.isInteger(n) || n < 1 || n > JEDA_PERCOBAAN_ULANG_MS.length) return null;
  return JEDA_PERCOBAAN_ULANG_MS[n - 1];
}

function pesanGangguanJaringan(nama) {
  return 'Koneksi ke Muse ' + (nama || 'akun ini') + ' sedang terganggu. ' +
    'Sesi loginnya tetap tersimpan di perangkat ini. Tekan Muat ulang akun, lalu kirim lagi sesudah halamannya tampil.';
}

function klasifikasiGalatMuat(galat) {
  const g = galat || {};
  if (g.isMainFrame === false) return null;
  const kode = Number(g.errorCode);
  const uraian = String(g.errorDescription || g.message || '');
  if (kode === -3 || /ERR_ABORTED/i.test(uraian)) return null;
  const kodeJaringan = new Set([-2, -6, -7, -15, -21]);
  const kodeJaringanChromium = Number.isFinite(kode) && kode <= -100 && kode >= -1000;
  const teksJaringan = /AsyncSocketException|SSL connect|ERR_(CONNECTION|NETWORK|TIMED_OUT|NAME_NOT_RESOLVED|INTERNET_DISCONNECTED|SSL|CERT|PROXY|ADDRESS_UNREACHABLE|EMPTY_RESPONSE|SOCKET)/i;
  if (!kodeJaringan.has(kode) && !kodeJaringanChromium && !teksJaringan.test(uraian)) return null;
  return {
    jenis: 'jaringan',
    kode: Number.isFinite(kode) ? kode : null,
    pesan: 'Koneksi ke Muse terputus atau terlalu lama menjawab.'
  };
}

function klasifikasiTeksHalaman(teks) {
  const isi = String(teks || '').trim();
  if (!isi || isi.length > 500) return null;
  if (/^AsyncSocketException:/i.test(isi) || /SSL connect timed out/i.test(isi) ||
      /^ERR_(CONNECTION|NETWORK|TIMED_OUT|NAME_NOT_RESOLVED|INTERNET_DISCONNECTED|SSL|CERT|PROXY|ADDRESS_UNREACHABLE|EMPTY_RESPONSE|SOCKET)/i.test(isi)) {
    return {
      jenis: 'jaringan',
      kode: null,
      pesan: 'Koneksi ke Muse terputus atau terlalu lama menjawab.'
    };
  }
  return null;
}

function statusAkunDariSinyal(s) {
  const sinyal = s || {};
  if (sinyal.fase === 'gangguan') return 'gangguan';
  if (sinyal.fase === 'antre' || sinyal.fase === 'memuat' || sinyal.fase === 'memeriksa') return 'memuat';
  if (sinyal.fase === 'belum-login') return 'bad';
  /* Balasan yang masuk terverifikasi adalah bukti akun hidup
   * dan login, titiknya hijau walau sidik jari chat belum ada
   * (1.0.58). */
  if (sinyal.fase === 'terhubung') return (sinyal.terkunci || sinyal.terbuktiBalas) ? 'ok' : 'warn';
  if (!sinyal.muat) return 'mati';
  /* Halaman termuat tanpa bukti formulir login bukan bukti
   * Belum login (1.0.61). Akun yang sudah membalas sempat
   * tampil Belum login di kartu Beranda. Keadaan belum jelas
   * terbaca memeriksa sampai sinyal login atau formulir
   * login yang terlihat membuktikannya. */
  if (!sinyal.login) return 'memuat';
  return (sinyal.terkunci || sinyal.terbuktiBalas) ? 'ok' : 'warn';
}

function labelStatusAkun(s) {
  const status = statusAkunDariSinyal(s);
  if (status === 'gangguan') return 'Gangguan jaringan';
  if (status === 'memuat') return s && s.fase === 'memeriksa' ? 'Memeriksa akun' : 'Memuat akun';
  if (status === 'bad') return 'Belum login';
  if (status === 'ok' || status === 'warn') return 'Terhubung';
  return 'Belum termuat';
}

function buatAntreanMuat(opsi) {
  const o = opsi || {};
  const jeda = Number.isFinite(o.jeda) ? Math.max(0, o.jeda) : JEDA_ANTAR_AKUN_MS;
  const tidur = typeof o.tidur === 'function'
    ? o.tidur
    : (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const antre = [];
  const perKunci = new Map();
  let berjalan = false;
  let aktif = null;

  async function proses() {
    if (berjalan) return;
    berjalan = true;
    try {
      while (antre.length) {
        const item = antre.shift();
        aktif = item;
        try {
          item.selesai(await item.tugas());
        } catch (err) {
          item.gagal(err);
        } finally {
          perKunci.delete(item.kunci);
          aktif = null;
        }
        if (antre.length && jeda > 0) await tidur(jeda);
      }
    } finally {
      berjalan = false;
      aktif = null;
      if (antre.length) proses();
    }
  }

  function tambah(kunci, tugas, pilihan) {
    const ada = perKunci.get(kunci);
    if (ada) {
      if (pilihan && pilihan.prioritas) {
        const i = antre.indexOf(ada);
        if (i > 0) {
          antre.splice(i, 1);
          antre.unshift(ada);
        }
      }
      return ada.janji;
    }
    let selesai;
    let gagal;
    const janji = new Promise((resolve, reject) => { selesai = resolve; gagal = reject; });
    const item = { kunci, tugas, janji, selesai, gagal };
    perKunci.set(kunci, item);
    if (pilihan && pilihan.prioritas) antre.unshift(item);
    else antre.push(item);
    proses();
    return janji;
  }

  function hapus(kunci) {
    const item = perKunci.get(kunci);
    if (!item || item === aktif) return false;
    const i = antre.indexOf(item);
    if (i < 0) return false;
    antre.splice(i, 1);
    perKunci.delete(kunci);
    item.selesai(false);
    return true;
  }

  return {
    tambah,
    hapus,
    get aktifKunci() { return aktif ? aktif.kunci : null; },
    get panjang() { return antre.length; }
  };
}

const AkunMuat = {
  JEDA_ANTAR_AKUN_MS,
  JEDA_PERCOBAAN_ULANG_MS,
  BATAS_MUAT_AKUN_MS,
  partisiAkun,
  jedaPercobaanUlang,
  pesanGangguanJaringan,
  klasifikasiGalatMuat,
  klasifikasiTeksHalaman,
  statusAkunDariSinyal,
  labelStatusAkun,
  buatAntreanMuat
};

if (typeof module !== 'undefined' && module.exports) module.exports = AkunMuat;
if (typeof window !== 'undefined') window.AkunMuat = AkunMuat;
