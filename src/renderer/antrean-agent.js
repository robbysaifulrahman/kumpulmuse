'use strict';
/*
 * Antrean pengiriman per agent KumpulMuse (1.0.64).
 *
 * Tiap agent adalah mesin sendiri dengan webview sendiri,
 * jadi agent yang sedang menjawab tidak boleh mengunci
 * composer agent lain, Grup Tim, atau mention agent lain.
 * Modul murni ini menjalankan tugas agent berbeda secara
 * paralel, sedangkan tugas untuk agent yang sama antre
 * berurutan supaya urutan pesannya terjaga dan tidak ada
 * dua operasi menulis ke webview yang sama bersamaan.
 *
 * Pesan yang sama persis untuk agent yang sama tidak
 * diterima dua kali selama pesan pertama masih antre atau
 * berjalan. Pesan berbeda untuk agent yang sama tetap
 * diterima dan antre di belakangnya.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.AntreanAgent = api;
})(typeof window !== 'undefined' ? window : null, function () {
  function buatAntrean() {
    const rantai = new Map(); // id -> promise tugas terakhir
    const jumlah = new Map(); // id -> tugas antre + berjalan
    const sidikAktif = new Map(); // id -> Set sidik pesan

    function sibuk(id) {
      return (jumlah.get(id) || 0) > 0;
    }
    function jumlahTugas(id) {
      return jumlah.get(id) || 0;
    }
    function sidikSama(id, sidik) {
      if (!sidik) return false;
      const set = sidikAktif.get(id);
      return !!(set && set.has(sidik));
    }

    /* Jalankan tugas untuk satu agent. Mengembalikan promise
     * hasil tugas, atau null bila sidik pesan yang sama
     * sedang antre atau berjalan untuk agent itu. */
    function jalan(id, tugas, pilihan) {
      const opsi = pilihan || {};
      const sidik = opsi.sidik || '';
      if (sidikSama(id, sidik)) return null;
      if (sidik) {
        if (!sidikAktif.has(id)) sidikAktif.set(id, new Set());
        sidikAktif.get(id).add(sidik);
      }
      const antre = sibuk(id);
      jumlah.set(id, jumlahTugas(id) + 1);
      if (antre && opsi.onAntre) opsi.onAntre(jumlahTugas(id));
      const sebelum = rantai.get(id) || Promise.resolve();
      const hasil = sebelum.catch(() => {}).then(async () => {
        if (opsi.onMulai) opsi.onMulai();
        return tugas();
      });
      const selesai = hasil.catch(() => {}).then(() => {
        jumlah.set(id, Math.max(0, jumlahTugas(id) - 1));
        if (sidik && sidikAktif.has(id)) sidikAktif.get(id).delete(sidik);
        if (rantai.get(id) === selesai) rantai.delete(id);
        if (opsi.onSelesai) opsi.onSelesai(jumlahTugas(id));
      });
      rantai.set(id, selesai);
      return hasil;
    }

    return { jalan, sibuk, jumlahTugas, sidikSama };
  }

  return { buatAntrean };
});
