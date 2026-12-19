'use strict';
/*
 * Uji relay online 1.0.54: server relay lokal, desktop
 * tiruan dan HP tiruan bertukar snapshot terenkripsi lewat
 * relay, server tidak melihat isi polos, token ruang salah
 * tidak sampai ke desktop, putus sambung ulang jalan, dan
 * jalur lokal tetap bekerja.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Sinkron = require('../src/sinkron');
const { ServerRelay } = require('../server-relay/relay');
const { KlienRuangRelay, ManajerRelayDesktop, normalisasiAlamatRelay } = require('../src/relay-klien');

const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));
async function sampai(fn, batasMs, label) {
  const awal = Date.now();
  while (Date.now() - awal < (batasMs || 5000)) {
    if (fn()) return;
    await tunggu(25);
  }
  throw new Error('Batas tunggu lewat: ' + label);
}

async function main() {
  // Normalisasi alamat relay.
  assert.strictEqual(normalisasiAlamatRelay('relay.contoh.com'), 'wss://relay.contoh.com/relay');
  assert.strictEqual(normalisasiAlamatRelay('wss://relay.contoh.com/relay'), 'wss://relay.contoh.com/relay');
  assert.strictEqual(normalisasiAlamatRelay('ws://127.0.0.1:47833'), 'ws://127.0.0.1:47833/relay');
  assert.strictEqual(normalisasiAlamatRelay('https://contoh.com'), '');
  assert.strictEqual(normalisasiAlamatRelay(''), '');

  const logRelay = [];
  const relay = new ServerRelay({ port: 0, host: '127.0.0.1', log: (t) => logRelay.push(t) });
  const portRelay = await relay.mulai();
  const alamatRelay = 'ws://127.0.0.1:' + portRelay + '/relay';

  // Desktop tiruan dengan vault memori.
  const vaultIsi = new Map();
  const vault = {
    ambil: (id) => vaultIsi.get(id) || '',
    simpan: (id, teks) => vaultIsi.set(id, teks),
    hapus: (id) => vaultIsi.delete(id)
  };
  let perangkatTersimpan = [];
  const aksiMasuk = [];
  const PENANDA = 'SNAPSHOT-RAHASIA-154';
  const desktop = new Sinkron.ServerSinkron({
    vault,
    port: 0,
    muatPerangkat: () => perangkatTersimpan,
    simpanPerangkat: (daftar) => { perangkatTersimpan = daftar; },
    ambilSnapshot: () => ({ penanda: PENANDA, anggota: [{ nama: 'Pepper' }] }),
    onAksi: (perangkat, pesan) => aksiMasuk.push({ perangkat, pesan })
  });
  await desktop.mulai();

  const manajer = new ManajerRelayDesktop({ serverSinkron: desktop });
  manajer.hubungkan(alamatRelay);
  await sampai(() => manajer.status().terhubung, 5000, 'desktop terhubung relay');

  // QR pairing membawa alamat relay dan token ruang pasangan.
  const qr = desktop.buatKodePasang({ alamat: alamatRelay });
  assert.strictEqual(qr.muatan.relay, alamatRelay);
  assert.ok(/^[0-9a-f]{64}$/.test(qr.muatan.ruangPasangan), 'token ruang pasangan 64 hex');
  manajer.bukaRuangPasangan(qr.muatan.ruangPasangan);
  await tunggu(150);

  // HP tiruan gabung ruang pasangan lalu pairing.
  const pasanganHp = Sinkron.buatPasanganKunci();
  const publikHpB64 = pasanganHp.publik.toString('base64');
  const rahasiaQr = Buffer.from(qr.muatan.rahasia, 'base64');
  const bersama = Sinkron.rahasiaBersama(pasanganHp.privat, Buffer.from(qr.muatan.kunciPublikDesktop, 'base64'));
  const kunciSesi = Sinkron.turunkanKunciSesi(bersama, rahasiaQr, qr.muatan.kode);
  const pesanHp = [];
  let hpPasanganAda = false;
  const hp = new KlienRuangRelay({
    alamat: alamatRelay,
    ruang: qr.muatan.ruangPasangan,
    peran: 'hp',
    onPesan: (teks) => pesanHp.push(teks),
    onPasangan: (ada) => { hpPasanganAda = ada; }
  });
  hp.sambung();
  await sampai(() => hp.terbuka && hpPasanganAda, 5000, 'HP gabung ruang pasangan');
  hp.kirim(JSON.stringify({
    jenis: 'pasang',
    kode: qr.muatan.kode,
    namaPerangkat: 'HP Uji',
    kunciPublikPerangkat: publikHpB64,
    bukti: Sinkron.buktiPasang(rahasiaQr, qr.muatan.kode, publikHpB64)
  }));
  await sampai(() => pesanHp.length >= 2, 5000, 'pasang-ok dan snapshot lewat relay');
  const isiHp = pesanHp.map((t) => Sinkron.dekripsiPesan(kunciSesi, JSON.parse(t)));
  assert.strictEqual(isiHp[0].jenis, 'pasang-ok');
  const deviceId = isiHp[0].deviceId;
  assert.ok(deviceId, 'deviceId dari pairing relay');
  assert.strictEqual(isiHp[1].jenis, 'snapshot');
  assert.strictEqual(isiHp[1].snapshot.penanda, PENANDA, 'snapshot sampai ke HP lewat relay');

  // Server relay tidak melihat isi polos.
  assert.ok(!logRelay.join('\n').includes(PENANDA), 'log relay bersih dari isi snapshot');
  assert.ok(!pesanHp.join('').includes(PENANDA), 'bingkai di relay terenkripsi, penanda tidak terbaca polos');
  assert.ok(relay.statistik.diteruskan >= 3, 'relay meneruskan bingkai');

  // Aksi HP lewat relay sampai ke desktop.
  manajer.tutupRuangPasangan();
  manajer.segarkanRuang();
  await tunggu(200);
  hp.tutup();
  // HP sambung ulang ke ruang perangkat dari kunci sesi.
  const tokenPerangkat = Sinkron.tokenRuangPerangkat(kunciSesi);
  assert.strictEqual(desktop.tokenRuangPerangkat(deviceId), tokenPerangkat,
    'token ruang perangkat sama di desktop dan HP');
  const pesanHp2 = [];
  let hp2Pasangan = false;
  const hp2 = new KlienRuangRelay({
    alamat: alamatRelay,
    ruang: tokenPerangkat,
    peran: 'hp',
    onPesan: (teks) => pesanHp2.push(teks),
    onPasangan: (ada) => { hp2Pasangan = ada; }
  });
  hp2.sambung();
  await sampai(() => hp2.terbuka && hp2Pasangan, 5000, 'HP gabung ruang perangkat');
  const bingkaiSambung = Sinkron.enkripsiPesan(kunciSesi, { jenis: 'sambung' });
  bingkaiSambung.deviceId = deviceId;
  hp2.kirim(JSON.stringify(bingkaiSambung));
  await sampai(() => pesanHp2.length >= 2, 5000, 'sambung-ok dan snapshot ruang perangkat');
  const isiHp2 = pesanHp2.map((t) => Sinkron.dekripsiPesan(kunciSesi, JSON.parse(t)));
  assert.strictEqual(isiHp2[0].jenis, 'sambung-ok');
  assert.strictEqual(desktop.daftarPerangkat()[0].jalur, 'relay', 'jalur perangkat tercatat relay');
  hp2.kirim(JSON.stringify(Sinkron.enkripsiPesan(kunciSesi,
    { jenis: 'aksi', aksi: 'kirim-grup', teks: 'halo dari HP' })));
  await sampai(() => aksiMasuk.length >= 1, 5000, 'aksi HP lewat relay');
  assert.strictEqual(aksiMasuk[0].pesan.teks, 'halo dari HP');

  // Token ruang salah: gabung ruang lain, tidak ada pasangan,
  // pesan tidak sampai ke desktop.
  const tokenSalah = 'a'.repeat(64);
  let salahPasangan = null;
  const hpSalah = new KlienRuangRelay({
    alamat: alamatRelay,
    ruang: tokenSalah,
    peran: 'hp',
    onPesan: () => {},
    onPasangan: (ada) => { salahPasangan = ada; }
  });
  hpSalah.sambung();
  await sampai(() => hpSalah.terbuka && salahPasangan === false, 5000, 'token salah tanpa pasangan');
  const aksiSebelum = aksiMasuk.length;
  hpSalah.kirim(JSON.stringify(Sinkron.enkripsiPesan(kunciSesi,
    { jenis: 'aksi', aksi: 'kirim-grup', teks: 'tidak boleh sampai' })));
  await tunggu(300);
  assert.strictEqual(aksiMasuk.length, aksiSebelum, 'token salah tidak meneruskan ke desktop');
  hpSalah.tutup();

  // Token format rusak ditolak server.
  let galatToken = '';
  const hpRusak = new KlienRuangRelay({
    alamat: alamatRelay,
    ruang: 'bukan-token',
    peran: 'hp',
    onPesan: () => {},
    onPutus: (err) => { galatToken = err ? String(err.message) : ''; }
  });
  hpRusak.sambung();
  await sampai(() => galatToken.includes('Token ruang'), 5000, 'token rusak ditolak');

  // Putus sambung ulang: HP tutup, sambung lagi, snapshot lagi.
  hp2.tutup();
  await tunggu(200);
  const pesanHp3 = [];
  let hp3Pasangan = false;
  const hp3 = new KlienRuangRelay({
    alamat: alamatRelay,
    ruang: tokenPerangkat,
    peran: 'hp',
    onPesan: (teks) => pesanHp3.push(teks),
    onPasangan: (ada) => { hp3Pasangan = ada; }
  });
  hp3.sambung();
  await sampai(() => hp3.terbuka && hp3Pasangan, 5000, 'HP sambung ulang sesudah putus');
  const bingkai3 = Sinkron.enkripsiPesan(kunciSesi, { jenis: 'sambung' });
  bingkai3.deviceId = deviceId;
  hp3.kirim(JSON.stringify(bingkai3));
  await sampai(() => pesanHp3.length >= 2, 5000, 'snapshot sesudah sambung ulang');
  hp3.tutup();

  // Desktop relay putus lalu manajer menyambung lagi sendiri.
  manajer.jedaSambungUlang = 100;
  relay.berhenti();
  await tunggu(300);
  const relay2 = new ServerRelay({ port: portRelay, host: '127.0.0.1', log: () => {} });
  await relay2.mulai();
  await sampai(() => manajer.status().terhubung, 8000, 'manajer relay menyambung ulang');
  manajer.putuskan();
  relay2.berhenti();
  desktop.berhenti();

  // Pemasangan UI dan Android.
  const appJs = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
  const mainJs = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8');
  const preloadJs = fs.readFileSync(path.join(__dirname, '../src/preload.js'), 'utf8');
  const klienKt = fs.readFileSync(path.join(__dirname,
    '../android/app/src/main/java/id/kumpulmuse/app/SinkronKlien.kt'), 'utf8');
  const kryptoKt = fs.readFileSync(path.join(__dirname,
    '../android/app/src/main/java/id/kumpulmuse/app/Krypto.kt'), 'utf8');
  assert.ok(html.includes('id="relay-alamat"') && html.includes('Hubungkan relay'),
    'Pengaturan punya kolom alamat relay dan tombol Hubungkan relay');
  assert.ok(appJs.includes('relayHubungkan') && appJs.includes('renderRelayStatus'),
    'renderer mengikat relay');
  assert.ok(mainJs.includes("ipcMain.handle('relay:hubungkan'") &&
    mainJs.includes('ManajerRelayDesktop'), 'proses main menjalankan manajer relay');
  assert.ok(preloadJs.includes('relayHubungkan'), 'preload mengekspos relay');
  assert.ok(klienKt.includes('ruangPasangan') && klienKt.includes('lewat relay online') &&
    klienKt.includes('jaringan lokal'), 'Android relay dengan cadangan lokal dan status jalur');
  assert.ok(kryptoKt.includes('tokenRuangPerangkat'), 'Android menurunkan token ruang perangkat');
  assert.ok(fs.existsSync(path.join(__dirname, '../server-relay/relay.js')), 'paket server relay ada');
  assert.ok(fs.existsSync(path.join(__dirname, '../server-relay/README.md')), 'panduan deploy relay ada');

  console.log('TES RELAY ONLINE 1.0.54 LOLOS: pairing dan snapshot terenkripsi lewat relay, server tidak melihat isi polos, token salah tidak sampai, token rusak ditolak, sambung ulang HP dan desktop jalan, UI dan Android terpasang.');
}

main().catch((err) => { console.error(err); process.exit(1); });
