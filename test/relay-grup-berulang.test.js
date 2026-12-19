'use strict';
/*
 * Uji kirim grup berulang panel tersembunyi (1.0.74).
 * Bukti lapangan Robby: kirim grup gagal serentak ke Pepper,
 * Ziggy, Elsa, dan Mate dengan kolom chat belum ditemukan,
 * dan itu sering terjadi. Panel ruang akun tersembunyi
 * membuat halaman akun berhenti menggambar composer.
 *
 * Uji ini menjalankan lima ronde kirim ke enam agent lewat
 * antrean per agent. Webview tiruan tiap agent berperilaku
 * seperti panel tersembunyi: composer muncul terlambat,
 * sebagian halaman kosong dulu dan baru menggambar sesudah
 * muat ulang sekali. Semua ronde wajib terkirim, muat ulang
 * paling banyak sekali per agent per ronde, dan tugas agent
 * yang sama tidak pernah jalan bersamaan.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = { window: {}, setTimeout, clearTimeout, console };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(
  path.join(__dirname, '../src/renderer/relay.js'), 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(
  path.join(__dirname, '../src/renderer/antrean-agent.js'), 'utf8'), sandbox);
const Relay = sandbox.window.Relay;
const AntreanAgent = sandbox.window.AntreanAgent;
assert.ok(Relay && AntreanAgent, 'relay dan antrean agent termuat');

const NAMA = ['Mate', 'Pepper', 'Ciora', 'Elsa', 'Nexa', 'Ziggy'];

function webviewTersembunyi(agent) {
  const wv = {
    dataset: { mpReady: '1' },
    listeners: {},
    reloadCount: 0,
    terkirim: [],
    diKolom: '',
    putaranTemukan: 0,
    addEventListener(type, fn) {
      (this.listeners[type] = this.listeners[type] || []).push(fn);
    },
    reload() {
      this.reloadCount += 1;
      setTimeout(() => {
        this.dataset.mpReady = '1';
        (this.listeners['dom-ready'] || []).forEach((fn) => fn());
      }, 2);
    },
    sendInputEvent() {},
    async executeJavaScript(script) {
      if (script.includes('/*mp-temukan*/')) {
        this.putaranTemukan += 1;
        /* Agent genap: halaman kosong sampai dimuat ulang.
         * Agent ganjil: composer muncul sesudah beberapa
         * putaran dibangunkan. */
        if (agent.id % 2 === 0 && this.reloadCount === agent.reloadAwalRonde) {
          return { ok: false, login: false, onMuse: true, kosong: true };
        }
        if (this.putaranTemukan < agent.ambang) {
          return { ok: false, login: false, onMuse: true, kosong: false };
        }
        return { ok: true, input: 'textarea', send: '', reply: 'article',
          login: false, onMuse: true };
      }
      if (script.includes('/*mp-probe*/')) {
        return this.putaranTemukan >= agent.ambang &&
          !(agent.id % 2 === 0 && this.reloadCount === agent.reloadAwalRonde);
      }
      if (script.includes('Kolom ketik tidak ditemukan')) {
        const cocok = /"([^"]*selamat[^"]*)"/.exec(script) ||
          /'([^']*selamat[^']*)'/.exec(script);
        this.diKolom = cocok ? cocok[1] : 'selamat malam semuanya';
        return { ok: true, value: this.diKolom };
      }
      if (script.includes('/*mp-keadaan-kirim*/')) {
        const sudah = this.terkirim.length > agent.terkirimAwalRonde;
        return { masihMengirim: false, terkirim: sudah,
          diKolom: !sudah, tampil: sudah };
      }
      if (script.includes('/*mp-enter*/')) {
        if (this.diKolom) {
          this.terkirim.push(this.diKolom);
          this.diKolom = '';
        }
        return { ok: true };
      }
      return { ok: true };
    }
  };
  return wv;
}

(async () => {
  const antrean = AntreanAgent.buatAntrean();
  const agents = NAMA.map((name, i) => {
    const agent = { id: i + 1, name, ambang: 2 + (i % 3),
      reloadAwalRonde: 0, terkirimAwalRonde: 0, jalanBersamaan: 0, maksBersamaan: 0 };
    agent.wv = webviewTersembunyi(agent);
    return agent;
  });

  for (let ronde = 1; ronde <= 5; ronde += 1) {
    /* Ronde baru: panel tersembunyi lagi, composer hilang lagi. */
    agents.forEach((agent) => {
      agent.wv.putaranTemukan = 0;
      agent.reloadAwalRonde = agent.wv.reloadCount;
      agent.terkirimAwalRonde = agent.wv.terkirim.length;
    });
    const hasil = await Promise.all(agents.map((agent) => antrean.jalan(agent.id, async () => {
      agent.jalanBersamaan += 1;
      agent.maksBersamaan = Math.max(agent.maksBersamaan, agent.jalanBersamaan);
      try {
        const calib = await Relay.temukanKalibrasi(agent.wv,
          { timeout: 8000, interval: 5 });
        assert.ok(calib, agent.name + ' ronde ' + ronde + ' composer ketemu');
        await Relay.sendWithRetry(agent.wv, calib, 'selamat malam semuanya',
          { nama: agent.name, attempts: 1, verifyInterval: 5,
            clickVerifyTimeout: 200, enterVerifyTimeout: 1000 });
        return agent.name;
      } finally {
        agent.jalanBersamaan -= 1;
      }
    }, { sidik: 'grup:1:ronde-' + ronde })));
    assert.strictEqual(hasil.length, 6, 'enam agent selesai ronde ' + ronde);
    agents.forEach((agent) => {
      assert.strictEqual(agent.wv.terkirim.length, ronde,
        agent.name + ' terkirim tiap ronde');
      assert.ok(agent.wv.reloadCount - agent.reloadAwalRonde <= 1,
        agent.name + ' muat ulang paling banyak sekali ronde ' + ronde);
      assert.strictEqual(agent.maksBersamaan, 1,
        agent.name + ' tidak pernah jalan bersamaan dengan dirinya');
    });
  }

  /* Sambungan log relay dan giliran bangun di aplikasi. */
  const appJs = fs.readFileSync(
    path.join(__dirname, '../src/renderer/app.js'), 'utf8');
  assert.ok(appJs.includes('function giliranBangun('), 'webview dibangunkan bergiliran');
  assert.ok(appJs.includes('await giliranBangun(m, wv)'), 'siapkanRelay lewat giliran bangun');
  assert.ok(appJs.includes('function catatRelay('), 'log relay ringkas di renderer');
  assert.ok(appJs.includes("catatRelay(m, 'antar-gagal'"), 'kegagalan antar tercatat');
  const mainJs = fs.readFileSync(
    path.join(__dirname, '../src/main.js'), 'utf8');
  assert.ok(mainJs.includes("'relay.log'"), 'relay.log di folder data');
  assert.ok(mainJs.includes("ipcMain.on('app:catat-relay'"), 'IPC log relay');

  console.log('relay-grup-berulang.test.js lulus: lima ronde enam agent panel tersembunyi terkirim semua, muat ulang paling banyak sekali, antrean per agent terjaga.');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
