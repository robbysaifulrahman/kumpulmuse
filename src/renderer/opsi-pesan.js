'use strict';
/*
 * Pilihan opsi pada balasan agent KumpulMuse (1.0.82).
 * Modul murni: mengurai blok Pilihan di akhir balasan agent
 * menjadi tombol opsi di chat pribadi dan Grup Tim, gaya
 * kotak garis putus putus seperti pilihan pada Muse.
 * Format yang diajarkan ke agent:
 *
 * Pilihan:
 * - Pakai visual3, ganti cover paket postingnya
 * - Tetap visual2 saja
 *
 * Daftar bernomor juga diterima. Daftar mentahnya disembunyikan
 * dari teks pesan, tombolnya yang tampil. Klik tombol mengirim
 * teks pilihan itu sebagai pesan Bos ke chat yang sama.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.OpsiPesan = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const OPSI_MAKS = 6;
  const OPSI_MIN = 2;

  function bersihOpsi(teks) {
    return String(teks || '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 200);
  }

  function normalisasiOpsi(daftar) {
    if (!Array.isArray(daftar)) return [];
    const hasil = [];
    daftar.forEach((x) => {
      const bersih = bersihOpsi(x);
      if (bersih && !hasil.includes(bersih)) hasil.push(bersih);
    });
    return hasil.length >= OPSI_MIN ? hasil.slice(0, OPSI_MAKS) : [];
  }

  /* Urai blok Pilihan dari teks balasan. Blok harus berupa
   * baris "Pilihan:" diikuti daftar strip atau bernomor,
   * atau bentuk sebaris "Pilihan: A; B". Kurang dari dua
   * pilihan berarti bukan blok opsi, teks dibiarkan utuh. */
  function urai(teks) {
    const asli = String(teks || '');
    const baris = asli.split('\n');
    for (let i = 0; i < baris.length; i += 1) {
      const cocok = /^\s*(?:\*\*)?pilihan(?:\*\*)?\s*:\s*(.*)$/i.exec(baris[i]);
      if (!cocok) continue;
      const opsi = [];
      const sebaris = cocok[1].trim();
      if (sebaris) {
        sebaris.split(';').forEach((x) => {
          const bersih = bersihOpsi(x.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, ''));
          if (bersih) opsi.push(bersih);
        });
      }
      let j = i + 1;
      let kosongBeruntun = 0;
      while (j < baris.length) {
        const item = /^\s*(?:[-*•]|\d+[.)])\s+(.+)$/.exec(baris[j]);
        if (item) {
          const bersih = bersihOpsi(item[1]);
          if (bersih) opsi.push(bersih);
          kosongBeruntun = 0;
          j += 1;
          continue;
        }
        if (!baris[j].trim() && opsi.length && kosongBeruntun < 1) {
          kosongBeruntun += 1;
          j += 1;
          continue;
        }
        break;
      }
      const daftar = normalisasiOpsi(opsi);
      if (!daftar.length) return { teks: asli, opsi: [] };
      const sisa = baris.slice(0, i).concat(baris.slice(j));
      const teksBersih = sisa.join('\n').replace(/\n{3,}/g, '\n\n').trim();
      return { teks: teksBersih, opsi: daftar };
    }
    return { teks: asli, opsi: [] };
  }

  /* Bentuk tampil untuk satu pesan tersimpan. Pesan lama yang
   * belum punya bidang opsi diurai dari teksnya saat dirender,
   * pilihan terpilih yang tersimpan tetap dihormati. */
  function untukPesan(pesan) {
    const p = pesan || {};
    const tersimpan = normalisasiOpsi(p.opsi);
    const hasil = tersimpan.length
      ? { teks: String(p.body != null ? p.body : p.isi || ''), opsi: tersimpan }
      : urai(p.body != null ? p.body : p.isi || '');
    let terpilih = Number(p.opsiTerpilih);
    if (!Number.isInteger(terpilih) || terpilih < 0 || terpilih >= hasil.opsi.length) {
      terpilih = -1;
    }
    return { teks: hasil.teks, opsi: hasil.opsi, terpilih };
  }

  /* Instruksi format yang ditempel ke konteks agent, grup,
   * chat pribadi, dan perintah kerja. */
  function instruksi() {
    return '[Pilihan opsi] Bila balasanmu meminta Bos memilih di antara beberapa jalan, ' +
      'akhiri balasan dengan blok persis seperti ini:\n' +
      'Pilihan:\n' +
      '- teks pilihan pertama\n' +
      '- teks pilihan kedua\n' +
      'Tiap pilihan satu baris, dua sampai enam pilihan, teksnya kalimat perintah yang ' +
      'siap dikirim Bos apa adanya. Aplikasi mengubah blok itu menjadi tombol pilihan ' +
      'di chat, jadi jangan menulis nomor atau penjelasan tambahan di dalam blok. ' +
      'Tanpa kebutuhan memilih, jangan menulis blok Pilihan.';
  }

  return { OPSI_MAKS, OPSI_MIN, bersihOpsi, normalisasiOpsi, urai, untukPesan, instruksi };
});
