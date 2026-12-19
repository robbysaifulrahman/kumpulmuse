'use strict';
/*
 * Uji kuota token per agent 1.0.61.
 *
 * Referensi tangkapan layar Muse Multi dari Robby: kartu
 * agent berisi Kuota Token, label Paket gratis, waktu Sync,
 * bar Weekly persen used dan reset, bar Additional Permanen
 * persen used dan sisa.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const KuotaToken = require('../src/renderer/kuota');

const appJs = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
const indexHtml = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
const preloadJs = fs.readFileSync(path.join(__dirname, '../src/preload.js'), 'utf8');
const mainJs = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8');
const androidKt = fs.readFileSync(
  path.join(__dirname, '../android/app/src/main/java/id/kumpulmuse/app/MainActivity.kt'), 'utf8');

function webviewTiruan(teksHalaman) {
  return {
    executeJavaScript(script) {
      assert.ok(script.includes('weekly'), 'skrip guest mencari kuota');
      return Promise.resolve(teksHalaman);
    }
  };
}

(async () => {
  /* Halaman kuota weekly 5 persen, paket gratis. */
  const longgar = await KuotaToken.bacaKuotaWebview(webviewTiruan(
    'Kuota Token Paket gratis\n' +
    'Weekly5% used • Reset Batas mingguan diatur ulang pada Senin 08.00\n' +
    'Additional • Permanen0% used • 0% digunakan (sisa 99%)'
  ), new Date(2026, 11, 5, 22, 34).getTime());
  assert.strictEqual(longgar.paket, 'Paket gratis');
  assert.strictEqual(longgar.weekly.persen, 5);
  assert.strictEqual(longgar.weekly.reset, 'Senin 08.00');
  assert.strictEqual(longgar.additional.persen, 0);
  assert.strictEqual(longgar.additional.sisa, '99%');
  assert.strictEqual(KuotaToken.formatSyncKuota(longgar.syncAt), '5 Des, 22.34');
  assert.strictEqual(KuotaToken.warnaBarKuota(longgar.weekly.persen), 'longgar');

  /* Weekly 100 persen tampil merah penuh. */
  const penuh = await KuotaToken.bacaKuotaWebview(webviewTiruan(
    'Kuota Token Paket gratis\n' +
    'Weekly100% used • Reset Batas mingguan diatur ulang pada Senin\n' +
    'Additional • Permanen3% used • 3% digunakan (sisa 10 kredit)'
  ));
  assert.strictEqual(penuh.weekly.persen, 100);
  assert.strictEqual(penuh.additional.persen, 3);
  assert.strictEqual(KuotaToken.warnaBarKuota(penuh.weekly.persen), 'penuh');
  assert.strictEqual(KuotaToken.warnaBarKuota(70), 'menengah');

  /* Paket berbayar terbaca labelnya. */
  const berbayar = KuotaToken.uraiKuotaTeks(
    'Plus plan\nWeekly 42,5% used\nAdditional 10% used remaining 90%');
  assert.strictEqual(berbayar.paket, 'Paket Plus');
  assert.strictEqual(berbayar.weekly.persen, 42.5);
  assert.strictEqual(KuotaToken.formatPersenKuota(42.5), '42,5%');

  /* Halaman tanpa kuota tidak mengarang angka. */
  assert.strictEqual(KuotaToken.uraiKuotaTeks('Halo, halaman chat Muse.'), null);
  assert.strictEqual(await KuotaToken.bacaKuotaWebview(webviewTiruan('')), null);
  assert.strictEqual(await KuotaToken.bacaKuotaWebview({
    executeJavaScript() { return Promise.reject(new Error('guest mati')); }
  }), null);
  assert.strictEqual(await KuotaToken.bacaKuotaWebview(null), null);

  /* Cache sync: segar tidak dibaca ulang, lama disegarkan,
   * tombol manual selalu membaca. */
  const sekarang = Date.now();
  assert.strictEqual(KuotaToken.perluSegarkanKuota(longgar, longgar.syncAt + 1000, false), false);
  assert.strictEqual(
    KuotaToken.perluSegarkanKuota(longgar, longgar.syncAt + KuotaToken.JEDA_SEGAR_KUOTA_MS, false), true);
  assert.strictEqual(KuotaToken.perluSegarkanKuota(longgar, sekarang, true), true);
  assert.strictEqual(KuotaToken.perluSegarkanKuota(null, sekarang, false), true);

  /* Normalisasi snapshot membuang bentuk rusak. */
  assert.strictEqual(KuotaToken.normalisasiKuota({ weekly: { persen: 'bukan angka' } }), null);
  assert.strictEqual(KuotaToken.normalisasiKuota(null), null);
  const normal = KuotaToken.normalisasiKuota(longgar);
  assert.strictEqual(normal.weekly.persen, 5);

  /* Pasangan tampilan desktop dan Android terpasang. */
  assert.ok(indexHtml.includes('kuota.js'), 'kuota.js dimuat renderer');
  assert.ok(appJs.includes('blokKuotaHtml(m)'), 'kartu Beranda memuat blok kuota');
  assert.ok(appJs.includes('Kuota belum terbaca.'), 'keadaan belum terbaca tampil');
  assert.ok(appJs.includes('Perbarui kuota'), 'tombol Perbarui kuota ada');
  assert.ok(appJs.includes('Pemakaian mengikuti provider.'), 'Provider API tanpa angka karangan');
  assert.ok(appJs.includes('kuota: kuotaAgent(m)'), 'kuota ikut snapshot Android');
  assert.ok(appJs.includes('jadwalKuotaAgent(m, KuotaToken.JEDA_SESUDAH_BALAS_MS)'),
    'kuota disegarkan sesudah balasan masuk');
  assert.ok(androidKt.includes('blokKuotaAndroid(m)'), 'kartu Android memuat blok kuota');
  assert.ok(androidKt.includes('Kuota belum terbaca.'), 'Android menampilkan belum terbaca');


  /* Parser tahan variasi bahasa, urutan label, dan teks
   * terpotong (1.0.61). */
  const indonesia = KuotaToken.uraiKuotaTeks(
    'Pengaturan Umum Penggunaan\nPaket gratis\n' +
    'Penggunaan mingguan 5,5 persen digunakan, batas mingguan diatur ulang pada 22 Des\n' +
    'Token tambahan permanen 0 persen digunakan, tersisa 99 persen, tidak kedaluwarsa');
  assert.strictEqual(indonesia.weekly.persen, 5.5);
  assert.strictEqual(indonesia.weekly.reset, '22 Des');
  assert.strictEqual(indonesia.additional.persen, 0);
  assert.ok(indonesia.additional.sisa.includes('99'));

  const persenDulu = KuotaToken.uraiKuotaTeks(
    'Usage Free plan 12% used Weekly limit resets on Dec 22 ' +
    '3% used (10 tokens left) Additional tokens Never expires');
  assert.strictEqual(persenDulu.weekly.persen, 12);
  assert.strictEqual(persenDulu.weekly.reset, 'Dec 22');
  assert.strictEqual(persenDulu.additional.persen, 3);
  assert.strictEqual(persenDulu.additional.sisa, '10 tokens left');

  const terpotong = KuotaToken.uraiKuotaTeks('Weekly limit resets on Dec 22. Weekly 100% us');
  assert.strictEqual(terpotong.weekly.persen, 100);

  /* Objek subscription Server Action, bentuk terbukti di
   * Muse Multi. */
  const sub = KuotaToken.uraiSubscription({
    usageRowLabel: 'Free',
    usageRowValueLabel: '5% used',
    statusSubtitle: 'Weekly limit resets on Dec 22',
    usage: { percentUsed: 5, resetsAt: 1798000000 },
    topupRowLabel: 'Additional tokens',
    topupRowValueLabel: '0% used (99% left)',
    topupTotal: 100,
    topupBalance: 99
  });
  assert.strictEqual(sub.paket, 'Paket gratis');
  assert.strictEqual(sub.weekly.persen, 5);
  assert.strictEqual(sub.weekly.reset, 'Dec 22');
  assert.strictEqual(sub.additional.persen, 0);
  assert.strictEqual(sub.additional.sisa, '99% left');

  const power = KuotaToken.uraiSubscription({
    usageRowLabel: 'Power',
    usage: { percentUsed: 42.5 },
    statusSubtitle: 'Resets on Jan 3',
    topupTotal: 200,
    topupBalance: 150
  });
  assert.strictEqual(power.paket, 'Paket Power');
  assert.strictEqual(power.weekly.persen, 42.5);
  assert.strictEqual(power.additional.persen, 25);

  /* Teks RSC Next.js dari fetchSubscriptionAction. */
  const rsc = '0:{"a":"$@1"}\n1:{"subscription":{"usageRowLabel":"Free",' +
    '"usage":{"percentUsed":100},"statusSubtitle":"Weekly limit resets on Dec 22",' +
    '"topupRowValueLabel":"3% used (10 tokens left)"}}\n';
  const dariRsc = KuotaToken.uraiRscKuota(rsc);
  assert.strictEqual(dariRsc.weekly.persen, 100);
  assert.strictEqual(dariRsc.additional.persen, 3);
  assert.strictEqual(dariRsc.additional.sisa, '10 tokens left');

  /* Webview tiruan menjawab objek rinci Server Action. */
  const rinci = await KuotaToken.bacaKuotaWebviewRinci({
    executeJavaScript(script) {
      assert.ok(script.includes('fetchSubscriptionAction'), 'skrip memakai Server Action terbukti');
      assert.ok(script.includes('Next-Action'), 'header Next-Action dipasang');
      assert.ok(script.includes('includeAgreement'), 'isi action sama dengan Muse Multi');
      return Promise.resolve({
        sumber: 'fetchSubscriptionAction',
        jalur: '/ (Next-Action fetchSubscriptionAction)',
        status: 200,
        teks: rsc,
        sebab: ''
      });
    }
  }, new Date(2026, 11, 17, 15, 45).getTime());
  assert.strictEqual(rinci.kuota.weekly.persen, 100);
  assert.strictEqual(KuotaToken.formatSyncKuota(rinci.kuota.syncAt), '17 Des, 15.45');

  /* Halaman kuota terpisah: skrip menekan Settings lalu
   * General, jalur kandidat mulai Settings General. */
  assert.strictEqual(KuotaToken.JALUR_HALAMAN_KUOTA[0], '/settings/general');
  const skripHalaman = KuotaToken.skripBacaHalamanKuota();
  assert.ok(skripHalaman.includes('settings|pengaturan'), 'skrip mencari Settings atau Pengaturan');
  assert.ok(skripHalaman.includes('general|umum'), 'skrip mencari General atau Umum');
  const halaman = await KuotaToken.bacaKuotaWebviewRinci({
    executeJavaScript() {
      return Promise.resolve({
        sumber: 'halaman-kuota', jalur: '/settings/general', status: 200,
        teks: 'Settings General Usage Free plan Weekly 5% used Weekly limit resets on Dec 22 Additional tokens 0% used (99% left) Never expires',
        sebab: '', langkah: ['Settings', 'General']
      });
    }
  }, Date.now(), skripHalaman);
  assert.strictEqual(halaman.kuota.weekly.persen, 5);
  assert.deepStrictEqual(halaman.langkah, ['Settings', 'General']);

  /* Cuplikan log membuang data pribadi. */
  const cuplikan = KuotaToken.sanitasiCuplikanKuota(
    'Weekly 5% used untuk seseorang@contoh.com\n' +
    'subscription token 406cd44441421b58cea8309747129141947de9f499\n' +
    'baris pribadi tanpa kata kunci\n' +
    'Usage https://muse.ai/settings/general?token=rahasia');
  assert.ok(!cuplikan.includes('seseorang@contoh.com'), 'email dibuang dari log');
  assert.ok(!cuplikan.includes('406cd444'), 'token panjang dibuang dari log');
  assert.ok(!cuplikan.includes('rahasia'), 'query URL dibuang dari log');
  assert.ok(!cuplikan.includes('baris pribadi'), 'baris tanpa kata kuota tidak disimpan');

  /* Pasangan status, tombol halaman kuota, webview
   * tersembunyi, dan log lokal terpasang di aplikasi. */
  assert.ok(appJs.includes('bacaKuotaHalamanTerpisah(m)'), 'cadangan webview tersembunyi terpisah');
  assert.ok(appJs.includes('AkunMuat.partisiAkun(m.id)'), 'webview kuota memakai partisi akun sama');
  assert.ok(appJs.includes('Membaca kuota dari akun'), 'status membaca tampil');
  assert.ok(appJs.includes('Kuota terbaca. Sync'), 'status berhasil dengan waktu sync');
  assert.ok(appJs.includes('Buka halaman kuota'), 'tombol Buka halaman kuota ada');
  assert.ok(appJs.includes('bukaHalamanKuotaAgent(m)'), 'tombol halaman kuota terhubung');
  assert.ok(appJs.includes('kuota.log folder data'), 'sebab gagal menyebut log');
  assert.ok(preloadJs.includes('catatLogKuota'), 'preload log kuota');
  assert.ok(mainJs.includes("'kuota.log'"), 'proses main menulis kuota.log');

  /* Panel ruang akun tersembunyi secara bawaan (1.0.59, tetap di 1.0.61). */
  const css = fs.readFileSync(path.join(__dirname, '../src/renderer/styles.css'), 'utf8');
  assert.ok(appJs.includes('let panelAkunTerbukaId = null'), 'panel tertutup secara bawaan');
  assert.ok(appJs.includes('function bukaPanelAkun(id)'), 'panel dibuka per agent');
  assert.ok(appJs.includes('function tutupPanelAkun()'), 'panel bisa ditutup');
  assert.ok(indexHtml.includes('id="btn-panel-akun-tutup"'), 'tombol Tutup panel ada');
  assert.ok(indexHtml.includes('Tampilkan panel akun selalu'), 'pilihan panel selalu di Pengaturan');
  assert.ok(indexHtml.includes('id="btn-grup-ruang"'), 'tombol Buka ruang akun di Grup Tim');
  assert.ok(css.includes('body.panel-satu'), 'panel satu akun tampil rapi');
  assert.ok(!/#view-akun\.hidden \{[^}]*display: none/.test(css),
    'webview tetap hidup di latar, panel tidak memakai display none');

  /* Batas total membaca kuota (1.0.61): janji yang tidak
   * selesai ditolak sesudah batas, kartu tidak menggantung. */
  assert.strictEqual(KuotaToken.BATAS_BACA_KUOTA_MS, 30000);
  await assert.rejects(
    KuotaToken.denganBatasWaktu(new Promise(() => {}), 20, 'Membaca kuota melewati batas 30 detik.'),
    /melewati batas 30 detik/);
  assert.strictEqual(await KuotaToken.denganBatasWaktu(Promise.resolve(7), 1000), 7);
  assert.ok(appJs.includes('denganBatasWaktu'), 'pembacaan kuota dibatasi waktu di aplikasi');
  assert.ok(appJs.includes('batas 30 detik'), 'status membaca menyebut batasnya');

  /* Kartu agent Beranda (1.0.61): status satu baris, Ruang
   * akun baris sendiri, Atur dan Hapus berbagi lebar, grid
   * 4, 2, 1 kolom. */
  assert.ok(appJs.includes('mc-status-baris'), 'status kartu satu baris');
  assert.ok(appJs.includes('mc-aksi'), 'Atur dan Hapus satu baris aksi');
  assert.ok(css.includes('grid-template-columns: repeat(4, minmax(0, 1fr))'), 'grid empat kolom');
  assert.ok(css.includes('grid-template-columns: repeat(2, minmax(0, 1fr))'), 'grid dua kolom');
  assert.ok(css.includes('.member-card .mc-ruang'), 'tombol Ruang akun lebar penuh');

  console.log('kuota.test.js lulus');
})().catch((e) => { console.error(e); process.exit(1); });
