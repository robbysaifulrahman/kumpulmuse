'use strict';
/*
 * Penyimpanan lokal KumpulMuse.
 * Modul ini murni Node (fs/path saja) supaya bisa diuji tanpa Electron.
 * Proses utama (main.js) memakainya dengan folder userData aplikasi,
 * dan seluruh data (anggota, grup, pesan, kalibrasi) disimpan sebagai
 * satu file JSON di perangkat pengguna: kumpulmuse-data.json
 *
 * CATATAN PENTING: yang disimpan di sini HANYA data aplikasi (nama tampil,
 * peran, riwayat grup, selector kalibrasi). Kata sandi akun Muse TIDAK
 * pernah disimpan di file ini — sesi login hidup di partisi browser
 * Electron masing-masing anggota, di perangkat itu sendiri.
 */
const fs = require('fs');
const path = require('path');

const FILE_NAME = 'kumpulmuse-data.json';
const DEFAULT_MUSE_URL = 'https://muse.ai/';

function personaText(name, role, angle) {
  return (
    'Halo! Perkenalan dulu: di tim kami, nama kamu ' + name + ' dan peranmu ' + role +
    ' — ' + angle + '. Mulai sekarang jawablah selalu sebagai ' + name +
    ': santai, singkat seperti chat, Bahasa Indonesia. Kalau nanti aku mengirim topik dari grup kami, ' +
    'tanggapi dari sudut pandang peranmu itu.'
  );
}

function defaultData() {
  const now = Date.now();
  const members = [
    {
      id: 1, name: 'Mate', role: 'Koordinator', color: '#0e7c86', avatar: { wajah: 'kotak-antena', warna: '#0e7c86' },
      persona: personaText('Mate', 'Koordinator', 'kamu yang mengoordinasikan pekerjaan, keputusan, dan tindak lanjut'),
      personaSent: false
    },
    {
      id: 2, name: 'Nexa', role: 'Riset & angka', color: '#e4572e', avatar: { wajah: 'lingkaran-visor', warna: '#e4572e' },
      persona: personaText('Nexa', 'Riset & angka', 'kamu yang pegang data, angka, riset, dan bukti terukur'),
      personaSent: false
    },
    {
      id: 3, name: 'Pepper', role: 'Visual & produksi', color: '#7c4d9e', avatar: { wajah: 'kubah-senyum', warna: '#7c4d9e' },
      persona: personaText('Pepper', 'Visual & produksi', 'kamu yang mengurus visual, produksi, dan hasil akhir'),
      personaSent: false
    },
    {
      id: 4, name: 'Ziggy', role: 'Naskah & ide', color: '#2e9e4f', avatar: { wajah: 'segienam-zigzag', warna: '#2e9e4f' },
      persona: personaText('Ziggy', 'Naskah & ide', 'kamu yang mengurus ide, naskah, hook, dan dialog'),
      personaSent: false
    },
    {
      id: 5, name: 'Elsa', role: 'QC / tukang cek', color: '#e56b9f', avatar: { wajah: 'kapsul-cincin', warna: '#e56b9f' },
      persona: personaText('Elsa', 'QC / tukang cek', 'kamu yang memeriksa hasil kerja dan meminta bukti sebelum menyetujui'),
      personaSent: false
    }
  ];
  const categoryIdsAwal = { 1: [5], 2: [1, 2], 3: [1, 3], 4: [1], 5: [4] };
  members.forEach((m) => {
    m.photo = null;
    m.kind = 'muse';
    m.skillIds = ['humanizer'];
    m.categoryIds = categoryIdsAwal[m.id] || [];
  }); // foto profil pilihan pemilik, data URL atau null

  const bodies = [
    'Halo, aku Mate. Di grup ini aku membantu koordinasi dan tindak lanjut pekerjaanmu.',
    'Halo, aku Nexa. Aku membantu riset, data, dan angka.',
    'Halo, aku Pepper. Aku membantu visual dan produksi.',
    'Halo, aku Ziggy. Aku membantu ide dan naskah.',
    'Halo, aku Elsa. Aku membantu pemeriksaan hasil dan QC.'
  ];

  const messages = bodies.map((body, i) => ({
    id: i + 1,
    groupId: 1,
    senderType: 'member',
    memberId: i + 1,
    body,
    round: 1,
    verified: true,
    ts: now - (bodies.length - i) * 60000
  }));

  return {
    version: 1,
    settings: { museUrl: DEFAULT_MUSE_URL, hubUrl: '', hubToken: '' },
    owner: { name: 'Bos', role: 'Pemilik', color: '#3e7cb1', photo: null, avatar: { wajah: 'kotak-visor', warna: '#3e7cb1' } },
    members,
    categories: [
      { id: 1, name: 'Media' },
      { id: 2, name: 'Digital Marketing' },
      { id: 3, name: 'Visual dan Produksi' },
      { id: 4, name: 'QC' },
      { id: 5, name: 'Koordinator' }
    ],
    groups: [
      {
        id: 1,
        name: 'Grup Tim',
        topic: 'Koordinasi akun Muse',
        memberIds: [1, 2, 3, 4, 5]
      }
    ],
    messages,
    calibrations: {},
    providers: [],
    skills: [{ id: 'humanizer', name: 'Humanizer', description: 'Tulis dan rapikan teks supaya terbaca seperti tulisan manusia, tanpa mengubah isi.', content: '', source: 'bawaan', enabled: true, bawaan: true }]
  };
}

class Store {
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, FILE_NAME);
  }

  load() {
    let raw;
    try {
      raw = fs.readFileSync(this.file, 'utf8');
    } catch (err) {
      // Berkas belum ada: pemakaian pertama, data bawaan.
      const data = defaultData();
      this.save(data);
      return data;
    }
    try {
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || !Array.isArray(data.members) || !Array.isArray(data.messages)) {
        throw new Error('struktur data tidak dikenal');
      }
      // Data lama yang sebagian bidangnya hilang diperbaiki di
      // tempat, isinya dipertahankan. Grup hilang dibuatkan
      // Grup Tim dari anggota yang ada.
      if (!Array.isArray(data.groups) || !data.groups.length) {
        data.groups = [{
          id: 1, name: 'Grup Tim', topic: 'Koordinasi akun Muse',
          memberIds: data.members.filter((m) => m && typeof m === 'object').map((m) => m.id)
        }];
      }
      if (!data.settings || typeof data.settings !== 'object') {
        data.settings = { museUrl: DEFAULT_MUSE_URL, hubUrl: '', hubToken: '' };
      }
      if (!data.calibrations || typeof data.calibrations !== 'object') data.calibrations = {};
      return data;
    } catch (err) {
      // Berkas rusak tidak ditimpa diam-diam. Berkas lama
      // dicadangkan dengan cap waktu supaya bisa diperiksa atau
      // dipulihkan manual, lalu aplikasi jalan dengan data
      // bawaan dan layar pemulihan mencatat kejadiannya.
      try {
        const cap = new Date().toISOString().replace(/[:.]/g, '-');
        fs.renameSync(this.file, path.join(this.dir, 'kumpulmuse-data.rusak-' + cap + '.json'));
      } catch (e) { /* cadangan gagal, data bawaan tetap jalan */ }
      const data = defaultData();
      this.save(data);
      return data;
    }
  }

  save(data) {
    fs.mkdirSync(this.dir, { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, this.file);
  }

  /*
   * Kamera diagnostik (1.0.8): menulis berkas teks diagnostik ke
   * folder data aplikasi yang sama dengan file data utama (mis.
   * panen-gagal-<anggota>-<timestamp>.txt dari app.js). Nama berkas
   * DISANITASI ke basename polos — tidak ada jalur relatif yang bisa
   * keluar dari folder data. Mengembalikan path lengkap, atau
   * melempar; pemanggil (main.js) yang menelan errornya.
   */
  writeDiag(name, content) {
    const safe = path.basename(String(name == null ? '' : name)).replace(/[^\w.\-]+/g, '-');
    if (!safe || safe === '.' || safe === '..') throw new Error('nama berkas diagnostik tidak valid');
    fs.mkdirSync(this.dir, { recursive: true });
    const file = path.join(this.dir, safe);
    fs.writeFileSync(file, String(content == null ? '' : content), 'utf8');
    return file;
  }

  nextMessageId(data) {
    return data.messages.reduce((max, m) => Math.max(max, m.id || 0), 0) + 1;
  }

  addMessage(data, msg) {
    const full = Object.assign(
      { verified: false, round: 1, ts: Date.now() },
      msg,
      { id: this.nextMessageId(data) }
    );
    data.messages.push(full);
    return full;
  }
}

module.exports = { Store, defaultData, FILE_NAME, DEFAULT_MUSE_URL };
