'use strict';
/*
 * Logika tampilan KumpulMuse.
 * State aplikasi (anggota, grup, pesan, kalibrasi) dimuat dari file JSON
 * lokal lewat jembatan preload, dan disimpan kembali setiap ada perubahan.
 * Tiap anggota dirender sebagai <webview> dengan partisi persisten
 * sendiri-sendiri — satu akun Muse beneran per anggota.
 */

let state = null;
let currentView = 'monitor'; // 'monitor' | 'beranda' | 'sesi' | 'analitik' | 'akun' | 'grup'
let currentMemberId = null;
let currentGroupId = null;
let currentPrivateId = null;
let filterKategoriId = null;
/* Pengiriman paralel per agent (1.0.64): tiap agent mesin
 * sendiri, jadi agent yang sedang menjawab tidak mengunci
 * composer agent lain, Grup Tim, atau mention agent lain.
 * Antrean hanya untuk agent yang sama supaya urutan
 * pesannya terjaga. Status menunggu tampil per agent pada
 * kartunya di Beranda dan sidebar. */
const antreanAgent = AntreanAgent.buatAntrean();
const statusMenungguAgent = {}; // memberId -> teks status menunggu
/* Indikator agent sedang bekerja (1.0.65): gelembung chat
 * pribadi dan Grup Tim, teks kecil sidebar dan Beranda,
 * titik berdenyut, urutan sesuai mulai bekerja. Keadaan
 * mengikuti tahap relay dan indikator halaman muse.ai. */
const indikatorKerja = IndikatorKerja.buatPengelola();
function segarkanStatusAgentDom(m) {
  const utama = indikatorKerja.utama(m.id);
  const teks = utama ? utama.teks : statusMenungguAgent[m.id];
  document.querySelectorAll('#member-list .side-item').forEach((el) => {
    if (Number(el.dataset.memberId) !== m.id) return;
    let sub = el.querySelector('.status-menunggu-sidebar');
    if (teks && !sub) {
      sub = document.createElement('span');
      sub.className = 'sub status-menunggu-sidebar';
      const grow = el.querySelector('.grow');
      if (grow) grow.appendChild(sub);
    }
    if (sub) {
      sub.innerHTML = teks
        ? '<span class="titik-berdenyut" aria-hidden="true"></span>' + esc(teks)
        : '';
      sub.classList.toggle('hidden', !teks);
    }
    const titik = el.querySelector('.akun-dot');
    if (titik) titik.classList.toggle('bekerja', !!(utama && utama.keadaan !== 'gagal'));
  });
  document.querySelectorAll('#member-cards .member-card').forEach((card) => {
    if (Number(card.dataset.memberId) !== m.id) return;
    const status = card.querySelector('.mc-status');
    if (status) {
      status.innerHTML = teks
        ? '<span class="titik-berdenyut" aria-hidden="true"></span>' + esc(teks)
        : esc(statusKartuTeks(m));
    }
    const titik = card.querySelector('.akun-dot');
    if (titik) titik.classList.toggle('bekerja', !!(utama && utama.keadaan !== 'gagal'));
  });
}
function tetapkanStatusMenunggu(m, teks, konteks, groupId) {
  if (!m) return;
  if (konteks) {
    if (teks) {
      indikatorKerja.tetapkan({
        konteks, groupId: groupId == null ? null : groupId,
        memberId: m.id, nama: m.name,
        keadaan: IndikatorKerja.keadaanDariStatus(teks) || 'bekerja',
        teks
      });
    } else {
      const kini = indikatorKerja.daftar({ konteks, memberId: m.id })[0];
      if (!kini || kini.keadaan !== 'gagal') indikatorKerja.hapus(konteks, m.id);
    }
  }
  const utama = indikatorKerja.utama(m.id);
  if (utama) statusMenungguAgent[m.id] = utama.teks;
  else if (teks && !konteks) statusMenungguAgent[m.id] = teks;
  else delete statusMenungguAgent[m.id];
  segarkanStatusAgentDom(m);
  if (konteks) jadwalKirimSnapshot();
  segarkanTombolKirim();
}
/* Batas waktu habis: indikator berubah jadi pesan gagal
 * yang jelas di chat yang sama, lalu dibersihkan sesudah
 * 30 detik. Catatan sistem di riwayat tetap jadi rujukan. */
function tandaiIndikatorGagal(m, konteks, groupId, pesan) {
  if (!m) return;
  indikatorKerja.gagal({
    konteks, groupId: groupId == null ? null : groupId,
    memberId: m.id, nama: m.name, teks: pesan
  });
  const utama = indikatorKerja.utama(m.id);
  if (utama) statusMenungguAgent[m.id] = utama.teks;
  segarkanStatusAgentDom(m);
  if (konteks === 'pribadi' && currentPrivateId === m.id) renderPribadiFeed();
  if (groupId != null && currentView === 'grup' && currentGroupId === groupId) renderGroupFeed();
  jadwalKirimSnapshot();
  setTimeout(() => {
    const kini = indikatorKerja.daftar({ konteks, memberId: m.id })[0];
    if (!kini || kini.keadaan !== 'gagal') return;
    indikatorKerja.hapus(konteks, m.id);
    const berikut = indikatorKerja.utama(m.id);
    if (berikut) statusMenungguAgent[m.id] = berikut.teks;
    else delete statusMenungguAgent[m.id];
    segarkanStatusAgentDom(m);
    if (konteks === 'pribadi' && currentPrivateId === m.id) renderPribadiFeed();
    if (groupId != null && currentView === 'grup' && currentGroupId === groupId) renderGroupFeed();
    jadwalKirimSnapshot();
  }, 30000);
}
function indikatorKerjaHtml(m, entri) {
  const gagal = entri.keadaan === 'gagal';
  return '<div class="msg-card live indikator-kerja' + (gagal ? ' gagal' : '') +
    '" data-indikator-agent="' + m.id + '" data-keadaan="' + esc(entri.keadaan) +
    '" style="--warna-agent:' + warnaAgent(m) + '" role="status" aria-live="polite">' +
    '<div class="msg-head"><span class="avatar" style="' + avatarStyle(m) + '">' + avatarInner(m) + '</span>' +
    '<span class="msg-who"><span class="msg-name">' + esc(m.name) + '</span>' +
    '<span class="msg-role">' + esc(m.role) + '</span></span>' +
    (gagal ? '<span class="indikator-gagal-tanda">Gagal</span>' : '<span class="live-dot">●</span>') +
    '</div><div class="indikator-isi">' +
    (gagal ? '' : '<span class="tiga-titik" aria-hidden="true"><i></i><i></i><i></i></span>') +
    '<span class="live-text">' + esc(entri.teks) + '</span></div></div>';
}
/* Jalankan satu tugas kirim untuk satu agent lewat
 * antreannya. Mengembalikan promise hasil, atau null bila
 * pesan yang sama sedang antre atau berjalan untuk agent
 * itu. Agent lain tidak terpengaruh sama sekali. */
function jalanPerAgent(m, labelStatus, tugas, sidik) {
  return antreanAgent.jalan(m.id, tugas, {
    sidik: sidik || '',
    onAntre: () => tetapkanStatusMenunggu(m, 'Menunggu giliran ' + m.name + '…'),
    onMulai: () => tetapkanStatusMenunggu(m, labelStatus),
    onSelesai: (sisa) => {
      if (!sisa) {
        indikatorKerja.hapusAgent(m.id, true);
        tetapkanStatusMenunggu(m, null);
        jadwalKirimSnapshot();
      }
    }
  });
}
/* Tombol Kirim hanya mati bila kolom kosong tanpa lampiran,
 * atau pesan yang sama persis sedang dikirim ke agent
 * tujuan yang sama. Agent lain yang sedang menjawab tidak
 * mematikan tombol ini. */
function segarkanTombolKirim() {
  if (!state) return;
  const btnPribadi = document.getElementById('btn-pribadi-kirim');
  const inputPribadi = document.getElementById('pribadi-input');
  if (btnPribadi && inputPribadi) {
    const teks = inputPribadi.value.trim();
    btnPribadi.disabled = (!teks && !stagedPribadiAttachment) ||
      (currentPrivateId != null && antreanAgent.sidikSama(currentPrivateId, 'pribadi:' + teks));
  }
  const btnGrup = document.getElementById('btn-kirim');
  const inputGrup = document.getElementById('composer-input');
  if (btnGrup && inputGrup && currentGroupId != null) {
    const g = groupById(currentGroupId);
    if (g && !hubModeAktif(g)) {
      const teks = inputGrup.value.trim();
      const sasaran = teks
        ? parseMentionTargets(teks, g.memberIds.map(memberById).filter(Boolean))
        : [];
      btnGrup.disabled = (!teks && !stagedAttachment) ||
        (sasaran.length > 0 && sasaran.every((m) =>
          antreanAgent.sidikSama(m.id, 'grup:' + g.id + ':' + teks)));
    }
  }
}
const webviews = {}; // memberId -> elemen <webview>
/* Hasil uji diri keterbacaan per anggota (1.0.8; 'satu' ditambah
 * 1.0.9): 'ok' | 'satu' | 'gagal' | 'cek'. */
const readStatus = {};
/* Keadaan HIDUP webview per anggota (1.0.28): { muat, login } —
 * diisi segarkanStatusHidup() tiap webview selesai memuat /
 * bernavigasi; penentu warna titik status sidebar (lihat
 * akunDotHtml). Entri absen = webview belum pernah selesai
 * dimuat sesi ini. */
const liveStatus = {};
const webviewWraps = {}; // memberId -> pembungkus ubin webview + kartu status
const antreMuatAkun = AkunMuat.buatAntreanMuat({ jeda: AkunMuat.JEDA_ANTAR_AKUN_MS });
const timerMuatUlangAkun = {}; // memberId -> timer percobaan ulang jaringan
/* Panel ruang akun (1.0.61): tersembunyi secara bawaan, area
 * chat memakai lebar penuh. Panel terbuka hanya saat Bos
 * menekan Buka ruang akun, satu akun dengan tombol Tutup.
 * Webview tetap hidup di latar untuk relay walau panel
 * tertutup. Pengaturan bisa memilih panel selalu tampil. */
let panelAkunTerbukaId = null;
function panelAkunSelalu() {
  return !!(state && state.settings && state.settings.panelAkunSelalu === true);
}
function segarkanPanelAkun() {
  if (!state) return;
  const diChat = currentView === 'grup' || currentView === 'pribadi';
  const tampil = diChat && (panelAkunSelalu() || panelAkunTerbukaId != null);
  document.body.classList.toggle('panel-agen', tampil);
  document.body.classList.toggle('panel-satu', tampil && !panelAkunSelalu() && panelAkunTerbukaId != null);
  const kepala = document.getElementById('panel-akun-kepala');
  if (kepala) {
    const m = panelAkunTerbukaId != null ? memberById(panelAkunTerbukaId) : null;
    kepala.classList.toggle('hidden', !(tampil && m));
    const nama = document.getElementById('panel-akun-nama');
    if (nama && m) nama.textContent = 'Ruang akun ' + m.name;
  }
  Object.entries(webviewWraps).forEach(([mid, wrap]) => {
    wrap.classList.toggle('panel-aktif', Number(mid) === panelAkunTerbukaId);
  });
}
function bukaPanelAkun(id) {
  const m = memberById(id);
  if (!m || isApiMember(m)) return;
  panelAkunTerbukaId = m.id;
  currentMemberId = m.id;
  ensureWebview(m);
  Object.entries(webviews).forEach(([mid, wv]) => {
    wv.classList.toggle('active', Number(mid) === m.id);
    if (webviewWraps[mid]) webviewWraps[mid].classList.toggle('active', Number(mid) === m.id);
  });
  segarkanPanelAkun();
}
function tutupPanelAkun() {
  panelAkunTerbukaId = null;
  segarkanPanelAkun();
}

const $ = (sel) => document.querySelector(sel);

const PALETTE = ['#e4572e', '#0e7c86', '#d9930d', '#7c4d9e', '#b83a6e', '#3e7cb1', '#5aa469', '#c04b7a'];

function initials(name) {
  return name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
}
function memberById(id) { return state.members.find((m) => m.id === id); }
/* Riwayat lama tetap menyebut agent yang sudah dihapus. */
function memberRiwayatById(id) {
  return typeof AgentKumpul !== 'undefined'
    ? AgentKumpul.anggotaRiwayat(state, id)
    : memberById(id);
}
function avatarInner(m) {
  if (m && m.photo) return '<img class="avatar-photo" src="' + m.photo + '" alt="">';
  return AvatarRobot.svgAnggota(m || { name: '?' });
}
function avatarStyle(m) {
  return 'background:transparent';
}
/* Papan diskusi (1.0.46): garis warna agent di kiri kartu
 * pesan dan mention berwarna di badan pesan. Warna diambil
 * dari warna anggota, jatuh ke teal tema bila kosong. */
function warnaAgent(m) {
  return (m && (m.color || (m.avatar && m.avatar.warna))) || '#0e7c86';
}
function sorotMentionTeks(html) {
  const nama = new Set(['semua', 'all']);
  (state && state.members ? state.members : []).forEach((m) => {
    nama.add(String(m.name || '').trim().split(/\s+/)[0].toLowerCase());
  });
  return String(html || '').replace(/@([A-Za-z0-9_.-]+)/g, (utuh, kata) =>
    nama.has(kata.toLowerCase()) ? '<span class="mention-sorot">@' + kata + '</span>' : utuh);
}
function isiPesanHtml(teks) { return sorotMentionTeks(esc(teks)); }

/* Kartu permintaan persetujuan menyatu di feed chat: proyek
 * yang menunggu keputusan tampil sebagai kartu papan diskusi
 * dengan tombol Setujui dan Minta revisi. memberId membatasi
 * ke penanggung jawab itu untuk chat pribadi. */
function kartuPersetujuanHtml(memberId) {
  const menunggu = Proyek.proyekMenunggu(state.projects)
    .filter((p) => !memberId || p.memberId === memberId);
  return menunggu.map((p) => {
    const m = p.memberId ? memberRiwayatById(p.memberId) : null;
    return '<div class="msg-card persetujuan" style="--warna-agent:' + warnaAgent(m) + '">' +
      '<div class="msg-head">' +
      (m ? '<span class="avatar" style="' + avatarStyle(m) + '">' + avatarInner(m) + '</span>' : '') +
      '<span class="msg-who"><span class="msg-name">' + esc(m ? m.name : 'Tim') + '</span>' +
      '<span class="msg-role">' + esc(m ? m.role : 'Penanggung jawab') + '</span></span>' +
      '<span class="msg-time">Menunggu persetujuan</span></div>' +
      '<div class="msg-body"><b>' + esc(p.nama) + '</b>' +
      (p.kemajuan ? '<br>' + esc(p.kemajuan) : '') + '</div>' +
      '<div class="msg-aksi">' +
      '<button type="button" class="btn primary small" data-chat-setujui="' + p.id + '">Setujui</button>' +
      '<button type="button" class="btn ghost small" data-chat-revisi="' + p.id + '">Minta revisi</button>' +
      '</div></div>';
  }).join('');
}
function ikatKartuPersetujuan(akar) {
  if (!akar) return;
  akar.querySelectorAll('[data-chat-setujui]').forEach((el) =>
    el.addEventListener('click', () => putuskanProyek(Number(el.dataset.chatSetujui), 'setujui')));
  akar.querySelectorAll('[data-chat-revisi]').forEach((el) =>
    el.addEventListener('click', () => putuskanProyek(Number(el.dataset.chatRevisi), 'revisi')));
}
function setAvatarEl(el, m) {
  el.style.background = 'transparent';
  el.innerHTML = avatarInner(m);
}
/* Pemilih wajah dan warna robot pada modal Atur akun dan
 * Atur profil Bos. Pilihan tersimpan di bidang avatar anggota
 * dan ikut snapshot sinkron ke Android. */
let stagedAvatar = null;
function pemilihAvatarHtml(m) {
  const a = m && m.avatar ? m.avatar : AvatarRobot.bawaanUntuk(m);
  stagedAvatar = { wajah: a.wajah, warna: a.warna };
  const wajah = AvatarRobot.WAJAH.map((w) =>
    '<button type="button" class="avatar-pilih' + (w.id === a.wajah ? ' active' : '') +
    '" data-wajah="' + w.id + '" title="' + esc(w.nama) + '" aria-label="Wajah ' + esc(w.nama) + '">' +
    AvatarRobot.svg(w.id, a.warna) + '</button>').join('');
  const warna = AvatarRobot.WARNA.map((w) =>
    '<button type="button" class="avatar-warna' + (w.hex === a.warna ? ' active' : '') +
    '" data-warna-avatar="' + w.hex + '" style="background:' + w.hex +
    '" title="' + esc(w.nama) + '" aria-label="Warna ' + esc(w.nama) + '"></button>').join('');
  return '<div class="avatar-picker"><span class="avatar-picker-label">Wajah robot, ' +
    AvatarRobot.WAJAH.length + ' pilihan</span><div class="avatar-grid">' + wajah + '</div>' +
    '<span class="avatar-picker-label">Warna kepala</span><div class="avatar-warna-row">' + warna + '</div></div>';
}
function ikatPemilihAvatar(preview) {
  const segarkan = () => {
    document.querySelectorAll('#modal-fields .avatar-pilih').forEach((b) => {
      b.classList.toggle('active', b.dataset.wajah === stagedAvatar.wajah);
      b.innerHTML = AvatarRobot.svg(b.dataset.wajah, stagedAvatar.warna);
    });
    document.querySelectorAll('#modal-fields .avatar-warna').forEach((b) => {
      b.classList.toggle('active', b.dataset.warnaAvatar === stagedAvatar.warna);
    });
    const input = document.getElementById('f-warna');
    if (input) input.value = stagedAvatar.warna;
    if (preview) {
      preview.style.background = 'transparent';
      preview.innerHTML = AvatarRobot.svg(stagedAvatar.wajah, stagedAvatar.warna);
    }
  };
  document.querySelectorAll('#modal-fields .avatar-pilih').forEach((b) => {
    b.addEventListener('click', () => { stagedAvatar.wajah = b.dataset.wajah; stagedPhoto = null; segarkan(); });
  });
  document.querySelectorAll('#modal-fields .avatar-warna').forEach((b) => {
    b.addEventListener('click', () => { stagedAvatar.warna = b.dataset.warnaAvatar; stagedPhoto = null; segarkan(); });
  });
}
function groupById(id) { return state.groups.find((g) => g.id === id); }
function calibOf(memberId) { return state.calibrations[String(memberId)] || null; }
function isCalibrated(memberId) {
  const c = calibOf(memberId);
  // Tombol kirim bersifat cadangan sejak jalur Enter jadi utama,
  // jadi kalibrasi otomatis tanpa titik tombol tetap siap.
  return !!(c && c.input && c.reply);
}
/*
 * SIAPKAN RELAY (1.0.49) — satu jalur persiapan untuk chat
 * pribadi, grup, diskusi, dan rantai router. Akun yang baru
 * dihubungkan belum punya kalibrasi: dulu calibOf mengembalikan
 * null dan pengiriman jatuh dengan pesan teknis
 * "Cannot read properties of null (reading 'input')".
 * Sekarang urutannya: pakai kalibrasi tersimpan dan panaskan
 * webview sampai composer muncul, cari kalibrasi otomatis di
 * halaman Muse yang sudah login bila belum ada atau sudah
 * basi, simpan hasilnya. Bila composer tetap tidak ditemukan,
 * ruang akun dibuka otomatis dan errornya manusiawi menyebut
 * langkahnya.
 */
/* Bangunkan panel akun (1.0.74): panel tersembunyi terparkir
 * di luar layar dengan visibility hidden, halaman Muse di
 * dalamnya bisa berhenti menggambar sehingga composer tidak
 * pernah muncul dan kirim grup gagal serentak ke semua akun.
 * Selama relay menyiapkan dan mengantar, panel dibuat terlihat
 * nyaris transparan di tepi kanan supaya Chromium menggambar
 * halamannya. Kelas dilepas sendiri sesudah dua menit. */
const timerBangunPanel = {};
function catatRelay(m, tahap, rincian) {
  if (!window.api || !window.api.catatLogRelay) return;
  const ls = m ? liveStatus[m.id] : null;
  window.api.catatLogRelay(
    'agent=' + (m ? m.name : '-') + ' tahap=' + tahap +
    ' fase=' + ((ls && ls.fase) || '-') +
    ' panel=' + (panelAkunTerbukaId != null ? 'terbuka' : 'tersembunyi') +
    ' kalibrasi=' + (m && isCalibrated(m.id) ? 'ada' : 'belum') +
    (rincian ? ' ' + String(rincian).slice(0, 240) : ''));
}
function bangunkanPanelAkun(m) {
  const panel = document.getElementById('view-akun');
  if (!panel) return;
  panel.classList.add('relay-bangun');
  clearTimeout(timerBangunPanel.panel);
  timerBangunPanel.panel = setTimeout(() => {
    panel.classList.remove('relay-bangun');
  }, 120000);
  const wrap = m ? webviewWraps[m.id] : null;
  if (wrap) {
    wrap.classList.add('relay-bangun-agent');
    clearTimeout(timerBangunPanel[m.id]);
    timerBangunPanel[m.id] = setTimeout(() => {
      wrap.classList.remove('relay-bangun-agent');
    }, 120000);
  }
}
/* Giliran bangun (1.0.74): webview enam agent yang dibangunkan
 * bersamaan berebut gambar dan composer sama sama tidak
 * muncul. Tiap agent mengambil giliran bangun sebentar,
 * sesudah itu pemanasan dan antar jalan paralel per agent
 * lewat antrean agent yang sudah ada. */
let rantaiBangun = Promise.resolve();
function giliranBangun(m, wv) {
  const tugas = rantaiBangun.catch(() => {}).then(async () => {
    bangunkanPanelAkun(m);
    catatRelay(m, 'bangun');
    await Relay.bangunkan(wv);
    await new Promise((r) => setTimeout(r, 450));
  });
  rantaiBangun = tugas.catch(() => {});
  return tugas;
}
async function siapkanRelay(m, kabar) {
  const wv = ensureWebview(m);
  catatRelay(m, 'siapkan-mulai');
  await giliranBangun(m, wv);
  const beri = typeof kabar === 'function' ? kabar : () => {};
  const keadaanAwal = liveStatus[m.id];
  if (keadaanAwal && keadaanAwal.fase === 'gangguan') {
    beri(AkunMuat.pesanGangguanJaringan(m.name));
    const errJaringan = new Error(AkunMuat.pesanGangguanJaringan(m.name));
    errJaringan.gangguanJaringan = true;
    throw errJaringan;
  }
  if (!keadaanAwal || keadaanAwal.fase === 'antre' || keadaanAwal.fase === 'memuat' || !keadaanAwal.muat) {
    beri('Memuat akun ' + m.name + ' secara berurutan.');
    await mintaMuatAkun(m, true);
    const keadaanSesudah = liveStatus[m.id];
    if (keadaanSesudah && keadaanSesudah.fase === 'gangguan') {
      const errJaringan = new Error(AkunMuat.pesanGangguanJaringan(m.name));
      errJaringan.gangguanJaringan = true;
      throw errJaringan;
    }
  }
  let calib = calibOf(m.id);
  if (Relay.calibSiap(calib)) {
    beri('Menyiapkan sesi ' + m.name + '.');
    if (await Relay.warmUp(wv, calib, { timeout: 8000 })) { catatRelay(m, 'siapkan-siap', 'jalur=pemanasan'); return { wv, calib }; }
    beri('Kolom chat ' + m.name + ' belum ketemu, mencari ulang di halaman Muse.');
  } else {
    beri('Mencari kolom chat Muse ' + m.name + '.');
  }
  const temu = await Relay.temukanKalibrasi(wv, { timeout: 30000, onStatus: beri });
  if (temu) {
    if (calib && calib.fingerprint) {
      temu.fingerprint = calib.fingerprint;
      temu.anchorText = calib.anchorText;
    }
    state.calibrations[String(m.id)] = temu;
    calib = temu;
    catatRelay(m, 'siapkan-siap', 'jalur=cari-composer');
    save();
    renderGroupComposerState();
    updateAkunStatus();
    renderSidebar();
    return { wv, calib };
  }
  catatRelay(m, 'siapkan-gagal',
    'login=' + !!(Relay._terakhirTemukan && Relay._terakhirTemukan.login) +
    ' diMuse=' + !!(Relay._terakhirTemukan && Relay._terakhirTemukan.onMuse));
  openMember(m.id);
  if (Relay._terakhirTemukan && Relay._terakhirTemukan.login) {
    throw new Error(m.name + ' belum login di muse.ai. Ruang akunnya sudah kubuka, login dulu di sana sampai halaman chat Muse tampil, lalu kirim lagi.');
  }
  throw new Error(Relay.pesanComposerTidakDitemukan(m.name));
}
/*
 * STATUS SIDIK JARI CHAT (1.0.14; makna diturunkan 1.0.15) —
 * satu-satunya penilai kunci percakapan di sisi tampilan
 * adalah Relay.fingerprintFromCalib (definisi tunggal di
 * relay.js): kalibrasi punya sidik jari bila fingerprint
 * tersimpan (atau, untuk kalibrasi yang ditulis alur
 * kunci/kalibrasi 1.0.14+ saat penangkapannya berhasil,
 * anchorText ikut tersimpan). Kalibrasi warisan murni TIDAK
 * punya keduanya — file datanya hanya menyimpan selector
 * { input, send, reply, at }; teks jangkar tidak pernah
 * tersimpan (temuan bentuk data, bukti lapangan ronde
 * 00:17) — jadi status "belum ada" untuk akun warisan adalah
 * keadaan normal sampai sidik jarinya tertangkap dari DOM
 * hidup (uji diri otomatis / tombol kunci / penyiapan
 * panen). Kunci URL 1.0.12/1.0.13 MATI: situs Muse tidak
 * mengubah URL saat percakapan dibuka (bukti screenshot
 * 23:43 — chat terbuka penuh, URL tetap akar), jadi bidang
 * URL warisan di file data diabaikan total di sini.
 */
function sidikJariCalib(c) {
  if (typeof Relay === 'undefined' || !Relay || typeof Relay.fingerprintFromCalib !== 'function') return null;
  return Relay.fingerprintFromCalib(c || null);
}
function statusRelayTeks(m) {
  if (isApiMember(m)) {
    const p = providerUntukAnggota(m);
    return p ? labelProvider(p) + (p.enabled === false ? ' · nonaktif' : '') : 'Provider API tidak ditemukan';
  }
  const lsLogin = liveStatus[m.id];
  if (lsLogin && lsLogin.fase === 'gangguan') return AkunMuat.pesanGangguanJaringan(m.name);
  if (lsLogin && (lsLogin.fase === 'antre' || lsLogin.fase === 'memuat')) return 'Memuat akun ' + m.name + ' secara berurutan.';
  if (lsLogin && lsLogin.fase === 'belum-login') return 'Belum login di muse.ai. Buka ruang akunnya dan login dulu.';
  if (lsLogin && lsLogin.fase === 'terhubung' && !isCalibrated(m.id)) return 'Terhubung. Kolom chat dicari otomatis saat pesan pertama dikirim.';
  if (lsLogin && lsLogin.muat && !lsLogin.login) return 'Memeriksa status akun ' + m.name + '.';
  if (!isCalibrated(m.id)) return 'Kolom chat dicari otomatis saat pesan pertama dikirim';
  const fp = sidikJariCalib(calibOf(m.id));
  if (fp) return 'Relay dikonfigurasi · Chat terkunci (sidik jari)';
  return 'Relay dikonfigurasi · sidik jari belum ada — tertangkap otomatis saat chat relay-nya terbuka di ruang akunnya (relay tetap mengantar)';
}
/* Status kartu Beranda satu baris (1.0.61). Teks panjang
 * statusRelayTeks tetap tersedia sebagai title. */
function statusKartuTeks(m) {
  if (statusMenungguAgent[m.id]) return statusMenungguAgent[m.id];
  if (isApiMember(m)) return statusRelayTeks(m);
  const ls = liveStatus[m.id];
  if (!ls) return 'Belum termuat';
  if (ls.fase === 'gangguan') return 'Gangguan jaringan';
  if (ls.fase === 'antre' || ls.fase === 'memuat') return 'Memuat akun';
  if (ls.fase === 'memeriksa') return 'Memeriksa akun';
  if (ls.fase === 'belum-login') return 'Belum login di muse.ai';
  if (ls.fase === 'terhubung' || ls.terbuktiBalas) return 'Terhubung';
  return 'Memeriksa akun';
}
function fmtTime(ts) {
  const d = new Date(ts);
  return String(d.getHours()).padStart(2, '0') + '.' + String(d.getMinutes()).padStart(2, '0');
}
function save() { window.api.saveData(state); jadwalKirimSnapshot(); }
function esc(text) {
  return String(text).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
function nextId(items) { return items.reduce((max, x) => Math.max(max, Number(x.id) || 0), 0) + 1; }
function addMessageToState(msg) {
  const full = Object.assign({ verified: false, round: 1, ts: Date.now() }, msg, { id: nextId(state.messages) });
  /* Pilihan opsi balasan agent (1.0.82): blok Pilihan diurai
   * jadi tombol di bawah pesan, daftar mentahnya hilang dari
   * teks. Berlaku akun Muse dan Provider API sama sama. */
  if (full.senderType === 'member' && typeof OpsiPesan !== 'undefined' && full.body) {
    const urai = OpsiPesan.urai(full.body);
    if (urai.opsi.length) {
      full.body = urai.teks;
      full.opsi = urai.opsi;
      delete full.opsiTerpilih;
    }
  }
  /* Sidik jari pesan (1.0.65): balasan agent yang sama pada
   * grup dan ronde yang sama hanya masuk satu kali. Salinan
   * lama dikembalikan supaya pemanggil tetap aman. */
  if (full.senderType === 'member' && typeof SidikPesan !== 'undefined') {
    full.sidik = SidikPesan.sidik(full);
    const dobel = SidikPesan.cariDobel(state.messages, full);
    if (dobel) return Object.assign({}, dobel, { dobel: true });
  }
  state.messages.push(full);
  if (full.senderType === 'member' && typeof DiscordKumpul !== 'undefined' && typeof catatPesanMasukDiscord === 'function') {
    const mDari = memberById(full.memberId);
    catatPesanMasukDiscord(
      DiscordKumpul.kunciChat('grup', full.groupId),
      mDari ? mDari.name : 'Agent', full.body, full.id,
      currentView === 'grup' && currentGroupId === full.groupId);
  }
  if (full.senderType === 'member' && full.memberId != null && full.body) {
    prosesBalasanAgent(full.memberId, full.body, true, full.groupId);
  }
  return full;
}

/* ================= Filter kategori agent (1.0.64) =================
 * Kategori adalah label bebas yang bisa ditambah, diganti
 * nama, dan dihapus. Satu agent bisa masuk beberapa kategori.
 * Filter hanya mengatur daftar yang tampil di Beranda,
 * sidebar, dan kepala Grup Tim. Anggota grup dan tujuan kirim
 * pesan tidak berubah. */
function kategoriDaftar() {
  return state && Array.isArray(state.categories) ? state.categories : [];
}
function kategoriAktif() {
  return filterKategoriId == null
    ? null
    : AgentKumpul.kategoriById(state, filterKategoriId);
}
function agentLolosFilter(m) {
  return AgentKumpul.agentDalamKategori(m, filterKategoriId);
}
function agentTampilFilter(members) {
  return AgentKumpul.saringAgentKategori(members || state.members, filterKategoriId);
}
function providerLolosFilter(p) {
  if (filterKategoriId == null) return true;
  const anggota = anggotaDariProvider(p);
  return !!(anggota && agentLolosFilter(anggota));
}
function namaKategoriAgent(m) {
  return AgentKumpul.kategoriAgent(state, m).map((k) => k.name);
}
function chipKategoriAgentHtml(m) {
  const nama = namaKategoriAgent(m);
  if (!nama.length) return '';
  return '<span class="kategori-chip-row">' + nama.map((x) =>
    '<span class="kategori-chip">' + esc(x) + '</span>').join('') + '</span>';
}
function renderFilterKategori() {
  if (!state) return;
  if (filterKategoriId != null && !kategoriAktif()) filterKategoriId = null;
  const jumlah = AgentKumpul.jumlahAgentPerKategori(state);
  const pil = document.getElementById('filter-kategori-pil');
  if (pil) {
    pil.innerHTML =
      '<button type="button" class="filter-pil' + (filterKategoriId == null ? ' active' : '') +
      '" data-filter-kategori="">Semua <span>' + state.members.length + '</span></button>' +
      kategoriDaftar().map((k) =>
        '<button type="button" class="filter-pil' + (filterKategoriId === k.id ? ' active' : '') +
        '" data-filter-kategori="' + k.id + '">' + esc(k.name) +
        ' <span>' + (jumlah[k.id] || 0) + '</span></button>').join('');
    pil.querySelectorAll('[data-filter-kategori]').forEach((el) => {
      el.addEventListener('click', () => {
        const nilai = el.dataset.filterKategori;
        terapkanFilterKategori(nilai ? Number(nilai) : null);
      });
    });
  }
  const opsi = '<option value="">Semua kategori (' + state.members.length + ')</option>' +
    kategoriDaftar().map((k) =>
      '<option value="' + k.id + '">' + esc(k.name) + ' (' + (jumlah[k.id] || 0) + ')</option>').join('');
  ['sidebar-filter-kategori', 'filter-grup-kategori'].forEach((id) => {
    const select = document.getElementById(id);
    if (!select) return;
    select.innerHTML = opsi;
    select.value = filterKategoriId == null ? '' : String(filterKategoriId);
  });
}
function terapkanFilterKategori(id) {
  filterKategoriId = id == null || id === '' ? null : Number(id);
  if (filterKategoriId != null && !kategoriAktif()) filterKategoriId = null;
  renderFilterKategori();
  renderSidebar();
  renderHome();
  if (currentView === 'grup' && currentGroupId != null) {
    segarkanAnggotaGrupTampil(groupById(currentGroupId));
  }
}
function segarkanAnggotaGrupTampil(g) {
  if (!g) return;
  const semua = g.memberIds.map(memberById).filter(Boolean);
  const tampil = agentTampilFilter(semua);
  const kategori = kategoriAktif();
  $('#grup-meta').textContent = kategori
    ? tampil.length + ' dari ' + semua.length + ' anggota tampil · ' + kategori.name
    : semua.length + ' anggota';
  const stack = $('#grup-avatars');
  stack.innerHTML = '';
  tampil.forEach((m) => {
    const a = document.createElement('span');
    a.className = 'avatar';
    setAvatarEl(a, m);
    a.title = m.name + ': ' + m.role;
    stack.appendChild(a);
  });
  const wadah = document.getElementById('grup-anggota-tampil');
  if (wadah) {
    const panelTampil = dState().panelAnggota && window.innerWidth > 1100;
    wadah.classList.toggle('hidden', panelTampil);
    wadah.innerHTML = panelTampil ? '' : tampil.length
      ? tampil.map((m) =>
        '<span class="grup-anggota-chip"><span class="avatar small" style="' + avatarStyle(m) + '">' +
        avatarInner(m) + '</span><span><b>' + esc(m.name) + '</b><small>' + esc(m.role) +
        (namaKategoriAgent(m).length ? ' · ' + esc(namaKategoriAgent(m).join(', ')) : '') +
        '</small></span></span>').join('')
      : '<span class="empty-note">Tidak ada anggota grup pada kategori ' +
        esc(kategori ? kategori.name : '') + '.</span>';
  }
  renderFilterKategori();
}

/* Pemilih kategori pada form Tambah agent, Atur agent, dan
 * Provider API. Kategori baru ditulis di kolom bawah lalu
 * ditekan Tambah kategori. Nama baru ikut tersimpan saat form
 * utama disimpan, jadi membatalkan form tidak meninggalkan
 * kategori kosong. */
function pemilihKategoriHtml(member, pilihanAwal) {
  const awal = pilihanAwal || {};
  const ids = new Set((awal.categoryIds || (member && member.categoryIds) || []).map(Number));
  const namaBaru = Array.isArray(awal.kategoriBaru) ? awal.kategoriBaru : [];
  const centang = kategoriDaftar().map((k) =>
    '<label class="check kategori-check"><input type="checkbox" class="f-kategori-pilih" value="' +
    k.id + '"' + (ids.has(k.id) ? ' checked' : '') + '> <span>' + esc(k.name) + '</span></label>').join('');
  const centangBaru = namaBaru.map((nama) =>
    '<label class="check kategori-check"><input type="checkbox" class="f-kategori-baru-pilih" value="' +
    esc(nama) + '" checked> <span>' + esc(nama) + ' <small>baru</small></span></label>').join('');
  return '<div class="kategori-picker" data-kategori-picker>' +
    '<span class="kategori-picker-label">Kategori agent</span>' +
    '<p>Centang satu atau beberapa kategori. Kategori dipakai untuk menyaring Beranda, sidebar, dan anggota Grup Tim yang tampil.</p>' +
    '<div class="kategori-check-list" data-kategori-list>' +
    (centang || centangBaru ? centang + centangBaru : '<span class="empty-note">Belum ada kategori.</span>') +
    '</div>' +
    '<div class="kategori-baru-row">' +
    '<input type="text" data-kategori-baru-input maxlength="' + AgentKumpul.KATEGORI_NAMA_MAKS +
    '" placeholder="Nama kategori baru, mis. Media">' +
    '<button type="button" class="btn ghost small" data-kategori-baru-tambah>Tambah kategori</button></div>' +
    '<p class="test-status" data-kategori-status></p></div>';
}
function ikatPemilihKategori() {
  const picker = document.querySelector('#modal-fields [data-kategori-picker]');
  if (!picker) return;
  const input = picker.querySelector('[data-kategori-baru-input]');
  const tombol = picker.querySelector('[data-kategori-baru-tambah]');
  const daftar = picker.querySelector('[data-kategori-list]');
  const status = picker.querySelector('[data-kategori-status]');
  const tambah = () => {
    const nama = input.value.trim();
    if (!nama) {
      status.textContent = 'Tulis nama kategori dulu.';
      input.focus();
      return;
    }
    const kunci = nama.toLocaleLowerCase('id-ID');
    const sudahAda = kategoriDaftar().some(
      (k) => k.name.toLocaleLowerCase('id-ID') === kunci);
    const sudahDitulis = Array.from(picker.querySelectorAll('.f-kategori-baru-pilih'))
      .some((el) => el.value.toLocaleLowerCase('id-ID') === kunci);
    if (sudahAda || sudahDitulis) {
      status.textContent = 'Kategori "' + nama + '" sudah ada. Centang kategori itu di daftar.';
      return;
    }
    if (kategoriDaftar().length +
        picker.querySelectorAll('.f-kategori-baru-pilih').length >= AgentKumpul.KATEGORI_MAKS) {
      status.textContent = 'Kategori sudah penuh, ' + AgentKumpul.KATEGORI_MAKS +
        ' dari ' + AgentKumpul.KATEGORI_MAKS + '.';
      return;
    }
    const kosong = daftar.querySelector('.empty-note');
    if (kosong) kosong.remove();
    const label = document.createElement('label');
    label.className = 'check kategori-check';
    label.innerHTML = '<input type="checkbox" class="f-kategori-baru-pilih" checked> <span></span>';
    const kotak = label.querySelector('input');
    kotak.value = nama;
    label.querySelector('span').innerHTML = esc(nama) + ' <small>baru</small>';
    daftar.appendChild(label);
    input.value = '';
    status.textContent = 'Kategori ' + nama + ' siap disimpan bersama agent ini.';
    input.focus();
  };
  tombol.addEventListener('click', tambah);
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    tambah();
  });
}
function ambilPilihanKategori() {
  const picker = document.querySelector('#modal-fields [data-kategori-picker]');
  if (!picker) return { categoryIds: [], kategoriBaru: [] };
  return {
    categoryIds: Array.from(picker.querySelectorAll('.f-kategori-pilih:checked'))
      .map((el) => Number(el.value)),
    kategoriBaru: Array.from(picker.querySelectorAll('.f-kategori-baru-pilih:checked'))
      .map((el) => el.value)
  };
}
function promptKelolaKategori(pesan) {
  const jumlah = AgentKumpul.jumlahAgentPerKategori(state);
  const baris = kategoriDaftar().map((k) =>
    '<div class="kategori-kelola-baris" data-kategori-baris="' + k.id + '">' +
    '<input type="text" data-kategori-nama value="' + esc(k.name) + '" maxlength="' +
    AgentKumpul.KATEGORI_NAMA_MAKS + '" aria-label="Nama kategori ' + esc(k.name) + '">' +
    '<span class="kategori-jumlah">' + (jumlah[k.id] || 0) + ' agent</span>' +
    '<button type="button" class="btn ghost small" data-kategori-simpan>Simpan nama</button>' +
    '<button type="button" class="btn ghost small kategori-hapus" data-kategori-hapus>Hapus</button></div>').join('');
  openModal('Atur kategori agent',
    (pesan ? '<p><b>' + esc(pesan) + '</b></p>' : '') +
    '<p>Kategori bisa ditambah, diganti nama, dan dihapus. Menghapus kategori hanya melepas label dari agent, agentnya tetap ada.</p>' +
    '<div class="kategori-kelola-list">' +
    (baris || '<p class="empty-note">Belum ada kategori.</p>') + '</div>' +
    '<div class="kategori-baru-row kategori-kelola-tambah">' +
    '<input type="text" id="f-kategori-tambah-nama" maxlength="' + AgentKumpul.KATEGORI_NAMA_MAKS +
    '" placeholder="Nama kategori baru, mis. Digital Marketing">' +
    '<button type="button" class="btn primary small" id="f-kategori-tambah">Tambah kategori</button></div>',
    'Tutup', () => {});
  const segarkanSesudahUbah = (teks) => {
    save();
    renderFilterKategori();
    renderSidebar();
    renderHome();
    if (currentView === 'grup' && currentGroupId != null) {
      segarkanAnggotaGrupTampil(groupById(currentGroupId));
    }
    setTimeout(() => promptKelolaKategori(teks), 0);
  };
  document.querySelectorAll('#modal-fields [data-kategori-baris]').forEach((barisEl) => {
    const id = Number(barisEl.dataset.kategoriBaris);
    const input = barisEl.querySelector('[data-kategori-nama]');
    barisEl.querySelector('[data-kategori-simpan]').addEventListener('click', () => {
      const hasil = AgentKumpul.ubahKategori(state, id, input.value);
      if (!hasil.ok) {
        promptKelolaKategori(hasil.galat);
        return;
      }
      segarkanSesudahUbah('Nama kategori menjadi ' + hasil.kategori.name + '.');
    });
    barisEl.querySelector('[data-kategori-hapus]').addEventListener('click', () => {
      const kategori = AgentKumpul.kategoriById(state, id);
      if (!kategori) return;
      openModal('Hapus kategori',
        '<p>Hapus kategori <b>' + esc(kategori.name) + '</b>? Label ini lepas dari ' +
        (jumlah[id] || 0) + ' agent. Agent, grup, dan riwayatnya tetap ada.</p>',
        'Hapus kategori', () => {
          const hasil = AgentKumpul.hapusKategori(state, id);
          if (!hasil.ok) {
            setTimeout(() => promptKelolaKategori(hasil.galat), 0);
            return;
          }
          if (filterKategoriId === id) filterKategoriId = null;
          segarkanSesudahUbah('Kategori ' + kategori.name + ' dihapus. Agentnya tetap ada.');
        });
    });
  });
  const inputTambah = document.getElementById('f-kategori-tambah-nama');
  const tambah = () => {
    const hasil = AgentKumpul.tambahKategori(state, inputTambah.value);
    if (!hasil.ok) {
      promptKelolaKategori(hasil.galat);
      return;
    }
    segarkanSesudahUbah('Kategori ' + hasil.kategori.name + ' ditambah.');
  };
  document.getElementById('f-kategori-tambah').addEventListener('click', tambah);
  inputTambah.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    tambah();
  });
}

/* ================= Navigasi ================= */
function showView(name) {
  currentView = name;
  segarkanPanelAkun();
  $('#view-monitor').classList.toggle('hidden', name !== 'monitor');
  $('#view-beranda').classList.toggle('hidden', name !== 'beranda');
  $('#view-kanban').classList.toggle('hidden', name !== 'kanban');
  $('#view-sesi').classList.toggle('hidden', name !== 'sesi');
  $('#view-analitik').classList.toggle('hidden', name !== 'analitik');
  $('#view-akun').classList.toggle('hidden', name !== 'akun');
  $('#view-pribadi').classList.toggle('hidden', name !== 'pribadi');
  $('#view-grup').classList.toggle('hidden', name !== 'grup');
  $('#view-provider').classList.toggle('hidden', name !== 'provider');
  $('#view-skill').classList.toggle('hidden', name !== 'skill');
  $('#view-plugin').classList.toggle('hidden', name !== 'plugin');
  $('#view-pengaturan').classList.toggle('hidden', name !== 'pengaturan');
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.classList.toggle('active', el.dataset.nav === name);
  });
  document.querySelectorAll('#member-list .side-item').forEach((el) => {
    el.classList.toggle('active', (name === 'akun' && Number(el.dataset.memberId) === currentMemberId) || (name === 'pribadi' && Number(el.dataset.memberId) === currentPrivateId));
  });
  document.querySelectorAll('#group-list .side-item').forEach((el) => {
    el.classList.toggle('active', name === 'grup' && Number(el.dataset.groupId) === currentGroupId);
  });
}

/* ================= Kuota token per agent (1.0.61) =================
 * Angka dibaca dari sesi muse.ai agent itu sendiri lewat
 * Server Action fetchSubscriptionAction. Cadangannya halaman
 * Settings, General, Usage di webview tersembunyi terpisah
 * dengan partisi akun yang sama. Halaman chat relay tidak
 * berpindah. Kuota tersimpan lokal per agent dengan waktu
 * sync. Halaman tanpa kuota tidak mengarang angka. */
const kuotaBerjalan = {};
const kuotaTimer = {};
const kuotaStatus = {}; // memberId -> { keadaan, pesan, syncAt }
function kuotaAgent(m) {
  if (!m || !state || !state.kuota) return null;
  return KuotaToken.normalisasiKuota(state.kuota[String(m.id)]);
}
function barKuotaHtml(label, bagian, keterangan) {
  if (!bagian) return '';
  const persen = KuotaToken.formatPersenKuota(bagian.persen);
  return '<span class="kuota-baris"><span class="kuota-label">' + esc(label) + '</span>' +
    '<span class="kuota-persen">' + esc(persen) + ' used</span>' +
    (keterangan ? '<span class="kuota-ket">' + esc(keterangan) + '</span>' : '') + '</span>' +
    '<span class="kuota-rel"><span class="kuota-isi ' + KuotaToken.warnaBarKuota(bagian.persen) +
    '" style="width:' + Math.max(2, Math.min(100, bagian.persen)) + '%"></span></span>';
}
function aksiKuotaHtml(m, status) {
  const membaca = status && status.keadaan === 'membaca';
  return '<span class="kuota-aksi">' +
    '<span class="kuota-segar" data-kuota-segar="' + m.id + '">' +
    (membaca ? 'Membaca kuota...' : 'Perbarui kuota') + '</span>' +
    '<span class="kuota-segar" data-kuota-buka="' + m.id + '">Buka halaman kuota</span></span>';
}
function blokKuotaHtml(m) {
  if (isApiMember(m)) {
    return '<span class="kuota-blok"><span class="kuota-kepala">' +
      '<span class="kuota-judul">Kuota Token</span>' +
      '<span class="kuota-paket">Provider API</span></span>' +
      '<span class="kuota-ket">Pemakaian mengikuti provider.</span></span>';
  }
  const kuota = kuotaAgent(m);
  const status = kuotaStatus[m.id] || null;
  const statusHtml = status && status.pesan
    ? '<span class="kuota-ket kuota-status-' + esc(status.keadaan) + '">' + esc(status.pesan) + '</span>'
    : '';
  if (!kuota) {
    return '<span class="kuota-blok"><span class="kuota-kepala">' +
      '<span class="kuota-judul">Kuota Token</span></span>' +
      '<span class="kuota-ket">Kuota belum terbaca.</span>' + statusHtml +
      aksiKuotaHtml(m, status) + '</span>';
  }
  const sync = KuotaToken.formatSyncKuota(kuota.syncAt);
  return '<span class="kuota-blok"><span class="kuota-kepala">' +
    '<span class="kuota-judul">Kuota Token</span>' +
    (kuota.paket ? '<span class="kuota-paket">' + esc(kuota.paket) + '</span>' : '') +
    (sync ? '<span class="kuota-sync">Sync ' + esc(sync) + '</span>' : '') + '</span>' +
    barKuotaHtml('Weekly', kuota.weekly,
      kuota.weekly && kuota.weekly.reset ? 'Reset ' + kuota.weekly.reset : '') +
    barKuotaHtml('Additional • Permanen', kuota.additional,
      kuota.additional && kuota.additional.sisa ? 'sisa ' + kuota.additional.sisa : '') +
    statusHtml + aksiKuotaHtml(m, status) + '</span>';
}
function catatLogKuota(m, hasil, tahap) {
  try {
    if (!window.api || !window.api.catatLogKuota) return;
    const isi = [
      'agent=' + String(m && m.name || '').slice(0, 60),
      'tahap=' + tahap,
      'sumber=' + String(hasil && hasil.sumber || ''),
      'jalur=' + String(hasil && hasil.jalur || ''),
      'status=' + String(hasil && hasil.status || 0),
      'sebab=' + String(hasil && hasil.sebab || ''),
      'langkah=' + (hasil && hasil.langkah ? hasil.langkah.join(', ') : ''),
      'cuplikan:\n' + String(hasil && hasil.cuplikan || '')
    ].join('\n');
    window.api.catatLogKuota(isi);
  } catch (e) { /* log gagal tidak mengganggu kartu kuota */ }
}
function asalMuse() {
  try {
    return new URL(state.settings.museUrl || 'https://muse.ai/').origin;
  } catch (e) {
    return 'https://muse.ai';
  }
}
function tungguMuatWebviewKuota(wv, batasMs) {
  return new Promise((resolve) => {
    let selesai = false;
    const beres = (ok) => {
      if (selesai) return;
      selesai = true;
      clearTimeout(timer);
      wv.removeEventListener('did-finish-load', muat);
      wv.removeEventListener('did-fail-load', gagal);
      resolve(ok);
    };
    const muat = () => beres(true);
    const gagal = (e) => { if (!e || e.isMainFrame !== false) beres(false); };
    const timer = setTimeout(() => beres(false), batasMs || 15000);
    wv.addEventListener('did-finish-load', muat);
    wv.addEventListener('did-fail-load', gagal);
  });
}
/* Cadangan halaman tampil: webview tersembunyi terpisah,
 * partisi persisten yang sama dengan ruang akun agent.
 * Jalur Settings General Usage dicoba berurutan, skrip guest
 * menekan menu Settings lalu General bila panelnya belum
 * tampil. Webview dibuang sesudah selesai. */
async function bacaKuotaHalamanTerpisah(m) {
  const wv = document.createElement('webview');
  wv.className = 'kuota-webview-tersembunyi';
  wv.setAttribute('partition', AkunMuat.partisiAkun(m.id));
  wv.setAttribute('webpreferences', 'backgroundThrottling=false');
  document.body.appendChild(wv);
  let hasilTerakhir = null;
  try {
    for (const jalur of KuotaToken.JALUR_HALAMAN_KUOTA) {
      const alamat = asalMuse() + jalur;
      const janjiMuat = tungguMuatWebviewKuota(wv, 8000);
      try {
        if (typeof wv.loadURL === 'function' && wv.dataset.kmPernahMuat === '1') wv.loadURL(alamat);
        else wv.src = alamat;
      } catch (e) {
        wv.src = alamat;
      }
      wv.dataset.kmPernahMuat = '1';
      await janjiMuat;
      const hasil = await KuotaToken.bacaKuotaWebviewRinci(
        wv, Date.now(), KuotaToken.skripBacaHalamanKuota());
      hasil.jalur = hasil.jalur || jalur;
      hasilTerakhir = hasil;
      if (hasil.kuota) return hasil;
      if (hasil.status === 401) return hasil;
    }
    return hasilTerakhir || {
      kuota: null, sumber: 'halaman-kuota', jalur: '', status: 0,
      sebab: 'Halaman kuota belum bisa dibuka.', langkah: [], cuplikan: ''
    };
  } finally {
    wv.remove();
  }
}
async function perbaruiKuotaAgent(m, paksa) {
  if (!m || isApiMember(m) || kuotaBerjalan[m.id]) return;
  if (!KuotaToken.perluSegarkanKuota(kuotaAgent(m), Date.now(), !!paksa)) return;
  kuotaBerjalan[m.id] = true;
  kuotaStatus[m.id] = { keadaan: 'membaca', pesan: 'Membaca kuota dari akun ' + m.name + ', batas 30 detik.' };
  renderHome();
  try {
    /* Batas total 30 detik (1.0.61): kartu tidak menggantung
     * di Membaca kuota. Hasil yang datang sesudah batas
     * dibuang, status gagal menyebut sebabnya. */
    const hasil = await KuotaToken.denganBatasWaktu((async () => {
      let h = null;
      const wv = webviews[m.id];
      if (wv) {
        h = await KuotaToken.bacaKuotaWebviewRinci(wv);
        if (!h.kuota) catatLogKuota(m, h, 'server-action');
      }
      if (!h || !h.kuota) {
        const cadangan = await bacaKuotaHalamanTerpisah(m);
        if (cadangan.kuota) h = cadangan;
        else {
          catatLogKuota(m, cadangan, 'halaman-terpisah');
          h = cadangan.sebab ? cadangan : h;
        }
      }
      return h;
    })(), KuotaToken.BATAS_BACA_KUOTA_MS,
      'Membaca kuota melewati batas 30 detik. Halaman akun belum menjawab.');
    if (hasil && hasil.kuota) {
      if (!state.kuota) state.kuota = {};
      state.kuota[String(m.id)] = hasil.kuota;
      kuotaStatus[m.id] = {
        keadaan: 'berhasil',
        pesan: 'Kuota terbaca. Sync ' + KuotaToken.formatSyncKuota(hasil.kuota.syncAt) + '.',
        syncAt: hasil.kuota.syncAt
      };
      save();
      renderSidebar();
    } else {
      kuotaStatus[m.id] = {
        keadaan: 'gagal',
        pesan: 'Kuota belum terbaca. ' + String(hasil && hasil.sebab || 'Halaman akun belum memuat data kuota.') +
          ' Catatan aman tersimpan di kuota.log folder data.'
      };
    }
  } catch (e) {
    kuotaStatus[m.id] = {
      keadaan: 'gagal',
      pesan: 'Kuota belum terbaca. ' + String(e && e.message || e).slice(0, 140)
    };
  } finally {
    delete kuotaBerjalan[m.id];
    renderHome();
  }
}
function jadwalKuotaAgent(m, jeda) {
  if (!m || isApiMember(m)) return;
  if (kuotaTimer[m.id]) clearTimeout(kuotaTimer[m.id]);
  kuotaTimer[m.id] = setTimeout(() => {
    delete kuotaTimer[m.id];
    const anggota = memberById(m.id);
    if (anggota) perbaruiKuotaAgent(anggota, false);
  }, jeda == null ? 3000 : jeda);
}
/* Tombol Buka halaman kuota: ruang akun agent dibuka dan
 * diarahkan ke Settings General Usage supaya Robby bisa
 * menunjukkan panelnya. Ini satu-satunya jalur yang
 * memindahkan halaman ruang akun, atas tekanan tombol itu. */
async function bukaHalamanKuotaAgent(m) {
  if (!m || isApiMember(m)) return;
  openPribadi(m.id);
  bukaPanelAkun(m.id);
  const wv = ensureWebview(m);
  const alamat = asalMuse() + KuotaToken.JALUR_HALAMAN_KUOTA[0];
  const janjiMuat = tungguMuatWebviewKuota(wv, 15000);
  try {
    if (typeof wv.loadURL === 'function') wv.loadURL(alamat);
    else wv.src = alamat;
  } catch (e) {
    wv.src = alamat;
  }
  await janjiMuat;
  const hasil = await KuotaToken.bacaKuotaWebviewRinci(
    wv, Date.now(), KuotaToken.skripBacaHalamanKuota());
  if (hasil.kuota) {
    if (!state.kuota) state.kuota = {};
    state.kuota[String(m.id)] = hasil.kuota;
    kuotaStatus[m.id] = {
      keadaan: 'berhasil',
      pesan: 'Kuota terbaca. Sync ' + KuotaToken.formatSyncKuota(hasil.kuota.syncAt) + '.',
      syncAt: hasil.kuota.syncAt
    };
    save();
    renderSidebar();
    renderHome();
  } else {
    catatLogKuota(m, hasil, 'buka-halaman-kuota');
  }
}

/* ================= Render: sidebar ================= */
function renderSidebar() {
  renderFilterKategori();
  const ml = $('#member-list');
  ml.innerHTML = '';
  const anggotaTampil = agentTampilFilter(state.members);
  anggotaTampil.forEach((m) => {
    const btn = document.createElement('button');
    btn.className = 'side-item';
    btn.dataset.memberId = m.id;
    const kuota = kuotaAgent(m);
    const labelStatus = isApiMember(m) ? '' : AkunMuat.labelStatusAkun(liveStatus[m.id]);
    const statusPendek = {
      'Gangguan jaringan': 'Gangguan', 'Memuat akun': 'Memuat',
      'Memeriksa akun': 'Memeriksa', 'Belum termuat': 'Belum termuat'
    }[labelStatus] || labelStatus;
    const statusSidebar = statusMenungguAgent[m.id] || statusPendek;
    const rincianSidebar = [m.role, statusSidebar].filter(Boolean).join(' · ');
    btn.title = [m.name, rincianSidebar,
      kuota && kuota.weekly ? 'Weekly ' + KuotaToken.formatPersenKuota(kuota.weekly.persen) + ' used' : '']
      .filter(Boolean).join(' · ');
    btn.innerHTML =
      '<span class="avatar" style="' + avatarStyle(m) + '">' + avatarInner(m) + '</span>' +
      '<span class="grow"><span class="side-nama-baris"><span class="side-nama">' + esc(m.name) + '</span>' +
      (kuota && kuota.weekly
        ? '<span class="kuota-sidebar">Weekly ' + esc(KuotaToken.formatPersenKuota(kuota.weekly.persen)) + '</span>'
        : '') + '</span>' +
      '<span class="sub">' + (statusMenungguAgent[m.id]
        ? '<span class="titik-berdenyut" aria-hidden="true"></span>' : '') +
      esc(rincianSidebar) + '</span></span>' + akunDotHtml(m);
    btn.addEventListener('click', () => openPribadi(m.id));
    const rm = document.createElement('span');
    rm.className = 'remove-btn';
    rm.textContent = '−';
    rm.title = 'Hapus agent ini. Sesi login partisinya ikut dibersihkan.';
    rm.addEventListener('click', (e) => { e.stopPropagation(); confirmRemoveMember(m); });
    btn.appendChild(rm);
    ml.appendChild(btn);
    // Label ubin panel (1.0.21) ikut nama tampil terbaru.
    const wvLabel = document.getElementById('wv-label-' + m.id);
    if (wvLabel) wvLabel.textContent = m.name;
  });
  if (!anggotaTampil.length) {
    ml.innerHTML = '<p class="side-desc">Tidak ada agent pada kategori ' +
      esc(kategoriAktif() ? kategoriAktif().name : '') + '.</p>';
  }

  const gl = $('#group-list');
  gl.innerHTML = '';
  state.groups.forEach((g) => {
    const btn = document.createElement('button');
    btn.className = 'side-item';
    btn.dataset.groupId = g.id;
    btn.innerHTML = '<span class="group-icon fi fi-rr-users" style="width:30px;height:30px;flex-basis:30px;font-size:14px" aria-hidden="true"></span>' +
      '<span class="grow">' + esc(g.name) + '<span class="sub">' + g.memberIds.length + ' anggota</span></span>';
    btn.addEventListener('click', () => openGroup(g.id));
    gl.appendChild(btn);
  });
  const pilihRuang = document.getElementById('pilih-ruang-akun');
  if (pilihRuang) {
    const terpilih = pilihRuang.value;
    pilihRuang.innerHTML = agentTampilFilter(state.members).filter((m) => !isApiMember(m))
      .map((m) => '<option value="' + m.id + '">' + esc(m.name) + '</option>').join('');
    if (terpilih) pilihRuang.value = terpilih;
  }
  renderSlotKetersediaan();
  renderProviderSidebar();
  renderSkillSidebar();
  renderPluginSidebar();
  if (typeof renderDiscordDaftar === 'function') renderDiscordDaftar();
  if (typeof renderPanelAnggota === 'function') renderPanelAnggota();
}

/* ================= Render: beranda ================= */
function renderHome() {
  renderProyekBeranda();
  renderFilterKategori();
  const anggotaTampil = agentTampilFilter(state.members);
  $('#member-count').textContent = filterKategoriId == null
    ? state.members.length + ' dari ' + AgentKumpul.MAKS_ANGGOTA + ' agent'
    : anggotaTampil.length + ' tampil dari ' + state.members.length + ' agent';
  const wrap = $('#member-cards');
  wrap.innerHTML = '';
  anggotaTampil.forEach((m) => {
    const card = document.createElement('button');
    card.className = 'member-card';
    card.dataset.memberId = m.id;
    card.style.background = m.color + '2e';
    card.style.borderColor = m.color + '88';
    card.innerHTML =
      '<span class="mc-top"><span class="avatar large" style="' + avatarStyle(m) + '">' + avatarInner(m) + '</span>' +
      '<span class="mc-who"><span class="mc-name">' + esc(m.name) + '</span>' +
      '<span class="mc-role">' + esc(m.role) + '</span></span></span>' +
      chipKategoriAgentHtml(m) +
      blokKuotaHtml(m) +
      '<span class="mc-status-baris" title="' + esc(statusRelayTeks(m)) + '">' +
      akunDotHtml(m) + '<span class="mc-status">' +
      (statusMenungguAgent[m.id]
        ? '<span class="titik-berdenyut" aria-hidden="true"></span>' + esc(statusKartuTeks(m))
        : esc(statusKartuTeks(m))) + '</span></span>' +
      '<span class="mc-foot">' +
      (isApiMember(m) ? '' : '<span class="mc-ruang" title="Buka panel ruang akun agent ini">Ruang akun</span>') +
      '<span class="mc-aksi"><span class="mc-edit" title="Ganti nama, peran, dan avatar agent ini">Atur</span>' +
      '<span class="mc-hapus" title="Hapus agent ini">Hapus</span></span></span>';
    card.addEventListener('click', () => openPribadi(m.id));
    const ruangKartu = card.querySelector('.mc-ruang');
    if (ruangKartu) ruangKartu.addEventListener('click', (e) => {
      e.stopPropagation();
      openPribadi(m.id);
      bukaPanelAkun(m.id);
    });
    card.querySelector('.mc-edit').addEventListener('click', (e) => {
      e.stopPropagation();
      promptEditMember(m);
    });
    const segarKuota = card.querySelector('[data-kuota-segar]');
    if (segarKuota) segarKuota.addEventListener('click', (e) => {
      e.stopPropagation();
      perbaruiKuotaAgent(m, true);
    });
    const bukaKuota = card.querySelector('[data-kuota-buka]');
    if (bukaKuota) bukaKuota.addEventListener('click', (e) => {
      e.stopPropagation();
      bukaHalamanKuotaAgent(m);
    });
    card.querySelector('.mc-hapus').addEventListener('click', (e) => {
      e.stopPropagation();
      confirmRemoveMember(m);
    });
    wrap.appendChild(card);
  });
  if (!anggotaTampil.length) {
    wrap.innerHTML = '<p class="empty-note">Tidak ada agent pada kategori ' +
      esc(kategoriAktif() ? kategoriAktif().name : '') +
      '. Pilih Semua atau pasang kategori ini lewat Atur agent.</p>';
  }

  const providerTampil = (state.providers || []).filter(providerLolosFilter);
  $('#provider-count').textContent = filterKategoriId == null
    ? (state.providers || []).length + ' provider'
    : providerTampil.length + ' tampil dari ' + (state.providers || []).length + ' provider';
  const pw = $('#provider-cards');
  pw.innerHTML = '';
  providerTampil.forEach((p) => {
    const card = document.createElement('button');
    card.className = 'group-card';
    card.innerHTML = '<span class="group-icon nav-ikon-provider" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2.8v5M15 2.8v5M6.5 7.8h11v3.4a5.5 5.5 0 0 1-11 0z"/><path d="M12 16.7v4.5"/></svg></span><span><span class="gc-name">' + esc(p.name) +
      '</span><span class="gc-meta" style="display:block">' + esc(labelProvider(p)) + (p.enabled === false ? ' · nonaktif' : '') + '</span></span>';
    card.addEventListener('click', () => { const a = anggotaDariProvider(p); if (a) openPribadi(a.id); else openProviderPage(); });
    pw.appendChild(card);
  });
  if (!(state.providers || []).length) {
    pw.innerHTML = '<p class="empty-note">Belum ada provider API. Klik + di sidebar untuk menambah provider API.</p>';
  } else if (!providerTampil.length) {
    pw.innerHTML = '<p class="empty-note">Tidak ada Provider API pada kategori ' +
      esc(kategoriAktif() ? kategoriAktif().name : '') + '.</p>';
  }
  $('#skill-count').textContent = (state.skills || []).length + ' skill';
  const sw = $('#skill-cards');
  sw.innerHTML = '';
  (state.skills || []).forEach((sk) => {
    const card = document.createElement('button');
    card.className = 'group-card';
    card.innerHTML = '<span class="group-icon fi fi-rr-badge" aria-hidden="true"></span><span><span class="gc-name">' + esc(sk.name) +
      '</span><span class="gc-meta" style="display:block">' + esc(sk.description || (sk.source === 'upload' ? 'Upload .md' : 'Manual')) + '</span></span>';
    card.addEventListener('click', openSkillPage);
    sw.appendChild(card);
  });
  if (!(state.skills || []).length) {
    sw.innerHTML = '<p class="empty-note">Belum ada skill. Upload .md atau buat manual di menu Skill.</p>';
  }

  const gw = $('#group-cards');
  gw.innerHTML = '';
  state.groups.forEach((g) => {
    const count = state.messages.filter((x) => x.groupId === g.id).length;
    const card = document.createElement('button');
    card.className = 'group-card grup-utama';
    card.innerHTML = '<span class="group-icon fi fi-rr-users" aria-hidden="true"></span><span><span class="gc-name">' + esc(g.name) +
      '</span><span class="gc-meta" style="display:block">' + g.memberIds.length + ' anggota · ' + count + ' pesan</span></span>';
    card.addEventListener('click', () => openGroup(g.id));
    gw.appendChild(card);
  });

  /* Monitor, Sesi, dan Analitik membaca data yang sama, jadi
   * ikut disegarkan tiap Beranda dirender ulang sesudah data
   * berubah. */
  renderMonitor();
  renderKanban();
  renderSesi();
  renderAnalitik();
}

/* ================= Ruang akun (webview) ================= */
function tetapkanStatusAkun(m, patch) {
  if (!m || isApiMember(m)) return;
  const prev = liveStatus[m.id] || {};
  const masuk = Object.assign({}, patch || {});
  /* Bukti lapangan Windows 1.0.57: Mate dan Elsa sudah membalas
   * terverifikasi, sidebar tetap kuning Memuat akun dan kartu
   * Memuat akun menutup panelnya. Peristiwa muat halaman yang
   * datang sesudah balasan menurunkan status Terhubung kembali
   * ke antre atau memuat. Akun Terhubung hanya turun oleh
   * gangguan, formulir login yang terbukti, atau muat ulang
   * manual yang ditandai paksaMuat. */
  /* Akun yang sudah membalas terbukti login. Pembacaan status
   * berikutnya tidak menurunkannya ke Belum login, antre, atau
   * memuat (1.0.61). Gangguan jaringan tetap boleh tampil. */
  if (prev.terbuktiBalas && !masuk.paksaMuat &&
      (masuk.fase === 'belum-login' || masuk.fase === 'antre' ||
       masuk.fase === 'memuat' || masuk.fase === 'memeriksa')) {
    renderKartuMuatAkun(m);
    return;
  }
  if (prev.fase === 'terhubung' && !masuk.paksaMuat &&
      (masuk.fase === 'antre' || masuk.fase === 'memuat' || masuk.fase === 'memeriksa')) {
    renderKartuMuatAkun(m);
    return;
  }
  delete masuk.paksaMuat;
  const next = Object.assign({}, prev, masuk);
  liveStatus[m.id] = next;
  renderKartuMuatAkun(m);
  const tombolPribadi = document.getElementById('btn-pribadi-muat-ulang');
  if (tombolPribadi && currentPrivateId === m.id) {
    tombolPribadi.classList.toggle('hidden', next.fase !== 'gangguan');
  }
  if (prev.fase !== next.fase || prev.login !== next.login || prev.muat !== next.muat ||
      prev.terbuktiBalas !== next.terbuktiBalas) {
    renderSidebar();
    renderHome();
    updateAkunStatus();
  }
  /* Kuota dibaca sesudah akun Terhubung, dengan jeda supaya
   * halaman akun selesai tampil. Cache membatasi pengulangan. */
  if (next.fase === 'terhubung' && prev.fase !== 'terhubung') jadwalKuotaAgent(m, 4000);
}

function renderKartuMuatAkun(m) {
  const wrap = webviewWraps[m.id];
  if (!wrap) return;
  const kartu = wrap.querySelector('.wv-status-kartu');
  if (!kartu) return;
  const ls = liveStatus[m.id] || {};
  const judul = kartu.querySelector('.wv-status-judul');
  const isi = kartu.querySelector('.wv-status-isi');
  const tombol = kartu.querySelector('[data-muat-ulang-akun]');
  if (ls.fase === 'antre' || ls.fase === 'memuat') {
    kartu.classList.remove('hidden');
    judul.textContent = 'Memuat akun ' + m.name;
    isi.textContent = 'Akun dimuat satu per satu supaya koneksi tidak berebut. Sesi login tiap akun tetap tersimpan di partisinya.';
    tombol.classList.add('hidden');
  } else if (ls.fase === 'gangguan') {
    kartu.classList.remove('hidden');
    judul.textContent = 'Koneksi ' + m.name + ' terganggu';
    isi.textContent = 'Halaman Muse belum bisa dimuat. Sesi login ' + m.name +
      ' tetap tersimpan di perangkat ini.' +
      (ls.percobaanBerikut ? ' Aplikasi mencoba lagi otomatis.' : ' Tekan tombol di bawah untuk mencoba lagi.');
    tombol.classList.remove('hidden');
    tombol.textContent = 'Muat ulang akun ' + m.name;
  } else {
    kartu.classList.add('hidden');
  }
}

function batalkanTimerMuatUlang(memberId) {
  if (timerMuatUlangAkun[memberId]) {
    clearTimeout(timerMuatUlangAkun[memberId]);
    delete timerMuatUlangAkun[memberId];
  }
}

function jadwalkanMuatUlangAkun(m) {
  const ls = liveStatus[m.id] || {};
  const percobaan = Number(ls.percobaan || 0) + 1;
  const jeda = AkunMuat.jedaPercobaanUlang(percobaan);
  batalkanTimerMuatUlang(m.id);
  if (jeda == null) {
    tetapkanStatusAkun(m, { fase: 'gangguan', muat: false, login: false, percobaan, percobaanBerikut: false });
    return;
  }
  tetapkanStatusAkun(m, { fase: 'gangguan', muat: false, login: false, percobaan, percobaanBerikut: true });
  timerMuatUlangAkun[m.id] = setTimeout(() => {
    delete timerMuatUlangAkun[m.id];
    const anggota = memberById(m.id);
    if (anggota && !isApiMember(anggota)) mintaMuatAkun(anggota, false, true);
  }, jeda);
}

function tandaiGangguanAkun(m, galat) {
  const ls = liveStatus[m.id] || {};
  if (ls.fase === 'gangguan' && timerMuatUlangAkun[m.id]) return;
  tetapkanStatusAkun(m, {
    fase: 'gangguan', muat: false, login: false,
    galat: galat && galat.pesan ? galat.pesan : 'Koneksi ke Muse terganggu.'
  });
  jadwalkanMuatUlangAkun(m);
}

async function muatAkunSekarang(m, pilihan) {
  const opsi = pilihan || {};
  const anggota = memberById(m.id);
  if (!anggota || isApiMember(anggota)) return false;
  /* Akun yang balasannya masuk selagi menunggu antrean sudah
   * terbukti hidup. Giliran muatnya dilewati, halaman yang
   * sedang dipakai relay tidak dimuat ulang. */
  const lsAwal = liveStatus[m.id] || {};
  if (!opsi.paksaMuat && lsAwal.fase === 'terhubung') return true;
  const wv = ensureWebview(anggota, { tunda: true });
  batalkanTimerMuatUlang(m.id);
  tetapkanStatusAkun(anggota, {
    fase: 'memuat', muat: false, percobaanBerikut: false, paksaMuat: !!opsi.paksaMuat
  });
  delete wv.dataset.mpReady;
  const hasil = await new Promise((resolve) => {
    let selesai = false;
    const beres = (nilai) => {
      if (selesai) return;
      selesai = true;
      clearTimeout(timer);
      wv.removeEventListener('did-finish-load', selesaiMuat);
      wv.removeEventListener('did-fail-load', gagalMuat);
      resolve(nilai);
    };
    const selesaiMuat = () => beres(true);
    const gagalMuat = (e) => {
      const galat = AkunMuat.klasifikasiGalatMuat(e);
      if (galat) beres(false);
    };
    const timer = setTimeout(() => beres(false), AkunMuat.BATAS_MUAT_AKUN_MS);
    wv.addEventListener('did-finish-load', selesaiMuat);
    wv.addEventListener('did-fail-load', gagalMuat);
    try {
      const pernah = wv.dataset.mpPernahMuat === '1';
      if (opsi.url) {
        if (typeof wv.loadURL === 'function' && pernah) wv.loadURL(opsi.url);
        else wv.src = opsi.url;
      } else if (!pernah) {
        wv.src = state.settings.museUrl;
      } else if (opsi.pakaiUlangHalaman && typeof wv.reload === 'function') {
        wv.reload();
      } else if (typeof wv.loadURL === 'function') {
        wv.loadURL(state.settings.museUrl);
      } else {
        wv.src = state.settings.museUrl;
      }
      wv.dataset.mpPernahMuat = '1';
    } catch (e) {
      beres(false);
    }
  });
  if (!hasil) {
    const ls = liveStatus[m.id] || {};
    /* Batas muat habis tetapi halaman sudah menampilkan
     * composer atau percakapan: akun keluar dari antrean
     * sebagai Terhubung, bukan gangguan. */
    if (ls.fase === 'terhubung') return true;
    try {
      const cek = await Relay.cekLogin(wv);
      if (cek && cek.login) {
        tandaiAkunTerhubung(anggota);
        return true;
      }
    } catch (e) { /* lanjut ke gangguan di bawah */ }
    if (ls.fase !== 'gangguan') {
      tandaiGangguanAkun(anggota, { pesan: 'Koneksi ke Muse terputus atau terlalu lama menjawab.' });
    }
    return false;
  }
  /* Pembacaan status dibatasi supaya satu akun tidak menahan
   * antrean akun berikutnya. Status yang belum jelas dibaca
   * ulang oleh peristiwa halaman berikutnya. */
  await Promise.race([
    segarkanStatusHidup(anggota),
    new Promise((resolve) => setTimeout(resolve, 8000))
  ]);
  return !(liveStatus[m.id] && liveStatus[m.id].fase === 'gangguan');
}

function mintaMuatAkun(m, prioritas, paksa) {
  if (!m || isApiMember(m)) return Promise.resolve(false);
  ensureWebview(m, { tunda: true });
  const ls = liveStatus[m.id] || {};
  if (ls.fase === 'terhubung' || (!paksa && ls.fase === 'belum-login')) {
    return Promise.resolve(true);
  }
  if (!paksa && ls.fase === 'gangguan' && timerMuatUlangAkun[m.id]) {
    return Promise.resolve(false);
  }
  if (ls.fase !== 'memuat') tetapkanStatusAkun(m, { fase: 'antre', muat: false });
  return antreMuatAkun.tambah('akun-' + m.id, () => muatAkunSekarang(m), { prioritas: !!prioritas });
}

function muatUlangAkunManual(m) {
  if (!m || isApiMember(m)) return Promise.resolve(false);
  batalkanTimerMuatUlang(m.id);
  tetapkanStatusAkun(m, {
    fase: 'antre', muat: false, login: false, percobaan: 0,
    percobaanBerikut: false, paksaMuat: true
  });
  return antreMuatAkun.tambah(
    'akun-' + m.id,
    () => muatAkunSekarang(m, { pakaiUlangHalaman: true, paksaMuat: true }),
    { prioritas: true }
  );
}

function ensureWebview(member, pilihan) {
  if (webviews[member.id]) {
    if (!(pilihan && pilihan.tunda)) mintaMuatAkun(member, true);
    return webviews[member.id];
  }
  const wrap = document.createElement('div');
  wrap.className = 'wv-ubin';
  wrap.id = 'wv-ubin-' + member.id;
  const label = document.createElement('div');
  label.className = 'wv-label';
  label.id = 'wv-label-' + member.id;
  label.textContent = member.name;
  const wv = document.createElement('webview');
  wv.setAttribute('partition', AkunMuat.partisiAkun(member.id));
  wv.setAttribute('allowpopups', '');
  // ANTI-BEKU LATAR (1.0.11): halaman webview tidak di-throttle
  // Chromium walau tersembunyi. Pembungkus ubin juga tidak memakai
  // display none, jadi halaman yang sudah login tetap hidup saat
  // tema diganti atau chat lain dibuka.
  wv.setAttribute('webpreferences', 'backgroundThrottling=false');
  const kartu = document.createElement('div');
  kartu.className = 'wv-status-kartu';
  kartu.innerHTML = '<div class="wv-status-judul"></div><p class="wv-status-isi"></p>' +
    '<button type="button" class="btn primary small hidden" data-muat-ulang-akun></button>';
  kartu.querySelector('[data-muat-ulang-akun]').addEventListener('click', () => {
    const anggota = memberById(member.id);
    if (anggota) muatUlangAkunManual(anggota);
  });
  wrap.appendChild(label);
  wrap.appendChild(wv);
  wrap.appendChild(kartu);
  $('#webview-stack').appendChild(wrap);
  webviews[member.id] = wv;
  webviewWraps[member.id] = wrap;
  if (!liveStatus[member.id]) liveStatus[member.id] = { fase: 'antre', muat: false, login: false, percobaan: 0 };
  renderKartuMuatAkun(member);

  wv.addEventListener('dom-ready', () => { wv.dataset.mpReady = '1'; });
  wv.addEventListener('console-message', (e) => {
    const msg = e && typeof e.message === 'string' ? e.message : '';
    if (msg.indexOf('MP-SINYAL-PANEN') === 0 && window.Relay) Relay.noteSignal(wv);
  });
  wv.addEventListener('did-start-loading', () => {
    const ls = liveStatus[member.id] || {};
    if (ls.fase !== 'gangguan' && ls.fase !== 'terhubung') {
      tetapkanStatusAkun(member, { fase: 'memuat', muat: false });
    }
  });
  wv.addEventListener('did-fail-load', (e) => {
    const galat = AkunMuat.klasifikasiGalatMuat(e);
    if (galat) tandaiGangguanAkun(member, galat);
  });
  wv.addEventListener('render-process-gone', () => {
    tandaiGangguanAkun(member, { pesan: 'Halaman akun berhenti dimuat.' });
  });
  const segar = () => segarkanStatusHidup(member);
  wv.addEventListener('did-finish-load', segar);
  wv.addEventListener('did-navigate-in-page', segar);
  if (!(pilihan && pilihan.tunda)) mintaMuatAkun(member, true);
  return wv;
}

function openMember(id) {
  currentMemberId = id;
  const m = memberById(id);
  if (!m) return;
  if (isApiMember(m)) { openProviderPage(); return; }
  ensureWebview(m);
  Object.entries(webviews).forEach(([mid, wv]) => {
    wv.classList.toggle('active', Number(mid) === id);
    if (webviewWraps[mid]) webviewWraps[mid].classList.toggle('active', Number(mid) === id);
  });
  setAvatarEl($('#akun-avatar'), m);
  $('#akun-name').textContent = m.name;
  $('#akun-role').textContent = m.role;
  updateAkunStatus();
  if (readStatus[m.id] === undefined && liveStatus[m.id] && liveStatus[m.id].fase === 'terhubung') cekDiriAnggota(m);
  $('#cal-banner').classList.add('hidden');
  showView('akun');
}

function updateAkunStatus() {
  const badge = $('#akun-status');
  if (currentMemberId == null) return;
  const m = memberById(currentMemberId);
  if (!m) return;
  // Status sidik jari chat: ketiadaan sidik jari harus
  // terlihat di sini (ia menentukan apakah panen dijaga
  // sidik jari), walau sejak 1.0.15 ia TIDAK lagi
  // menghentikan jalur relay. Teksnya dari statusRelayTeks
  // — sumber yang sama dengan kartu beranda.
  badge.textContent = statusRelayTeks(m);
  badge.classList.toggle('ok', isCalibrated(currentMemberId));
}

/*
 * TITIK STATUS ANGGOTA (1.0.28) — DIAGNOSIS bug lapangan
 * 2026-12-04 21:18 (pemilik: "yang online harus hijau";
 * kasusnya: titik Ariel tetap MERAH padahal jendela akunnya
 * sudah dibuka dan dia aktif membalas di hub).
 *
 * Akar masalahnya: warna titik lama HANYA membaca readStatus
 * — hasil UJI DIRI keterbacaan (cekDiriAnggota, 1.0.8) yang
 * berjalan SATU KALI per pemicu (aplikasi dibuka, ruang akun
 * pertama dibuka, kalibrasi selesai) dan tidak pernah
 * diperbarui oleh keadaan webview sesudahnya. Uji diri itu
 * menilai "snapshot daftar pesan terbaca >= 2 baris" pada
 * momen acak: bila kebetulan berjalan saat webview masih di
 * layar awal/daftar obrolan, sebelum login tuntas, atau
 * sebelum chat relay dibuka, hasilnya 'gagal'/'satu' dan
 * MELEKAT — tidak ada pendengar navigasi yang menghitung
 * ulang, jadi titik bisa merah/kuning selamanya walau akunnya
 * hidup, login, dan sedang membalas. Titik juga tidak punya
 * sinyal login sama sekali.
 *
 * Obatnya: warna titik kini dihitung dari KEADAAN HIDUP
 * webview pada saat render, disimpan di liveStatus dan
 * disegarkan oleh segarkanStatusHidup() tiap webview selesai
 * memuat (did-finish-load) atau bernavigasi di tempat
 * (did-navigate-in-page — situs Muse SPA tidak memuat ulang
 * saat percakapan dibuka), serta terbaca ulang tiap render
 * sidebar (kunci sidik jari berubah -> render yang sudah ada
 * di jalur kalibrasi/kunci/uji diri menggambar ulang titik).
 * Sinyal login memakai yang sudah ada: Relay.waitForInput
 * membuktikan kolom ketik kalibrasi hadir di DOM = halaman
 * chat Muse sesudah login (halaman login tidak punya kolom
 * itu); kunci relay = sidikJariCalib yang sama seperti
 * sebelumnya. Uji diri tetap berjalan untuk tugas lamanya
 * (tangkap sidik jari otomatis) — hanya tidak lagi menjadi
 * penentu warna titik. (Uji diri sendiri tetap memakai
 * RANTAI YANG SAMA (1.0.10) dengan ronde — Relay.snapshotRows
 * — untuk tugas tangkap sidik jarinya.)
 *
 * Arti warna final:
 * - HIJAU  = webview hidup + sudah login (halaman chat) +
 *   chat relay terkunci (sidik jari ada) — online & siap.
 * - KUNING = webview hidup + sudah login, relay BELUM
 *   terkunci (sidik jari belum ada).
 * - MERAH  = halaman login / belum login (kolom ketik
 *   kalibrasi tidak ditemukan di halaman yang termuat).
 * - ABU    = webview belum pernah selesai dimuat sesi ini.
 * Akun belum dikalibrasi tetap tanpa titik (perilaku lama).
 */
/*mp-titik-helpers-start*/
function titikStatusDariSinyal(s) {
  return AkunMuat.statusAkunDariSinyal(s);
}
/*mp-titik-helpers-end*/

const segarStatusBerjalan = {};
const segarStatusUlang = {};
function tandaiAkunTerhubung(m) {
  if (!m || isApiMember(m)) return;
  batalkanTimerMuatUlang(m.id);
  /* Balasan terverifikasi mengeluarkan akun dari antrean muat
   * dan menghilangkan kartu Memuat akun dari panelnya. */
  antreMuatAkun.hapus('akun-' + m.id);
  tetapkanStatusAkun(m, {
    fase: 'terhubung', muat: true, login: true, terbuktiBalas: true,
    percobaan: 0, percobaanBerikut: false, galat: ''
  });
  /* Sesudah balasan masuk kuota ikut disegarkan, jeda wajar
   * dan cache 60 detik menjaga halaman tidak dibebani. */
  jadwalKuotaAgent(m, KuotaToken.JEDA_SESUDAH_BALAS_MS);
}
async function segarkanStatusHidup(m) {
  if (!m || isApiMember(m)) return;
  const wv = webviews[m.id];
  if (!wv || typeof Relay === 'undefined' || !Relay || typeof Relay.cekLogin !== 'function') return;
  if (segarStatusBerjalan[m.id]) return;
  segarStatusBerjalan[m.id] = true;
  try {
    let teksHalaman = '';
    try {
      teksHalaman = await wv.executeJavaScript(
        "String((document.body && document.body.innerText) || '').slice(0, 500)"
      );
    } catch (e) { teksHalaman = ''; }
    const galatTeks = AkunMuat.klasifikasiTeksHalaman(teksHalaman);
    if (galatTeks) {
      tandaiGangguanAkun(m, galatTeks);
      return;
    }
    /* Halaman percakapan SPA sering selesai dimuat sebelum
     * composer dan node pesannya terender (1.0.55). Membaca
     * sekali lalu mengunci Belum login membuat akun yang
     * jelas login dan membalas tetap merah. Baca berulang
     * sebentar, berhenti begitu Terhubung atau formulir
     * login yang terlihat terbukti. Keadaan belum jelas
     * tidak menurunkan akun yang sudah Terhubung. */
    let login = false;
    let halamanLogin = false;
    for (let coba = 0; coba < 7; coba++) {
      /* Balasan masuk selagi status dibaca: akun sudah terbukti
       * Terhubung, pembacaan ini tidak perlu lanjut. */
      const lsKini = liveStatus[m.id];
      if (lsKini && lsKini.fase === 'terhubung' && lsKini.terbuktiBalas) return;
      try {
        const cek = await Relay.cekLogin(wv);
        login = !!(cek && cek.login);
        halamanLogin = !!(cek && cek.halamanLogin);
        if (!login && !halamanLogin && isCalibrated(m.id) && typeof Relay.waitForInput === 'function') {
          login = !!(await Relay.waitForInput(wv, calibOf(m.id), { timeout: 1500, interval: 400 }));
        }
      } catch (e) { login = false; halamanLogin = false; }
      if (login || halamanLogin) break;
      if (coba < 6) await new Promise((resolve) => setTimeout(resolve, 1200));
    }
    if (!login && !halamanLogin) {
      /* Belum ada bukti login dan belum ada bukti formulir
       * login (1.0.61). Statusnya memeriksa, bukan Belum
       * login. Akun Terhubung atau yang sudah membalas tidak
       * diturunkan. Baca ulang sebentar lagi, terbatas. */
      const lsKini2 = liveStatus[m.id];
      if (lsKini2 && (lsKini2.fase === 'terhubung' || lsKini2.terbuktiBalas)) return;
      tetapkanStatusAkun(m, {
        fase: 'memeriksa', muat: true, login: false,
        percobaan: 0, percobaanBerikut: false, galat: ''
      });
      const ulang = (segarStatusUlang[m.id] || 0) + 1;
      segarStatusUlang[m.id] = ulang;
      if (ulang <= 3) setTimeout(() => segarkanStatusHidup(m), 10000);
      return;
    }
    delete segarStatusUlang[m.id];
    batalkanTimerMuatUlang(m.id);
    tetapkanStatusAkun(m, {
      fase: login ? 'terhubung' : 'belum-login',
      muat: true,
      login,
      percobaan: 0,
      percobaanBerikut: false,
      galat: ''
    });
    if (login && isCalibrated(m.id) && readStatus[m.id] === undefined) cekDiriAnggota(m);
  } finally {
    delete segarStatusBerjalan[m.id];
  }
}

function akunDotHtml(m) {
  if (isApiMember(m)) return '';
  const ls = liveStatus[m.id];
  const st = titikStatusDariSinyal({
    fase: ls && ls.fase,
    muat: !!(ls && ls.muat),
    login: !!(ls && ls.login),
    terkunci: !!sidikJariCalib(calibOf(m.id)),
    terbuktiBalas: !!(ls && ls.terbuktiBalas),
  });
  const cls = st === 'ok' ? 'ok' : st === 'warn' ? 'warn' : st === 'bad' ? 'bad'
    : st === 'gangguan' ? 'gangguan' : st === 'memuat' ? 'memuat' : '';
  const title = st === 'ok' ? 'Terhubung: halaman chat Muse terbuka, sudah login, chat relay terkunci.'
    : st === 'warn' ? 'Terhubung dan sudah login. Chat relay belum terkunci, relay tetap bisa mengantar pesan.'
    : st === 'bad' ? 'Belum login di muse.ai. Buka ruang akunnya dan login dulu sampai halaman chat tampil.'
    : st === 'gangguan' ? AkunMuat.pesanGangguanJaringan(m.name)
    : st === 'memuat' ? 'Memuat akun ' + m.name + ' secara berurutan.'
    : 'Belum termuat. Akun ini menunggu giliran dimuat.';
  const kerja = indikatorKerja.utama(m.id);
  const kelasKerja = kerja && kerja.keadaan !== 'gagal' ? ' bekerja' : '';
  const judulTitik = kerja ? kerja.teks : title;
  return '<span class="akun-dot ' + cls + kelasKerja + '" title="' + esc(judulTitik) + '"></span>';
}

async function cekDiriAnggota(m) {
  if (!m || !isCalibrated(m.id) || readStatus[m.id] === 'cek') return;
  if (!liveStatus[m.id] || liveStatus[m.id].fase !== 'terhubung') return;
  readStatus[m.id] = 'cek';
  renderSidebar();
  try {
    const wv = ensureWebview(m);
    const calib = calibOf(m.id);
    // Tanpa reload (beda dengan warmUp ronde): uji diri tidak boleh
    // mengganggu halaman yang mungkin sedang dipakai login — cukup
    // tunggu kolom ketik muncul, lalu buktikan snapshot terbaca.
    await Relay.waitReady(wv);
    const siap = await Relay.waitForInput(wv, calib, { timeout: 5000 });
    let hasil = 'gagal';
    if (siap) {
      const snap = await Relay.snapshotRows(wv, calib);
      if (snap && Array.isArray(snap.rows)) {
        if (snap.rows.length >= 2) hasil = 'ok';
        else if (snap.rows.length === 1) hasil = 'satu';
      }
      // TANGKAP SIDIK JARI OTOMATIS (1.0.15): uji diri baru
      // saja membuktikan sebuah percakapan terbuka di webview
      // ini (daftar pesan >= 2 baris) — bila akun ini belum
      // punya sidik jari, tangkap sekarang dari DOM hidup,
      // tanpa menunggu tombol kunci dan tanpa aksi pemilik.
      // Inilah jalur penurunan yang nyata untuk kalibrasi
      // warisan: file datanya hanya menyimpan selector (teks
      // jangkar tidak pernah tersimpan di versi mana pun),
      // jadi sidik jari hanya bisa lahir dari halaman yang
      // sedang terbuka seperti ini.
      if (hasil === 'ok' && !sidikJariCalib(calib)) {
        try {
          const fpAuto = await Relay.captureFingerprint(wv, calib);
          if (fpAuto) {
            calib.fingerprint = fpAuto;
            calib.anchorText = fpAuto.anchorText;
            delete calib.url;
            save();
            updateAkunStatus();
          }
        } catch (e) { /* best-effort: uji diri tidak boleh gagal karena tangkap otomatis */ }
      }
    }
    readStatus[m.id] = hasil;
  } catch (e) {
    readStatus[m.id] = 'gagal';
  }
  renderSidebar();
}

/* ================= Kalibrasi ================= */
const CAL_STEPS = [
  { key: 'input', label: 'Langkah 1 dari 3: klik KOLOM KETIK chat di halaman Muse di bawah ini (tempat biasa mengetik pesan).' },
  { key: 'send', label: 'Langkah 2 dari 3: klik TOMBOL KIRIM di halaman Muse (tombol untuk mengirim pesan).' },
  { key: 'reply', label: 'Langkah 3 dari 3: klik salah satu BALON BALASAN Muse (pesan jawaban dari Muse, bukan pesanmu).' }
];

async function startCalibration() {
  const m = memberById(currentMemberId);
  if (!m) return;
  const wv = ensureWebview(m);
  await Relay.waitReady(wv);
  const banner = $('#cal-banner');
  const hasil = {};
  for (const step of CAL_STEPS) {
    banner.innerHTML = '<b>Kalibrasi ' + esc(m.name) + '</b> — ' + esc(step.label) +
      ' <button class="btn ghost small" id="cal-cancel">Batal</button>';
    banner.classList.remove('hidden');
    let cancelled = false;
    $('#cal-cancel').addEventListener('click', () => { cancelled = true; banner.classList.add('hidden'); });
    const selector = await Relay.calibrateClick(wv);
    if (cancelled) return;
    if (!selector) {
      banner.textContent = 'Kalibrasi gagal membaca elemen itu. Coba lagi.';
      return;
    }
    hasil[step.key] = selector;
  }
  // SIDIK JARI saat kalibrasi (1.0.14): kalibrasi selesai di
  // dalam percakapan -> sidik jari percakapan itu ditangkap dan
  // disimpan bersama selector (Relay.captureFingerprint
  // memeriksa struktural: kolom ketik terlihat + daftar pesan
  // >= 2 baris). Kalibrasi yang selesai saat halaman masih
  // layar awal TIDAK menyimpan sidik jari — persis jebakan
  // kunci-dari-layar-awal 1.0.12/1.0.13, kini dalam bentuk
  // sidik jari — dan banner menyatakannya terus terang beserta
  // langkah obatnya. (Penyimpanan URL kalibrasi 1.0.11–1.0.13
  // dibuang: URL situs Muse tidak berubah antar percakapan.)
  let sidikJariGagal = false;
  try {
    const fp = await Relay.captureFingerprint(wv, hasil);
    if (fp) { hasil.fingerprint = fp; hasil.anchorText = fp.anchorText; }
    else sidikJariGagal = true;
  } catch (e) { sidikJariGagal = true; }
  hasil.at = Date.now();
  state.calibrations[String(m.id)] = hasil;
  save();
  banner.innerHTML = '<b>Kalibrasi selesai.</b> Relay untuk ' + esc(m.name) + ' sudah dikonfigurasi. Tombol Kirim di grup akan aktif bila semua anggota grup sudah dikalibrasi.' +
    (sidikJariGagal
      ? '<br><b>Catatan:</b> halaman saat kalibrasi selesai tidak terbaca sebagai percakapan terbuka (daftar pesan berisi teks kalibrasi tidak ditemukan — kemungkinan masih layar awal), jadi sidik jari TIDAK disimpan. Buka dulu chat relay-nya (klik percakapannya sampai isi chatnya terlihat), lalu tekan tombol "Kunci chat yang sedang terbuka ini" untuk menangkap sidik jari chat-nya.'
      : '<br>Sidik jari percakapan ini sudah ditangkap dan disimpan — relay memeriksanya di daftar pesan pada setiap ronde.');
  updateAkunStatus();
  delete readStatus[m.id];
  cekDiriAnggota(m); // kalibrasi baru -> uji diri ulang (1.0.8)
  renderHome();
  renderGroupComposerState();
}

/*
 * KUNCI CHAT YANG SEDANG TERBUKA (1.0.12; makna diganti 1.0.14)
 * — jalan pintas mengunci percakapan tanpa ritual kalibrasi
 * penuh: pemilik membuka percakapan relay-nya sekali, menekan
 * tombol ini, dan aplikasi menangkap SIDIK JARI percakapan yang
 * sedang tampil (Relay.captureFingerprint) ke bidang kalibrasi
 * yang sama yang ditulis kalibrasi penuh. Selector kalibrasi
 * yang sudah ada tidak disentuh. Di 1.0.12/1.0.13 tombol ini
 * menangkap URL — terbukti mati oleh screenshot 23:43 (chat
 * terbuka penuh, URL tetap akar situs), jadi yang ditangkap
 * kini ISI percakapannya, bukan alamatnya.
 * PENOLAKAN (gaya 1.0.13): halaman yang terbuka bukan
 * percakapan yang terbaca (layar awal / daftar pesan tidak
 * ditemukan) -> sidik jari TIDAK disimpan, dan banner di ruang
 * akun ini menyatakan masalahnya + langkah pemulihannya.
 */
async function kunciChatSekarang() {
  const m = memberById(currentMemberId);
  if (!m) return;
  const wv = ensureWebview(m);
  const banner = $('#cal-banner');
  if (!isCalibrated(m.id)) {
    banner.innerHTML = '<b>Chat belum dikunci.</b> Akun ' + esc(m.name) + ' belum dikalibrasi — sidik jari butuh titik kalibrasi (kolom ketik + balon balasan) untuk membaca daftar pesan. <b>Langkahnya:</b> masuk dulu ke chat relay-nya sampai isi percakapannya terlihat, lalu jalankan "Kalibrasi relay" di dalam chat itu — sidik jari ikut tertangkap saat kalibrasi selesai.';
    banner.classList.remove('hidden');
    return;
  }
  const fp = await Relay.captureFingerprint(wv, calibOf(m.id));
  if (!fp) {
    banner.innerHTML = '<b>Chat belum dikunci.</b> Halaman yang sedang terbuka untuk ' + esc(m.name) + ' tidak terbaca sebagai percakapan (kolom ketik kalibrasi / daftar pesan berisi teks kalibrasi tidak ditemukan — kemungkinan masih layar awal situs Muse), jadi sidik jari tidak disimpan. <b>Langkahnya:</b> buka dulu chat relay-nya — klik percakapannya di daftar obrolan sampai isi chat dan kolom ketiknya terlihat — lalu tekan tombol "Kunci chat yang sedang terbuka ini" lagi.';
    banner.classList.remove('hidden');
    return;
  }
  const c = calibOf(m.id) || {};
  c.fingerprint = fp;
  c.anchorText = fp.anchorText;
  delete c.url; // bidang URL warisan 1.0.11–1.0.13: tidak dipakai lagi (1.0.14)
  state.calibrations[String(m.id)] = c;
  save();
  banner.innerHTML = '<b>Chat terkunci (sidik jari).</b> Sidik jari percakapan ' + esc(m.name) + ' sudah disimpan (jangkar: "' + esc(fp.anchorText.replace(/\s+/g, ' ').slice(0, 60)) + '") — mulai sekarang relay memeriksa sidik jari ini di daftar pesan pada setiap ronde.';
  banner.classList.remove('hidden');
  updateAkunStatus();
  renderSidebar();
  renderHome();
}


/* Composer chat (1.0.83): draf hanya teks yang belum
 * dikirim. Mengosongkan composer sesudah kirim wajib ikut
 * menghapus draf chat itu, karena perubahan nilai lewat
 * kode tidak memicu peristiwa input. Membuka chat memuat
 * draf chat tujuan persis, bukan sisa chat sebelumnya. */
function fokusComposer(input) {
  if (!input) return;
  requestAnimationFrame(() => {
    const modal = document.getElementById('modal-backdrop');
    if (modal && !modal.classList.contains('hidden')) return;
    if (input.offsetParent === null) return;
    input.focus({ preventScroll: true });
    const akhir = input.value.length;
    try { input.setSelectionRange(akhir, akhir); } catch (e) { /* abaikan */ }
  });
}
function simpanDrafComposer(jenis, id, input) {
  if (id == null || !input || typeof DiscordKumpul === 'undefined') return;
  DiscordKumpul.simpanDraf(dState(),
    DiscordKumpul.kunciChat(jenis, id), input.value);
}
function muatDrafComposer(jenis, id, input, pesanTerakhirBos) {
  if (!input) return;
  let draf = '';
  if (typeof DiscordKumpul !== 'undefined') {
    const kunci = DiscordKumpul.kunciChat(jenis, id);
    draf = dState().drafts[kunci] || '';
    /* Draf lama dari versi sebelumnya bisa berisi pesan yang
     * sudah terkirim. Bila isinya sama dengan pesan Bos
     * terakhir di chat ini, draf itu dibersihkan. */
    if (draf && pesanTerakhirBos &&
        draf.trim() === String(pesanTerakhirBos).trim()) {
      delete dState().drafts[kunci];
      draf = '';
    }
  }
  input.value = draf;
}
function kosongkanComposer(jenis, id, input) {
  if (!input) return;
  input.value = '';
  if (id != null && typeof DiscordKumpul !== 'undefined') {
    DiscordKumpul.simpanDraf(dState(),
      DiscordKumpul.kunciChat(jenis, id), '');
  }
  save();
  if (typeof renderDiscordDaftar === 'function') renderDiscordDaftar();
  segarkanTombolKirim();
  fokusComposer(input);
}
function ikatFokusAreaPesan(feedId, inputId) {
  const feed = document.getElementById(feedId);
  const input = document.getElementById(inputId);
  if (!feed || !input || feed.dataset.fokusComposer) return;
  feed.dataset.fokusComposer = '1';
  feed.addEventListener('mouseup', () => {
    const pilihan = window.getSelection
      ? String(window.getSelection() || '') : '';
    if (pilihan) return;
    fokusComposer(input);
  });
}

/* ================= Ruang grup ================= */
function openGroup(id) {
  const g = groupById(id);
  if (!g) return;
  if (currentView === 'grup' && currentGroupId != null && currentGroupId !== id) {
    simpanDrafComposer('grup', currentGroupId, $('#composer-input'));
  }
  currentGroupId = id;
  if (typeof DiscordKumpul !== 'undefined') {
    DiscordKumpul.tandaiDibaca(dState(),
      DiscordKumpul.kunciChat('grup', id));
  }
  const terakhirBos = state.messages
    .filter((x) => x.groupId === id && x.senderType === 'owner')
    .sort((a, b) => b.id - a.id)[0];
  muatDrafComposer('grup', id, $('#composer-input'),
    terakhirBos ? terakhirBos.body : '');
  save();
  $('#grup-name').textContent = g.name;
  $('#composer-input').placeholder = 'Tulis pesan untuk ' + g.name;
  $('#grup-topic').innerHTML = '<b>Topik:</b> ' + esc(g.topic || '—');
  segarkanAnggotaGrupTampil(g);
  renderGroupFeed();
  renderGroupComposerState();
  renderNotifToggle();
  renderRouterToggle();
  renderHubToggle();
  showView('grup');
  if (typeof renderDiscordDaftar === 'function') renderDiscordDaftar();
  if (typeof renderPanelAnggota === 'function') renderPanelAnggota();
  fokusComposer($('#composer-input'));
  // MODE HUB (1.0.25): grup dibuka -> riwayat hub dimuat penuh
  // (sinkron pertama memakai since=0), sesudahnya polling
  // ±5 detik yang menjaga feed tetap segar selama grup terbuka.
  if (hubModeAktif(g) && hubSiap()) {
    hubSinkronGrup(g).catch((e) => {
      hubFeedGrup(g.id).galat = e.message;
      if (currentView === 'grup' && currentGroupId === g.id) renderGroupFeed();
    });
  }
}

/* Tombol pilihan opsi di bawah balasan agent (1.0.82), gaya
 * kotak garis putus putus seperti acuan Robby. Klik mengirim
 * teks pilihan sebagai pesan Bos ke chat yang sama. Opsi
 * terpilih ditandai, tombol lain nonaktif. */
function opsiPesanHtml(pesan, konteks) {
  if (typeof OpsiPesan === 'undefined') return '';
  const tampil = OpsiPesan.untukPesan(pesan);
  if (!tampil.opsi.length) return '';
  return '<div class="opsi-pesan" role="group" aria-label="Pilihan jawaban">' +
    tampil.opsi.map((teksOpsi, i) => {
      const terpilih = tampil.terpilih === i;
      const nonaktif = tampil.terpilih >= 0;
      return '<button type="button" class="opsi-pesan-tombol' +
        (terpilih ? ' terpilih' : '') + '"' +
        ' data-opsi-konteks="' + konteks + '"' +
        ' data-opsi-pesan="' + Number(pesan.id) + '"' +
        ' data-opsi-indeks="' + i + '"' +
        (nonaktif ? ' disabled' : '') +
        ' aria-pressed="' + (terpilih ? 'true' : 'false') + '">' +
        (terpilih ? '<span class="opsi-pesan-tanda" aria-hidden="true">✓</span>' : '') +
        '<span>' + esc(teksOpsi) + '</span></button>';
    }).join('') + '</div>';
}
function ikatOpsiPesan(wadah) {
  if (!wadah) return;
  wadah.querySelectorAll('[data-opsi-pesan]').forEach((btn) => {
    btn.addEventListener('click', () => {
      pilihOpsiPesan(btn.dataset.opsiKonteks, Number(btn.dataset.opsiPesan),
        Number(btn.dataset.opsiIndeks));
    });
  });
}
/* Klik opsi desktop dan aksi dari HP melewati jalan yang
 * sama. Di grup teks pilihan diarahkan ke agent pemberi opsi
 * dengan @Nama supaya aturan jawab grup tetap berlaku dan
 * agent lain diam. Teks yang sudah menyebut @ dibiarkan. */
function pilihOpsiPesan(konteks, pesanId, indeks, memberIdTujuan) {
  if (typeof OpsiPesan === 'undefined') return false;
  if (konteks === 'grup') {
    const msg = state.messages.find((x) => x.id === pesanId);
    if (!msg || msg.senderType !== 'member') return false;
    const tampil = OpsiPesan.untukPesan(msg);
    if (tampil.terpilih >= 0 || !tampil.opsi[indeks]) return false;
    msg.body = tampil.teks;
    msg.opsi = tampil.opsi;
    msg.opsiTerpilih = indeks;
    save();
    const m = memberById(msg.memberId);
    const teksPilihan = tampil.opsi[indeks];
    const teksKirim = /@[\p{L}\p{N}_.-]+/u.test(teksPilihan) || !m
      ? teksPilihan
      : '@' + m.name.split(/\s+/)[0] + ' ' + teksPilihan;
    openGroup(msg.groupId);
    kirimGrup(teksKirim, null);
    return true;
  }
  if (konteks === 'pribadi') {
    const memberId = memberIdTujuan != null ? memberIdTujuan : currentPrivateId;
    const daftar = state.privateChats[String(memberId)] || [];
    const msg = daftar.find((x) => x.id === pesanId);
    if (!msg || msg.dari !== 'agent') return false;
    const tampil = OpsiPesan.untukPesan(msg);
    if (tampil.terpilih >= 0 || !tampil.opsi[indeks]) return false;
    msg.isi = tampil.teks;
    msg.opsi = tampil.opsi;
    msg.opsiTerpilih = indeks;
    save();
    if (currentPrivateId === memberId) renderPribadiFeed();
    kirimPribadi(tampil.opsi[indeks], false, null, memberId);
    return true;
  }
  return false;
}

function renderGroupFeed() {
  // MODE HUB (1.0.25): feed grup ini membaca hub, bukan riwayat
  // relay lokal — renderHubFeed mengambil alih sepenuhnya.
  // Grup tanpa Mode Hub tidak pernah masuk cabang ini.
  const gFeed = currentGroupId != null ? groupById(currentGroupId) : null;
  if (gFeed && hubModeAktif(gFeed)) { renderHubFeed(gFeed); return; }
  // Pil pesan baru Mode Hub (1.0.26) tidak hidup di mode
  // relay: sembunyikan + lupakan render hub terakhir.
  hubSembunyikanPilBaru();
  hubFeedTerenderId = null;
  const feed = $('#grup-feed');
  feed.innerHTML = '';
  const msgs = state.messages.filter((x) => x.groupId === currentGroupId).sort((a, b) => a.id - b.id);
  msgs.forEach((msg) => {
    const card = document.createElement('div');
    card.className = 'msg-card';
    if (msg.senderType === 'system') {
      // Catatan menetap di feed (mis. anggota belum menjawab sampai batas
      // waktu) — tidak hilang tertimpa status berikutnya seperti teks
      // status sesaat di atas composer.
      card.classList.add('system');
      if (msg.gagalRelay && msg.gagalRelay.memberId != null) {
        card.classList.add('gagal-relay');
        card.innerHTML = '<div>' + esc(msg.body) + '</div>' +
          '<div class="gagal-relay-aksi">' +
          '<button type="button" class="btn ghost small" data-buka-ruang-akun="' +
          Number(msg.gagalRelay.memberId) + '">Buka ruang akun</button>' +
          '<button type="button" class="btn primary small" data-coba-lagi-relay="' +
          Number(msg.gagalRelay.memberId) + '" data-teks="' +
          esc(msg.gagalRelay.teks || '') + '">Coba lagi</button></div>';
      } else {
        card.innerHTML = '<div>' + esc(msg.body) + '</div>';
      }
    } else if (msg.senderType === 'owner') {
      card.classList.add('owner');
      card.style.setProperty('--warna-agent', warnaAgent(state.owner));
      const media = lampiranSemuaHtml(msg);
      card.innerHTML =
        '<div class="msg-head"><span class="avatar" style="' + avatarStyle(state.owner) + '">' + avatarInner(state.owner) + '</span>' +
        '<span class="msg-who"><span class="msg-name">' + esc(state.owner.name) + '</span>' +
        '<span class="msg-role">' + esc(state.owner.role || 'Pemilik') + '</span></span>' +
        '<span class="msg-time">' + fmtTime(msg.ts) + '</span></div>' +
        (msg.body ? '<div class="msg-body">' + isiPesanHtml(msg.body) + '</div>' : '') + media;
    } else {
      const m = memberRiwayatById(msg.memberId);
      card.style.setProperty('--warna-agent', warnaAgent(m));
      card.innerHTML =
        '<div class="msg-head"><span class="avatar" style="' + avatarStyle(m) + '">' + avatarInner(m) + '</span>' +
        '<span class="msg-who"><span class="msg-name">' + esc(m ? m.name : 'Anggota') + '</span>' +
        '<span class="msg-role">' + esc(m ? m.role : '') + '</span></span>' +
        '<span class="msg-time">' + fmtTime(msg.ts) + '</span>' +
        (msg.verified ? '<span class="msg-verified">· balasan terverifikasi</span>' : '') +
        (msg.discussion ? '<span class="msg-verified">· tanggapan diskusi</span>' : '') +
        (msg.rantai ? '<span class="msg-verified">· balasan rantai</span>' : '') + '</div>' +
         '<div class="msg-body">' +
         isiPesanHtml(typeof OpsiPesan !== 'undefined' ? OpsiPesan.untukPesan(msg).teks : msg.body) +
         '</div>' + lampiranSemuaHtml(msg) + opsiPesanHtml(msg, 'grup');
    }
    feed.appendChild(card);
    // MENU PESAN (1.0.30): klik kanan pada balon pemilik /
    // anggota membuka menu sebatas relay (Salin/Bagikan/
    // Balas-@); kartu sistem tidak bermenu.
    if (msg.senderType === 'owner' || msg.senderType === 'member') ikatMenuPesanRelay(card, msg);
  });
  // Kartu status hidup per anggota selama ronde relay berjalan: muncul
  // sebagai balon anggota itu ("sedang menjawab…") dan hilang berganti
  // balasannya begitu balasan terpanen. Murni tampilan — tidak disimpan.
  const indikatorGrup = indikatorKerja.daftar({ groupId: currentGroupId });
  const sudahTampil = new Set();
  indikatorGrup.forEach((entri) => {
    const m = memberById(entri.memberId);
    if (!m) return;
    sudahTampil.add(m.id);
    const wadah = document.createElement('div');
    wadah.innerHTML = indikatorKerjaHtml(m, entri);
    feed.appendChild(wadah.firstChild);
  });
  const rondeHidup = liveRounds[currentGroupId];
  if (rondeHidup) {
    rondeHidup.order.forEach((mid) => {
      const text = rondeHidup.statuses[mid];
      if (!text || sudahTampil.has(mid)) return;
      const m = memberById(mid);
      if (!m) return;
      const wadah = document.createElement('div');
      wadah.innerHTML = indikatorKerjaHtml(m, {
        memberId: m.id, keadaan: IndikatorKerja.keadaanDariStatus(text) || 'bekerja', teks: text
      });
      feed.appendChild(wadah.firstChild);
    });
  }
  /* Kartu coba lagi panen grup (1.0.58): pesan yang masih Still
   * sending melewati batas kirim tidak dikirim ulang. Tombol
   * ini hanya memanen balasan dari ruang akunnya. */
  const pendingGrup = state.groupPending || {};
  Object.keys(pendingGrup).forEach((mid) => {
    const pending = pendingGrup[mid];
    if (!pending || pending.groupId !== currentGroupId) return;
    const m = memberById(Number(mid));
    if (!m) return;
    const kartu = document.createElement('div');
    kartu.className = 'msg-card system';
    kartu.innerHTML = '<div>Pesan ke ' + esc(m.name) + ' masih berstatus Still sending di ruang akunnya. ' +
      'Pesan tidak dikirim ulang supaya tidak dobel. Tekan Coba lagi untuk mengambil balasannya begitu pengiriman selesai.</div>' +
      '<div style="margin-top:10px"><button class="btn primary small" data-coba-lagi-grup="' + m.id + '">Coba lagi ambil balasan ' + esc(m.name) + '</button></div>';
    feed.appendChild(kartu);
  });
  feed.querySelectorAll('[data-coba-lagi-grup]').forEach((btn) => {
    btn.addEventListener('click', () => ambilBalasanGrup(Number(btn.dataset.cobaLagiGrup)));
  });
  feed.querySelectorAll('[data-coba-lagi-relay]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = memberById(Number(btn.dataset.cobaLagiRelay));
      if (!m) return;
      kirimGrup('@' + m.name.split(/\s+/)[0] + ' ' + (btn.dataset.teks || ''), null);
    });
  });
  const kartuSetuju = document.createElement('div');
  kartuSetuju.innerHTML = kartuRencanaHtml() + kartuPersetujuanHtml(null) + kartuPersetujuanToolHtml(null);
  while (kartuSetuju.firstChild) feed.appendChild(kartuSetuju.firstChild);
  ikatKartuPersetujuan(feed);
  ikatKartuPersetujuanTool(feed);
  ikatKartuRencana(feed);
  ikatOpsiPesan(feed);
  feed.scrollTop = feed.scrollHeight;
  renderKutipanBar();
}

/*
 * Status hidup relay per grup (1.0.64): beberapa ronde bisa
 * berjalan bersamaan karena pengiriman paralel per agent.
 * { groupId: { order: [memberId...], statuses: { memberId: teks } } }
 * Status yang sama tampil per agent pada kartunya di
 * Beranda dan sidebar lewat statusMenungguAgent.
 */
const liveRounds = {};

function buatLiveRound(g, members, statusAwal) {
  if (!liveRounds[g.id]) liveRounds[g.id] = { order: [], statuses: {} };
  const ronde = liveRounds[g.id];
  members.forEach((m) => {
    if (!ronde.order.includes(m.id)) ronde.order.push(m.id);
    if (statusAwal) {
      ronde.statuses[m.id] = statusAwal;
      tetapkanStatusMenunggu(m, statusAwal, 'grup:' + g.id, g.id);
    }
  });
  return ronde;
}
function setLiveStatus(groupId, memberId, text) {
  const ronde = liveRounds[groupId];
  if (ronde) {
    if (!ronde.order.includes(memberId)) ronde.order.push(memberId);
    if (text) ronde.statuses[memberId] = text;
    else delete ronde.statuses[memberId];
  }
  const m = memberById(memberId);
  if (m) tetapkanStatusMenunggu(m, text || null, 'grup:' + groupId, groupId);
  if (currentView === 'grup' && currentGroupId === groupId) renderGroupFeed();
}

function renderGroupComposerState() {
  if (currentGroupId == null) return;
  const g = groupById(currentGroupId);
  if (!g) return;
  // MODE HUB (1.0.25): composer grup ini TIDAK tunduk pada
  // kalibrasi atau antrean agent — kirim adalah POST ke hub
  // yang tidak pernah menunggu jawaban. Tombol hanya
  // nonaktif bila kolom kosong atau alamat hub / token hub
  // belum diisi di Pengaturan.
  if (hubModeAktif(g)) {
    const btnH = $('#btn-kirim');
    const hintH = $('#composer-hint');
    if (!hubSiap()) {
      btnH.disabled = true;
      hintH.textContent = 'Mode Hub belum siap. Isi alamat dan token hub di Pengaturan.';
    } else {
      btnH.disabled = !$('#composer-input').value.trim() && !stagedAttachment;
      hintH.textContent = 'Mode Hub aktif. Pesan terkirim langsung ke hub.';
    }
    return;
  }
  const belum = g.memberIds.map(memberById).filter((m) => m && !isApiMember(m) && !isCalibrated(m.id));
  const btn = $('#btn-kirim');
  const hint = $('#composer-hint');
  if (belum.length) {
    hint.textContent = 'Pastikan akun ' + belum.map((m) => m.name).join(', ') + ' sudah login di ruang akun.';
  } else {
    hint.textContent = 'Tanpa @ hanya Mate. @Nama hanya agent itu, dua @Nama keduanya menjawab. Tugas: judul @Nama.' +
      (routerAktif(g) ? ' Router menyala.' : '');
  }
  segarkanTombolKirim();
}

function setRelayStatus(text) {
  $('#relay-status').textContent = text || '';
}

/*
 * SUARA NOTIFIKASI (1.0.5, syarat pemilik 20:06 + klarifikasi 20:07).
 *
 * Bunyi lembut bawaan aplikasi (disintesis WebAudio — dua nada sine
 * pelan, tanpa file audio) berbunyi saat:
 * (a) balasan anggota terpanen masuk ke feed grup — ronde utama DAN
 *     tanggapan diskusi (panggilan bunyiNotif() di kedua tempat itu);
 * (b) balasan Muse BARU muncul di RUANG PERSONAL seorang anggota —
 *     dideteksi pengawas pollRuangPersonal di bawah, termasuk saat
 *     pemilik sedang tidak membuka ruang itu, selama aplikasi jalan.
 * Satu bunyi per balasan masuk, dengan COOLDOWN 1,5 detik: beberapa
 * balasan yang masuk nyaris bersamaan cukup menghasilkan satu bunyi,
 * bukan rentetan.
 *
 * Saklarnya tombol "🔔 Suara" di header grup; keadaan awal NYALA dan
 * tersimpan di file data yang sama (state.settings.notifSound —
 * tidak adanya nilai berarti nyala; hanya false yang mematikan).
 *
 * KEJUJURAN PENGAWAS PERSONAL (b): deteksinya best-effort, BUKAN
 * jaminan. Ia hanya bisa mengawasi webview yang SUDAH ADA (pernah
 * dibuat karena ruang akunnya dibuka atau ronde grup berjalan) dan
 * sudah terkalibrasi; polling tiap 4 detik + balasan harus stabil
 * pada 2 pembacaan berturut-turut supaya tidak berbunyi untuk
 * balasan yang masih mengalir, jadi bunyi bisa terlambat ±8–12
 * detik dari balasan tampil. Balasan voice note tidak memicu bunyi
 * pengawas (tidak ada teks yang lolos validasi panen). Selama ronde
 * grup berjalan pengawas berhenti (pemanen grup yang berkuasa) dan
 * baseline-nya disinkronkan dari panen grup supaya tidak dobel.
 */
let notifAudioCtx = null;
let notifBunyiTerakhir = 0;
const NOTIF_COOLDOWN_MS = 1500;

function notifAktif() {
  return !state || !state.settings || state.settings.notifSound !== false;
}

function bunyiNotif() {
  if (!notifAktif()) return;
  const now = Date.now();
  if (now - notifBunyiTerakhir < NOTIF_COOLDOWN_MS) return;
  notifBunyiTerakhir = now;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!notifAudioCtx) notifAudioCtx = new AC();
    const ctx = notifAudioCtx;
    if (ctx.state === 'suspended') ctx.resume();
    const t0 = ctx.currentTime;
    // Dua nada lembut berurutan (E6 -> A6), gain rendah, decay halus.
    [[1318.5, 0], [1760, 0.09]].forEach((pasangan) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = pasangan[0];
      gain.gain.setValueAtTime(0.0001, t0 + pasangan[1]);
      gain.gain.exponentialRampToValueAtTime(0.08, t0 + pasangan[1] + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + pasangan[1] + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0 + pasangan[1]);
      osc.stop(t0 + pasangan[1] + 0.4);
    });
  } catch (e) { /* audio tidak tersedia: diam saja, jangan ganggu relay */ }
}

function renderNotifToggle() {
  const btn = $('#btn-notif');
  if (!btn) return;
  btn.textContent = notifAktif() ? '🔔 Suara: Nyala' : '🔕 Suara: Mati';
}

/* Baseline + kandidat pengawas ruang personal (lihat catatan di atas). */
const personalSeen = {};  // memberId -> teks balasan terakhir yang sudah diketahui
const personalCalon = {}; // memberId -> { text, count } kandidat balasan baru menunggu stabil

async function pollRuangPersonal() {
  if (!state || !state.members) return;
  for (const m of state.members) {
    if (antreanAgent.sibuk(m.id)) continue; // agent ini sedang menjawab, agent lain tetap diawasi
    const wv = webviews[m.id];
    if (!wv) continue; // webview belum pernah dibuat sesi ini: tidak bisa diawasi
    const calib = calibOf(m.id);
    if (!calib) continue;
    let text = '';
    try { text = await Relay.readLastReply(wv, calib); } catch (e) { text = ''; }
    if (!text || !Relay.isPlausibleReply(text)) continue;
    if (personalSeen[m.id] === undefined) {
      personalSeen[m.id] = text; // baseline awal: riwayat lama tidak dibunyikan
      continue;
    }
    if (text === personalSeen[m.id]) { delete personalCalon[m.id]; continue; }
    const calon = personalCalon[m.id];
    if (calon && calon.text === text) {
      calon.count += 1;
      if (calon.count >= 2) {
        personalSeen[m.id] = text;
        delete personalCalon[m.id];
        bunyiNotif();
      }
    } else {
      personalCalon[m.id] = { text, count: 1 };
    }
  }
}

/*
 * Lampiran pesan grup dan pribadi. Gambar dan dokumen masuk
 * ke composer akun Muse lewat input berkas halamannya. Video
 * dan dokumen besar naik ke Google Drive, tautannya masuk
 * chat. Dokumen yang diterima: PDF, Markdown, teks, Word,
 * Excel, PowerPoint, CSV, JSON, dan ZIP.
 *
 * Batas yang tampil ke Bos: dokumen sampai 25 MB dicoba
 * sebagai lampiran langsung ke muse.ai, berkas sampai
 * 100 MB diterima untuk jalur Google Drive. Riwayat lokal
 * dan snapshot Android menyimpan data berkas sampai sekitar
 * 6 MB. Di atas itu berkas naik ke Drive supaya tetap bisa
 * dibuka dari desktop dan HP.
 */
let stagedAttachment = null;
let stagedPribadiAttachment = null;
const LAMPIRAN_MAKS = 15 * 1024 * 1024;
const VIDEO_MAKS = 100 * 1024 * 1024;
const DOKUMEN_MAKS = 100 * 1024 * 1024;
const DOKUMEN_LANGSUNG_MAKS = 25 * 1024 * 1024;
const LAMPIRAN_LOKAL_MAKS = 6 * 1024 * 1024;
const EKSTENSI_DOKUMEN = ['md', 'zip', 'pdf', 'txt', 'docx', 'xlsx', 'pptx', 'csv', 'json'];
const MIME_DOKUMEN = {
  md: 'text/markdown', zip: 'application/zip', pdf: 'application/pdf',
  txt: 'text/plain', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  csv: 'text/csv', json: 'application/json'
};
function ekstensiBerkas(nama) {
  return (String(nama || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
}
function apakahDokumen(att) {
  return !!(att && (att.jenis === 'dokumen' || EKSTENSI_DOKUMEN.includes(ekstensiBerkas(att.name))));
}
function labelJenisLampiran(att) {
  const ekst = ekstensiBerkas(att && att.name);
  if (String((att && att.mime) || '').indexOf('video/') === 0) return 'Video';
  if (String((att && att.mime) || '').indexOf('image/') === 0) return 'Gambar';
  if (ekst === 'pdf') return 'Dokumen PDF';
  if (ekst === 'zip') return 'Arsip ZIP';
  if (ekst === 'md') return 'Dokumen Markdown';
  if (ekst === 'txt') return 'Dokumen teks';
  if (ekst === 'docx') return 'Dokumen Word';
  if (ekst === 'xlsx') return 'Dokumen Excel';
  if (ekst === 'pptx') return 'Dokumen PowerPoint';
  if (ekst === 'csv') return 'Dokumen CSV';
  if (ekst === 'json') return 'Dokumen JSON';
  return 'Berkas';
}
function ikonJenisLampiran(att) {
  const ekst = ekstensiBerkas(att && att.name);
  if (String((att && att.mime) || '').indexOf('video/') === 0) return '🎬';
  if (String((att && att.mime) || '').indexOf('image/') === 0) return '🖼';
  if (ekst === 'zip') return '🗜';
  if (ekst === 'pdf') return '📕';
  return '📄';
}
function teksChipLampiran(att) {
  const ukuran = att && att.size ? ' · ' + hubUkuranTampil(att.size) : '';
  return ikonJenisLampiran(att) + ' ' + labelJenisLampiran(att) + ': ' +
    ((att && att.name) || 'lampiran') + ukuran;
}

function renderLampiranChip() {
  const chip = $('#lampiran-chip');
  if (!stagedAttachment) {
    chip.classList.add('hidden');
    segarkanTombolKirim();
    return;
  }
  $('#lampiran-nama').textContent = teksChipLampiran(stagedAttachment);
  const pratinjau = $('#lampiran-pratinjau');
  if (pratinjau) {
    const gambar = stagedAttachment.mime.indexOf('image/') === 0;
    pratinjau.classList.toggle('hidden', !gambar);
    if (gambar) pratinjau.src = stagedAttachment.dataUrl;
  }
  chip.classList.remove('hidden');
}

function renderLampiranPribadiChip() {
  const chip = $('#pribadi-lampiran-chip');
  if (!chip) return;
  if (!stagedPribadiAttachment) { chip.classList.add('hidden'); segarkanTombolKirim(); return; }
  $('#pribadi-lampiran-nama').textContent = teksChipLampiran(stagedPribadiAttachment);
  const pratinjau = $('#pribadi-lampiran-pratinjau');
  const gambar = stagedPribadiAttachment.mime.indexOf('image/') === 0;
  pratinjau.classList.toggle('hidden', !gambar);
  if (gambar) pratinjau.src = stagedPribadiAttachment.dataUrl;
  chip.classList.remove('hidden');
  segarkanTombolKirim();
}

function prosesLampiran(file, done, kabar) {
  const beriKabar = kabar || setRelayStatus;
  if (!file) return;
  const ekst = ekstensiBerkas(file.name);
  const isVideo = file.type.indexOf('video/') === 0;
  const isImage = file.type.indexOf('image/') === 0;
  const isDokumen = EKSTENSI_DOKUMEN.includes(ekst);
  if (!isVideo && !isImage && !isDokumen) {
    beriKabar('Lampiran ditolak: pilih gambar, video, atau dokumen PDF, MD, TXT, DOCX, XLSX, PPTX, CSV, JSON, ZIP.');
    return;
  }
  const batas = isVideo ? VIDEO_MAKS : isDokumen ? DOKUMEN_MAKS : LAMPIRAN_MAKS;
  if (file.size > batas) {
    beriKabar('Lampiran ditolak: ukuran ' + hubUkuranTampil(file.size) +
      ' melebihi batas ' + Math.round(batas / 1048576) + ' MB.');
    return;
  }
  if (isDokumen) {
    const reader = new FileReader();
    reader.onload = () => {
      const att = {
        name: file.name,
        mime: file.type || MIME_DOKUMEN[ekst] || 'application/octet-stream',
        size: file.size,
        dataUrl: reader.result,
        jenis: 'dokumen'
      };
      if (['md', 'txt', 'csv', 'json'].includes(ekst)) {
        const isi = teksDariDataUrl(reader.result);
        att.isiTeks = isi.slice(0, 120000);
        att.cuplikan = isi.slice(0, 4000);
      }
      done(att);
    };
    reader.onerror = () => beriKabar('Dokumen gagal dibaca dari disk: ' + file.name);
    reader.readAsDataURL(file);
    return;
  }
  if (isVideo) {
    const reader = new FileReader();
    reader.onload = () => {
      const selesai = (lebar, tinggi) => done({
        name: file.name, mime: file.type, size: file.size, dataUrl: reader.result,
        jenis: 'video', lebar: lebar || 0, tinggi: tinggi || 0
      });
      try {
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.onloadedmetadata = () => selesai(video.videoWidth, video.videoHeight);
        video.onerror = () => selesai(0, 0);
        video.src = reader.result;
      } catch (err) {
        selesai(0, 0);
      }
    };
    reader.readAsDataURL(file);
    return;
  }
  // Foto: perkecil sisi terpanjang ke maks. 1600 piksel (JPEG 0,88) supaya
  // file data aplikasi tidak membengkak; tetap tajam untuk feed + cetak kecil.
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const max = 1600;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      if (scale >= 1 && file.size <= 3 * 1024 * 1024) {
        done({
          name: file.name, mime: file.type, size: file.size, dataUrl: reader.result,
          jenis: 'gambar',
          lebar: img.naturalWidth || img.width, tinggi: img.naturalHeight || img.height
        });
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      done({
        name: file.name, mime: 'image/jpeg', dataUrl: canvas.toDataURL('image/jpeg', 0.88),
        jenis: 'gambar', lebar: canvas.width, tinggi: canvas.height
      });
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

/*
 * Sasaran pesan grup:
 * - Ada @Nama yang cocok dengan nama anggota grup (nama lengkap atau nama
 *   depan, tidak peka huruf besar/kecil) -> HANYA anggota itu yang ditanya.
 * - Tidak ada mention yang cocok (termasuk "@" polos di awal kalimat)
 *   -> broadcast ke SEMUA anggota grup.
 */
function parseMentionTargets(text, members) {
  const lower = text.toLowerCase();
  const found = members.filter((m) => {
    const full = '@' + m.name.toLowerCase();
    if (lower.includes(full)) return true;
    const first = m.name.toLowerCase().split(/\s+/)[0];
    const re = new RegExp('@' + first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z0-9])', 'i');
    return re.test(text);
  });
  return found.length ? found : members;
}

/*
 * POPUP SARAN MENTION (1.0.5) — bukti lapangan: pemilik mengetik
 * "@Mika" di composer grup dan daftar saran anggota TIDAK tampil sama
 * sekali. Akarnya dari kode: fitur popup itu memang BELUM PERNAH ADA —
 * yang ada hanya parseMentionTargets di atas (bekerja diam-diam saat
 * pesan terkirim) dan tulisan "(@ untuk mention)" di placeholder.
 * Tidak ada elemen daftar saran di HTML, tidak ada CSS-nya, dan tidak
 * ada pendengar 'input' di composer yang memunculkannya.
 *
 * Kini: mengetik "@" di composer memunculkan daftar anggota grup yang
 * sedang dibuka, tersaring mengikuti huruf sesudah "@". Klik item —
 * atau Enter/Tab saat popup terbuka — memilih anggota itu dan mention
 * "@Nama " tertulis terformat di posisi kursor. Panah atas/bawah
 * berpindah pilihan, Esc menutup. Pilihan mention lewat Enter TIDAK
 * mengirim pesan: pendengar keydown mention didaftarkan SEBELUM
 * pendengar Enter=kirim dan menghentikannya (stopImmediatePropagation)
 * selama popup terbuka.
 */
/*mp-mention-helpers-start*/
function mentionQueryAt(text, caret) {
  if (typeof text !== 'string' || typeof caret !== 'number' || caret < 0 || caret > text.length) return null;
  const upto = text.slice(0, caret);
  const at = upto.lastIndexOf('@');
  if (at < 0) return null;
  const query = upto.slice(at + 1);
  // Token mention aktif hanya berisi huruf/angka/titik/strip/garis bawah;
  // ada spasi atau tanda lain berarti "@" itu sudah bukan sedang diketik.
  if (!/^[A-Za-z0-9._-]*$/.test(query)) return null;
  // "@" harus di awal teks atau sesudah spasi — "@" yang menempel kata
  // (mis. alamat email) bukan mention.
  if (at > 0 && !/\s/.test(upto.charAt(at - 1))) return null;
  return { start: at, query };
}

function filterMentionMembers(members, query) {
  const q = String(query == null ? '' : query).toLowerCase();
  const cocok = (members || []).filter((m) => m && typeof m.name === 'string' && m.name.toLowerCase().includes(q));
  // Yang namanya DIAWALI query didahulukan (paling relevan); sisanya
  // mengikuti urutan grup.
  return cocok
    .filter((m) => m.name.toLowerCase().startsWith(q))
    .concat(cocok.filter((m) => !m.name.toLowerCase().startsWith(q)));
}
/*mp-mention-helpers-end*/

/*
 * HELPER MURNI ROUTER AGEN-KE-AGEN (1.0.24) — logika murni
 * router sesuai DESAIN-ROUTER-AGEN.md: label pengirim, pindai
 * @ pada balasan terpanen, dan mesin keadaan rantai + pengaman
 * (batas lompatan 6, batas antar total 12, batas umur 15
 * menit, deteksi pengulangan >= 90%, deteksi ping-pong 2
 * siklus, pembatalan). Blok ini TANPA DOM/state aplikasi
 * supaya bisa diuji headless (test/router.test.js mengekstrak
 * blok berpenanda ini persis seperti helper mention); bagian
 * yang menyentuh webview/feed hidup di mesin rantai di bawah
 * (jalankanRantaiRouter) dan hanya memakai helper di sini.
 */
/*mp-router-helpers-start*/
const ROUTER_HOP_MAKS = 6;
const ROUTER_ANTAR_MAKS = 12;
const ROUTER_UMUR_MAKS_MS = 15 * 60 * 1000;
const ROUTER_MIRIP_MAKS = 0.9;

function routerLabelPesan(namaGrup, namaPengirim, isi) {
  // Bentuk persis desain 1.3: "[<nama grup> — dari <pengirim>]"
  // (untuk grup bernama "Grup Produksi": "[Grup Produksi — dari
  // Luna Maya]").
  return '[' + namaGrup + ' — dari ' + namaPengirim + ']\n' + isi;
}

function routerEkorRantai(judul, hop) {
  return '— Rantai "' + judul + '" · lompatan ' + hop + ' dari ' + ROUTER_HOP_MAKS +
    '. Balas dengan @Nama bila mau diteruskan ke anggota itu; tanpa @ bila selesai.';
}

/*
 * Pindai @ pada balasan terpanen: aturan cocok yang sama dengan
 * parseMentionTargets (nama lengkap, atau nama depan dengan
 * batas kata), TAPI hasilnya daftar yang benar-benar disebut
 * (bisa kosong — parseMentionTargets mengembalikan semua
 * anggota bila tidak ada yang cocok, yang salah untuk routing).
 * @ pada diri sendiri diabaikan; nama di luar grup tidak cocok
 * apa pun; @bos/@Bos bukan anggota grup jadi tidak pernah
 * ter-route (pesan lantai terbuka, bola di tangan Bos).
 */
function routerScanMentions(teks, members, selfId) {
  const asli = String(teks || '');
  const lower = asli.toLowerCase();
  return (members || []).filter((m) => {
    if (!m || m.id === selfId) return false;
    if (lower.includes('@' + m.name.toLowerCase())) return true;
    const first = m.name.toLowerCase().split(/\s+/)[0];
    const re = new RegExp('@' + first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z0-9])', 'i');
    return re.test(asli);
  });
}

function routerNormalisasi(teks) {
  return String(teks || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

/* Kemiripan dua teks ternormalisasi: 1 - jarak Levenshtein /
 * panjang terpanjang. 1 = identik, 0 = tidak berkaitan. */
function routerKemiripan(a, b) {
  const s = String(a || '');
  const t = String(b || '');
  if (s === t) return 1;
  if (!s.length || !t.length) return 0;
  let prev = [];
  for (let j = 0; j <= t.length; j++) prev[j] = j;
  for (let i = 1; i <= s.length; i++) {
    const cur = [i];
    for (let j = 1; j <= t.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (s[i - 1] === t[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return 1 - prev[t.length] / Math.max(s.length, t.length);
}

function routerBuatRantai(judul, now) {
  return {
    judul: judul || 'diskusi grup',
    lahirPada: now,
    hop: 0,               // kedalaman lompatan terdalam yang sudah dieksekusi
    antarTotal: 0,        // seluruh antar (fan-out dihitung per target)
    jejak: [],            // { memberId, norm } — 3 pesan rantai terakhir
    tepi: [],             // { dari, ke } — urutan antar untuk deteksi ping-pong
    sudahDiroute: {},     // kunci memberId|hash teks -> true (idempoten)
    antarTerakhirPada: 0,
    antarKeAkun: {},      // memberId -> cap waktu antar terakhir (jeda per akun)
    batal: false,
    sebabBatal: ''
  };
}

function routerHashTeks(teks) {
  const s = String(teks || '');
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function routerSudahDiroute(chain, memberId, teks) {
  return !!chain.sudahDiroute[memberId + '|' + routerHashTeks(routerNormalisasi(teks))];
}

function routerTandaiDiroute(chain, memberId, teks) {
  chain.sudahDiroute[memberId + '|' + routerHashTeks(routerNormalisasi(teks))] = true;
}

/*
 * Catat satu pesan ke jejak rantai; kembalikan true bila teks
 * ini pengulangan (kemiripan >= 90% dengan SALAH SATU dari 3
 * pesan rantai terakhir) — pesan pengulangan tidak dirouting
 * dan rantai ditutup (pengaman desain 6).
 */
function routerNilaiBalasan(chain, memberId, teks) {
  const norm = routerNormalisasi(teks);
  const ulangan = norm.length > 0 && chain.jejak.some((j) => routerKemiripan(j.norm, norm) >= ROUTER_MIRIP_MAKS);
  chain.jejak.push({ memberId, norm });
  if (chain.jejak.length > 3) chain.jejak = chain.jejak.slice(-3);
  return ulangan;
}

/*
 * Rencana satu kejadian antar: satu balasan (pada kedalaman
 * tertentu) mau diteruskan ke sejumlah target. Menolak dengan
 * sebab persis bila rantai sudah dibatalkan / lewat umur /
 * lompatannya melewati batas / kuota antar total habis; bila
 * kuota tinggal sebagian, fan-out dipotong ke kuota itu dan
 * pemanggil menutup rantai sesudahnya (sebab 'antar-total').
 */
function routerRencanaAntar(chain, kedalaman, jumlahTarget, now) {
  if (chain.batal) return { boleh: false, sebab: 'dibatalkan', kuota: 0 };
  if (now - chain.lahirPada > ROUTER_UMUR_MAKS_MS) return { boleh: false, sebab: 'umur', kuota: 0 };
  if (kedalaman > ROUTER_HOP_MAKS) return { boleh: false, sebab: 'lompatan', kuota: 0 };
  const sisa = ROUTER_ANTAR_MAKS - chain.antarTotal;
  if (sisa <= 0) return { boleh: false, sebab: 'antar-total', kuota: 0 };
  return { boleh: true, sebab: null, kuota: Math.min(sisa, jumlahTarget) };
}

/*
 * Catat satu antar nyata (satu target): penghitung antar total
 * naik, tepi direkam, cap jeda diperbarui. Kembalikan true bila
 * 4 tepi terakhir membentuk ping-pong 2 siklus penuh antara
 * pasangan yang sama (A->B, B->A, A->B, B->A) — pengaman
 * desain 7: sopan-sopan-an bolak-balik adalah pengulangan
 * berbaju lain, rantai ditutup walau teksnya berganti-ganti.
 */
function routerCatatAntar(chain, dariId, keId, now) {
  chain.antarTotal += 1;
  chain.tepi.push({ dari: dariId, ke: keId });
  chain.antarTerakhirPada = now;
  chain.antarKeAkun[keId] = now;
  const t = chain.tepi;
  if (t.length >= 4) {
    const a = t[t.length - 4], b = t[t.length - 3], c = t[t.length - 2], d = t[t.length - 1];
    if (a.dari !== a.ke && a.dari === c.dari && a.ke === c.ke && b.dari === d.dari && b.ke === d.ke && a.dari === b.ke && a.ke === b.dari) return true;
  }
  return false;
}

function routerBatalkan(chain, sebab) {
  chain.batal = true;
  chain.sebabBatal = sebab || 'manual';
}

/* Catatan penutup rantai di feed — setiap rantai yang berhenti
 * meninggalkan sebabnya dengan bahasa polos (desain 2). */
function routerCatatanTutup(sebab, chain) {
  switch (sebab) {
    case 'selesai': return '🔀 Rantai selesai — tidak ada @ baru. (' + chain.antarTotal + ' antar, ' + chain.hop + ' lompatan)';
    case 'lompatan': return '🔀 Rantai berhenti — batas ' + ROUTER_HOP_MAKS + ' lompatan tercapai. Lanjutkan manual bila perlu.';
    case 'antar-total': return '🔀 Rantai berhenti — batas ' + ROUTER_ANTAR_MAKS + ' antar total tercapai. Lanjutkan manual bila perlu.';
    case 'umur': return '🔀 Rantai berhenti — batas umur rantai 15 menit tercapai.';
    case 'pengulangan': return '🔀 Rantai berhenti — pengulangan terdeteksi (balasan nyaris sama dengan pesan rantai sebelumnya).';
    case 'ping-pong': return '🔀 Rantai berhenti — dua anggota saling lempar 2 putaran penuh (ping-pong) tanpa peserta atau @ baru.';
    case 'bos': return '🔀 Rantai dihentikan — pesan baru dari Bos membatalkan rantai.';
    case 'stop': return '🔀 Rantai dihentikan — tombol ⏹ Hentikan rantai.';
    default: return '🔀 Rantai berhenti (' + sebab + ').';
  }
}
/*mp-router-helpers-end*/

/*
 * HELPER MURNI MODE HUB (1.0.25) — logika murni jembatan ke
 * hub tim (server Cloudflare + Supabase yang sudah live):
 * pemetaan nama grup -> slug channel, pencocokan slug pengirim
 * hub -> anggota aplikasi (buat avatar/warna/nama tampil),
 * penggabungan hasil polling "since" (dedup per id, urut naik,
 * lastId = id terbesar), pembangunan jalur query pesan, dan
 * penyamaran token untuk tampilan pengaturan. Blok ini TANPA
 * DOM/state/jaringan supaya bisa diuji headless
 * (test/hub.test.js mengekstrak blok berpenanda ini persis
 * seperti helper mention/router); bagian yang menyentuh
 * fetch/feed hidup di mesin hub di bawah (hubSinkronGrup dst).
 */
/*mp-hub-helpers-start*/
const HUB_URL_BAWAAN = ''; // kosong: Mode Hub nonaktif sampai Bos memasang server sendiri
const HUB_POLL_MS = 5000;

/* Tiga grup yang sudah disediakan pemilik -> channel hub-nya
 * persis. Kunci = nama grup ternormalisasi (huruf kecil, spasi
 * dirapikan). Grup lain jatuh ke aturan slug umum di bawah. */
const HUB_CHANNEL_TETAP = {};

function hubSlugChannel(namaGrup) {
  const nama = String(namaGrup || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (HUB_CHANNEL_TETAP[nama]) return HUB_CHANNEL_TETAP[nama];
  const slug = nama
    .replace(/ /g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'grup';
}

/* Slug pengirim hub (nama depan huruf kecil: luna, ariel,
 * dian, mika, mate) -> anggota aplikasi yang namanya cocok
 * (nama depan sama, atau nama lengkap terslug sama). null bila
 * tidak ada anggota yang cocok (pemanggil jatuh ke senderName
 * dari hub). */
function hubCariAnggota(slug, members) {
  const s = String(slug || '').toLowerCase();
  if (!s) return null;
  return (members || []).find((m) => {
    if (!m) return false;
    // Ikatan hub eksplisit (1.0.31): akun slot menyimpan slug
    // resmi terbitan server di m.hubSlug — identitasnya
    // TERPAKU ke slug itu saja. Pencocokan nama dilewati
    // untuknya: hub bisa punya anggota lain yang namanya
    // terslug sama persis (sufiks -2/-3), dan pesan anggota
    // lain itu tidak boleh nyangkut ke jendela akun ini.
    if (typeof m.hubSlug === 'string' && m.hubSlug) return m.hubSlug.toLowerCase() === s;
    if (typeof m.name !== 'string') return false;
    const depan = m.name.toLowerCase().split(/\s+/)[0];
    const penuh = m.name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    return depan === s || penuh === s;
  }) || null;
}

/* Nama tampil pengirim pesan hub: 'bos' = pemilik sendiri
 * (nama tampil Bos dari data aplikasi); anggota = nama tampil
 * akun aplikasi yang cocok; sisanya nama dari hub (senderName)
 * atau slug mentahnya. */
function hubNamaTampil(msg, members, ownerName) {
  const slug = msg && msg.sender;
  if (slug === 'bos') return ownerName || 'Bos';
  const m = hubCariAnggota(slug, members);
  if (m) return m.name;
  return (msg && msg.senderName) || slug || 'Anggota';
}

/*
 * Gabung hasil polling ke daftar yang sudah ada: dedup per id
 * server (id numerik > 0 — pesan optimistis lokal ber-id
 * negatif TIDAK pernah masuk sini; ia hidup terpisah di daftar
 * "sementara" feed), urut naik per id, dan lastId = id terbesar
 * yang kini diketahui (0 bila kosong) — lastId inilah "since"
 * polling berikutnya, jadi pesan yang sama tidak pernah
 * terambil dua kali dan tidak ada pesan yang meloncat.
 */
function hubGabungPesan(ada, masuk) {
  const perId = new Map();
  (ada || []).forEach((m) => { if (m && typeof m.id === 'number' && m.id > 0) perId.set(m.id, m); });
  (masuk || []).forEach((m) => { if (m && typeof m.id === 'number' && m.id > 0) perId.set(m.id, m); });
  const pesan = [...perId.values()].sort((a, b) => a.id - b.id);
  return { pesan, lastId: pesan.length ? pesan[pesan.length - 1].id : 0 };
}

function hubPathMessages(channel, since) {
  return '/messages?channel=' + encodeURIComponent(String(channel || '')) + '&since=' + (Number(since) || 0);
}

/*
 * Isi pesan ANTAR-BANGUN (1.0.25, amendemen pemilik): pesan
 * penunjuk singkat yang diantar ke chat terkunci (Relay Grup)
 * tiap anggota supaya ia bangun dan membaca hub. Polanya
 * PERSIS: label "[Hub — dari Bos]" + isi pesan pemilik, lalu
 * satu baris perintah membaca transkrip channel-nya dan
 * membalas DI HUB (bukan di chat relay itu). Pesan ini TIDAK
 * ditulis ke hub oleh aplikasi — ia hanya penunjuk; balasan
 * anggota ditulis anggota itu sendiri ke hub.
 */
function hubPesanBangun(isiPesan, slugChannel) {
  return hubPesanBel('Bos', isiPesan, slugChannel);
}

/*
 * Isi BEL OTOMATIS antar-anggota (1.0.26): pola yang sama
 * persis dengan antar-bangun, hanya label pengirimnya nama
 * tampil ANGGOTA yang menulis pesan hub itu (bukan Bos).
 * Satu formatter untuk dua-duanya (hubPesanBangun di atas
 * mendelegasikan ke sini) supaya polanya tidak pernah
 * bercabang dua.
 */
function hubPesanBel(namaPengirim, isiPesan, slugChannel) {
  return '[Hub — dari ' + String(namaPengirim || 'Anggota') + '] ' + String(isiPesan || '') +
    '\nBaca transkrip hub channel ' + slugChannel + ' buat konteks lengkapnya, lalu balas DI HUB (bukan di chat ini).';
}

/* Slug hub seorang anggota = kata pertama namanya, huruf
 * kecil, karakter di luar [a-z0-9-] dibuang ('Luna Maya' ->
 * 'luna', 'Mate' -> 'mate'). '' bila tak bernama. */
function hubSlugAnggota(m) {
  if (!m) return '';
  // Ikatan hub eksplisit (1.0.31): slug resmi terbitan server
  // yang tersimpan di akun slot menang atas slug tebakan nama.
  if (typeof m.hubSlug === 'string' && m.hubSlug) return m.hubSlug.toLowerCase();
  if (typeof m.name !== 'string') return '';
  return m.name.toLowerCase().split(/\s+/)[0].replace(/[^a-z0-9-]/g, '');
}

/*
 * KONFIRMASI KOSONG (1.0.27, anti-loop konfirmasi) — murni.
 * Temuan lapangan 1.0.26: rantai bel berubah jadi loop
 * "Siap @luna" -> "Siap @ariel" -> "Siap @luna" tanpa henti,
 * karena tiap konfirmasi sopan ber-tag membel yang di-tag.
 * Perintah pemilik: "Cukup sekali aja balesnya", "jangan
 * berkali2" — kecuali tanya kerjaan baru, saling balas tetap
 * boleh. Maka pesan yang isinya HANYA konfirmasi kosong
 * TIDAK PERNAH membel/membangunkan: sesudah mention dibuang
 * (slug "@luna" maupun nama tampil "@Luna Maya"/"@Luna"
 * dari daftar anggota yang diberikan), emoji + tanda baca
 * dibuang, sisa teks harus 1–4 kata dan SEMUANYA kata
 * konfirmasi pendek di bawah ini. Angka di sisa teks = ada
 * materi -> bukan konfirmasi kosong. Kata apa pun di luar
 * daftar (pertanyaan, tugas, sumber, angka) -> bukan.
 */
const HUB_KONFIRMASI_KATA = [
  'siap', 'oke', 'ok', 'hadir', 'aman', 'masuk', 'diterima',
  'tes', 'ya', 'iya', 'baik', 'beres', 'noted', 'mantap'
];

function hubKonfirmasiKosong(teks, members) {
  let t = String(teks || '').toLowerCase();
  if (!t.trim()) return false;
  (members || []).forEach((m) => {
    if (!m || typeof m.name !== 'string') return;
    const nama = m.name.toLowerCase();
    t = t.split('@' + nama).join(' ');
    t = t.split('@' + nama.split(/\s+/)[0]).join(' ');
  });
  t = t.replace(/@[a-z0-9][a-z0-9-]*/g, ' ');
  if (/[0-9]/.test(t)) return false; // angka = ada materi
  const kata = t.match(/[a-z]+/g) || [];
  if (!kata.length || kata.length > 4) return false;
  return kata.every((k) => HUB_KONFIRMASI_KATA.indexOf(k) >= 0);
}

/*
 * Mention @all / @semua (1.0.27) — murni: token mention
 * yang slug-nya PERSIS 'all' atau 'semua' (case-insensitive).
 * Token ditangkap utuh dulu, jadi "@allow" atau "@semuaa"
 * TIDAK kena — yang diuji slug lengkapnya, bukan awalan.
 */
function hubAdaMentionAll(teks) {
  const cocok = String(teks || '').match(/@([a-z0-9][a-z0-9-]*)/gi) || [];
  return cocok.some((t) => {
    const s = t.slice(1).toLowerCase();
    return s === 'all' || s === 'semua';
  });
}

/* Jeda antar-bel (1.0.26): angka yang sama dengan jeda antar
 * rantai yang sudah terbukti di aplikasi ini — global 1,5
 * detik antar antar apa pun, 4 detik sebelum akun yang sama
 * diantar lagi. */
const HUB_BEL_JEDA_GLOBAL_MS = 1500;
const HUB_BEL_JEDA_AKUN_MS = 4000;

/*
 * Deteksi BEL OTOMATIS (1.0.26) — murni: pesan hub -> daftar
 * anggota yang harus DIBEL (dibangunkan ke chat terkuncinya).
 * Aturannya keras:
 * - Pengirim harus ANGGOTA. Pesan 'bos' -> [] (pesan pemilik
 *   jalurnya antar-bangun 1.0.25, bukan bel).
 * - Id pesan yang sudah ada di sudahDibel -> [] (idempoten:
 *   satu pesan tidak pernah membel dua kali).
 * - Hanya mention EKSPLISIT '@slug' di badan pesan yang
 *   membel; tanpa mention -> []. Slug disebut dicocokkan ke
 *   anggota lewat hubCariAnggota (nama depan / nama lengkap
 *   terslug); slug tak dikenal diabaikan.
 * - KONFIRMASI KOSONG tidak pernah membel (1.0.27):
 *   hubKonfirmasiKosong -> [] — obat loop "Siap @luna"
 *   bolak-balik; pesan berisi tetap membel normal.
 * - '@all'/'@semua' (1.0.27) menimpa aturan mention biasa:
 *   SEMUA anggota dibel, kecuali pengirim sendiri dan
 *   mate (tetap tidak pernah dibel, aturan di bawah).
 * - Sasaran yang TIDAK pernah dibel: bos (tidak punya chat
 *   relay), mate (akun pemilik sendiri di aplikasi ini),
 *   dan pengirim itu sendiri.
 * - Maks 1 bel per anggota per pesan (disebut berkali-kali
 *   tetap satu).
 * Pengirim 'mate' BOLEH membel anggota lain — justru itu
 * skenario lapangannya (tantangan Mate di hub kini
 * membangunkan yang ditantang).
 * - BALASAN (1.0.30): parameter opsional pesanAsal — pesan
 *   yang membalas pesan anggota X mengebel X juga (union
 *   dengan sasaran mention), lewat hubTargetBelBalasan.
 *   Konfirmasi kosong tetap tidak membel, balasan atau
 *   bukan (gerbang di atas berjalan lebih dulu).
 */
function hubDeteksiBel(msg, members, sudahDibel, pesanAsal) {
  if (!msg || typeof msg.id !== 'number' || msg.id <= 0) return [];
  const pengirim = String(msg.sender || '').toLowerCase();
  if (!pengirim || pengirim === 'bos') return [];
  if (Array.isArray(sudahDibel) && sudahDibel.indexOf(msg.id) >= 0) return [];
  if (hubKonfirmasiKosong(msg.body, members)) return [];
  const anggotaPengirim = hubCariAnggota(pengirim, members);
  if (hubAdaMentionAll(msg.body)) {
    return (members || []).filter((m) => m && m !== anggotaPengirim && hubSlugAnggota(m) !== 'mate');
  }
  const cocok = String(msg.body || '').match(/@([a-z0-9][a-z0-9-]*)/gi) || [];
  const hasil = [];
  const sudahTarget = new Set();
  cocok.forEach((t) => {
    const slug = t.slice(1).toLowerCase();
    if (slug === 'bos' || slug === 'mate') return;
    const m = hubCariAnggota(slug, members);
    if (!m) return;
    if (anggotaPengirim && m === anggotaPengirim) return;
    if (hubSlugAnggota(m) === 'mate') return;
    if (sudahTarget.has(m)) return;
    sudahTarget.add(m);
    hasil.push(m);
  });
  // Balasan ke pesan anggota X = bel ke X (1.0.30), digabung
  // sesudah sasaran mention, tetap maks 1 bel per anggota.
  hubTargetBelBalasan(msg, pesanAsal, members).forEach((m) => {
    if (sudahTarget.has(m)) return;
    sudahTarget.add(m);
    hasil.push(m);
  });
  return hasil;
}

/*
 * Sasaran ANTAR-BANGUN kiriman Bos (1.0.26, amendemen 2 —
 * aturan @ lama pemilik dari mode relay: "@Nama -> hanya
 * anggota itu; tanpa @ -> semua"). Bila isi pesan memuat
 * mention eksplisit yang cocok ke anggota grup, sasaran =
 * HANYA anggota yang disebut; tanpa mention yang cocok ->
 * semua anggota grup (perilaku 1.0.25 persis). Pemindaian
 * memakai parser mention yang sudah ada (routerScanMentions
 * — berbasis nama tampil, persis bentuk "@Nama" yang
 * ditulis composer aplikasi). Mention ke mate
 * DIABAIKAN sebagai sasaran bel (akun pemilik sendiri di
 * aplikasi ini): pesan yang hanya menyebut @mate
 * membunyikan bel ke siapa-siapa — tapi tetap dianggap
 * ber-mention, jadi TIDAK jatuh ke siaran semua anggota.
 * ('@bos' tidak pernah cocok ke anggota mana pun.)
 */
function hubSasaranBangun(isiPesan, anggotaGrup, penulisAsal) {
  const grup = anggotaGrup || [];
  // '@all'/'@semua' (1.0.27): semua anggota grup — efeknya
  // sama seperti pesan tanpa mention, dan menimpa mention
  // nama lain yang ikut tertulis.
  if (hubAdaMentionAll(isiPesan)) return grup;
  const disebut = routerScanMentions(isiPesan, grup, null);
  if (!disebut.length) return grup;
  const hasil = disebut.filter((m) => hubSlugAnggota(m) !== 'mate');
  // BALAS-KUTIP (1.0.30): bila kiriman Bos ini membalas
  // pesan seorang anggota grup, penulis asalnya ikut
  // dibangunkan — diperlakukan persis seperti di-mention,
  // walau isi pesannya hanya menyebut anggota lain. Penulis
  // mate tetap tidak pernah dibangunkan (akun pemilik).
  if (penulisAsal && grup.indexOf(penulisAsal) >= 0 &&
      hubSlugAnggota(penulisAsal) !== 'mate' && hasil.indexOf(penulisAsal) < 0) {
    hasil.push(penulisAsal);
  }
  return hasil;
}

/*
 * Paging riwayat hub (1.0.26, amendemen 3) — murni. Hub
 * membalas SATU GET dengan semua pesan sesudah `since`
 * (maks 200) dan handler-nya mengambil mention per pesan
 * (satu subrequest per pesan), jadi jendela berisi ±50+
 * pesan selalu gagal 500 "Too many subrequests"; tidak ada
 * parameter ukuran halaman dari klien. Yang bisa dilakukan
 * aplikasi: probe `since` naik sampai jendela ekor cukup
 * kecil untuk lolos, lalu persempit biner. Jadwal probe:
 * mulai 16, dua kali lipat tiap gagal.
 */
function hubSinceProbeBerikut(since) {
  const s = Number(since) || 0;
  return s <= 0 ? 16 : s * 2;
}

/* Titik tengah jendela penyempitan biner [gagal, lolos). */
function hubSinceSempit(gagal, lolos) {
  return Math.floor(((Number(gagal) || 0) + (Number(lolos) || 0)) / 2);
}

/* Penyempitan selesai bila jendela tinggal <= 1: since
 * lolos sekarang adalah yang terkecil yang diketahui
 * selamat — ekor yang terpulihkan sudah maksimal. */
function hubProbeSempitSelesai(gagal, lolos) {
  return (Number(lolos) || 0) - (Number(gagal) || 0) <= 1;
}

/* Ambang "dekat dasar" feed hub: sisa gulir di bawah
 * viewport <= angka ini dianggap user sedang menempel di
 * pesan terbaru. */
const HUB_SCROLL_AMBANG_PX = 120;

/*
 * Keputusan scroll feed hub SESUDAH render ulang (1.0.26,
 * amendemen bug scroll) — murni. Feed hub dirender ulang
 * tiap putaran polling ±5 detik; tanpa keputusan ini
 * tampilan selalu melompat ke pesan terbaru walau user
 * sedang scroll ke atas membaca riwayat. Hasilnya:
 * - 'bawah': ikut ke pesan terbaru + sembunyikan pil.
 * - 'tahan': pertahankan posisi scroll persis + tampilkan
 *   pil "Pesan baru ↓" (ada pesan baru selagi user di atas).
 * - 'tetap': pertahankan posisi, pil tidak berubah (tidak
 *   ada pesan baru; render ulang karena sebab lain).
 * paksaBawah (grup baru dibuka / kiriman user sendiri)
 * selalu 'bawah'. sebelum = metrik scroll SEBELUM render
 * ({scrollTop, scrollHeight, clientHeight}) atau null
 * (render pertama / grup berganti) -> 'bawah'.
 */
function hubKeputusanScroll(sebelum, adaPesanBaru, paksaBawah) {
  if (paksaBawah || !sebelum) return 'bawah';
  const sisa = sebelum.scrollHeight - sebelum.scrollTop - sebelum.clientHeight;
  if (sisa <= HUB_SCROLL_AMBANG_PX) return 'bawah';
  return adaPesanBaru ? 'tahan' : 'tetap';
}

/* Token TIDAK PERNAH ditampilkan penuh sesudah disimpan:
 * yang tampil di pengaturan hanya samaran ini (awalan pendek
 * + titik-titik + 2 huruf terakhir). */
function hubTokenTersamar(token) {
  const t = String(token || '');
  if (!t) return '';
  if (t.length <= 8) return '••••••••';
  return t.slice(0, 5) + '••••••' + t.slice(-2);
}

/*
 * ============ BERBAGI FILE (1.0.29) ============
 * Perintah pemilik: "gambar/file/dll bisa dikirim semua ke
 * grup" — Mode Hub kini mengangkut file BENERAN: aplikasi
 * mengunggah file ke hub (POST /files, token hub), hub
 * menyimpannya di Supabase Storage dan membalas tautan
 * publik; pesan hub kemudian membawa field attachment
 * {url, name, mime, size}. Batasnya 30 MB (keputusan pemilik
 * 2026-12-04) — di atas itu ditolak SEBELUM diunggah, di
 * aplikasi maupun di hub. Helper di bawah murni semua.
 */
const HUB_LAMPIRAN_MAKS = 30 * 1024 * 1024;

/* Penolakan ukuran lampiran hub — murni: di atas 30 MB
 * ditolak; tepat 30 MB masih boleh. */
function hubLampiranDitolak(size) {
  const s = Number(size);
  return !isFinite(s) || s < 0 || s > HUB_LAMPIRAN_MAKS;
}

/* Payload POST /files dari lampiran ter-stage aplikasi
 * ({name, mime, dataUrl}): data URL "data:<mime>;base64,...."
 * dipecah menjadi {name, mime, data} persis bentuk yang
 * diterima hub. null bila dataUrl bukan base64. */
function hubBerkasDariDataUrl(att) {
  if (!att || typeof att.dataUrl !== 'string') return null;
  const m = att.dataUrl.match(/^data:([^;,]*);base64,([\s\S]*)$/);
  if (!m) return null;
  return {
    name: String(att.name || 'file'),
    mime: m[1] || String(att.mime || 'application/octet-stream'),
    data: m[2]
  };
}

/* Ukuran tampil Bahasa Indonesia: "512 B", "12,0 KB",
 * "1,5 MB" — koma desimal, satu angka di belakang koma. */
function hubUkuranTampil(size) {
  const s = Number(size) || 0;
  if (s < 1024) return s + ' B';
  const kb = s / 1024;
  if (kb < 1024) return kb.toFixed(1).replace('.', ',') + ' KB';
  return (kb / 1024).toFixed(1).replace('.', ',') + ' MB';
}

/* Baris lampiran untuk teks antar-bangun/bel (1.0.29):
 * anggota menerima bel di chat relay-nya (teks saja), jadi
 * tautan file ditulis utuh di badan teks bel — dari sana ia
 * bisa membuka file-nya. '' bila tak ada lampiran/tautan. */
function hubTeksLampiran(att) {
  if (!att || !att.url) return '';
  return '\n[Lampiran: ' + String(att.name || 'file') + ' (' + hubUkuranTampil(att.size) + ') — ' + String(att.url) + ']';
}

/* Escape HTML lokal blok ini (blok helper diekstrak sendiri
 * oleh test — tidak boleh bergantung pada esc global). */
function hubEscTeks(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* Isi pesan feed hub -> HTML: teks di-escape, URL http(s)
 * polos menjadi tautan yang bisa diklik. Tanda baca
 * penutup kalimat di ujung URL tidak ikut terbungkus. */
function hubLinkify(teks) {
  const sorot = typeof sorotMentionTeks === 'function' ? sorotMentionTeks : (x) => x;
  const s = String(teks || '');
  const re = /https?:\/\/[^\s<>"']+/g;
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(s)) !== null) {
    out += sorot(hubEscTeks(s.slice(last, m.index)));
    const mentah = m[0];
    const url = mentah.replace(/[.,;:!?)\]]+$/, '');
    out += '<a href="' + hubEscTeks(url) + '" target="_blank" rel="noreferrer">' + hubEscTeks(url) + '</a>' +
      hubEscTeks(mentah.slice(url.length));
    last = m.index + mentah.length;
  }
  return out + sorot(hubEscTeks(s.slice(last)));
}

/* ---------- Lampiran dan unduhan blob (1.0.43) ----------
 * Lampiran tampil di dalam aplikasi: gambar, video, audio,
 * PDF, dan teks berpratinjau langsung. Berkas lain menjadi
 * chip dengan tombol Simpan dan Buka. Simpan lampiran data
 * URL lewat dialog sistem di proses main. Simpan tautan
 * https diunduh sebagai blob lalu diserahkan ke pengatur
 * unduhan aplikasi, jadi progresnya tampil di bilah status
 * dan pengguna tidak perlu pindah ke browser. */
const lampiranTerdaftar = new Map();
let nomorLampiran = 0;

function jenisPratinjauLampiran(mime, nama) {
  const m = String(mime || '').split(';')[0].trim().toLowerCase();
  const ekst = (String(nama || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
  if (m.indexOf('image/') === 0 || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ekst)) return 'gambar';
  if (m.indexOf('video/') === 0 || ['mp4', 'webm', 'mov'].includes(ekst)) return 'video';
  if (m.indexOf('audio/') === 0 || ['mp3', 'wav', 'ogg', 'm4a'].includes(ekst)) return 'audio';
  if (m === 'application/pdf' || ekst === 'pdf') return 'pdf';
  if (m.indexOf('text/') === 0 || m === 'application/json' ||
      ['txt', 'md', 'csv', 'json', 'log'].includes(ekst)) return 'teks';
  return 'berkas';
}

function teksDariDataUrl(dataUrl) {
  const m = /^data:[^;,]*;base64,([\s\S]*)$/.exec(String(dataUrl || ''));
  if (!m) return '';
  try {
    const biner = atob(m[1]);
    const byte = new Uint8Array(biner.length);
    for (let i = 0; i < biner.length; i++) byte[i] = biner.charCodeAt(i);
    return new TextDecoder('utf-8').decode(byte);
  } catch (err) {
    return '';
  }
}

/* Rasio pratinjau media (1.0.56): ukuran asli dari elemen
 * sumber atau berkas menentukan wadah. Poster vertikal
 * tampil tegak di tengah, gambar mendatar tampil lebar, dan
 * gambar persegi tetap persegi. Media lama tanpa metadata
 * dikoreksi dari naturalWidth atau videoWidth sesudah dimuat. */
function ukuranMediaLampiran(att) {
  const lebar = Math.max(0, Math.min(20000, Math.round(Number(att && att.lebar) || 0)));
  const tinggi = Math.max(0, Math.min(20000, Math.round(Number(att && att.tinggi) || 0)));
  return lebar && tinggi ? { lebar, tinggi } : null;
}
function pratinjauMediaHtml(att, sumber, alt, jenis) {
  const ukuran = ukuranMediaLampiran(att);
  const rasio = ukuran ? (ukuran.lebar / ukuran.tinggi).toFixed(6) : '';
  const gaya = rasio ? ' style="--rasio-media:' + rasio + '"' : '';
  const atributUkuran = ukuran
    ? ' width="' + ukuran.lebar + '" height="' + ukuran.tinggi + '"' : '';
  const isi = jenis === 'video'
    ? '<video class="msg-media" controls preload="metadata"' + atributUkuran +
      ' src="' + hubEscTeks(sumber) + '"></video>'
    : '<img class="msg-media" alt="' + hubEscTeks(alt) + '"' + atributUkuran +
      ' src="' + hubEscTeks(sumber) + '">';
  return '<div class="lampiran-media"' + gaya + '>' + isi + '</div>';
}
function betulkanRasioMedia(el) {
  if (!el || !el.classList || !el.classList.contains('msg-media')) return;
  const lebar = Number(el.naturalWidth || el.videoWidth || 0);
  const tinggi = Number(el.naturalHeight || el.videoHeight || 0);
  if (!lebar || !tinggi || !el.parentElement) return;
  el.parentElement.style.setProperty('--rasio-media', String(lebar / tinggi));
  el.setAttribute('width', String(lebar));
  el.setAttribute('height', String(tinggi));
}
if (typeof document !== 'undefined') {
  document.addEventListener('load', (e) => betulkanRasioMedia(e.target), true);
  document.addEventListener('loadedmetadata', (e) => betulkanRasioMedia(e.target), true);
}

function lampiranHtml(att) {
  if (att && att.perluDrive) {
    const poster = att.poster
      ? pratinjauMediaHtml(att, att.poster, 'Poster ' + (att.name || 'video'), 'gambar')
      : '';
    const namaPerlu = att.name || (apakahVideo(att) ? 'video' : 'dokumen');
    const ukuranPerlu = att.size ? ' (' + hubUkuranTampil(att.size) + ')' : '';
    const cuplikanPerlu = att.cuplikan
      ? '<pre class="msg-media-teks">' + hubEscTeks(att.cuplikan) + '</pre>' : '';
    return '<div class="lampiran-kotak lampiran-drive">' + poster + cuplikanPerlu +
      '<span class="hub-file-chip">' + ikonJenisLampiran(att) + ' ' +
      hubEscTeks(labelJenisLampiran(att) + ': ' + namaPerlu + ukuranPerlu) + '</span>' +
      '<span>Berkas ini ada di ruang akun agent. Tautkan Google Drive di Pengaturan supaya berkas hasil kerja agent tersimpan sebagai tautan Drive di chat ini.</span>' +
      '<span><button type="button" class="lampiran-tombol" data-buka-pengaturan-drive>Buka Pengaturan Google Drive</button> ' +
      '<button type="button" class="lampiran-tombol" data-buka-ruang-akun>Buka ruang akun</button></span></div>';
  }
  if (!att || (!att.dataUrl && !att.url)) return '';
  const sumber = att.dataUrl || att.url;
  const nama = att.name || 'lampiran';
  const jenis = jenisPratinjauLampiran(att.mime, nama);
  const id = 'lampiran-' + (++nomorLampiran);
  lampiranTerdaftar.set(id, att);
  let pratinjau = '';
  if (jenis === 'gambar') {
    pratinjau = pratinjauMediaHtml(att, sumber, nama, 'gambar');
  } else if (jenis === 'video' && att.sumber === 'drive') {
    pratinjau = att.poster
      ? pratinjauMediaHtml(att, att.poster, 'Poster ' + nama, 'gambar')
      : '';
  } else if (jenis === 'video') {
    pratinjau = pratinjauMediaHtml(att, sumber, nama, 'video');
  } else if (jenis === 'audio') {
    pratinjau = '<audio class="msg-media-audio" controls preload="metadata" src="' + hubEscTeks(sumber) + '"></audio>';
  } else if (jenis === 'pdf') {
    pratinjau = '<iframe class="msg-media-pdf" title="' + hubEscTeks(nama) + '" src="' + hubEscTeks(sumber) + '"></iframe>';
  } else if (jenis === 'teks' && (att.dataUrl || att.cuplikan || att.isiTeks)) {
    const isi = att.cuplikan || att.isiTeks || teksDariDataUrl(att.dataUrl);
    if (isi) {
      pratinjau = '<pre class="msg-media-teks">' +
        hubEscTeks(isi.length > 4000 ? isi.slice(0, 4000) + '\n…' : isi) + '</pre>';
    }
  }
  const ukuran = att.size ? ' (' + hubUkuranTampil(att.size) + ')' : '';
  const labelSumber = att.sumber === 'drive' ? 'Google Drive · ' : '';
  const tombolSalin = att.url
    ? '<button type="button" class="lampiran-tombol" data-lampiran-aksi="salin" data-lampiran-id="' + id + '">Salin tautan</button>' : '';
  return '<div class="lampiran-kotak">' + pratinjau +
    '<div class="lampiran-baris"><span class="hub-file-chip">' + ikonJenisLampiran(att) + ' ' +
    hubEscTeks(labelSumber + labelJenisLampiran(att) + ': ' + nama + ukuran) + '</span>' +
    '<button type="button" class="lampiran-tombol" data-lampiran-aksi="simpan" data-lampiran-id="' + id + '">Simpan</button>' +
    '<button type="button" class="lampiran-tombol" data-lampiran-aksi="buka" data-lampiran-id="' + id + '">Buka</button>' +
    tombolSalin +
    '</div></div>';
}

/* Pratinjau lampiran di feed hub memakai komponen yang sama
 * dengan feed relay. */
function hubLampiranHtml(att) {
  return lampiranHtml(att);
}
function lampiranSemuaHtml(msg) {
  if (!msg) return '';
  return lampiranHtml(msg.attachment) +
    (Array.isArray(msg.attachments) ? msg.attachments.map(lampiranHtml).join('') : '');
}
function apakahVideo(att) {
  return !!(att && (att.jenis === 'video' || String(att.mime || '').indexOf('video/') === 0));
}
function unggahDriveBerkas(att, namaAgent) {
  const unggah = window.api && (window.api.driveUnggahBerkas || window.api.driveUnggahVideo);
  if (!unggah) {
    throw new Error('Berkas besar butuh Google Drive. Tautkan akun Google di Pengaturan bagian Google Drive dulu.');
  }
  return unggah({
    name: att.name, mime: att.mime, dataUrl: att.dataUrl,
    jenis: att.jenis || (apakahVideo(att) ? 'video' : apakahDokumen(att) ? 'dokumen' : ''),
    folderAgent: namaAgent || ''
  });
}
function gabungHasilDrive(att, terunggah) {
  return Object.assign({}, terunggah, {
    jenis: att.jenis || terunggah.jenis || '',
    poster: att.poster || '', lebar: att.lebar || 0, tinggi: att.tinggi || 0,
    cuplikan: att.cuplikan || '', isiTeks: att.isiTeks || '',
    dataUrlKirim: att.dataUrl && (att.size || 0) <= DOKUMEN_LANGSUNG_MAKS
      ? att.dataUrl : ''
  });
}
/* Lampiran kiriman Bos. Video selalu naik ke Drive.
 * Dokumen di atas batas lokal sekitar 6 MB naik ke Drive.
 * Dokumen sampai 25 MB tetap dicoba langsung ke composer
 * akun Muse lewat dataUrlKirim sementara, riwayat chat
 * menyimpan tautan Drive-nya. Di atas 25 MB agent menerima
 * tautan Drive di teks pesan. */
async function siapkanLampiranKirim(att, namaAgent) {
  if (!att) return null;
  if (apakahVideo(att)) {
    const terunggah = await unggahDriveBerkas(att, namaAgent || 'Bos');
    return gabungHasilDrive(att, terunggah);
  }
  if (apakahDokumen(att) && att.dataUrl && (att.size || 0) > LAMPIRAN_LOKAL_MAKS) {
    const terunggah = await unggahDriveBerkas(att, namaAgent || 'Bos');
    return gabungHasilDrive(att, terunggah);
  }
  return att;
}
/* Lampiran balasan agent. Gambar dan dokumen kecil lokal.
 * Video dan dokumen di atas batas lokal naik ke Drive
 * subfolder agent. Akun belum tertaut: kartu ajakan,
 * berkas tetap bisa dibuka di ruang akun. */
async function olahLampiranBalasan(att, anggota) {
  if (!att) return null;
  const namaAgent = anggota && anggota.name ? anggota.name : '';
  const perluDrive = apakahVideo(att) ||
    (apakahDokumen(att) && (att.size || 0) > LAMPIRAN_LOKAL_MAKS);
  if (!perluDrive) return att;
  const kartuPerluDrive = () => ({
    name: att.name, mime: att.mime || (apakahVideo(att) ? 'video/mp4' : 'application/octet-stream'),
    size: att.size || 0,
    jenis: att.jenis || (apakahVideo(att) ? 'video' : 'dokumen'),
    perluDrive: true, poster: att.poster || '',
    lebar: att.lebar || 0, tinggi: att.tinggi || 0,
    cuplikan: att.cuplikan || '', isiTeks: att.isiTeks || ''
  });
  if (att.sumber === 'drive' && att.url) return att;
  if (att.dataUrl && window.api && (window.api.driveUnggahBerkas || window.api.driveUnggahVideo)) {
    try {
      const terunggah = await unggahDriveBerkas(att, namaAgent);
      const hasil = gabungHasilDrive(att, terunggah);
      delete hasil.dataUrlKirim;
      return hasil;
    } catch (err) {
      return kartuPerluDrive();
    }
  }
  if (att.url && !att.perluDrive) return att;
  return kartuPerluDrive();
}
function lampiranUntukRelay(att) {
  if (!att || apakahVideo(att)) return null;
  const dataUrl = att.dataUrl || att.dataUrlKirim || '';
  if (!dataUrl) return null;
  return Object.assign({}, att, { dataUrl });
}
function teksLampiranRelay(text, att) {
  let hasil = text || (att && apakahVideo(att) ? 'Lihat video ini.'
    : att && apakahDokumen(att) ? 'Lihat dokumen terlampir ini.' : 'Lihat gambar ini.');
  if (att && att.url && att.sumber === 'drive') {
    hasil += '\n\n' + labelJenisLampiran(att) + ' terlampir di Google Drive: ' + att.url;
  } else if (att) {
    hasil += '\n\n[' + labelJenisLampiran(att) + ' terlampir: "' + att.name + '"]';
  }
  return hasil;
}
async function olahHasilBalasan(hasil, anggota) {
  if (!hasil) return null;
  const daftar = [];
  const utama = await olahLampiranBalasan(hasil.attachment, anggota);
  if (utama) daftar.push(utama);
  for (const att of hasil.attachments || []) {
    const olahan = await olahLampiranBalasan(att, anggota);
    if (olahan) daftar.push(olahan);
  }
  return { text: hasil.text || hasil.balasan || '', attachment: daftar[0] || null, attachments: daftar.slice(1), kunciHalaman: hasil.key || hasil.nodeKey || '', waktuHalaman: hasil.waktuHalaman || '' };
}

async function simpanLampiran(att) {
  if (!att) return null;
  if (att.dataUrl && window.api && window.api.simpanBerkasData) {
    return window.api.simpanBerkasData({
      nama: att.name || 'lampiran', mime: att.mime || '', dataUrl: att.dataUrl
    });
  }
  if (att.url) {
    // Unduh sebagai blob di renderer, lalu klik unduhan blob
    // supaya pengatur unduhan aplikasi membuka dialog Simpan
    // dan melaporkan progresnya di bilah status.
    const resp = await fetch(att.url);
    if (!resp.ok) throw new Error('Unduhan gagal, server menjawab ' + resp.status + '.');
    const blob = await resp.blob();
    const alamatBlob = URL.createObjectURL(blob);
    const tautan = document.createElement('a');
    tautan.href = alamatBlob;
    tautan.download = att.name || 'lampiran';
    document.body.appendChild(tautan);
    tautan.click();
    tautan.remove();
    setTimeout(() => URL.revokeObjectURL(alamatBlob), 60000);
    return { ok: true, blob: true };
  }
  return null;
}

if (typeof document !== 'undefined') document.addEventListener('click', async (e) => {
  const tombolDrive = e.target.closest ? e.target.closest('[data-buka-pengaturan-drive]') : null;
  if (tombolDrive) { showView('pengaturan'); return; }
  const tombolRuang = e.target.closest ? e.target.closest('[data-buka-ruang-akun]') : null;
  if (tombolRuang) {
    const idRuang = Number(tombolRuang.dataset.bukaRuangAkun) || currentPrivateId || currentMemberId;
    if (idRuang != null && memberById(idRuang)) bukaPanelAkun(idRuang);
    else showView('beranda');
    return;
  }
  const tombol = e.target.closest ? e.target.closest('[data-lampiran-aksi]') : null;
  if (!tombol) return;
  const att = lampiranTerdaftar.get(tombol.dataset.lampiranId);
  if (!att) return;
  try {
    if (tombol.dataset.lampiranAksi === 'salin' && att.url) {
      await navigator.clipboard.writeText(att.url);
      tampilStatusUnduhan({ nama: att.name || 'tautan', keadaan: 'selesai', pesan: 'Tautan tersalin.' });
    } else if (tombol.dataset.lampiranAksi === 'simpan') {
      await simpanLampiran(att);
    } else if (att.url && window.api && window.api.bukaBerkas) {
      await window.api.bukaBerkas(att.url);
    } else {
      const hasil = await simpanLampiran(att);
      if (hasil && hasil.ok && hasil.jalur && window.api && window.api.bukaBerkas) {
        await window.api.bukaBerkas(hasil.jalur);
      }
    }
  } catch (err) {
    tampilStatusUnduhan({ nama: att.name || 'lampiran', keadaan: 'gagal', pesan: err.message });
  }
});

/* Bilah status unduhan di bawah aplikasi: progres blob dari
 * webview akun dan lampiran tampil di sini, selesai memberi
 * tombol Buka berkas dan Tampilkan di folder. */
function tampilStatusUnduhan(isi) {
  let bilah = document.getElementById('unduhan-status');
  if (!bilah) {
    bilah = document.createElement('div');
    bilah.id = 'unduhan-status';
    document.body.appendChild(bilah);
  }
  const nama = isi.nama || 'unduhan';
  if (isi.keadaan === 'batal') {
    bilah.remove();
    return;
  }
  let teksStatus = '';
  if (isi.keadaan === 'menunggu') teksStatus = 'Menunggu lokasi simpan untuk ' + nama + '.';
  else if (isi.keadaan === 'mengunduh') {
    teksStatus = 'Mengunduh ' + nama +
      (isi.persen != null ? ' · ' + isi.persen + '%' : ' · ' + hubUkuranTampil(isi.diterima || 0));
  } else if (isi.keadaan === 'selesai') teksStatus = 'Unduhan selesai: ' + nama;
  else if (isi.keadaan === 'gagal') teksStatus = 'Unduhan gagal: ' + nama + (isi.pesan ? '. ' + isi.pesan : '.');
  bilah.innerHTML = '<span class="unduhan-status-teks">' + hubEscTeks(teksStatus) + '</span>' +
    (isi.keadaan === 'mengunduh' && isi.persen != null
      ? '<span class="unduhan-status-jalur"><span class="unduhan-status-isi" style="width:' + isi.persen + '%"></span></span>'
      : '') +
    (isi.keadaan === 'selesai' && isi.jalur
      ? '<button type="button" class="lampiran-tombol" id="unduhan-buka">Buka berkas</button>' +
        '<button type="button" class="lampiran-tombol" id="unduhan-folder">Tampilkan di folder</button>'
      : '') +
    '<button type="button" class="lampiran-tombol" id="unduhan-tutup">Tutup</button>';
  const tutup = document.getElementById('unduhan-tutup');
  if (tutup) tutup.addEventListener('click', () => bilah.remove());
  const buka = document.getElementById('unduhan-buka');
  if (buka) buka.addEventListener('click', () => window.api && window.api.bukaBerkas(isi.jalur));
  const folder = document.getElementById('unduhan-folder');
  if (folder) folder.addEventListener('click', () => window.api && window.api.tampilBerkasDiFolder(isi.jalur));
}

if (typeof window !== 'undefined' && window.api && window.api.onUnduhanStatus) {
  window.api.onUnduhanStatus(tampilStatusUnduhan);
}

/*
 * ============ REAKSI + BALAS-KUTIP (1.0.30) ============
 * Perintah pemilik (2026-12-04 21:54): "di grup bisa ada
 * kek gini gak?" (menu reaksi Balas/Salin/Bagikan ala
 * WhatsApp) + "jadi enak bales nya gak perlu pake @ dan
 * agent tau" — membalas pesan tertentu harus mengebel
 * penulis aslinya TANPA mention. Helper di bawah murni
 * semua; mesinnya menunggangi jalur yang sudah ada (POST
 * /messages reply_to hub, bel hubDeteksiBel, antar-bangun
 * hubSasaranBangun).
 */

/* Deretan emoji reaksi cepat di menu pesan. Tombol "+"
 * di menu membuka isian emoji bebas (maks 16 karakter,
 * sama dengan batas hub). */
const HUB_EMOJI_REAKSI = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

/* Potongan teks satu baris untuk kutipan/daftar: spasi
 * dirapikan, dipotong ke maks + elipsis. Murni. */
function hubPotongTeks(teks, maks) {
  const s = String(teks || '').replace(/\s+/g, ' ').trim();
  const m = Number(maks) || 90;
  return s.length > m ? s.slice(0, m - 1) + '…' : s;
}

/* Cari pesan per id numerik di daftar feed. Murni. */
function hubCariPesan(daftar, id) {
  const target = Number(id);
  if (!isFinite(target)) return null;
  return (daftar || []).find((m) => m && Number(m.id) === target) || null;
}

/* Strip kutipan di atas balon balasan — murni: nama penulis
 * pesan asal + potongan isinya; klik strip melompat ke
 * pesan asal (data-lompat; pengikatnya di render). Pesan
 * asal tidak ada di feed (riwayat terpotong) -> strip
 * jujur "pesan asal tidak tampil di feed ini". '' bila
 * pesan bukan balasan. */
function hubStripKutipanHtml(msg, pesanAsal, members, ownerName) {
  if (!msg || !msg.replyTo) return '';
  const nama = pesanAsal ? hubNamaTampil(pesanAsal, members, ownerName) : 'Pesan';
  const isi = pesanAsal
    ? hubPotongTeks(pesanAsal.body || (pesanAsal.attachment ? '[Lampiran: ' + (pesanAsal.attachment.name || 'file') + ']' : ''), 90)
    : 'pesan asal tidak tampil di feed ini';
  return '<div class="msg-quote" data-lompat="' + Number(msg.replyTo) + '" title="Klik untuk melompat ke pesan asal">' +
    '<span class="msg-quote-nama">' + hubEscTeks(nama) + '</span> ' + hubEscTeks(isi) + '</div>';
}

/* Chip reaksi di bawah balon — murni: satu chip per emoji
 * (emoji + jumlah pemberi); judul chip = nama para pemberi;
 * chip yang memuat reaksi SAYA berclass 'saya'. Klik chip
 * men-toggle reaksi itu (pengikatnya di render).
 * reaksiPesan = [{emoji, members:[slug]}]. */
function hubReaksiHtml(reaksiPesan, members, ownerName, slugSaya) {
  const chips = (reaksiPesan || []).filter((r) => r && r.emoji && (r.members || []).length);
  if (!chips.length) return '';
  const namaSlug = (slug) => slug === 'bos'
    ? (ownerName || 'Bos')
    : ((hubCariAnggota(slug, members) || {}).name || slug);
  return '<div class="hub-reaksi">' + chips.map((r) =>
    '<button type="button" class="hub-reaksi-chip' + (r.members.indexOf(slugSaya) >= 0 ? ' saya' : '') +
    '" data-reaksi="' + hubEscTeks(r.emoji) + '" title="' + hubEscTeks(r.members.map(namaSlug).join(', ')) + '">' +
    hubEscTeks(r.emoji) + ' ' + r.members.length + '</button>'
  ).join('') + '</div>';
}

/* Toggle reaksi SAYA secara lokal (optimistis) — murni:
 * slug saya belum ada di emoji itu -> ditambah; sudah ada
 * -> dilepas; entri yang kosong hilang. Daftar lain tidak
 * berubah. Mengembalikan daftar BARU. */
function hubToggleReaksiLokal(reaksiPesan, emoji, slugSaya) {
  const slug = String(slugSaya || '');
  const hasil = [];
  let ketemu = false;
  (reaksiPesan || []).forEach((r) => {
    if (!r || !r.emoji) return;
    if (r.emoji !== emoji) { hasil.push({ emoji: r.emoji, members: (r.members || []).slice() }); return; }
    ketemu = true;
    const sebelum = r.members || [];
    const members = sebelum.indexOf(slug) >= 0
      ? sebelum.filter((s) => s !== slug)
      : sebelum.concat([slug]);
    if (members.length) hasil.push({ emoji: r.emoji, members });
  });
  if (!ketemu && slug) hasil.push({ emoji: String(emoji), members: [slug] });
  return hasil;
}

/* Balasan GET /reactions hub ([{messageId, emoji, members}])
 * -> peta {idPesan: [{emoji, members}]} untuk feed. Murni. */
function hubGabungReaksi(daftar) {
  const peta = {};
  (daftar || []).forEach((r) => {
    if (!r || typeof r.messageId !== 'number' || !r.emoji) return;
    if (!peta[r.messageId]) peta[r.messageId] = [];
    peta[r.messageId].push({
      emoji: String(r.emoji),
      members: Array.isArray(r.members) ? r.members.map(String) : []
    });
  });
  return peta;
}

/*
 * Sasaran bel DARI BALASAN (1.0.30) — murni: pesan yang
 * membalas (replyTo) pesan anggota X mengebel X, seolah X
 * di-mention — "agent tau" tanpa perlu @. Syarat kerasnya:
 * - pesanAsal harus pesan yang dirujuk persis (id cocok);
 * - penulis asal adalah anggota (bukan 'bos' — pemilik
 *   tidak punya bel; bukan pengirim sendiri; bukan
 *   mate — akun pemilik di aplikasi ini, tidak pernah
 *   dibel, persis aturan mention);
 * - penulis asal harus terpetakan ke anggota aplikasi.
 * Di luar itu -> [] (balasan ke pesan Bos, ke pesan
 * sendiri, atau asal tak dikenal tidak membel siapa pun).
 */
function hubTargetBelBalasan(msg, pesanAsal, members) {
  if (!msg || !msg.replyTo || !pesanAsal) return [];
  if (Number(pesanAsal.id) !== Number(msg.replyTo)) return [];
  const penulis = String(pesanAsal.sender || '').toLowerCase();
  const pengirim = String(msg.sender || '').toLowerCase();
  if (!penulis || penulis === 'bos' || penulis === 'mate' || penulis === pengirim) return [];
  const m = hubCariAnggota(penulis, members);
  return m ? [m] : [];
}
/*mp-hub-helpers-end*/

/*
 * ================= SLOT AKUN 6–10 (1.0.31) — helper murni =================
 * Perintah pemilik (2026-12-05 23:43): "Coba di mac tambah
 * biar bisa 10 akun" — pola yang sama dengan slot 6–10
 * Android 1.3.0, dipindah ke Mac. Lima akun lama TIDAK berubah
 * sama sekali: partisi webview, data login, kalibrasi, relay,
 * bel, dan titik status mereka persis seperti 1.0.30. Yang
 * baru murni ADITIF: lima SLOT tambahan (nomor 6–10) yang
 * diikat ke anggota hub lewat POST /members.
 *
 * Model ikatannya: akun slot adalah anggota biasa di
 * state.members yang membawa dua bidang tambahan —
 * `slot` (nomor 6–10) dan `hubSlug` (slug RESMI terbitan
 * server; server yang membuat slug dari nama + sufiks
 * -2/-3 bila bentrok, jadi slug tidak pernah ditebak dari
 * nama). Ikatan slug<->slot hidup di objek anggota itu dan
 * tersimpan lewat save() yang sama seperti data lain —
 * store.js tidak berubah. Webview akun slot memakai partisi
 * persist:mp-akun-<id> yang sama seperti anggota lain, jadi
 * login/kalibrasi/bel/titik statusnya otomatis identik.
 *
 * Blok berpenanda ini MURNI (tanpa DOM/state/jaringan)
 * supaya bisa diuji headless (test/slot.test.js mengekstrak
 * blok ini persis seperti blok helper lain); mesinnya
 * (fetch, modal, render) hidup di bagian SLOT di bawah.
 */
/*mp-slot-helpers-start*/
const SLOT_TOTAL_MAKS = 10;
const SLOT_NOMOR = [6, 7, 8, 9, 10];
const SLOT_NAMA_MAKS = 40;
const SLOT_PERAN_MAKS = 60;
const SLOT_PERAN_BAWAAN = 'Anggota';

/* Validasi nama buat POST /members — kontrak server persis:
 * wajib, 1–40 karakter sesudah trim. */
function slotValidasiNama(nama) {
  const n = String(nama == null ? '' : nama).trim();
  if (!n) return { ok: false, nama: '', galat: 'Nama wajib diisi (1–' + SLOT_NAMA_MAKS + ' karakter).' };
  if (n.length > SLOT_NAMA_MAKS) return { ok: false, nama: n, galat: 'Nama kepanjangan: ' + n.length + ' karakter (maks ' + SLOT_NAMA_MAKS + ').' };
  return { ok: true, nama: n, galat: '' };
}

/* Validasi peran — opsional; kosong = bawaan server
 * ("Anggota"); terisi = maks 60 karakter sesudah trim. */
function slotValidasiPeran(peran) {
  const p = String(peran == null ? '' : peran).trim();
  if (!p) return { ok: true, peran: '', galat: '' };
  if (p.length > SLOT_PERAN_MAKS) return { ok: false, peran: p, galat: 'Peran kepanjangan: ' + p.length + ' karakter (maks ' + SLOT_PERAN_MAKS + ').' };
  return { ok: true, peran: p, galat: '' };
}

/* Nomor slot (6–10) yang sudah terikat ke akun lokal. */
function slotNomorTerpakai(members) {
  const pakai = new Set();
  (members || []).forEach((m) => {
    if (m && SLOT_NOMOR.indexOf(m.slot) >= 0) pakai.add(m.slot);
  });
  return SLOT_NOMOR.filter((n) => pakai.has(n));
}

/* Slot kosong terkecil untuk akun berikutnya, atau null
 * bila TIDAK bisa tambah: total akun sudah 10, atau kelima
 * nomor slot sudah terikat. Inilah keputusan "penuh" yang
 * dipakai alur tambah SEBELUM hub dipanggil — penuh berarti
 * berhenti di aplikasi, tidak ada anggota yatim di server. */
function slotKosongBerikutnya(members) {
  const daftar = members || [];
  if (daftar.length >= SLOT_TOTAL_MAKS) return null;
  const pakai = new Set(slotNomorTerpakai(daftar));
  for (const n of SLOT_NOMOR) { if (!pakai.has(n)) return n; }
  return null;
}

function slotPenuh(members) {
  return slotKosongBerikutnya(members) === null;
}

/* Badan POST /members: { name } selalu; { role } hanya bila
 * pemilik mengisi peran (kosong = bawaan server berlaku). */
function slotPayloadAnggota(nama, peran) {
  const body = { name: String(nama == null ? '' : nama).trim() };
  const p = String(peran == null ? '' : peran).trim();
  if (p) body.role = p;
  return body;
}

/* Baca respons POST /members (201): { member: {slug, name,
 * role}, token }. Token polos hanya muncul di respons ini,
 * sekali — helper ini mengekstraknya untuk ditampilkan
 * sekali oleh pemanggil; token TIDAK pernah disimpan.
 * Respons cacat (slug/token hilang) -> null. */
function slotHasilBuat(data) {
  if (!data || !data.member) return null;
  const slug = typeof data.member.slug === 'string' ? data.member.slug : '';
  const token = typeof data.token === 'string' ? data.token : '';
  if (!slug || !token) return null;
  return {
    slug,
    name: typeof data.member.name === 'string' && data.member.name ? data.member.name : slug,
    role: typeof data.member.role === 'string' && data.member.role ? data.member.role : SLOT_PERAN_BAWAAN,
    token
  };
}

/* Slug lokal dari nama anggota aplikasi (aturan yang sama
 * dengan hubCariAnggota: nama depan, atau nama lengkap
 * terslug) — dipakai menilai apakah anggota hub sudah punya
 * jendela lokal walau tanpa bidang hubSlug (lima akun lama). */
function slotSlugNama(name, lengkap) {
  if (typeof name !== 'string') return '';
  const kecil = name.toLowerCase();
  if (lengkap) return kecil.replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
  return kecil.split(/\s+/)[0].replace(/[^a-z0-9-]/g, '');
}

/* Apakah anggota hub ini sudah terikat ke akun lokal?
 * Terikat bila ada akun lokal yang hubSlug-nya persis slug
 * ini, atau slug namanya (depan/lengkap) cocok — lima akun
 * lama terikat lewat nama, akun slot lewat hubSlug. */
function slotSudahTerikat(hubMember, members) {
  const slug = String((hubMember && hubMember.slug) || '').toLowerCase();
  if (!slug) return false;
  return (members || []).some((m) => {
    if (!m) return false;
    // Akun ber-hubSlug identitasnya terpaku (lihat
    // hubCariAnggota): hanya slug persisnya yang mengikat;
    // nama tidak dipakai menilai akun ini.
    if (typeof m.hubSlug === 'string' && m.hubSlug) return m.hubSlug.toLowerCase() === slug;
    return slotSlugNama(m.name, false) === slug || slotSlugNama(m.name, true) === slug;
  });
}

/* Anggota hub yang BELUM ada jendelanya di Mac ini — buat
 * daftar jujur di UI. Pemilik sendiri ('bos') dilewati:
 * ia bukan akun yang dibuka jendelanya. */
function slotAnggotaTanpaJendela(hubMembers, members) {
  return (hubMembers || []).filter((h) => {
    if (!h || typeof h.slug !== 'string' || !h.slug) return false;
    if (h.slug.toLowerCase() === 'bos') return false;
    return !slotSudahTerikat(h, members);
  }).map((h) => ({ slug: h.slug, name: h.name || h.slug, role: h.role || SLOT_PERAN_BAWAAN }));
}

/* Bentuk objek anggota lokal untuk akun slot baru. Bidang
 * persona/foto diisi pemanggil (persona dari buatPersona
 * aplikasi, foto mulai null) — helper ini hanya memaku
 * bidang ikatan + tampilannya. */
function slotBentukMemberLokal(idBaru, nomorSlot, hasil, warna) {
  return {
    id: idBaru,
    name: hasil.name,
    role: hasil.role,
    color: warna,
    hubSlug: hasil.slug,
    slot: nomorSlot,
    personaSent: false,
    photo: null,
    avatar: typeof AvatarRobot !== 'undefined' ? AvatarRobot.bawaanUntuk({ id: idBaru, name: hasil.name, color: warna }) : null
  };
}
/*mp-slot-helpers-end*/

let mentionState = null; // { start, items: [member...], active: index } | null

function mentionGroupMembers() {
  const g = groupById(currentGroupId);
  if (!g) return [];
  return g.memberIds.map(memberById).filter(Boolean);
}

function closeMentionPopup() {
  mentionState = null;
  const p = $('#mention-popup');
  if (p) {
    p.classList.add('hidden');
    p.innerHTML = '';
  }
}

function renderMentionPopup() {
  const p = $('#mention-popup');
  if (!p) return;
  if (!mentionState || !mentionState.items.length) {
    p.classList.add('hidden');
    p.innerHTML = '';
    return;
  }
  p.innerHTML = '';
  mentionState.items.forEach((m, i) => {
    const item = document.createElement('div');
    item.className = 'mention-item' + (i === mentionState.active ? ' active' : '');
    item.innerHTML =
      '<span class="avatar" style="' + avatarStyle(m) + '">' + avatarInner(m) + '</span>' +
      '<span class="mention-who"><span class="mention-name">' + esc(m.name) + '</span>' +
      '<span class="mention-role">' + esc(m.role || '') + '</span></span>';
    // mousedown (bukan click): pilihan terjadi sebelum textarea blur.
    item.addEventListener('mousedown', (e) => {
      e.preventDefault();
      pilihMention(m);
    });
    p.appendChild(item);
  });
  p.classList.remove('hidden');
}

function updateMentionPopup() {
  const input = $('#composer-input');
  if (!input || currentView !== 'grup') { closeMentionPopup(); return; }
  const found = mentionQueryAt(input.value, input.selectionStart);
  if (!found) { closeMentionPopup(); return; }
  const items = filterMentionMembers(mentionGroupMembers(), found.query);
  // Entri @all (1.0.27): mention semu "all — semua anggota"
  // selalu di baris pertama selama query-nya awalan 'all'
  // atau 'semua'; memilihnya menyisipkan "@all " persis
  // seperti mention anggota biasa (pilihMention generik).
  const qAll = found.query.toLowerCase();
  if ('all'.startsWith(qAll) || 'semua'.startsWith(qAll)) {
    items.unshift({ id: '__all__', name: 'all', role: 'semua anggota', color: '#555' });
  }
  if (!items.length) { closeMentionPopup(); return; }
  const active = (mentionState && mentionState.start === found.start)
    ? Math.min(mentionState.active, items.length - 1)
    : 0;
  mentionState = { start: found.start, items, active };
  renderMentionPopup();
}

function pilihMention(member) {
  const input = $('#composer-input');
  if (!input || !member) return;
  const start = mentionState ? mentionState.start : input.selectionStart;
  const caret = input.selectionStart;
  const sisip = '@' + member.name + ' ';
  input.value = input.value.slice(0, start) + sisip + input.value.slice(caret);
  const pos = start + sisip.length;
  input.focus();
  try { input.setSelectionRange(pos, pos); } catch (e) { /* abaikan */ }
  closeMentionPopup();
}

/*
 * KAMERA DIAGNOSTIK PANEN (1.0.8; info kolektor 1.0.9; anti-senyap
 * 1.0.10): setiap timeout panen menulis berkas
 * panen-gagal-<anggota>-<timestamp>.txt ke folder data aplikasi
 * (lewat window.api.writeDiag -> Store.writeDiag), berisi struktur
 * halaman yang benar-benar dilihat pemanen: teks terkirim,
 * ringkasan penemuan global kolektor (sebelum kirim + polling
 * terakhir: jumlah elemen cocok tanda tangan di seluruh dokumen vs
 * baris terkumpul + deskripsi wadah terpilih), rantai kolektor
 * 1.0.10 (kolektor aktif + jumlah baris tiap kolektor), status
 * watchdog keras, beforeSet (maks 40 baris), baris polling
 * terakhir beserta status penilaiannya per baris (maks 40), status
 * pengamat hidup, dan hasil pembaca cadangan (jangkar). Kegagalan
 * panen berikutnya bisa dibedah dari berkasnya, bukan dari tebakan.
 * DUMP STRUKTUR DOM (1.0.16): tiap berkas kini juga memuat dump
 * struktur DOM snapshot sebelum kirim + polling terakhir — wadah
 * kandidat yang dipertimbangkan kolektor daftar (tag/kelas/jumlah
 * anak, bisa-scroll, memuat node balasan kalibrasi, tingkat dari
 * kolom ketik, mana yang terpilih), baris yang benar-benar
 * diekstrak kolektor (maks 15 baris, 200 karakter pertama), baris
 * yang dibuang kolektor + alasannya, dan URL/judul webview saat
 * itu. Tujuannya: kegagalan berikutnya bisa didiagnosis dari
 * berkasnya sendiri, tanpa pemilik membawa berkas apa pun.
 * ANTI-SENYAP (1.0.10): fungsi ini dipanggil dari jalur finally
 * pemanggil dan TIDAK PERNAH melempar; hasilnya objek
 * { nama, sebab } — nama berkas bila tertulis, atau sebab
 * kegagalannya bila tidak, supaya catatan feed menyebut kegagalan
 * tulis itu secara eksplisit. Nol kegagalan senyap: ronde
 * "@Mate HEI" 22:07 di 1.0.9 berakhir tanpa berkas dan tanpa
 * penjelasan apa pun.
 */
function slugNama(name) {
  return String(name || 'anggota').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'anggota';
}

async function tulisDiagPanen(m, info) {
  try {
    if (!window.api || typeof window.api.writeDiag !== 'function') {
      return { nama: null, sebab: 'jembatan penulisan diagnostik (window.api.writeDiag) tidak tersedia di renderer' };
    }
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const nama = 'panen-gagal-' + slugNama(m.name) + '-' + ts + '.txt';
    const diag = info.diag || {};
    const potong = (t) => String(t == null ? '' : t).replace(/\s+/g, ' ').slice(0, 120);
    const potongP = (t) => String(t == null ? '' : t).replace(/\s+/g, ' ').slice(0, 400);
    // Penulis dump struktur DOM (1.0.16) — satu bentuk untuk dump
    // snapshot sebelum kirim (info.beforeMeta.domDump) dan dump
    // polling terakhir (diag.domDump).
    const tulisDump = (judulBagian, dump) => {
      lines.push('');
      lines.push(judulBagian + ':');
      if (!dump || typeof dump !== 'object') { lines.push('(tidak tercatat)'); return; }
      lines.push('URL webview: ' + (dump.url || '(tidak tercatat)'));
      lines.push('Judul webview: ' + (dump.title || '(tidak tercatat)'));
      const cands = Array.isArray(dump.candidates) ? dump.candidates : [];
      lines.push('Wadah kandidat daftar pesan (' + cands.length + ' dipertimbangkan):');
      if (!cands.length) lines.push('(tidak ada kandidat tercatat)');
      cands.forEach((c, i) => {
        lines.push((i + 1) + '. ' + (c.desc || '-') + ' — bisa-scroll: ' + (c.bisaScroll ? 'ya' : 'tidak') + ', memuat node balasan kalibrasi: ' + (c.adaBalasan ? 'ya' : 'tidak') + ', simpul berteks: ' + (c.teks == null ? '-' : c.teks) + ', tingkat dari kolom ketik: ' + (c.level == null ? '-' : c.level) + (c.terpilih ? ' — TERPILIH' : ''));
      });
      const sample = Array.isArray(dump.rowsSample) ? dump.rowsSample : [];
      lines.push('Baris yang diekstrak kolektor (' + sample.length + ' ditampilkan, maks 15, 200 karakter pertama):');
      if (!sample.length) lines.push('(tidak ada baris)');
      sample.forEach((t, i) => lines.push((i + 1) + '. ' + String(t).replace(/\s+/g, ' ').slice(0, 200)));
      const dibuang = Array.isArray(dump.dropped) ? dump.dropped : [];
      lines.push('Baris yang dibuang kolektor (' + dibuang.length + '):');
      if (!dibuang.length) lines.push('(tidak ada)');
      dibuang.forEach((d, i) => lines.push((i + 1) + '. "' + potong(d.teks) + '" — ' + (d.alasan || '')));
    };
    const lines = [];
    lines.push('DIAGNOSTIK PANEN GAGAL: KumpulMuse v1.0.86');
    lines.push('Anggota: ' + m.name);
    lines.push('Grup: ' + (info.grup || '-'));
    lines.push('Waktu: ' + new Date().toLocaleString('id-ID'));
    lines.push('Pesan terkirim: "' + potong(info.sentText) + '"');
    // Status percakapan: sejak 1.0.11 diisi vonis gerbang
    // percakapan jalur; sejak 1.0.15 diisi hasil PENYIAPAN
    // sidik jari untuk panen (Relay.sidikJariUntukPanen) —
    // gerbang sebelum-kirim sudah tidak ada, jadi baris ini
    // kini membaca keadaan sidik jari jalur, bukan vonis
    // boleh-kirim.
    lines.push('Status percakapan: ' + (diag.percakapan || '(tidak diperiksa — kolom ketik ditemukan lewat pemanasan)'));
    // Sidik jari (1.0.14): hasil periksa sidik jari jalur di
    // daftar pesan — baris INI yang membedakan "percakapan
    // relay benar yang terbuka" dari "halaman/chat lain yang
    // terbuka" (pengganti baris-baris URL 1.0.12/1.0.13, yang
    // mati karena URL situs Muse tidak berubah antar
    // percakapan).
    lines.push('Sidik jari: ' + (diag.sidikJari || '(tidak diperiksa)'));
    lines.push('Sidik jari jangkar: ' + (diag.fingerprintAnchor ? '"' + potong(diag.fingerprintAnchor) + '"' : '(tidak tercatat)'));
    lines.push('Penjaga sidik jari (buka-kembali di tengah polling): ' + (diag.fingerprintGuard || 0) + ' kali');
    lines.push('Kolektor global (snapshot sebelum kirim): ' + (info.beforeMeta && info.beforeMeta.ringkas ? info.beforeMeta.ringkas : '(tidak tercatat)'));
    lines.push('Kolektor global (polling terakhir): ' + (diag.collector || '(tidak tercatat)'));
    lines.push('Kolektor aktif (polling terakhir): ' + (diag.collectorAktif || '(tidak tercatat)'));
    lines.push('Watchdog jalur: ' + (diag.watchdog || '(tidak tercatat)'));
    lines.push('Pengamat hidup: ' + (diag.observer || 'tidak tercatat') + ' (sinyal diterima selama menunggu: ' + (diag.signals || 0) + ', polling: ' + (diag.polls || 0) + ')');
    lines.push('Pembaca cadangan (jangkar): probe="' + potong(diag.probe) + '" lastRead="' + potong(diag.lastRead) + '" anchorText=' + (diag.anchorText ? '"' + potong(diag.anchorText) + '"' : 'jangkar tidak terbentuk'));
    // Panen jalur B — pratinjau daftar obrolan (1.0.20): status
    // jalur + teks pratinjau baseline (sebelum kirim) dan terakhir
    // (polling penutup), supaya timeout jalur B bisa dibedah dari
    // berkasnya sendiri: pratinjau diam sama sekali, atau bergerak
    // tapi segmennya tidak lolos pencocokan.
    lines.push('Panen jalur B (pratinjau daftar obrolan, 1.0.20): ' + (diag.jalurB || '(tidak tercatat)'));
    lines.push('Pratinjau baseline (segmen asisten terakhir sebelum kirim): ' + (diag.pratinjauBaseline ? '"' + potong(diag.pratinjauBaseline) + '"' : '(tidak ada segmen asisten di pratinjau baseline)'));
    lines.push('Pratinjau terakhir (segmen asisten terakhir pada polling penutup): ' + (diag.pratinjauTerakhir ? '"' + potong(diag.pratinjauTerakhir) + '"' : '(tidak ada segmen asisten terbaca)'));
    // Gerak pratinjau (1.0.22): vonis berubah/beku + teks mentah
    // pratinjau baseline/terakhir + hitungan baca snapshot yang
    // digantung guest — berkas berikutnya membuktikan geraknya
    // (atau diamnya), bukan menebak dari ketiadaan segmen seperti
    // berkas Luna 1.0.21.
    lines.push('Pratinjau berubah selama polling: ' + (diag.pratinjauBerubah ? 'ya' : 'tidak'));
    lines.push('Baca snapshot digantung guest (kelembutan batas baca jalur B): ' + (diag.pratinjauBacaTimeout || 0) + ' kali');
    lines.push('Teks pratinjau baseline: ' + (diag.pratinjauBaselineTeks ? '"' + potongP(diag.pratinjauBaselineTeks) + '"' : '(tidak ada baris pratinjau di baseline)'));
    lines.push('Teks pratinjau terakhir: ' + (diag.pratinjauTerakhirTeks ? '"' + potongP(diag.pratinjauTerakhirTeks) + '"' : '(tidak ada baris pratinjau terbaca)'));
    lines.push('');
    const before = Array.isArray(info.beforeRows) ? info.beforeRows : [];
    lines.push('BARIS SEBELUM KIRIM (beforeSet, ' + before.length + ' baris, ditampilkan maks 40):');
    before.slice(0, 40).forEach((t, i) => lines.push((i + 1) + '. ' + potong(t)));
    if (!before.length) lines.push('(snapshot sebelum kirim tidak tersedia)');
    lines.push('');
    const detail = Array.isArray(diag.rowsDetail) ? diag.rowsDetail : [];
    lines.push('BARIS PADA POLLING TERAKHIR (' + detail.length + ' baris, ditampilkan maks 40):');
    detail.slice(0, 40).forEach((d, i) => lines.push((i + 1) + '. [' + d.status + '] ' + potong(d.text)));
    if (!detail.length) lines.push('(tidak ada baris terbaca pada polling terakhir)');
    tulisDump('DUMP STRUKTUR DOM (snapshot sebelum kirim)', info.beforeMeta && info.beforeMeta.domDump);
    tulisDump('DUMP STRUKTUR DOM (polling terakhir)', diag.domDump);
    const hasilTulis = await window.api.writeDiag(nama, lines.join('\n'));
    if (!hasilTulis) {
      return { nama: null, sebab: 'proses utama mengembalikan kosong saat menulis ' + nama + ' (Store.writeDiag gagal — cek folder data aplikasi)' };
    }
    return { nama, sebab: '' };
  } catch (e) {
    return { nama: null, sebab: 'pengecualian saat menulis berkas diagnostik: ' + (e && e.message ? e.message : String(e)) };
  }
}

/*
 * RELAY GRUP OTOMATIS PENUH (1.0.3):
 * Pemilik cukup mengetik di grup + Enter/Kirim. Sesudah itu aplikasi
 * bekerja sendiri: pesan diantar ke sesi Muse TIAP anggota sasaran dan
 * semua balasan dipanen kembali ke feed grup — tanpa membuka ruang akun
 * siapa pun, tanpa klik tambahan per anggota. Webview tiap akun tetap
 * digerakkan relay walau sedang tidak ditampilkan (pemilik tetap di
 * layar grup); yang berpindah hanya status hidup per anggota di feed.
 * Balasan tiap anggota dipasang ke feed SEGERA setelah anggota itu
 * selesai menjawab, bukan menunggu seluruh ronde selesai. Anggota yang
 * balasannya tidak terpanen dalam batas waktu mendapat catatan menetap
 * di feed ("X belum menjawab") dan ronde lanjut ke anggota berikutnya.
 * Satu-satunya langkah manual yang tersisa: kalibrasi satu kali per akun.
 */
/* Coba lagi panen grup (1.0.58): hanya memanen balasan pesan
 * yang masih Still sending melewati batas kirim. Pesan tidak
 * pernah dikirim ulang dari sini. */
async function ambilBalasanGrup(memberId) {
  const m = memberById(memberId);
  const pending = m && state.groupPending && state.groupPending[String(m.id)];
  if (!m || !pending) return;
  return jalanPerAgent(m, 'Menunggu balasan ' + m.name + '…', async () => {
  try {
    setRelayStatus('Mengirim ke ' + m.name + '… menunggu pengiriman selesai.');
    const siap = await siapkanRelay(m, (teks) => setRelayStatus(teks));
    const keadaan = await Relay.keadaanKirim(siap.wv, siap.calib, '');
    if (keadaan.masihMengirim) {
      setRelayStatus('Pesan ke ' + m.name + ' masih Still sending. Tunggu sebentar, lalu tekan Coba lagi.');
      return;
    }
    setRelayStatus('Menunggu balasan ' + m.name + '…');
    const hasil = await Relay.waitReplyDetail(siap.wv, siap.calib, {
      baseline: pending.baseline || '', baselineNodeKey: pending.baselineNodeKey || '',
      timeout: 90000, sentText: pending.sentText || '',
      beforeRows: Array.isArray(pending.beforeRows) ? pending.beforeRows : null,
      beforeMeta: pending.beforeMeta || null,
      fingerprint: pending.fingerprint || null
    });
    const olah = hasil ? await olahHasilBalasan(hasil, m) : null;
    if (!olah || (!olah.text && !olah.attachment)) {
      setRelayStatus('Balasan ' + m.name + ' belum terpanen. Tekan Coba lagi untuk mengambilnya tanpa mengirim ulang.');
      return;
    }
    delete state.groupPending[String(m.id)];
    addMessageToState({
      groupId: pending.groupId, senderType: 'member', memberId: m.id,
      body: olah.text, round: pending.round || 1, verified: true,
      attachment: olah.attachment || undefined, attachments: olah.attachments
    });
    tandaiAkunTerhubung(m);
    bunyiNotif();
    setRelayStatus('Balasan ' + m.name + ' masuk ✓');
  } catch (err) {
    setRelayStatus('Coba lagi gagal: ' + err.message);
  } finally {
    save();
    renderGroupFeed();
    renderGroupComposerState();
  }
  }, 'ambil-grup:' + m.id);
}

function aturanGrupSetting() {
  return typeof AturanGrup !== 'undefined'
    ? AturanGrup.normalisasi(state.settings && state.settings.aturanGrup)
    : { tanpaMention: 'koordinator', diskusi: 'manual', konteks: 'ringkas', peranKetat: true };
}
function promptDiskusi(topikAwal) {
  const g = groupById(currentGroupId);
  if (!g) return;
  const anggota = g.memberIds.map(memberById).filter(Boolean);
  openModal('Mulai diskusi',
    '<label>Topik diskusi<textarea id="f-diskusi-topik" rows="2" ' +
    'placeholder="Contoh: produk mana yang dikunci untuk konten TikTok">' +
    esc(topikAwal || '') + '</textarea></label>' +
    '<p class="hint">Pilih peserta diskusi. Hanya peserta terpilih yang menerima relay dan menjawab.</p>' +
    '<div class="check-list">' + anggota.map((m) =>
      '<label class="check"><input type="checkbox" class="f-diskusi-peserta" value="' +
      esc(m.name) + '"> <span><b>' + esc(m.name) + '</b> (' + esc(m.role || '') +
      ')</span></label>').join('') + '</div>',
    'Mulai diskusi', () => {
      const topik = fieldValue('f-diskusi-topik');
      const peserta = Array.from(document.querySelectorAll('.f-diskusi-peserta:checked'))
        .map((el) => '@' + el.value);
      if (!topik) { alert('Topik diskusi perlu diisi.'); return; }
      if (peserta.length < 2) { alert('Pilih minimal dua peserta diskusi.'); return; }
      kirimGrup('Diskusi: ' + topik + ' ' + peserta.join(' '), null);
    });
}

async function kirimGrup(teksProgram, lampiranProgram) {
  const g = groupById(currentGroupId);
  if (!g) return;
  const input = $('#composer-input');
  const dariProgram = teksProgram != null;
  const text = String(dariProgram ? teksProgram : input.value).trim();
  const att = dariProgram ? lampiranProgram : stagedAttachment;
  const bersihkanComposer = () => {
    if (dariProgram) fokusComposer(input);
    else kosongkanComposer('grup', g.id, input);
  };
  if (!text && !att) return;

  // MODE HUB (1.0.25): grup ini tersambung ke hub — kirim =
  // POST ke hub sebagai bos lewat kirimGrupHub, NON-BLOCKING
  // (composer tidak pernah terkunci menunggu jawaban; pesan
  // tampil optimistis dan terkonfirmasi dari server). Relay
  // TIDAK jalan sama sekali di grup ini: tidak ada antar,
  // panen, ronde diskusi, atau router di bawah garis ini.
  if (hubModeAktif(g)) {
    if (!hubSiap()) {
      setRelayStatus('Mode Hub menyala tapi alamat hub / token hub belum diisi — buka Pengaturan di sidebar. Pesanmu belum terkirim dan masih ada di kolom ketik.');
      return;
    }
    kirimGrupHub(g, text, att, dariProgram ? null : kutipanComposer, dariProgram);
    return;
  }

  // PEMBATALAN RANTAI OLEH BOS (1.0.24; pengaman desain 8+9):
  // pesan baru Bos di grup ber-router membatalkan rantai aktif
  // grup itu — instruksi manusia terbaru tidak pernah mengantre
  // di belakang obrolan agen; mengetik persis "STOP" juga
  // menghentikan rantai dan teksnya sendiri tidak diteruskan
  // (itu perintah, bukan pesan). Catatan penutup sebabnya
  // ditulis mesin rantai saat ia membuka gulungannya. Selama
  // ronde + rantai berjalan composer tetap bebas untuk agent lain, kendali hidup
  // di tengah rantai adalah tombol ⏹ Hentikan rantai; penjaga
  // ini menutup setiap jalan kirim yang terbuka selagi rantai
  // masih tercatat aktif.
  if (routerAktif(g) && rantaiAktifPerGrup[g.id]) {
    const stopPolos = !att && text.trim().toUpperCase() === 'STOP';
    batalkanRantaiAktif(stopPolos ? 'stop' : 'bos', g.id);
    if (stopPolos) {
      bersihkanComposer();
      closeMentionPopup();
      return;
    }
  }

  const allMembers = g.memberIds.map(memberById).filter(Boolean);
  /* Aturan jawab grup (1.0.78): @Nama hanya agent itu, tanpa
   * @ hanya koordinator, diskusi manual peserta pilihan Bos. */
  const aturanGrup = aturanGrupSetting();
  const sasaran = typeof AturanGrup !== 'undefined'
    ? AturanGrup.sasaranJawab(text, allMembers, aturanGrup)
    : { jenis: 'semua', members: parseMentionTargets(text, allMembers) };
  if (sasaran.jenis === 'diskusi' && sasaran.members.length < 2) {
    promptDiskusi(sasaran.topik);
    return;
  }
  const diskusiManual = sasaran.jenis === 'diskusi';
  const sasaranAwal = sasaran.members;
  const members = sasaranAwal.filter((m) =>
    !antreanAgent.sidikSama(m.id, 'grup:' + g.id + ':' + text));
  if (!members.length) {
    setRelayStatus('Pesan yang sama sedang dikirim ke agent tujuan yang sama.');
    return;
  }
  const round = state.messages.filter((x) => x.groupId === g.id).reduce((mx, x) => Math.max(mx, x.round || 1), 1) + 1;
  members.forEach((m) => { putaranToolAgent[m.id] = 0; });

  // Teks yang diteruskan relay: pesan pemilik + (bila ada lampiran)
  // keterangan lampiran yang jujur — anggota menerima jenis + nama file,
  // bukan file aslinya (lihat catatan KEJUJURAN RELAY di prosesLampiran).
  let lampiranKirim = null;
  if (att) {
    try {
      lampiranKirim = await siapkanLampiranKirim(att, 'Bos');
    } catch (err) {
      setRelayStatus(err.message + ' Lampiran tetap terpasang, pesan belum terkirim.');
      return;
    }
  }
  const relayText = teksLampiranRelay(text, lampiranKirim);

  // LABEL PENGIRIM ROUTER (1.0.24): hanya bila router grup ini
  // menyala, pesan pemilik diantar berlabel "[<nama grup> — dari
  // Bos]" (DESAIN-ROUTER-AGEN 1.3) — obat kebingungan identitas
  // yang ditemukan pemilik sendiri: tanpa label, semua pesan
  // yang masuk ke akun anggota terbaca sebagai pesan pemilik
  // akun. Router mati: antarText === relayText persis, perilaku
  // 1.0.22 utuh sampai ke byte terakhir yang terkirim.
  const antarText = routerAktif(g) ? routerLabelPesan(g.name, 'Bos', relayText) : relayText;
  /* Konteks hemat kuota: tiap agent menerima instruksi
   * perannya dan ringkasan relevan saja. */
  const pesanBosSebelumnya = state.messages
    .filter((x) => x.groupId === g.id && x.senderType === 'owner')
    .sort((x, y) => y.id - x.id)[0];
  const teksUntukSasaran = (m) => {
    if (typeof AturanGrup === 'undefined') return antarText;
    const tugasAktif = tugasDaftar().find((t) =>
      t.memberId === m.id && t.kolom === 'dikerjakan' && !t.dibatalkan);
    return AturanGrup.teksUntukAgent(antarText, m, aturanGrup, {
      topik: g.topic || '',
      pesanBosTerakhir: pesanBosSebelumnya ? pesanBosSebelumnya.body : '',
      tugasAktif: tugasAktif ? tugasAktif.judul : ''
    });
  };

  const ownerMsg = { groupId: g.id, senderType: 'owner', memberId: null, body: text, round, verified: false };
  if (lampiranKirim) {
    ownerMsg.attachment = Object.assign({}, lampiranKirim);
    delete ownerMsg.attachment.dataUrlKirim;
  }
  addMessageToState(ownerMsg);
  bersihkanComposer();
  closeMentionPopup();
  if (!dariProgram) {
    stagedAttachment = null;
    renderLampiranChip();
  }

  /* Tugas Bos di grup (1.0.76): bentuk Tugas: judul @Agent,
   * Tugas untuk Agent: judul, atau @Agent kerjakan judul
   * langsung menjadi kartu kanban dan perintah kerja. Ronde
   * diskusi grup tidak jalan untuk pesan tugas ini. */
  const tugasBos = typeof EksekusiTugas !== 'undefined'
    ? EksekusiTugas.parseTugasBos(text, allMembers) : [];
  if (tugasBos.length) {
    const dibuat = tugasBos.map((tb) => {
      const t = Kanban.normalisasiTugas({
        id: Kanban.idBerikut(tugasDaftar()),
        judul: tb.judul, deskripsi: tb.deskripsi,
        memberId: tb.memberId, kolom: 'belum',
        sumber: 'tugas bos grup', groupId: g.id,
        dibuatAt: Date.now(), diubahAt: Date.now()
      }, state.members, kategoriDaftar(), state.projects);
      state.tasks.push(t);
      return t;
    });
    addMessageToState({
      groupId: g.id, senderType: 'system', memberId: null, round,
      verified: false,
      body: 'Tugas diterima dan langsung dikerjakan: ' +
        dibuat.map((t) => {
          const mm = memberById(t.memberId);
          return (mm ? mm.name : 'Agent') + ' mengerjakan "' + t.judul + '"';
        }).join(', ') + '. Kemajuan dan berkas hasil masuk grup ini dan kartu kanban.'
    });
    save(); renderGroupFeed(); renderKanban(); renderHome();
    dibuat.forEach((t) => {
      jalankanEksekusiTugas(t.id, {
        groupId: g.id,
        lampiran: lampiranKirim || null
      });
    });
    return;
  }

  buatLiveRound(g, members, 'Menunggu giliran…');
  members.forEach((m) => tetapkanStatusMenunggu(m, 'Menunggu giliran ' + m.name + '…'));
  renderGroupFeed();
  renderGroupComposerState();

  let terjawab = 0;
  const repliesByMember = {}; // memberId -> teks balasan ronde utama
  const repliesLampiranByMember = {};
  try {
    /*
     * RONDE PARALEL (1.0.7) — syarat pemilik: "ketika aku test di
     * grup, semua harus cepet ke kirim ke semua akun muse-nya —
     * realtime." Ronde lama berjalan satu-satu: antar -> tunggu
     * panen sampai 150 detik -> anggota berikutnya, jadi satu ronde
     * broadcast bisa memakan 5x waktu satu anggota. Kini ronde utama
     * berjalan dalam dua fase paralel:
     * - FASE ANTAR: tiap anggota punya JALUR SENDIRI (webview-nya
     *   sendiri) yang berjalan nyaris bersamaan — pemanasan,
     *   perkenalan persona (bila belum terkirim), baca baseline +
     *   kunci node baseline (1.0.7), isi kolom, Enter, verifikasi
     *   terkirim. Di dalam satu jalur urutannya tetap serial (tidak
     *   pernah ada dua operasi menulis ke webview yang sama
     *   bersamaan); antar jalur tidak saling menunggu. Kegagalan
     *   satu jalur dicatat di feed dan TIDAK membatalkan jalur lain.
     * - FASE PANEN: semua pemanen berjalan bersamaan; batas 150
     *   detik per anggota berjalan paralel — total satu ronde
     *   kira-kira waktu SATU anggota, bukan 5x lipat. Tiap balasan
     *   yang terpanen langsung dipasang ke feed begitu mendarat;
     *   kartu status hidup per anggota menutup satu-satu.
     * Ronde diskusi tetap berjalan SESUDAH ronde utama selesai
     * (semua anggota terpanen atau timeout), memakai balasan yang
     * berhasil terpanen, dengan aturan tepat-satu-kali yang sama.
     */
    const lanes = await Promise.all(members.map((m) => jalanPerAgent(
      m, 'Menunggu balasan ' + m.name + '…', async () => {
      const lane = { m, wv: null, calib: null, ok: false, baseline: '', baselineNodeKey: '', diag: {}, beforeRows: null, beforeMeta: null, fingerprint: null, sentText: teksUntukSasaran(m) };
      try {
        if (isApiMember(m)) {
          setLiveStatus(g.id, m.id, m.name + ' sedang menjawab lewat API…');
          setRelayStatus('Menunggu balasan API ' + m.name + '…');
          const hasilApi = await tanyaAnggotaApi(m, g, teksUntukSasaran(m), lampiranKirim);
          terjawab += 1;
          repliesByMember[m.id] = hasilApi.text;
          if (hasilApi.attachment) repliesLampiranByMember[m.id] = hasilApi;
          setLiveStatus(g.id, m.id, null);
          addMessageToState({ groupId: g.id, senderType: 'member', memberId: m.id, body: hasilApi.text, round, verified: true, attachment: hasilApi.attachment || undefined, attachments: hasilApi.attachments });
          bunyiNotif();
          save();
          renderGroupFeed();
          tandaiAkunTerhubung(m);
        setRelayStatus('Balasan ' + m.name + ' masuk ✓');
          return lane;
        }
        setLiveStatus(g.id, m.id, 'Menyiapkan ' + m.name + '…');
        setRelayStatus('Menyiapkan sesi ' + m.name + '…');
        const siapRelay = await siapkanRelay(m, (teks) => setLiveStatus(g.id, m.id, teks));
        const wv = siapRelay.wv;
        const calib = siapRelay.calib;
        lane.wv = wv;
        lane.calib = calib;
        // PEMANASAN (1.0.4): webview anggota bisa jadi baru dibuat di
        // baris ensureWebview di atas dan halaman Muse-nya belum
        // termuat — tunggu kolom ketik kalibrasi BENAR-BENAR muncul
        // sebelum mengantar apa pun. Status "Menyiapkan …" membuat
        // tahap ini terlihat di feed, bukan terasa macet.
        // PENYIAPAN SIDIK JARI UNTUK PANEN (1.0.15) — BUKAN
        // gerbang: sidik jari TURUN PANGKAT jadi penjaga PANEN
        // saja. Gerbang 1.0.14 (ensureFingerprintConversation —
        // "verifikasi dulu, baru kirim") DIBUANG: bukti lapangan
        // ronde 00:17 menunjukkan ia menahan pengiriman ke
        // KELIMA akun (vonis seragam "belum ada sidik jari
        // percakapan" — kalibrasi warisan hanya menyimpan
        // selector, teks jangkarnya memang tidak ada di file
        // data) sampai NOL pesan terkirim, padahal di versi
        // <= 1.0.12 pengiriman selalu jalan. Kini sidik jari
        // disiapkan sebaik mungkin (tersimpan -> periksa cepat
        // di daftar pesan; belum ada -> tangkap dari percakapan
        // yang sedang terbuka), lalu pengiriman BERJALAN APA
        // PUN HASILNYA — webview di layar awal pun tetap
        // diantar seperti versi lama. Vonis sidik jari hanya
        // hidup di status panen + berkas diagnostik, tidak
        // pernah membatalkan antar yang sudah terjadi.
        const sj = await Relay.sidikJariUntukPanen(wv, calib);
        lane.diag.percakapan = 'sidik jari untuk panen: ' + sj.status + ' (pengiriman tidak menunggu sidik jari — 1.0.15)';
        lane.diag.sidikJari = sj.fingerprint
          ? (sj.found ? 'ketemu di daftar pesan' : 'tidak ketemu di daftar pesan')
          : 'tidak diperiksa (belum ada sidik jari)';
        if (sj.fingerprint) {
          lane.fingerprint = sj.fingerprint;
          lane.diag.fingerprintAnchor = sj.fingerprint.anchorText || '';
          if (!calib.fingerprint || calib.fingerprint.anchorText !== sj.fingerprint.anchorText) {
            calib.fingerprint = sj.fingerprint;
            calib.anchorText = sj.fingerprint.anchorText;
            delete calib.url;
            save();
            updateAkunStatus();
          }
        }
        setLiveStatus(g.id, m.id, 'Menghubungi sesi Muse ' + m.name + '…');
        if (!m.personaSent) {
          setLiveStatus(g.id, m.id, 'Mengirim perkenalan persona ke ' + m.name + '…');
          setRelayStatus('Mengirim perkenalan persona ke ' + m.name + '…');
          const basePersona = await Relay.readBaseline(wv, calib);
          const snapPersona = await Relay.snapshotRows(wv, calib);
          await Relay.sendWithRetry(wv, calib, m.persona, { nama: m.name });
          setLiveStatus(g.id, m.id, 'Mencari balasan ' + m.name + '…');
          await Relay.waitReply(wv, calib, { baseline: basePersona.text, baselineNodeKey: basePersona.nodeKey, timeout: 90000, sentText: m.persona, beforeRows: snapPersona.rows, beforeMeta: snapPersona.meta, fingerprint: lane.fingerprint || null });
          m.personaSent = true;
          save();
        }
        setLiveStatus(g.id, m.id, 'Mengirim ke ' + m.name + '…');
        const base = await Relay.readBaseline(wv, calib);
        lane.baseline = base.text;
        lane.baselineNodeKey = base.nodeKey;
        // SNAPSHOT SEBELUM KIRIM (1.0.8): himpunan baris halaman
        // saat ini adalah beforeSet strategi beda-himpunan. Snapshot
        // gagal (rows null) tidak menggagalkan antar — waitReply
        // jatuh ke pembaca jangkar cadangan.
        const snapLane = await Relay.snapshotRows(wv, calib);
        lane.beforeRows = snapLane.rows;
        lane.beforeMeta = snapLane.meta;
        const kiriman = teksDenganKonteksSkill(m, teksUntukSasaran(m));
        lane.sentText = kiriman.teks;
        if (lampiranKirim) setLiveStatus(g.id, m.id, m.name + ' sedang memeriksa berkas…');
        await Relay.sendWithRetry(wv, calib, kiriman.teks, { nama: m.name, attachment: lampiranUntukRelay(lampiranKirim), onStatus: (teks) => setLiveStatus(g.id, m.id, teks) });
        tandaiKonteksSkillTerkirim(m, kiriman.hash);
        lane.ok = true;
        catatRelay(m, 'antar-terkirim', 'grup=' + g.name);
        setLiveStatus(g.id, m.id, 'Menunggu balasan ' + m.name + '…');
        setRelayStatus('Menunggu balasan ' + m.name + '… (balasan dipanen otomatis)');
      } catch (err) {
        catatRelay(m, 'antar-gagal', 'sebab=' + String(err && err.message || err).slice(0, 200));
        setLiveStatus(g.id, m.id, null);
        tandaiIndikatorGagal(m, 'grup:' + g.id, g.id,
          m.name + ' gagal menjawab. Rincian kegagalannya ada di catatan grup ini.');
        if (err && err.masihMengirim && !isApiMember(m)) {
          if (!state.groupPending || typeof state.groupPending !== 'object') state.groupPending = {};
          state.groupPending[String(m.id)] = {
            groupId: g.id, round, sentText: lane.sentText || antarText,
            baseline: lane.baseline || '', baselineNodeKey: lane.baselineNodeKey || '',
            beforeRows: lane.beforeRows || null, beforeMeta: lane.beforeMeta || null,
            fingerprint: lane.fingerprint || null, ts: Date.now()
          };
        }
        addMessageToState({
          groupId: g.id, senderType: 'system', memberId: m.id, round, verified: false,
          gagalRelay: isApiMember(m) || (err && err.masihMengirim)
            ? undefined : { memberId: m.id, teks: text },
          body: isApiMember(m)
            ? 'Provider API ' + m.name + ' gagal menjawab: ' + Gateway.pesanGalatBersih(err, providerUntukAnggota(m))
            : err && err.masihMengirim
              ? err.message
              : 'Pesan gagal diantar ke ' + m.name + '. ' + err.message
        });
        save();
        renderGroupFeed();
        setRelayStatus('Gagal meneruskan ke ' + m.name + ' — anggota lain tetap berjalan.');
      }
      if (lane.ok) {
      const wv = lane.wv;
      const calib = lane.calib;
      const hasilPanen = await Relay.waitReplyDetail(wv, calib, { baseline: lane.baseline, baselineNodeKey: lane.baselineNodeKey, timeout: 150000, sentText: lane.sentText || antarText, diag: lane.diag, beforeRows: lane.beforeRows, beforeMeta: lane.beforeMeta, fingerprint: lane.fingerprint || null,
        onStatus: (kode) => setLiveStatus(g.id, m.id, teksStatusPanen(m, kode)) });
      const hasilOlah = hasilPanen ? await olahHasilBalasan(hasilPanen, m) : null;
      const reply = hasilOlah ? hasilOlah.text : null;
      if (reply || (hasilOlah && hasilOlah.attachment)) {
        terjawab += 1;
        repliesByMember[m.id] = reply;
        setLiveStatus(g.id, m.id, null); // kartu status digantikan balasan asli
        // Panen jalur B (1.0.20): balasan dari pratinjau daftar
        // obrolan yang terindikasi kepotong di sumbernya tetap
        // diposting apa adanya, dengan catatan jujur di bawahnya —
        // teks mentahnya sendiri (repliesByMember/personalSeen)
        // tidak diubah.
        const bodyReply = lane.diag && lane.diag.pratinjauKepotong
          ? reply + '\n(pratinjau kepotong — balasan ini dibaca dari pratinjau daftar obrolan; teks lengkapnya ada di ruang akun ' + m.name + ')'
          : reply;
        if (hasilOlah.attachment) repliesLampiranByMember[m.id] = hasilOlah;
        addMessageToState({ groupId: g.id, senderType: 'member', memberId: m.id, body: bodyReply, round, verified: true, attachment: hasilOlah.attachment || undefined, attachments: hasilOlah.attachments, kunciHalaman: hasilOlah.kunciHalaman || '', waktuHalaman: hasilOlah.waktuHalaman || '' });
        personalSeen[m.id] = reply; // sinkronkan baseline pengawas personal: jangan dibunyikan dua kali
        bunyiNotif(); // (1.0.5) balasan masuk feed grup -> bunyi notifikasi
        save();
        renderGroupFeed();
        tandaiAkunTerhubung(m);
        setRelayStatus('Balasan ' + m.name + ' masuk ✓');
      } else {
        setLiveStatus(g.id, m.id, null);
        tandaiIndikatorGagal(m, 'grup:' + g.id, g.id,
          m.name + ' gagal menjawab sampai batas waktu. Balasannya belum terpanen ke grup ini.');
        // DETEKSI VOICE NOTE (1.0.5): tidak ada balasan teks yang
        // terpanen belum tentu anggota diam — akun yang menjawab
        // pakai voice note (suara) memang tidak meninggalkan teks
        // untuk dipanen. Periksa jenis balasan terakhir di halamannya
        // dulu: bila voice note, catat dengan jujur, bukan "belum
        // menjawab".
        const jenis = await Relay.probeReplyKind(wv, calib);
        if (jenis === 'voice') {
          addMessageToState({
            groupId: g.id, senderType: 'system', memberId: m.id, round, verified: false,
            body: m.name + ' menjawab dengan voice note — teksnya tidak bisa dipanen; minta dia menjawab teks. (Balasan suara terdeteksi di sesi Muse-nya; akunnya kemungkinan masih bawaan suara aktif.)'
          });
          save();
          renderGroupFeed();
          setRelayStatus(m.name + ' menjawab dengan voice note — tidak bisa dipanen sebagai teks, lanjut ke anggota berikutnya.');
        } else {
          // DIAGNOSTIK DIRI PANEN (1.0.6, diperdalam 1.0.7, kamera
          // 1.0.8): catatan timeout SELALU memuat teks terakhir yang
          // dibaca pemanen + baris jangkar pembaca cadangan (atau
          // "Jangkar panen: tidak terbentuk" — di 1.0.7 baris ini
          // hilang persis pada kasus yang paling membutuhkannya,
          // yaitu saat jangkar memang tidak pernah terbentuk) +
          // rujukan berkas diagnostik berisi struktur halaman
          // lengkap. Diagnostik PER JALUR (lane.diag): dengan ronde
          // paralel, diagnostik bersama bisa tertimpa jalur lain.
          const diagPanen = lane.diag || {};
          const terbaca = diagPanen.lastRead
            ? ' Pemanen terakhir membaca dari halamannya: "' + String(diagPanen.lastRead).replace(/\s+/g, ' ').slice(0, 120) + '".'
            : ' Pemanen tidak membaca balon apa pun dari halamannya.';
          const jangkar = diagPanen.anchorText
            ? ' Jangkar panen: probe "' + String(diagPanen.probe || '').replace(/\s+/g, ' ').slice(0, 40) + '" berlabuh di node "' + String(diagPanen.anchorText).replace(/\s+/g, ' ').slice(0, 80) + '".'
            : ' Jangkar panen: tidak terbentuk.';
          const hasilDiag = await tulisDiagPanen(m, { grup: g.name, sentText: antarText, beforeRows: lane.beforeRows, beforeMeta: lane.beforeMeta, diag: diagPanen });
          // ANTI-SENYAP (1.0.10): rujukan berkas ATAU sebab gagal
          // tulisnya — salah satu WAJIB muncul di catatan; tidak ada
          // lagi catatan timeout yang diam soal diagnostiknya.
          const rujukanDiag = hasilDiag && hasilDiag.nama
            ? ' Rincian struktur halaman tersimpan di berkas ' + hasilDiag.nama + ' di folder data aplikasi.'
            : ' Berkas diagnostik gagal ditulis: ' + ((hasilDiag && hasilDiag.sebab) || 'sebab tidak tercatat') + '.';
          // PEMBEDA TERANTAR vs TERPANEN (1.0.15): catatan ini
          // hanya ditulis untuk jalur yang antarnya SUDAH
          // berhasil (fase panen hanya memproses lane.ok), jadi
          // bila sidik jari adalah sebab panennya gagal,
          // catatannya WAJIB berbunyi "pesan terantar, balasan
          // tidak terpanen (…)" — dibedakan jelas dari catatan
          // gagal antar "Pesan gagal diantar ke ..." di fase
          // antar, dan dari "belum menjawab" umum.
          const sebabSidikJari = !lane.fingerprint
            ? 'belum ada sidik jari percakapan'
            : (diagPanen.sidikJari === 'tidak ketemu di daftar pesan' ? 'sidik jari tidak ketemu' : '');
          const isiCatatan = sebabSidikJari === 'sidik jari tidak ketemu'
            ? m.name + ' — pesan terantar, balasan tidak terpanen (sidik jari tidak ketemu di daftar pesan yang terbuka).' + terbaca + jangkar + rujukanDiag + ' Ronde lanjut ke anggota lain; bila perlu, buka ruang akun ' + m.name + ' dan pastikan chat relay-nya yang terbuka.'
            : sebabSidikJari
              ? m.name + ' — pesan terantar, balasan tidak terpanen (belum ada sidik jari percakapan — sidik jari tertangkap otomatis saat chat relay-nya terbuka di ruang akunnya).' + terbaca + jangkar + rujukanDiag + ' Ronde lanjut ke anggota lain.'
              : m.name + ' belum menjawab — balasannya tidak terpanen dalam batas waktu.' + terbaca + jangkar + rujukanDiag + ' Ronde lanjut ke anggota lain; cek ruang akun ' + m.name + ' (login/kalibrasi) bila perlu.';
          addMessageToState({
            groupId: g.id, senderType: 'system', memberId: m.id, round, verified: false,
            body: isiCatatan
          });
          save();
          renderGroupFeed();
          setRelayStatus(m.name + ' belum menjawab sampai batas waktu — lanjut ke anggota berikutnya.');
        }
      }
          }
      return lane;
    }, 'grup:' + g.id + ':' + text) || Promise.resolve(null)));

    setRelayStatus('Selesai: ' + terjawab + ' dari ' + members.length + ' anggota menjawab. Semua balasan yang masuk sudah ada di feed grup.');
    // RONDE DISKUSI (1.0.3): hanya untuk broadcast (bukan @Nama satu
    // target) dan hanya bila minimal 2 balasan terkumpul. Tepat SATU
    // ronde per pesan pemilik — fungsi ini tidak memanggil dirinya
    // sendiri dan tidak dipicu oleh balasan anggota, jadi tidak ada
    // loop diskusi otomatis. Ronde berikutnya hanya dari pesan pemilik
    // berikutnya.
    // ROUTER vs DISKUSI (1.0.24; DESAIN-ROUTER-AGEN 1.6): di grup
    // yang routernya menyala, rantai @ MENGGANTIKAN ronde diskusi —
    // dua mekanisme antar otomatis yang hidup bersamaan akan saling
    // menumpuk pesan di akun anggota. Grup tanpa router memakai
    // cabang diskusi persis 1.0.22 di bawah ini.
    if (routerAktif(g) && !diskusiManual) {
      await jalankanRantaiRouter(g, allMembers, repliesByMember, round, text, repliesLampiranByMember);
    } else if (members.length > 1 && terjawab >= 2 &&
        (diskusiManual || aturanGrup.diskusi === 'otomatis')) {
      await jalankanRondeDiskusi(g, members, repliesByMember, round);
    } else if (!diskusiManual) {
      /* Panggilan koordinator (1.0.80): balasan Mate yang
       * menyebut @Nama meneruskan panggilan ke agent itu,
       * walau router grup mati. Batas dua agent yang
       * dipanggil, agent lain tetap diam. */
      await jalankanPanggilanKoordinator(g, allMembers, members,
        repliesByMember, round, text, aturanGrup);
    }

  } finally {
    renderGroupFeed();
    renderGroupComposerState();
  }
}

/*
 * RONDE DISKUSI OTOMATIS (1.0.3) — tepat SATU ronde per pesan pemilik.
 * Tiap anggota sasaran menerima rangkuman balasan anggota LAIN dari ronde
 * utama (balasannya sendiri tidak ikut) dan diminta menanggapi: setuju /
 * tidak setuju / tambahan / koreksi. Tanggapan dipasang ke feed seperti
 * balasan biasa dengan label "tanggapan diskusi" dan status hidup per
 * anggota selama ronde berjalan. Anggota yang menjawab persis
 * "TANPA TANGGAPAN" — atau yang balasannya tidak terpanen dalam batas
 * waktu — dilewati tanpa dipaksa dan tanpa catatan memaksa di feed.
 * Fungsi ini TIDAK pernah memicu ronde lanjutan: tidak ada rekursi dan
 * tidak ada pemicu dari balasan anggota.
 */
async function jalankanRondeDiskusi(g, members, repliesByMember, round) {
  buatLiveRound(g, members, 'Menunggu giliran diskusi…');
  addMessageToState({
    groupId: g.id, senderType: 'system', memberId: null, round, verified: false,
    body: '💬 Ronde diskusi — tiap anggota menerima rangkuman balasan anggota lain dan diminta menanggapi (setuju / tidak setuju / tambahan / koreksi). Satu ronde saja, tidak berlanjut otomatis.'
  });
  save();
  renderGroupFeed();
  setRelayStatus('Ronde diskusi dimulai…');

  const ringkas = (t) => (t.length > 500 ? t.slice(0, 500) + '…' : t);

  await Promise.all(members.map((m) => jalanPerAgent(
    m, m.name + ' sedang menanggapi diskusi…', async () => {
    const others = members.filter((x) => x.id !== m.id && repliesByMember[x.id]);
    if (!others.length) { setLiveStatus(g.id, m.id, null); return; }
    const prompt =
      'Ronde diskusi grup (satu kali saja, tidak berlanjut): Bos baru saja bertanya di grup kami dan ini balasan teman-temanmu:\n\n' +
      others.map((x) => '- ' + x.name + ': ' + ringkas(repliesByMember[x.id])).join('\n') +
      '\n\nTanggapi singkat dari sudut pandang peranmu: setuju, tidak setuju, tambahan, atau koreksi — sebutkan nama teman yang kamu tanggapi. Kalau kamu tidak punya tanggapan, balas PERSIS: TANPA TANGGAPAN';
    try {
      setLiveStatus(g.id, m.id, 'Membaca balasan teman-temannya…');
      setRelayStatus('Ronde diskusi: menunggu tanggapan ' + m.name + '…');
      if (isApiMember(m)) {
        const hasilApi = await tanyaAnggotaApi(m, g, prompt);
        const replyApi = hasilApi.text;
        setLiveStatus(g.id, m.id, null);
        if (((replyApi && !/^\s*TANPA TANGGAPAN/i.test(replyApi)) || hasilApi.attachment) &&
            !(replyApi && typeof SidikPesan !== 'undefined' && SidikPesan.teksSama({ body: replyApi }, { body: repliesByMember[m.id] || '' }))) {
          addMessageToState({ groupId: g.id, senderType: 'member', memberId: m.id, body: replyApi, round, verified: true, discussion: true, attachment: hasilApi.attachment || undefined, attachments: hasilApi.attachments });
          bunyiNotif();
          save();
          renderGroupFeed();
          tandaiAkunTerhubung(m);
        setRelayStatus('Tanggapan diskusi ' + m.name + ' masuk ✓');
        }
        return;
      }
      const siapDiskusi = await siapkanRelay(m, (teks) => setLiveStatus(g.id, m.id, teks));
      const wv = siapDiskusi.wv;
      const calib = siapDiskusi.calib;
      // Pemanasan + antar-ulang yang sama seperti ronde utama (1.0.4);
      // diskusi bersifat best-effort: webview yang tetap tidak siap
      // sesudah pemanasan dilewati tanpa catatan memaksa.
      setLiveStatus(g.id, m.id, 'Menyiapkan ' + m.name + '…');
      // Penyiapan sidik jari untuk panen diskusi (1.0.15):
      // sama seperti ronde utama — BUKAN gerbang. Gerbang
      // 1.0.14 di sini dulu melewati anggota yang sidik
      // jarinya belum ada; kini diskusi tetap best-effort
      // mengantar apa pun hasil penyiapannya, sidik jari
      // hanya menjaga panennya.
      const sjD = await Relay.sidikJariUntukPanen(wv, calib);
      if (sjD.fingerprint && calib && (!calib.fingerprint || calib.fingerprint.anchorText !== sjD.fingerprint.anchorText)) {
        calib.fingerprint = sjD.fingerprint;
        calib.anchorText = sjD.fingerprint.anchorText;
        delete calib.url;
        save();
      }
      const baseDiskusi = await Relay.readBaseline(wv, calib);
      const snapDiskusi = await Relay.snapshotRows(wv, calib);
      const kirimanDiskusi = teksDenganKonteksSkill(m, prompt);
      await Relay.sendWithRetry(wv, calib, kirimanDiskusi.teks, { nama: m.name });
      tandaiKonteksSkillTerkirim(m, kirimanDiskusi.hash);
      setLiveStatus(g.id, m.id, m.name + ' sedang menanggapi diskusi…');
      const diagDiskusi = {};
      const hasilDiskusi = await Relay.waitReplyDetail(wv, calib, { baseline: baseDiskusi.text, baselineNodeKey: baseDiskusi.nodeKey, timeout: 90000, sentText: kirimanDiskusi.teks, beforeRows: snapDiskusi.rows, beforeMeta: snapDiskusi.meta, diag: diagDiskusi, fingerprint: sjD.fingerprint || null,
        onStatus: (kode) => setLiveStatus(g.id, m.id, teksStatusPanen(m, kode)) });
      const olahDiskusi = hasilDiskusi ? await olahHasilBalasan(hasilDiskusi, m) : null;
      const reply = olahDiskusi ? olahDiskusi.text : null;
      if (!reply) {
        // Diskusi tetap tanpa catatan memaksa di feed (aturan
        // 1.0.3), tapi timeout-nya kini meninggalkan berkas
        // diagnostik seperti ronde utama (kamera 1.0.8).
        await tulisDiagPanen(m, { grup: g.name, sentText: prompt, beforeRows: snapDiskusi.rows, beforeMeta: snapDiskusi.meta, diag: diagDiskusi });
      }
      setLiveStatus(g.id, m.id, null);
      if (((reply && !/^\s*TANPA TANGGAPAN/i.test(reply)) || (olahDiskusi && olahDiskusi.attachment)) &&
          !(reply && typeof SidikPesan !== 'undefined' && SidikPesan.teksSama({ body: reply }, { body: repliesByMember[m.id] || '' }))) {
        addMessageToState({ groupId: g.id, senderType: 'member', memberId: m.id, body: reply, round, verified: true, discussion: true, attachment: olahDiskusi.attachment || undefined, attachments: olahDiskusi.attachments, kunciHalaman: olahDiskusi.kunciHalaman || '', waktuHalaman: olahDiskusi.waktuHalaman || '' });
        personalSeen[m.id] = reply; // sinkronkan baseline pengawas personal
        bunyiNotif(); // (1.0.5) tanggapan diskusi masuk feed -> bunyi notifikasi
        save();
        renderGroupFeed();
        tandaiAkunTerhubung(m);
        setRelayStatus('Tanggapan diskusi ' + m.name + ' masuk ✓');
      }
    } catch (err) {
      setLiveStatus(g.id, m.id, null); // diskusi: lewati tanpa memaksa
      tandaiIndikatorGagal(m, 'grup:' + g.id, g.id,
        m.name + ' gagal menanggapi diskusi sampai batas waktu.');
    }
    }, 'diskusi:' + g.id + ':' + round + ':' + m.id) || Promise.resolve(null)));
  renderGroupFeed();
  setRelayStatus('Ronde diskusi selesai. Lanjut menunggu pesan Bos berikutnya.');
}

/*
 * ================= ROUTER AGEN-KE-AGEN (1.0.24) =================
 * Implementasi DESAIN-ROUTER-AGEN.md di atas relay yang sudah
 * terbukti: router TIDAK punya jalur antar/panen sendiri — ia
 * menunggangi Relay.sendWithRetry + Relay.waitReply persis
 * seperti ronde diskusi (penyiapan sidik jari untuk panen,
 * baseline, snapshot sebelum kirim), hanya saja isi antarnya
 * adalah balasan anggota lain yang diberi label pengirim +
 * ekor konteks rantai, dan pemicunya pindai @ pada balasan
 * terpanen, bukan jadwal tetap.
 *
 * Satu rantai lahir dari satu pesan pemicu Bos: semua balasan
 * ronde utama yang men-@ anggota lain jadi benihnya. Rantai
 * berjalan lewat antrean per agent tujuan (1.0.64) dan diproses antrean melebar (BFS):
 * satu antar menunggu panennya selesai sebelum antar
 * berikutnya ke akun mana pun — aturan keras desain 5 (satu
 * antar belum terpanen = tidak ada antar kedua ke akun yang
 * sama) terpenuhi secara struktural.
 *
 * Saklarnya per grup (g.routerOn, bawaan MATI — grup lama tanpa
 * bidang ini terbaca mati) dan Mate simetris secara mekanik:
 * balasannya dipindai dan diantar dengan aturan yang sama
 * persis; yang istimewa hanya perannya (Leader), dan itu hidup
 * di isi pesan, bukan di kode ini.
 */
const rantaiAktifPerGrup = {}; // groupId -> { groupId, chain }

function routerAktif(g) {
  return !!(g && g.routerOn === true);
}

function tungguMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function catatSistemGrup(g, round, body) {
  addMessageToState({ groupId: g.id, senderType: 'system', memberId: null, round, verified: false, body });
  save();
  if (currentView === 'grup' && currentGroupId === g.id) renderGroupFeed();
}

function batalkanRantaiAktif(sebab, groupId) {
  const aktif = groupId != null ? rantaiAktifPerGrup[groupId]
    : Object.values(rantaiAktifPerGrup)[0];
  if (!aktif) return false;
  routerBatalkan(aktif.chain, sebab);
  if (aktif.chain._picuBatal) aktif.chain._picuBatal();
  return true;
}

function renderRouterToggle() {
  const btn = $('#btn-router');
  if (btn && currentGroupId != null) {
    const g = groupById(currentGroupId);
    btn.textContent = routerAktif(g) ? 'Router: Nyala' : 'Router: Mati';
  }
  const stop = $('#btn-stop-rantai');
  if (stop) {
    stop.classList.toggle('hidden', !(currentGroupId != null && rantaiAktifPerGrup[currentGroupId]));
  }
}

/*
 * Satu antar rantai ke satu anggota: pola antar+panen ronde
 * diskusi persis (sidik jari disiapkan untuk panen — bukan
 * gerbang; baseline + snapshot sebelum kirim; antar terverifikasi;
 * panen 90 detik). Panennya DIPACU dengan janji batal rantai:
 * tombol ⏹ / pesan Bos membatalkan menunggu ini seketika dan
 * hasilnya dibuang (rantai sudah ditutup; balasan yang tetap
 * tiba sesudahnya tidak dirouting).
 */
async function antarRantaiKeAnggota(g, m, teksAntar, chain, lampiranAsal) {
  if (isApiMember(m)) {
    setLiveStatus(g.id, m.id, m.name + ' sedang menjawab lewat API (rantai)…');
    const hasilApi = await Promise.race([
      tanyaAnggotaApi(m, g, teksAntar, lampiranAsal && lampiranAsal.attachment),
      chain._janjiBatal
    ]);
    setLiveStatus(g.id, m.id, null);
    return hasilApi || null;
  }
  setLiveStatus(g.id, m.id, 'Menyiapkan ' + m.name + '…');
  const siapRantai = await siapkanRelay(m, (teks) => setLiveStatus(g.id, m.id, teks));
  const wv = siapRantai.wv;
  const calib = siapRantai.calib;
  const sj = await Relay.sidikJariUntukPanen(wv, calib);
  if (sj.fingerprint && calib && (!calib.fingerprint || calib.fingerprint.anchorText !== sj.fingerprint.anchorText)) {
    calib.fingerprint = sj.fingerprint;
    calib.anchorText = sj.fingerprint.anchorText;
    delete calib.url;
    save();
  }
  const base = await Relay.readBaseline(wv, calib);
  const snap = await Relay.snapshotRows(wv, calib);
  const attRantai = lampiranAsal && lampiranAsal.attachment;
  const teksRantai = attRantai && attRantai.url && attRantai.sumber === 'drive'
    ? teksAntar + '\n\n' + labelJenisLampiran(attRantai) +
      ' terlampir di Google Drive: ' + attRantai.url : teksAntar;
  const kirimanRantai = teksDenganKonteksSkill(m, teksRantai);
  await Relay.sendWithRetry(wv, calib, kirimanRantai.teks, { nama: m.name, attachment: lampiranUntukRelay(lampiranAsal && lampiranAsal.attachment) });
  tandaiKonteksSkillTerkirim(m, kirimanRantai.hash);
  setLiveStatus(g.id, m.id, m.name + ' sedang menjawab (rantai)…');
  const diagR = {};
  const hasilRantai = await Promise.race([
    Relay.waitReplyDetail(wv, calib, { baseline: base.text, baselineNodeKey: base.nodeKey, timeout: 90000, sentText: kirimanRantai.teks, beforeRows: snap.rows, beforeMeta: snap.meta, diag: diagR, fingerprint: sj.fingerprint || null,
      onStatus: (kode) => setLiveStatus(g.id, m.id, teksStatusPanen(m, kode)) }),
    chain._janjiBatal
  ]);
  setLiveStatus(g.id, m.id, null);
  const balasan = hasilRantai ? await olahHasilBalasan(hasilRantai, m) : null;
  if (balasan && balasan.text) personalSeen[m.id] = balasan.text;
  return balasan;
}

async function jalankanRantaiRouter(g, grupMembers, repliesByMember, round, teksPemicu, repliesLampiranByMember) {
  // Benih: balasan ronde utama yang men-@ anggota LAIN. Balasan
  // tanpa @ = pesan lantai terbuka (desain 1.2): cukup tampil di
  // feed, tidak melahirkan rantai. Pindai berjalan melawan
  // SELURUH anggota grup (grupMembers), bukan hanya sasaran
  // ronde ini: pola mulai desain 1.5 adalah Bos men-@ Mate
  // saja, lalu balasan Mate yang men-@ anggota lainlah yang
  // melahirkan rantai — target rantai tidak boleh dibatasi
  // sasaran pesan pemicu.
  const benih = [];
  grupMembers.forEach((m) => {
    const teks = repliesByMember[m.id];
    if (!teks) return;
    const targets = routerScanMentions(teks, grupMembers, m.id);
    if (targets.length) benih.push({ dari: m, teks, targets, kedalaman: 1 });
  });
  if (!benih.length) return; // tidak ada @ -> tidak ada rantai, tidak ada catatan

  const judul = String(teksPemicu || '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'diskusi grup';
  const chain = routerBuatRantai(judul, Date.now());
  chain._janjiBatal = new Promise((resolve) => { chain._picuBatal = () => resolve(null); });
  rantaiAktifPerGrup[g.id] = { groupId: g.id, chain };
  renderRouterToggle();
  buatLiveRound(g, grupMembers, null);
  // Jejak awal untuk deteksi pengulangan: pesan pemicu + balasan
  // benih adalah pesan-pesan rantai pertama.
  routerNilaiBalasan(chain, null, String(teksPemicu || ''));
  benih.forEach((b) => {
    routerNilaiBalasan(chain, b.dari.id, b.teks);
    routerTandaiDiroute(chain, b.dari.id, b.teks);
  });
  catatSistemGrup(g, round, '🔀 Router: rantai "' + judul + '" mulai — balasan ber-@ diteruskan antar anggota berlabel pengirim (pengaman: maks ' + ROUTER_HOP_MAKS + ' lompatan / ' + ROUTER_ANTAR_MAKS + ' antar / 15 menit; ⏹ Hentikan rantai bisa memotong kapan saja).');
  setRelayStatus('Router: rantai "' + judul + '" berjalan…');

  const antrean = benih.slice();
  let sebabTutup = 'selesai';
  try {
    while (antrean.length) {
      if (chain.batal) { sebabTutup = chain.sebabBatal === 'bos' ? 'bos' : 'stop'; break; }
      const item = antrean.shift();
      const rencana = routerRencanaAntar(chain, item.kedalaman, item.targets.length, Date.now());
      if (!rencana.boleh) { sebabTutup = rencana.sebab; break; }
      chain.hop = Math.max(chain.hop, item.kedalaman);
      const targets = item.targets.slice(0, rencana.kuota);
      catatSistemGrup(g, round, '🔀 Router: balasan ' + item.dari.name + ' diteruskan ke ' + targets.map((t) => t.name).join(', ') + ' (lompatan ' + item.kedalaman + ' dari ' + ROUTER_HOP_MAKS + ').');
      let tutupPaksa = '';
      for (const target of targets) {
        if (chain.batal) { tutupPaksa = chain.sebabBatal === 'bos' ? 'bos' : 'stop'; break; }
        if (Date.now() - chain.lahirPada > ROUTER_UMUR_MAKS_MS) { tutupPaksa = 'umur'; break; }
        // Jeda antar antar (pengaman desain 5): >= 1,5 detik antar
        // dua antar global, >= 4 detik antar dua antar ke akun yang
        // sama — ritme manusiawi di akun teman + halaman tujuan
        // sempat stabil. Jeda pertama rantai bebas (belum ada antar).
        if (chain.antarTerakhirPada) {
          const jeda = Math.max(
            1500 - (Date.now() - chain.antarTerakhirPada),
            4000 - (Date.now() - (chain.antarKeAkun[target.id] || 0)),
            0
          );
          if (jeda > 0) await Promise.race([tungguMs(jeda), chain._janjiBatal]);
          if (chain.batal) { tutupPaksa = chain.sebabBatal === 'bos' ? 'bos' : 'stop'; break; }
        }
        const teksAntar = routerLabelPesan(g.name, item.dari.name, item.teks) + '\n\n' + routerEkorRantai(judul, item.kedalaman);
        const pingpong = routerCatatAntar(chain, item.dari.id, target.id, Date.now());
        let balasan = null;
        try {
          balasan = await jalanPerAgent(target, target.name + ' sedang menjawab (rantai)…',
            () => antarRantaiKeAnggota(g, target, teksAntar, chain, item.lampiran || (repliesLampiranByMember && repliesLampiranByMember[item.dari.id])),
            'rantai:' + g.id + ':' + round + ':' + target.id + ':' + chain.antarTotal);
        } catch (err) {
          setLiveStatus(g.id, target.id, null);
          tandaiIndikatorGagal(target, 'grup:' + g.id, g.id,
            target.name + ' gagal menjawab rantai sampai batas waktu.');
          balasan = null; // antar/panen cabang ini gagal: cabang selesai tanpa memaksa (best-effort, seperti diskusi)
        }
        if (chain.batal) { tutupPaksa = chain.sebabBatal === 'bos' ? 'bos' : 'stop'; break; }
        if (pingpong) { tutupPaksa = 'ping-pong'; break; }
        if (!balasan || (!balasan.text && !balasan.attachment)) continue;
        const teksBalasan = balasan.text || '';
        addMessageToState({ groupId: g.id, senderType: 'member', memberId: target.id, body: teksBalasan, round, verified: true, rantai: true, attachment: balasan.attachment || undefined, attachments: balasan.attachments });
        bunyiNotif(); // balasan rantai masuk feed -> bunyi notifikasi, sama seperti balasan lain
        save();
        renderGroupFeed();
        setRelayStatus('Balasan rantai ' + target.name + ' masuk ✓');
        if (routerNilaiBalasan(chain, target.id, teksBalasan)) { tutupPaksa = 'pengulangan'; break; }
        if (routerSudahDiroute(chain, target.id, teksBalasan)) continue; // idempoten (desain 1.4): pesan yang sama tidak pernah diantar dua kali
        routerTandaiDiroute(chain, target.id, teksBalasan);
        const targetsLanjut = routerScanMentions(teksBalasan, grupMembers, target.id);
        if (targetsLanjut.length) {
          antrean.push({ dari: target, teks: teksBalasan, lampiran: balasan, targets: targetsLanjut, kedalaman: item.kedalaman + 1 });
        }
      }
      if (tutupPaksa) { sebabTutup = tutupPaksa; break; }
      // Fan-out terpotong kuota antar total: rantai ditutup
      // dengan sebab itu sesudah target yang sempat diantar.
      if (rencana.kuota < item.targets.length) { sebabTutup = 'antar-total'; break; }
    }
  } finally {
    delete rantaiAktifPerGrup[g.id];
    renderRouterToggle();
    renderGroupFeed();
  }
  // Setiap penutupan rantai meninggalkan catatan sebabnya di
  // feed (desain 2) — tidak ada rantai yang berhenti diam-diam.
  catatSistemGrup(g, round, routerCatatanTutup(sebabTutup, chain));
  setRelayStatus('Rantai router selesai. Lanjut menunggu pesan Bos berikutnya.');
}

/*
 * PANGGILAN KOORDINATOR (1.0.80). Bos menulis "@mate, panggil
 * agent elsa", Mate menjawab "@Elsa, dipanggil Bos", lalu Elsa
 * harus benar-benar menerima relay dan menjawab di grup.
 * Sebelumnya mention dalam balasan agent hanya teks, tidak
 * memicu apa pun selama router grup mati.
 *
 * Aturannya sempit supaya kuota tetap hemat: rantai hanya
 * lahir dari balasan koordinator, agent yang dipanggil boleh
 * memanggil satu agent berikutnya, batas dua agent yang
 * dipanggil dalam satu pesan Bos, agent yang sudah terlibat
 * tidak dipanggil lagi, agent lain diam total. Antar dan
 * panen memakai antarRantaiKeAnggota yang sama dengan router.
 */
async function jalankanPanggilanKoordinator(g, grupMembers, sasaranAwal,
    repliesByMember, round, teksBos, aturanGrup) {
  if (typeof AturanGrup === 'undefined') return;
  const antrean = (sasaranAwal || [])
    .filter((m) => repliesByMember[m.id])
    .map((m) => ({ dari: m, teks: repliesByMember[m.id], awal: true }));
  if (!antrean.length) return;
  const riwayatPanggilan = [];
  let jumlahDipanggil = 0;
  const chain = routerBuatRantai('panggilan koordinator', Date.now());
  chain._janjiBatal = new Promise(() => {});
  buatLiveRound(g, grupMembers, null);
  while (antrean.length && jumlahDipanggil < AturanGrup.PANGGILAN_MAKS) {
    const item = antrean.shift();
    const targets = AturanGrup.rencanaPanggilan({
      pengirim: item.dari, teks: item.teks, members: grupMembers,
      riwayatPanggilan, jumlahDipanggil, awal: item.awal
    });
    for (const target of targets) {
      jumlahDipanggil += 1;
      riwayatPanggilan.push(item.dari.id + '>' + target.id + ':' +
        String(item.teks || '').replace(/\s+/g, ' ').trim().toLowerCase());
      setRelayStatus(item.dari.name + ' memanggil ' + target.name + '…');
      const isi = AturanGrup.teksPanggilan({
        pesanBos: teksBos, pengirim: item.dari, teksBalasan: item.teks
      });
      const tugasAktif = tugasDaftar().find((t) =>
        t.memberId === target.id && t.kolom === 'dikerjakan' && !t.dibatalkan);
      const teksAntar = AturanGrup.teksUntukAgent(isi, target, aturanGrup, {
        topik: g.topic || '',
        tugasAktif: tugasAktif ? tugasAktif.judul : ''
      });
      let balasan = null;
      try {
        balasan = await jalanPerAgent(target,
          target.name + ' sedang menjawab panggilan…',
          () => antarRantaiKeAnggota(g, target, teksAntar, chain, null),
          'panggilan:' + g.id + ':' + round + ':' + target.id);
      } catch (err) {
        setLiveStatus(g.id, target.id, null);
        tandaiIndikatorGagal(target, 'grup:' + g.id, g.id,
          target.name + ' gagal menjawab panggilan ' + item.dari.name + '.');
        catatSistemGrup(g, round, 'Panggilan ke ' + target.name +
          ' gagal diantar. Buka ruang akun ' + target.name +
          ', pastikan sudah login, lalu panggil lagi.');
      }
      if (!balasan || (!balasan.text && !balasan.attachment)) continue;
      addMessageToState({
        groupId: g.id, senderType: 'member', memberId: target.id,
        body: balasan.text || '', round, verified: true, rantai: true,
        attachment: balasan.attachment || undefined,
        attachments: balasan.attachments
      });
      bunyiNotif();
      save();
      renderGroupFeed();
      setRelayStatus('Balasan panggilan ' + target.name + ' masuk ✓');
      if (balasan.text) {
        antrean.push({ dari: target, teks: balasan.text, awal: false });
      }
    }
  }
  renderGroupFeed();
}

/*
 * ================= MODE HUB (1.0.25) =================
 * Perintah pemilik (2026-12-04 19:28–19:29): "sambungin
 * aplikasi ke hub ... biar aku bisa pantau langsung dari
 * aplikasi grup" + "aku bisa kirim pesan di grup tanpa harus
 * menunggu jawaban biar enak". Grup yang saklar Hub-nya
 * menyala (g.hubMode === true, bawaan MATI) menjadi jendela
 * hub tim yang sudah live (Cloudflare Worker + Supabase):
 *
 * - FEED membaca hub: riwayat penuh dimuat saat grup dibuka,
 *   lalu polling GET /messages?channel=<slug>&since=<id
 *   terakhir> tiap ±5 detik selama grup itu terbuka. Pesan
 *   tampil dengan nama tampil + avatar anggota dari data akun
 *   aplikasi (slug hub dicocokkan ke akun; pesan pemilik
 *   tampil sebagai Bos).
 * - KIRIM = POST /messages sebagai bos, NON-BLOCKING:
 *   composer dibersihkan seketika, pesan tampil optimistis,
 *   konfirmasi server menggantikannya; composer TIDAK PERNAH
 *   terkunci menunggu jawaban (antrean agent tidak disentuh).
 * - RELAY MATI di grup ini: antar/panen/ronde diskusi/router
 *   tidak berjalan — kirimGrup bercabang ke sini sebelum
 *   menyentuh mesin relay, dan renderGroupFeed bercabang ke
 *   renderHubFeed. Grup tanpa Mode hub: persis 1.0.24.
 *
 * Token hub dibaca dari state.settings.hubToken (diisi
 * pemilik sendiri sekali lewat Pengaturan; TIDAK ada token
 * apa pun di kode ini). Pesan hub TIDAK disalin ke
 * state.messages lokal — hub adalah sumber kebenarannya;
 * salinan lokal hanya hidup di hubFeeds selama aplikasi jalan.
 */
const hubFeeds = {}; // groupId -> { lastId, messages: [], sementara: [], galat: '' }

function hubModeAktif(g) {
  return !!(g && g.hubMode === true);
}

function hubSiap() {
  return !!(state && state.settings && state.settings.hubUrl && state.settings.hubToken);
}

function hubFeedGrup(groupId) {
  if (!hubFeeds[groupId]) hubFeeds[groupId] = { lastId: 0, messages: [], sementara: [], galat: '', reactions: {} };
  return hubFeeds[groupId];
}

async function hubMinta(path, options) {
  const base = String(state.settings.hubUrl || '').replace(/\/+$/, '');
  const res = await fetch(base + path, Object.assign({}, options || {}, {
    headers: Object.assign(
      { Authorization: 'Bearer ' + state.settings.hubToken },
      (options && options.headers) || {}
    )
  }));
  let data = null;
  try { data = await res.json(); } catch (e) { /* badan bukan JSON: data tetap null */ }
  if (!res.ok) throw new Error((data && data.error) || ('hub menjawab HTTP ' + res.status));
  return data;
}

const HUB_PROBE_MAKS = 8; // probe since naik maks sebelum menyerah ke galat asli
const HUB_SEMPIT_MAKS = 4; // putaran penyempitan biner ekor

async function hubAmbilSejak(slugChannel, since) {
  const data = await hubMinta(hubPathMessages(slugChannel, since));
  return (data && data.messages) || [];
}

/*
 * MUAT RIWAYAT AWAL (1.0.26, amendemen 3 — temuan lapangan:
 * GET transkrip TANPA `since` membalas 500 "Too many
 * subrequests" begitu channel berisi ±50+ pesan, karena
 * handler hub mengambil mention per pesan; kode hub TIDAK
 * diubah, obatnya di sisi aplikasi). Urutannya:
 * 1. Coba ambil penuh since=0 — channel di bawah batas
 *    hub lolos persis seperti 1.0.25.
 * 2. Bila error: FALLBACK paging ekor — probe `since` naik
 *    eksponensial (16, 32, 64, …) sampai satu jendela cukup
 *    kecil untuk lolos batas hub, lalu persempit biner di
 *    antara probe gagal terakhir dan yang lolos supaya
 *    ekor yang terpulihkan sebesar mungkin (tiap hasil
 *    digabung hubGabungPesan oleh pemanggil). Hasilnya
 *    ditandai terpotong=true: feed menampilkan catatan
 *    jujur bahwa yang tampil adalah pesan-pesan terakhir.
 *    Semua probe gagal -> galat asli dilempar (pemanggil
 *    menampilkannya sebagai galat hub seperti biasa).
 * Polling sesudah muat awal tidak terpengaruh: jendelanya
 * kecil secara alami (hanya pesan baru), tetap since biasa.
 */
async function hubMuatRiwayatAwal(g) {
  const slug = hubSlugChannel(g.name);
  try {
    const pesan = await hubAmbilSejak(slug, 0);
    // Tepat 200 = jendela server jenuh: mungkin masih ada
    // pesan sesudahnya — polling berikutnya mengambilnya
    // sebagai lanjutan; tandai terpotong dengan jujur.
    return { pesan, terpotong: pesan.length >= 200 };
  } catch (e) {
    let gagal = 0;
    let lolos = -1;
    let pesanLolos = null;
    let since = hubSinceProbeBerikut(0);
    for (let i = 0; i < HUB_PROBE_MAKS && lolos < 0; i++) {
      try {
        pesanLolos = await hubAmbilSejak(slug, since);
        lolos = since;
      } catch (e2) {
        gagal = since;
        since = hubSinceProbeBerikut(since);
      }
    }
    if (lolos < 0) throw e;
    for (let i = 0; i < HUB_SEMPIT_MAKS && !hubProbeSempitSelesai(gagal, lolos); i++) {
      const tengah = hubSinceSempit(gagal, lolos);
      try {
        pesanLolos = await hubAmbilSejak(slug, tengah);
        lolos = tengah;
      } catch (e3) {
        gagal = tengah;
      }
    }
    return { pesan: pesanLolos, terpotong: true };
  }
}

/* Satu putaran sinkron untuk satu grup: ambil pesan sesudah
 * lastId (sinkron pertama lastId=0 = riwayat penuh), gabung
 * tanpa dobel, dan gambar ulang bila grup itu sedang terbuka. */
async function hubSinkronGrup(g) {
  const feed = hubFeedGrup(g.id);
  const lastIdSebelum = feed.lastId;
  let masuk;
  if (lastIdSebelum === 0 && !feed.messages.length) {
    // Muat riwayat awal: ambil penuh, fallback paging ekor
    // bila channel sudah melewati batas ±50 pesan hub.
    const awal = await hubMuatRiwayatAwal(g);
    masuk = awal.pesan;
    if (awal.terpotong) feed.riwayatTerpotong = true;
  } else {
    const data = await hubMinta(hubPathMessages(hubSlugChannel(g.name), feed.lastId));
    masuk = (data && data.messages) || [];
  }
  const gabung = hubGabungPesan(feed.messages, masuk);
  const adaBaru = gabung.pesan.length !== feed.messages.length;
  feed.messages = gabung.pesan;
  feed.lastId = gabung.lastId;
  feed.galat = '';
  // REAKSI (1.0.30): satu GET gabungan per sinkron untuk
  // seluruh channel (bukan per pesan). Hub yang belum
  // di-upgrade membalas 404 di rute ini — ditelan diam-diam:
  // feed pesan tetap jalan persis seperti 1.0.29, chip
  // reaksi hanya tidak tampil.
  try {
    const rdata = await hubMinta('/reactions?channel=' + encodeURIComponent(hubSlugChannel(g.name)));
    feed.reactions = hubGabungReaksi((rdata && rdata.reactions) || []);
  } catch (e) { /* reaksi garnish: kegagalannya tidak menyentuh feed */ }
  if (adaBaru && gabung.pesan.length && gabung.pesan[gabung.pesan.length - 1].sender !== 'bos') bunyiNotif();
  // BEL OTOMATIS (1.0.26): pesan yang baru tiba pada sinkron
  // ini diproses bel — sinkron tambahan (lastIdSebelum > 0)
  // membunyikan bel; muat awal sesi (lastIdSebelum = 0,
  // riwayat penuh) hanya menandai id sebagai sudah diproses.
  const pesanBaru = gabung.pesan.filter((m) => m.id > lastIdSebelum);
  if (pesanBaru.length) hubProsesBel(g, pesanBaru, lastIdSebelum > 0);
  if (currentView === 'grup' && currentGroupId === g.id) renderGroupFeed();
  return feed;
}

/* Polling ±5 detik: hanya grup yang SEDANG TERBUKA yang
 * disinkronkan (grup hub lain menyusul saat dibuka). */
async function hubPollTick() {
  // Segarkan cache roster hub (1.0.31): hubAmbilRoster punya
  // cache ±30 detik sendiri, jadi panggilan tiap tick ini
  // murah; jalur sinkron grup di bawah TIDAK berubah.
  if (state) hubAmbilRoster().catch(() => { /* roster hanya pelengkap */ });
  if (!state || currentView !== 'grup' || currentGroupId == null) return;
  const g = groupById(currentGroupId);
  if (!g || !hubModeAktif(g) || !hubSiap()) return;
  try {
    await hubSinkronGrup(g);
  } catch (e) {
    hubFeedGrup(g.id).galat = e.message;
    if (currentView === 'grup' && currentGroupId === g.id) renderGroupFeed();
  }
  // BEL OTOMATIS (1.0.26): antrean bel yang tertahan
  // antrean agent tujuan dicoba lagi pada putaran polling ini.
  hubBelPompa().catch(() => { /* pompa tidak pernah melempar keluar */ });
}

/*
 * KIRIM HUB — non-blocking secara struktural: fungsi ini
 * membersihkan composer dan memasang pesan optimistis LALU
 * melepaskan POST-nya; tidak ada await yang menahan composer
 * (pemanggil kirimGrup tidak meng-await fungsi ini), tidak ada
 * antrean agent, tidak ada menunggu balasan siapa pun. POST gagal
 * -> pesan optimistis ditandai GAGAL di feed (tidak hilang
 * diam-diam) dan status di atas composer menyebut sebabnya.
 */
function kirimGrupHub(g, text, att, balas, dariProgram) {
  const input = $('#composer-input');
  // BERBAGI FILE (1.0.29): lampiran di atas 30 MB ditolak di
  // sini juga (penjaga kedua sesudah staging) — composer
  // TIDAK dibersihkan supaya pemilik bisa melepas lampiran
  // dan mencoba lagi.
  if (att && hubLampiranDitolak(att.size)) {
    setRelayStatus('Lampiran ditolak: ukuran ' + hubUkuranTampil(att.size) + ' melebihi batas 30 MB untuk Mode Hub. Lepas lampiran (tombol ✕) atau pilih file yang lebih kecil.');
    return;
  }
  if (!text && !att) return;
  if (dariProgram) fokusComposer(input);
  else kosongkanComposer('grup', g.id, input);
  closeMentionPopup();
  if (!dariProgram) {
    stagedAttachment = null;
    renderLampiranChip();
  }
  // BALAS-KUTIP (1.0.30): kutipan yang sedang terpasang ikut
  // terkirim sebagai reply_to; bar kutipan dibersihkan di
  // sini (titik yang sama dengan lampiran) — penolakan
  // ukuran di atas mempertahankan keduanya.
  const kutipan = (balas && balas.groupId === g.id) ? balas : null;
  if (kutipanComposer && kutipanComposer.groupId === g.id) {
    kutipanComposer = null;
    renderKutipanBar();
  }
  const feed = hubFeedGrup(g.id);
  const temp = { id: -Date.now(), sender: 'bos', senderName: state.owner.name, body: text, createdAt: new Date().toISOString(), _status: 'mengirim' };
  // Pratinjau optimistis memakai data URL lokal; begitu POST
  // server terkonfirmasi, pesan server (tautan hub) yang tampil.
  if (att) temp.attachment = { url: att.dataUrl, name: att.name, mime: att.mime, size: att.size || 0 };
  // Kutipan optimistis: strip dirender dari potret pesan
  // asal yang disimpan saat menu Balas dipilih.
  if (kutipan) {
    temp.replyTo = kutipan.id;
    temp._asal = { id: kutipan.id, sender: kutipan.sender, body: kutipan.body, attachment: kutipan.attachment || null };
  }
  feed.sementara.push(temp);
  feed.paksaBawah = true; // kiriman sendiri selalu melompat ke bawah (1.0.26)
  if (currentView === 'grup' && currentGroupId === g.id) renderGroupFeed();
  (async () => {
    let attachment = null;
    if (att) {
      // Unggah file BENERAN ke hub: POST /files membalas
      // tautan publiknya; pesan lalu membawa tautan itu.
      const berkas = hubBerkasDariDataUrl(att);
      if (!berkas) throw new Error('lampiran tidak terbaca sebagai data base64');
      const naik = await hubMinta('/files', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(berkas)
      });
      attachment = { url: naik.url, name: naik.name, mime: naik.mime, size: naik.size };
    }
    const kiriman = { channel: hubSlugChannel(g.name), body: text, attachment };
    if (kutipan) kiriman.reply_to = kutipan.id;
    const data = await hubMinta('/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(kiriman)
    });
    feed.sementara = feed.sementara.filter((t) => t !== temp);
    if (data && data.message) {
      const gabung = hubGabungPesan(feed.messages, [data.message]);
      feed.messages = gabung.pesan;
      feed.lastId = gabung.lastId;
    }
    feed.galat = '';
    if (currentView === 'grup' && currentGroupId === g.id) renderGroupFeed();
    // ANTAR-BANGUN (amendemen 1.0.25): bangunkan anggota lewat
    // chat terkuncinya supaya ia membaca + membalas di hub.
    // Kini berjalan SESUDAH POST terkonfirmasi (dan sesudah
    // unggah, supaya teks bangun membawa tautan file-nya —
    // hubTeksLampiran). Berjalan sendiri: composer tidak
    // pernah menunggunya.
    const isiBel = text + hubTeksLampiran(attachment);
    // BALAS-KUTIP (1.0.30): penulis pesan asal ikut
    // dibangunkan (hubSasaranBangun parameter ketiga).
    const penulisAsal = kutipan ? hubCariAnggota(kutipan.sender, state.members) : null;
    hubBangunkan(g, isiBel, penulisAsal);
  })().catch((e) => {
    temp._status = 'gagal';
    temp._galat = e.message;
    setRelayStatus('Pesan hub gagal terkirim: ' + e.message + ' — pesan ditandai GAGAL di feed; periksa alamat hub/token di Pengaturan.');
    if (currentView === 'grup' && currentGroupId === g.id) renderGroupFeed();
  });
}

/*
 * ANTAR-BANGUN (1.0.25, amendemen pemilik) — hub menyimpan
 * konteks + catatan bersama, tapi anggota tidak membuka hub
 * sendiri tanpa dibangunkan. Maka tiap kirim di grup Mode Hub
 * JUGA mengantar pesan penunjuk singkat (hubPesanBangun) ke
 * chat terkunci (Relay Grup) tiap anggota grup, lewat jalur
 * antar relay yang SUDAH ADA dan terbukti — pola antar router
 * 1.0.24 (penyiapan sidik jari untuk panen + Relay.
 * sendWithRetry), relay.js tidak berubah sama sekali.
 *
 * Aturan kerasnya:
 * - BEST-EFFORT per anggota: gagal di satu anggota tidak
 *   menggagalkan POST hub (POST-nya sudah jalan lebih dulu)
 *   dan tidak menyentuh composer.
 * - TANPA PANEN: antar ini kirim-saja — tidak ada waitReply,
 *   tidak ada ronde diskusi/router; feed grup tetap 100%
 *   dari hub.
 * - Anggota yang relay-nya belum dikonfigurasi atau chat-nya
 *   belum terkunci (tidak ada sidik jari tersimpan) DILEWATI
 *   diam-diam — feed hub tetap jalan untuknya.
 * - Antar-bangun masuk antrean agent tujuan (1.0.64):
 *   agent yang sedang menjawab mengantrekan antar ini,
 *   agent lain tetap dibangunkan bersamaan.
 */
function hubAntarBangun(m, teksBangun) {
  return jalanPerAgent(m, 'Mengirim ke ' + m.name + '…', async () => {
    const wv = ensureWebview(m);
    const calib = calibOf(m.id);
    await Relay.sidikJariUntukPanen(wv, calib);
    await Relay.sendWithRetry(wv, calib, teksBangun, { nama: m.name });
  }, 'hub-bangun:' + m.id + ':' + teksBangun);
}

function hubBangunkan(g, isiPesanTerkirim, penulisAsal) {
  const anggotaGrup = g.memberIds.map(memberById).filter(Boolean);
  // Konfirmasi kosong (1.0.27): kiriman pemilik yang isinya
  // hanya "Siap @luna" dkk. juga tidak membangunkan siapa
  // pun — anti-loop konfirmasi berlaku dua arah.
  if (hubKonfirmasiKosong(isiPesanTerkirim, anggotaGrup)) return;
  const teks = hubPesanBangun(isiPesanTerkirim, hubSlugChannel(g.name));
  // Aturan @ (amendemen 2, 1.0.26): pesan Bos ber-mention
  // hanya membangunkan yang disebut; tanpa mention semua.
  // Balas-kutip (1.0.30): penulis asal ikut dibangunkan.
  hubSasaranBangun(isiPesanTerkirim, anggotaGrup, penulisAsal || null).forEach((m) => {
    if (!isCalibrated(m.id)) return; // relay belum dikonfigurasi: lewati diam-diam
    if (!sidikJariCalib(calibOf(m.id))) return; // chat belum terkunci: lewati diam-diam
    const antar = hubAntarBangun(m, teks);
    if (antar) antar.catch(() => { /* best-effort: kegagalan satu anggota tidak berbunyi */ });
  });
}

/*
 * ================= BEL OTOMATIS (1.0.26) =================
 * Perintah pemilik (2026-12-04 19:57–19:58): "Pas di @ di
 * grup mereka langsung nyaut" — bel pintu harus bunyi juga
 * buat omongan ANGGOTA, bukan cuma kiriman pemilik. Maka:
 * polling hub grup Mode Hub yang sedang terbuka kini juga
 * memindai pesan anggota yang BARU tiba; yang me-mention
 * (@slug) anggota lain memicu BEL ke chat terkunci anggota
 * yang disebut — isi belnya pola antar-bangun yang sama,
 * labelnya nama pengirim anggota itu (hubPesanBel), diantar
 * lewat jalur yang sama persis (hubAntarBangun: penyiapan
 * sidik jari + Relay.sendWithRetry, best-effort, TANPA
 * panen). Rantai lalu jalan sendiri: Luna menulis + @mika
 * -> Mika kebangun, balas di hub + @luna balik -> Luna
 * kebangun lagi.
 *
 * Pengamannya:
 * - ANTI-LOOP struktural: bel TIDAK PERNAH ditulis ke hub
 *   oleh aplikasi (sama seperti antar-bangun) — bel hanya
 *   hidup di chat relay anggota; yang memicu bel berikutnya
 *   hanyalah tulisan anggota sendiri di hub.
 * - IDEMPOTEN persisten: id pesan yang sudah diproses
 *   dicatat di g.hubBelIds (objek grup di file data, lewat
 *   save()) — satu pesan tidak pernah membel dua kali,
 *   juga sesudah aplikasi ditutup-dibuka.
 * - MUAT AWAL TANPA BEL: sinkron pertama sesi (lastId 0 =
 *   riwayat penuh channel) hanya MENANDAI semua id sebagai
 *   sudah diproses — bel hanya untuk pesan yang benar-benar
 *   baru datang selagi grup itu dipoll. Pesan yang tiba
 *   selagi aplikasi tertutup / grup tidak dibuka tidak
 *   dibel menyusul (batas jujur, tertulis di README).
 * - ANTRE + JEDA: bel masuk antrean dan diantar satu-satu
 *   oleh hubBelPompa dengan jeda global 1,5 dtk + jeda per
 *   akun 4 dtk (angka jeda antar rantai yang sudah
 *   terbukti). Bel masuk antrean agent tujuan (1.0.64), jadi agent
 *   yang sedang menjawab tidak menahan bel agent lain
 *   dan webview yang sama tidak direbut di tengah ronde.
 * - Anggota belum terkalibrasi / chat belum terkunci
 *   dilewati diam-diam, persis antar-bangun 1.0.25.
 */
const hubBelAntrean = []; // { m, teks } — bel yang menunggu diantar
const hubBelAntarTerakhir = { global: 0, perAkun: {} };
let hubBelJalan = false;

async function hubBelPompa() {
  if (hubBelJalan) return;
  hubBelJalan = true;
  try {
    while (hubBelAntrean.length) {
      const item = hubBelAntrean[0];
      const jeda = Math.max(
        HUB_BEL_JEDA_GLOBAL_MS - (Date.now() - hubBelAntarTerakhir.global),
        HUB_BEL_JEDA_AKUN_MS - (Date.now() - (hubBelAntarTerakhir.perAkun[item.m.id] || 0)),
        0
      );
      if (jeda > 0) await tungguMs(jeda);
      hubBelAntrean.shift();
      hubBelAntarTerakhir.global = Date.now();
      hubBelAntarTerakhir.perAkun[item.m.id] = Date.now();
      const antarBel = hubAntarBangun(item.m, item.teks);
      if (antarBel) antarBel.catch(() => { /* best-effort: kegagalan satu anggota tidak berbunyi */ });
    }
  } finally {
    hubBelJalan = false;
  }
}

/* Proses sekelompok pesan yang baru tiba dari satu sinkron:
 * tandai semua id-nya di g.hubBelIds (persisten), dan bila
 * bunyikan=true (sinkron tambahan, bukan muat awal) antrekan
 * bel untuk sasaran deteksi hubDeteksiBel yang lolos syarat
 * relay (anggota grup ini + terkalibrasi + chat terkunci). */
function hubProsesBel(g, pesanBaru, bunyikan) {
  if (!pesanBaru || !pesanBaru.length) return;
  if (!Array.isArray(g.hubBelIds)) g.hubBelIds = [];
  const slugChannel = hubSlugChannel(g.name);
  let berubah = false;
  for (const msg of pesanBaru) {
    // BALAS-KUTIP (1.0.30): pesan asal dicari di feed grup
    // ini (sudah tergabung) supaya balasan ke pesan anggota
    // ikut membel penulis asalnya lewat hubDeteksiBel.
    const asal = msg && msg.replyTo
      ? hubCariPesan(hubFeedGrup(g.id).messages, msg.replyTo) || hubCariPesan(pesanBaru, msg.replyTo)
      : null;
    const target = bunyikan ? hubDeteksiBel(msg, state.members, g.hubBelIds, asal) : [];
    if (msg && typeof msg.id === 'number' && msg.id > 0 && g.hubBelIds.indexOf(msg.id) < 0) {
      g.hubBelIds.push(msg.id);
      berubah = true;
    }
    if (!target.length) continue;
    // Pesan ber-lampiran (1.0.29): teks bel menyertakan
    // tautan file-nya — anggota membukanya dari chat relay.
    const teks = hubPesanBel(hubNamaTampil(msg, state.members, state.owner.name), msg.body + hubTeksLampiran(msg.attachment), slugChannel);
    for (const m of target) {
      if (g.memberIds.indexOf(m.id) < 0) continue; // hanya anggota grup ini
      if (!isCalibrated(m.id)) continue; // relay belum dikonfigurasi: lewati diam-diam
      if (!sidikJariCalib(calibOf(m.id))) continue; // chat belum terkunci: lewati diam-diam
      hubBelAntrean.push({ m, teks });
    }
  }
  if (berubah) {
    if (g.hubBelIds.length > 300) g.hubBelIds = g.hubBelIds.slice(-300);
    save();
  }
  if (hubBelAntrean.length) hubBelPompa().catch(() => { /* pompa tidak pernah melempar keluar */ });
}

/* Pil "Pesan baru ↓" (1.0.26): hanya hidup di Mode Hub —
 * render relay tidak pernah menampilkannya, dan render
 * relay menyembunyikannya + mengosongkan pelacak render
 * hub supaya metrik scroll grup lain tidak terbawa. */
let hubFeedTerenderId = null; // groupId yang terakhir dirender renderHubFeed

function hubTampilkanPilBaru() {
  const pil = $('#btn-pesan-baru');
  if (pil) pil.classList.remove('hidden');
}

function hubSembunyikanPilBaru() {
  const pil = $('#btn-pesan-baru');
  if (pil) pil.classList.add('hidden');
}

function renderHubFeed(g) {
  const feedEl = $('#grup-feed');
  const feed = hubFeedGrup(g.id);
  // SCROLL (1.0.26): metrik scroll diukur SEBELUM isi feed
  // diganti — sesudah render, hubKeputusanScroll yang
  // menentukan ikut-ke-bawah vs tahan-posisi. Grup berganti
  // (atau render hub pertama sesi ini) selalu ke bawah;
  // kiriman user sendiri menandai feed.paksaBawah.
  const grupSama = hubFeedTerenderId === g.id;
  const sebelum = grupSama
    ? { scrollTop: feedEl.scrollTop, scrollHeight: feedEl.scrollHeight, clientHeight: feedEl.clientHeight }
    : null;
  const paksa = !grupSama || feed.paksaBawah === true;
  feed.paksaBawah = false;
  feedEl.innerHTML = '';
  const kartuSistem = (teks) => {
    const card = document.createElement('div');
    card.className = 'msg-card system';
    card.innerHTML = '<div>' + esc(teks) + '</div>';
    feedEl.appendChild(card);
  };
  if (!hubSiap()) {
    kartuSistem('🌐 Mode Hub menyala di grup ini, tapi alamat hub / token hub belum diisi. Buka "Pengaturan" di sidebar kiri bawah, isi token hub sekali, dan grup ini langsung membaca hub.');
  } else if (feed.galat) {
    kartuSistem('🌐 Hub belum terjangkau untuk grup ini: ' + feed.galat + ' — aplikasi mencoba lagi sendiri tiap ±5 detik selama grup ini terbuka.');
  }
  if (feed.riwayatTerpotong) {
    kartuSistem('🌐 Channel ini sudah panjang — hub hanya sanggup memberi ±50 pesan sekali ambil, jadi yang tampil di sini adalah ' + feed.messages.length + ' pesan terakhir. Riwayat yang lebih lama dari itu belum bisa dimuat dari hub.');
  }
  const semua = feed.messages.concat(feed.sementara);
  if (hubSiap() && !semua.length && !feed.galat) {
    kartuSistem('🌐 Terhubung ke hub (channel "' + hubSlugChannel(g.name) + '") — belum ada pesan di channel ini. Pesan pertamamu terkirim langsung ke hub.');
  }
  semua.forEach((msg) => {
    const card = document.createElement('div');
    card.className = 'msg-card';
    const ts = msg.createdAt ? new Date(msg.createdAt).getTime() : NaN;
    const jam = isFinite(ts) ? fmtTime(ts) : '';
    const status = msg._status === 'mengirim'
      ? '<span class="msg-verified">· mengirim…</span>'
      : msg._status === 'gagal'
        ? '<span class="msg-verified">· GAGAL terkirim' + (msg._galat ? ' (' + esc(msg._galat) + ')' : '') + '</span>'
        : '';
    if (msg._status === 'mengirim') card.classList.add('hub-pending');
    if (msg._status === 'gagal') card.classList.add('hub-failed');
    // REAKSI + BALAS-KUTIP (1.0.30): strip kutipan di atas
    // isi (asal dari feed atau potret optimistis _asal) dan
    // chip reaksi di bawah isi. Pesan server ber-id > 0
    // membawa data-msgid untuk menu + lompatan kutipan.
    const asalPesan = msg.replyTo ? (msg._asal || hubCariPesan(feed.messages, msg.replyTo)) : null;
    const stripKutipan = hubStripKutipanHtml(msg, asalPesan, state.members, state.owner.name);
    const chipReaksi = hubReaksiHtml(feed.reactions[msg.id] || [], state.members, state.owner.name, 'bos');
    if (typeof msg.id === 'number' && msg.id > 0) card.dataset.msgid = String(msg.id);
    if (msg.sender === 'bos') {
      card.classList.add('owner');
      card.style.setProperty('--warna-agent', warnaAgent(state.owner));
      card.innerHTML =
        '<div class="msg-head"><span class="avatar" style="' + avatarStyle(state.owner) + '">' + avatarInner(state.owner) + '</span>' +
        '<span class="msg-who"><span class="msg-name">' + esc(state.owner.name) + '</span>' +
        '<span class="msg-role">' + esc(state.owner.role || 'Pemilik') + '</span></span>' +
        '<span class="msg-time">' + jam + '</span>' + status + '</div>' +
        stripKutipan + '<div class="msg-body">' + hubLinkify(msg.body) + '</div>' + hubLampiranHtml(msg.attachment) + chipReaksi;
    } else {
      const m = hubCariAnggota(msg.sender, state.members);
      const tampil = m || { name: hubNamaTampil(msg, state.members, state.owner.name), color: '#555', photo: null };
      card.style.setProperty('--warna-agent', warnaAgent(tampil));
      card.innerHTML =
        '<div class="msg-head"><span class="avatar" style="' + avatarStyle(tampil) + '">' + avatarInner(tampil) + '</span>' +
        '<span class="msg-who"><span class="msg-name">' + esc(tampil.name) + '</span>' +
        '<span class="msg-role">' + esc(tampil.role || '') + '</span></span>' +
        '<span class="msg-time">' + jam + '</span>' + status + '</div>' +
        stripKutipan + '<div class="msg-body">' + hubLinkify(msg.body) + '</div>' + hubLampiranHtml(msg.attachment) + chipReaksi;
    }
    feedEl.appendChild(card);
    if (typeof msg.id === 'number' && msg.id > 0) ikatMenuPesanHub(card, g, msg);
  });
  const kartuSetujuHub = document.createElement('div');
  kartuSetujuHub.innerHTML = kartuPersetujuanHtml(null) + kartuPersetujuanToolHtml(null);
  while (kartuSetujuHub.firstChild) feedEl.appendChild(kartuSetujuHub.firstChild);
  ikatKartuPersetujuan(feedEl);
  ikatKartuPersetujuanTool(feedEl);
  // SCROLL (1.0.26): terapkan keputusan — 'bawah' melompat
  // ke pesan terbaru + pil hilang; 'tahan'/'tetap'
  // mengembalikan posisi persis ('tahan' + pil tampil).
  const adaBaru = semua.length > (feed.jmlTerender || 0);
  feed.jmlTerender = semua.length;
  const putusan = hubKeputusanScroll(sebelum, adaBaru, paksa);
  if (putusan === 'bawah') {
    feedEl.scrollTop = feedEl.scrollHeight;
    hubSembunyikanPilBaru();
  } else {
    feedEl.scrollTop = sebelum.scrollTop;
    if (putusan === 'tahan') hubTampilkanPilBaru();
  }
  hubFeedTerenderId = g.id;
  renderKutipanBar();
}

/*
 * ================= MENU PESAN + KUTIPAN (1.0.30) =================
 * Klik kanan / tahan pada balon pesan membuka menu kecil:
 * deretan emoji reaksi (Mode Hub), Balas, Salin, Bagikan.
 * - Mode Hub: Balas memasang KUTIPAN di atas composer —
 *   kiriman berikutnya membawa reply_to ke hub, dan
 *   penulis pesan asal ikut dibel/dibangunkan TANPA @
 *   (hubTargetBelBalasan + hubSasaranBangun).
 * - Mode relay: menu sebatas yang masuk akal — Salin,
 *   Bagikan (= salin; lampiran relay tidak punya tautan),
 *   dan Balas = menyisipkan @penulis ke composer. Reaksi
 *   TIDAK tersedia di relay (tidak ada server bersama) dan
 *   menu menyatakannya apa adanya.
 * Bagikan di mana pun = menyalin teks (+ tautan file bila
 * ada) ke clipboard — tidak ada lembar berbagi OS di sini.
 */
let kutipanComposer = null; // { groupId, id, sender, body, attachment } | null

function renderKutipanBar() {
  const bar = $('#kutipan-bar');
  if (!bar) return;
  const k = (kutipanComposer && kutipanComposer.groupId === currentGroupId) ? kutipanComposer : null;
  if (!k) { bar.classList.add('hidden'); bar.innerHTML = ''; return; }
  const nama = hubNamaTampil({ sender: k.sender }, state.members, state.owner.name);
  const isi = k.body || (k.attachment ? '[Lampiran: ' + (k.attachment.name || 'file') + ']' : '');
  bar.innerHTML = '<span class="kutipan-teks">↩ Membalas <b>' + esc(nama) + '</b>: ' + esc(hubPotongTeks(isi, 70)) + '</span>' +
    '<button type="button" class="mini-btn" id="btn-kutipan-lepas" title="Batalkan balasan">✕</button>';
  bar.classList.remove('hidden');
  const lepas = $('#btn-kutipan-lepas');
  if (lepas) lepas.addEventListener('click', () => { kutipanComposer = null; renderKutipanBar(); });
}

function pasangKutipanHub(g, msg) {
  kutipanComposer = {
    groupId: g.id, id: msg.id, sender: msg.sender,
    body: msg.body || '', attachment: msg.attachment || null
  };
  renderKutipanBar();
  const input = $('#composer-input');
  if (input) input.focus();
}

function salinKeClipboard(teks) {
  const t = String(teks || '');
  const selesai = () => setRelayStatus('Tersalin ke clipboard.');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(t).then(selesai).catch(() => salinKeClipboardCadangan(t, selesai));
  } else {
    salinKeClipboardCadangan(t, selesai);
  }
}

function salinKeClipboardCadangan(t, selesai) {
  const ta = document.createElement('textarea');
  ta.value = t;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); selesai(); } catch (e) { setRelayStatus('Gagal menyalin teks.'); }
  ta.remove();
}

/* Teks Bagikan Mode Hub: isi pesan + tautan file bila ada. */
function teksBagikanHub(msg) {
  return String(msg.body || '') + (msg.attachment && msg.attachment.url ? '\n' + msg.attachment.url : '');
}

function lompatKePesan(id) {
  const feedEl = $('#grup-feed');
  if (!feedEl) return;
  const target = feedEl.querySelector('.msg-card[data-msgid="' + Number(id) + '"]');
  if (!target) { setRelayStatus('Pesan asal tidak tampil di feed ini (riwayat terpotong).'); return; }
  target.scrollIntoView({ block: 'center', behavior: 'smooth' });
  target.classList.add('kedip');
  setTimeout(() => target.classList.remove('kedip'), 1600);
}

function tutupMenuPesan() {
  const menu = $('#pesan-menu');
  if (menu) { menu.classList.add('hidden'); menu.innerHTML = ''; }
}

function tampilkanMenuPesan(x, y) {
  const menu = $('#pesan-menu');
  if (!menu) return;
  menu.classList.remove('hidden');
  const r = menu.getBoundingClientRect();
  let left = x;
  let top = y;
  if (left + r.width > window.innerWidth - 8) left = window.innerWidth - r.width - 8;
  if (top + r.height > window.innerHeight - 8) top = window.innerHeight - r.height - 8;
  menu.style.left = Math.max(8, left) + 'px';
  menu.style.top = Math.max(8, top) + 'px';
}

function tambahItemMenu(menu, label, aksi) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'pm-item';
  b.textContent = label;
  b.addEventListener('click', aksi);
  menu.appendChild(b);
  return b;
}

/* Kirim/toggle reaksi Bos ke hub: optimistis dulu (chip
 * berubah seketika), jawaban server merekonsiliasi entri
 * emoji itu; gagal -> keadaan lokal dikembalikan + status
 * menyebut sebabnya. */
async function hubKirimReaksi(g, msg, emoji) {
  if (!hubSiap()) { setRelayStatus('Reaksi butuh Mode Hub tersambung (alamat hub / token hub).'); return; }
  const feed = hubFeedGrup(g.id);
  const sebelum = feed.reactions[msg.id] || [];
  feed.reactions[msg.id] = hubToggleReaksiLokal(sebelum, emoji, 'bos');
  if (currentView === 'grup' && currentGroupId === g.id) renderGroupFeed();
  try {
    const data = await hubMinta('/reactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message_id: msg.id, emoji })
    });
    const lain = (feed.reactions[msg.id] || []).filter((r) => r.emoji !== emoji);
    if (data && data.count > 0) lain.push({ emoji, members: (data.members || []).map(String) });
    feed.reactions[msg.id] = lain;
  } catch (e) {
    feed.reactions[msg.id] = sebelum;
    setRelayStatus('Reaksi gagal terkirim: ' + e.message + ' — hub mungkin belum di-upgrade reaksi (lihat DEPLOY.md hub).');
  }
  if (currentView === 'grup' && currentGroupId === g.id) renderGroupFeed();
}

function bukaMenuPesanHub(x, y, g, msg) {
  const menu = $('#pesan-menu');
  if (!menu) return;
  menu.innerHTML = '';
  const barisEmoji = document.createElement('div');
  barisEmoji.className = 'pm-emoji-row';
  HUB_EMOJI_REAKSI.forEach((emoji) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pm-emoji';
    b.textContent = emoji;
    b.title = 'Beri reaksi ' + emoji;
    b.addEventListener('click', () => { tutupMenuPesan(); hubKirimReaksi(g, msg, emoji); });
    barisEmoji.appendChild(b);
  });
  const barisIsi = document.createElement('div');
  barisIsi.className = 'pm-isi hidden';
  barisIsi.innerHTML = '<input type="text" class="pm-isi-input" maxlength="16" placeholder="Tempel emoji lain…"><button type="button" class="pm-isi-ok">Pakai</button>';
  const tambah = document.createElement('button');
  tambah.type = 'button';
  tambah.className = 'pm-emoji';
  tambah.textContent = '+';
  tambah.title = 'Emoji lain…';
  tambah.addEventListener('click', () => {
    barisIsi.classList.toggle('hidden');
    const inp = barisIsi.querySelector('.pm-isi-input');
    if (inp) inp.focus();
  });
  barisEmoji.appendChild(tambah);
  menu.appendChild(barisEmoji);
  menu.appendChild(barisIsi);
  const pakaiIsi = () => {
    const v = barisIsi.querySelector('.pm-isi-input').value.trim();
    if (!v) return;
    tutupMenuPesan();
    hubKirimReaksi(g, msg, v);
  };
  barisIsi.querySelector('.pm-isi-ok').addEventListener('click', pakaiIsi);
  barisIsi.querySelector('.pm-isi-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') pakaiIsi(); });
  tambahItemMenu(menu, '↩ Balas', () => { tutupMenuPesan(); pasangKutipanHub(g, msg); });
  tambahItemMenu(menu, '📋 Salin', () => { tutupMenuPesan(); salinKeClipboard(msg.body || ''); });
  tambahItemMenu(menu, '🔗 Bagikan', () => { tutupMenuPesan(); salinKeClipboard(teksBagikanHub(msg)); });
  tampilkanMenuPesan(x, y);
}

function bukaMenuPesanRelay(x, y, msg) {
  const menu = $('#pesan-menu');
  if (!menu) return;
  menu.innerHTML = '';
  if (msg.senderType === 'member') {
    const m = memberById(msg.memberId);
    if (m) {
      tambahItemMenu(menu, '↩ Balas (@' + m.name + ')', () => {
        tutupMenuPesan();
        const input = $('#composer-input');
        if (input) {
          if (!input.value.startsWith('@' + m.name)) input.value = '@' + m.name + ' ' + input.value;
          input.focus();
        }
      });
    }
  }
  tambahItemMenu(menu, '📋 Salin', () => { tutupMenuPesan(); salinKeClipboard(msg.body || ''); });
  tambahItemMenu(menu, '🔗 Bagikan', () => { tutupMenuPesan(); salinKeClipboard(msg.body || ''); });
  if (typeof DiscordKumpul !== 'undefined') {
    const kunci = DiscordKumpul.kunciChat('grup', msg.groupId);
    const sudah = DiscordKumpul.pesanTersimpan(dState(), kunci, msg.id);
    tambahItemMenu(menu, sudah ? '⚑ Lepas dari tersimpan' : '⚑ Simpan pesan', () => {
      tutupMenuPesan();
      const mDari = memberById(msg.memberId);
      DiscordKumpul.toggleSimpanPesan(dState(), {
        kunci, pesanId: msg.id,
        dari: msg.senderType === 'owner' ? state.owner.name : (mDari ? mDari.name : 'Agent'),
        isi: msg.body || '', ts: msg.ts
      });
      save(); renderDiscordDaftar();
    });
    tambahItemMenu(menu, '📌 Pin atau lepas pin chat', () => {
      tutupMenuPesan();
      DiscordKumpul.togglePin(dState(), kunci);
      save(); renderDiscordDaftar();
    });
    tambahItemMenu(menu, '● Tandai belum dibaca', () => {
      tutupMenuPesan();
      DiscordKumpul.tandaiBelumDibaca(dState(), kunci, 1);
      save(); renderDiscordDaftar();
    });
  }
  const catatan = document.createElement('div');
  catatan.className = 'pm-catatan';
  catatan.textContent = 'Reaksi emoji + balas-kutip hanya ada di grup Mode Hub.';
  menu.appendChild(catatan);
  tampilkanMenuPesan(x, y);
}

/* Pengikat menu pada satu balon Mode Hub: klik kanan +
 * tahan (klik-lama) membuka menu; strip kutipan melompat
 * ke pesan asal; chip reaksi men-toggle reaksi itu. */
function ikatMenuPesanHub(card, g, msg) {
  card.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    bukaMenuPesanHub(e.clientX, e.clientY, g, msg);
  });
  let tahanTimer = null;
  const batalTahan = () => { if (tahanTimer) { clearTimeout(tahanTimer); tahanTimer = null; } };
  card.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const x = e.clientX;
    const y = e.clientY;
    batalTahan();
    tahanTimer = setTimeout(() => { tahanTimer = null; bukaMenuPesanHub(x, y, g, msg); }, 550);
  });
  ['pointerup', 'pointercancel', 'pointermove', 'pointerleave'].forEach((ev) => card.addEventListener(ev, batalTahan));
  const strip = card.querySelector('.msg-quote');
  if (strip) strip.addEventListener('click', () => lompatKePesan(Number(strip.dataset.lompat)));
  card.querySelectorAll('.hub-reaksi-chip').forEach((chip) => {
    chip.addEventListener('click', () => hubKirimReaksi(g, msg, chip.dataset.reaksi));
  });
}

/* Pengikat menu pada satu balon relay: klik kanan saja
 * (feed relay dirender ulang oleh status hidup ronde —
 * klik-lama di sana lebih banyak ganggunya daripada
 * gunanya). */
function ikatMenuPesanRelay(card, msg) {
  card.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    bukaMenuPesanRelay(e.clientX, e.clientY, msg);
  });
}

function renderHubToggle() {
  const btn = $('#btn-hub');
  if (!btn || currentGroupId == null) return;
  const g = groupById(currentGroupId);
  btn.textContent = hubModeAktif(g) ? 'Hub: Nyala' : 'Hub: Mati';
}

/* ================= PROVIDER API + SKILL (1.0.36) =================
 * Provider OpenAI-compatible menjadi anggota grup sejajar akun
 * Muse. Panggilan HTTP dan vault API key hidup di proses main
 * (gateway.js); renderer hanya mengirim konfigurasi + pesan dan
 * menerima balasan. Skill.md dipasang per anggota: anggota API
 * menerimanya sebagai system prompt, akun Muse sebagai konteks
 * di awal pesan relay pertama sesudah skill berubah.
 */
function isApiMember(m) { return !!(m && m.kind === 'api'); }
function providerById(id) { return (state.providers || []).find((p) => p.id === id) || null; }
function providerUntukAnggota(m) { return isApiMember(m) ? providerById(m.providerId) : null; }
function skillById(id) { return (state.skills || []).find((s) => s.id === id) || null; }
function labelProvider(p) {
  if (!p) return 'Provider API';
  const preset = Gateway.presetById(p.preset);
  return preset.nama + (p.model ? ' · ' + (p.modelLabel || p.model) : ' · model belum dipilih');
}
/* Lampiran data URL sangat besar di riwayat lama membuat
 * startup berat dan renderer bisa gagal menggambar. Isi
 * berkas di atas batas ini dilepas, nama dan metadata tetap
 * tampil sebagai chip. Berkas aslinya tetap ada di ruang akun
 * atau Google Drive bila sudah tersimpan di sana. */
const LAMPIRAN_DATAURL_MAKS = 16 * 1024 * 1024;
function ringankanLampiran(att) {
  if (!att || typeof att !== 'object') return att;
  ['dataUrl', 'posterDataUrl'].forEach((kunci) => {
    if (typeof att[kunci] === 'string' && att[kunci].length > LAMPIRAN_DATAURL_MAKS) {
      delete att[kunci];
      att.perluDrive = true;
      att.catatanBesar = 'Lampiran besar diringankan dari riwayat lokal supaya aplikasi tetap ringan dibuka.';
    }
  });
  return att;
}
function ringankanPesan(msg) {
  if (!msg || typeof msg !== 'object') return msg;
  if (msg.attachment) ringankanLampiran(msg.attachment);
  if (Array.isArray(msg.attachments)) msg.attachments.forEach(ringankanLampiran);
  return msg;
}
function normalisasiStateBaru() {
  if (!state || typeof state !== 'object') state = {};
  if (!state.settings || typeof state.settings !== 'object') state.settings = { museUrl: 'https://muse.ai/' };
  if (typeof AturanGrup !== 'undefined') {
    state.settings.aturanGrup = AturanGrup.normalisasi(state.settings.aturanGrup);
  }
  if (!state.calibrations || typeof state.calibrations !== 'object') state.calibrations = {};
  const objekSaja = (x) => x && typeof x === 'object';
  state.members = (Array.isArray(state.members) ? state.members : []).filter(objekSaja);
  state.messages = (Array.isArray(state.messages) ? state.messages : []).filter(objekSaja).map(ringankanPesan);
  /* Riwayat lama yang sudah dobel dibersihkan saat aplikasi
   * dibuka, satu salinan dipertahankan (1.0.65). */
  if (typeof SidikPesan !== 'undefined') state.messages = SidikPesan.bersihkanDobel(state.messages);
  state.groups = (Array.isArray(state.groups) ? state.groups : []).filter(objekSaja);
  state.groups.forEach((g) => {
    if (!Array.isArray(g.memberIds)) g.memberIds = state.members.map((m) => m.id);
    g.memberIds = g.memberIds.filter((id) => state.members.some((m) => m.id === id));
    if (typeof g.name !== 'string' || !g.name) g.name = 'Grup Tim';
  });
  if (!state.groups.length) {
    state.groups = [{ id: 1, name: 'Grup Tim', topic: 'Koordinasi akun Muse', memberIds: state.members.map((m) => m.id) }];
  }
  if (!Array.isArray(state.archivedMembers)) state.archivedMembers = [];
  state.archivedMembers = state.archivedMembers.filter(objekSaja);
  state.providers = (Array.isArray(state.providers) ? state.providers : []).filter(objekSaja);
  state.skills = (Array.isArray(state.skills) ? state.skills : []).filter(objekSaja);
  /* Plugin MCP (1.0.68): data lama belum punya plugins,
   * dibuatkan contoh berkas lokal sekali. Daftar kosong
   * dihormati, contoh terhapus tidak muncul lagi sendiri. */
  if (!Array.isArray(state.plugins)) {
    state.plugins = [{
      id: 1, name: 'Berkas lokal', jenis: 'berkas', folder: '',
      enabled: true, tools: [], status: 'mati', statusPesan: '',
      terakhirTerhubung: 0, serverInfo: ''
    }];
  }
  state.plugins = state.plugins.map((x) => PluginMcp.normalisasiPlugin(x)).filter(Boolean);
  if (!Array.isArray(state.pluginLog)) state.pluginLog = [];
  state.pluginLog = state.pluginLog.filter(objekSaja).slice(-PluginMcp.MAKS_LOG);
  if (!Array.isArray(state.pluginApprovals)) state.pluginApprovals = [];
  state.pluginApprovals = state.pluginApprovals
    .map((x) => PluginMcp.normalisasiPersetujuan(x)).filter(Boolean);
  AgentKumpul.normalisasiKategori(state);
  if (typeof DiscordKumpul !== 'undefined') DiscordKumpul.pastikan(state);
  state.members.forEach((m) => {
    if (!m.kind) m.kind = 'muse';
    if (!Array.isArray(m.skillIds)) m.skillIds = [];
    if (!Array.isArray(m.pluginIds)) m.pluginIds = [];
    m.pluginIds = m.pluginIds.map(Number)
      .filter((id) => state.plugins.some((pl) => pl.id === id));
    if (typeof m.name !== 'string' || !m.name) m.name = 'Agent';
    if (typeof m.role !== 'string') m.role = '';
    AvatarRobot.normalisasi(m);
  });
  /* Humanizer bawaan (1.0.84): terpasang ke semua agent lama
   * dan baru, akun Muse dan Provider API. Agent yang dilepas
   * pemilik lewat Atur skill ditandai humanizerDilepas dan
   * pilihan itu dihormati di sini. */
  SkillMd.pastikanHumanizer(state);
  if (!state.owner) state.owner = { name: 'Bos', role: 'Pemilik', color: '#3e7cb1', photo: null };
  AvatarRobot.normalisasi(state.owner);
  if (!Array.isArray(state.projects) || !Array.isArray(state.reports)) {
    const contoh = Proyek.contohAwal(state.members);
    if (!Array.isArray(state.projects)) state.projects = contoh.projects;
    if (!Array.isArray(state.reports)) state.reports = contoh.reports;
  }
  state.projects = state.projects.map((x) => Proyek.normalisasiProyek(x, state.members));
  state.reports = state.reports.map((x) => Proyek.normalisasiLaporan(x));
  if (!Array.isArray(state.sessions)) state.sessions = [];
  state.sessions = state.sessions.map((x) => Sesi.normalisasiSesi(x, state.members));
  /* Kanban (1.0.66): data lama belum punya tasks, dibuatkan
   * contoh awal dari anggota yang ada supaya papan langsung
   * terbaca gunanya. Semua bisa diubah atau dihapus. */
  if (!Array.isArray(state.tasks)) {
    const idAgent = (i) => (state.members[i] ? state.members[i].id : null);
    state.tasks = [
      { id: 1, judul: 'Susun rencana kerja tim', memberId: idAgent(0), kolom: 'dikerjakan', kemajuan: 40, kemajuanTeks: 'Pembagian peran sudah disepakati di grup.', sumber: 'contoh' },
      { id: 2, judul: 'Riset bahan dan referensi', memberId: idAgent(1), kolom: 'belum', kemajuan: 0, kemajuanTeks: '', sumber: 'contoh' },
      { id: 3, judul: 'Periksa hasil sebelum diserahkan', memberId: idAgent(2), kolom: 'menunggu', kemajuan: 90, kemajuanTeks: 'Menunggu keputusan Bos.', sumber: 'contoh' }
    ].filter((t) => t.memberId != null);
  }
  state.tasks = state.tasks
    .filter((x) => x && typeof x === 'object')
    .map((x) => Kanban.normalisasiTugas(x, state.members, state.categories, state.projects));
  /* Kerapian papan (1.0.78): kartu tool lama dihapus dari
   * papan, kartu fragmen tanpa perintah Bos ditandai perlu
   * dibersihkan dan tidak dijalankan otomatis. */
  state.tasks = Kanban.migrasiKartuLama(state.tasks).tasks;
  if (!Array.isArray(state.rencanaTugas)) state.rencanaTugas = [];
  state.rencanaTugas = state.rencanaTugas
    .map((x) => Kanban.normalisasiRencana(x, state.members)).filter(Boolean);
  state.privateChats = Proyek.normalisasiChatPribadi(state.privateChats);
  Object.keys(state.privateChats || {}).forEach((kunci) => {
    const daftar = state.privateChats[kunci];
    if (Array.isArray(daftar)) {
      daftar.forEach(ringankanPesan);
      if (typeof SidikPesan !== 'undefined') {
        state.privateChats[kunci] = SidikPesan.bersihkanDobelPribadi(daftar, kunci);
      }
    }
  });
  if (!state.privatePending || typeof state.privatePending !== 'object') state.privatePending = {};
  if (!state.groupPending || typeof state.groupPending !== 'object') state.groupPending = {};
}
function anggotaDariProvider(p) {
  return state.members.find((m) => isApiMember(m) && m.providerId === p.id) || null;
}
function sinkronAnggotaProvider(p) {
  let m = anggotaDariProvider(p);
  if (!m) {
    m = {
      id: AgentKumpul.idBerikutAgent(state), name: p.name, role: labelProvider(p),
      color: PALETTE[state.members.length % PALETTE.length],
      kind: 'api', providerId: p.id, skillIds: [SkillMd.HUMANIZER_ID], categoryIds: [], photo: null, personaSent: true,
      avatar: AvatarRobot.bawaanUntuk({ id: AgentKumpul.idBerikutAgent(state), name: p.name, color: PALETTE[state.members.length % PALETTE.length] })
    };
    state.members.push(m);
  } else {
    m.name = p.name;
    m.role = labelProvider(p);
  }
  return m;
}
function renderProviderSidebar() {
  const wrap = $('#provider-list');
  if (!wrap) return;
  wrap.innerHTML = '';
  const providerTampil = (state.providers || []).filter(providerLolosFilter);
  providerTampil.forEach((p) => {
    const anggota = anggotaDariProvider(p);
    const btn = document.createElement('button');
    btn.className = 'side-item';
    btn.innerHTML = '<span class="group-icon nav-ikon-provider" style="width:30px;height:30px;flex-basis:30px" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2.8v5M15 2.8v5M6.5 7.8h11v3.4a5.5 5.5 0 0 1-11 0z"/><path d="M12 16.7v4.5"/></svg></span>' +
      '<span class="grow">' + esc(p.name) + '<span class="sub">' + esc(labelProvider(p)) + (p.enabled === false ? ' · nonaktif' : '') + '</span></span>';
    btn.addEventListener('click', () => { const a = anggotaDariProvider(p); if (a) openPribadi(a.id); else openProviderPage(); });
    wrap.appendChild(btn);
  });
  if (!(state.providers || []).length) {
    wrap.innerHTML = '<p class="side-desc">Belum ada provider. Klik + untuk menambah OpenRouter, Ollama, Custom, dan lainnya.</p>';
  } else if (!providerTampil.length) {
    wrap.innerHTML = '<p class="side-desc">Tidak ada Provider API pada kategori ' +
      esc(kategoriAktif() ? kategoriAktif().name : '') + '.</p>';
  }
}
function renderSkillSidebar() {
  const wrap = $('#skill-list');
  if (!wrap) return;
  wrap.innerHTML = '';
  (state.skills || []).forEach((s) => {
    const btn = document.createElement('button');
    btn.className = 'side-item';
    btn.innerHTML = '<span class="group-icon fi fi-rr-badge" style="width:30px;height:30px;flex-basis:30px;font-size:13px" aria-hidden="true"></span>' +
      '<span class="grow">' + esc(s.name) + '<span class="sub">' + esc(s.source === 'upload' ? 'Upload .md' : 'Manual') + (s.enabled === false ? ' · nonaktif' : '') + '</span></span>';
    btn.addEventListener('click', openSkillPage);
    wrap.appendChild(btn);
  });
  if (!(state.skills || []).length) {
    wrap.innerHTML = '<p class="side-desc">Belum ada skill. Klik + untuk upload atau buat manual.</p>';
  }
}
function openProviderPage() {
  renderProviderPage();
  showView('provider');
}
function openSkillPage() {
  renderSkillPage();
  showView('skill');
}
async function statusKeyTeks(p) {
  try {
    const st = await window.api.providerKeyStatus(p.id);
    if (!st.ada) return Gateway.presetById(p.preset).butuhKey ? 'API key belum tersimpan' : 'Tanpa API key';
    return st.terenkripsi ? 'API key tersimpan terenkripsi' : 'API key tersimpan, enkripsi sistem tidak tersedia di perangkat ini';
  } catch (err) {
    return 'Status API key tidak terbaca';
  }
}
function renderProviderPage() {
  const wrap = $('#provider-rows');
  if (!wrap) return;
  wrap.innerHTML = '';
  if (!(state.providers || []).length) {
    wrap.innerHTML = '<p class="empty-note">Belum ada provider. Tambah OpenRouter, OpenAI, Groq, DeepSeek, Gemini, Ollama, atau endpoint Custom OpenAI-compatible lain.</p>';
    return;
  }
  state.providers.forEach((p) => {
    const anggota = anggotaDariProvider(p);
    const grupAnggota = anggota ? state.groups.filter((g) => g.memberIds.includes(anggota.id)).map((g) => g.name) : [];
    const row = document.createElement('div');
    row.className = 'row-card' + (p.enabled === false ? ' off' : '');
    row.innerHTML =
      '<div class="row-main"><div class="row-title" style="display:flex;align-items:center;gap:10px">' + logoPluginHtml(p.katalogId, true) + esc(p.name) + '</div>' +
      '<div class="row-sub">' + esc(labelProvider(p)) + ' · ' + esc(p.baseUrl) + '</div>' +
      '<div class="row-sub"><span class="pill ' + (p.enabled === false ? '' : 'on') + '">' + (p.enabled === false ? 'Nonaktif' : 'Aktif') + '</span>' +
      '<span class="pill">' + (grupAnggota.length ? 'Anggota: ' + esc(grupAnggota.join(', ')) : 'Belum masuk grup') + '</span>' +
      '<span class="pill key-status">Memeriksa API key…</span></div></div>' +
      '<div class="row-actions">' +
      '<button class="btn ghost small act-skill">Atur skill</button>' +
      '<button class="btn ghost small act-toggle">' + (p.enabled === false ? 'Aktifkan' : 'Nonaktifkan') + '</button>' +
      '<button class="btn ghost small act-edit">Edit</button>' +
      '<button class="btn ghost small act-delete">Hapus</button></div>';
    statusKeyTeks(p).then((teks) => {
      const el = row.querySelector('.key-status');
      if (el) el.textContent = teks;
    });
    row.querySelector('.act-edit').addEventListener('click', () => promptProvider(p));
    const tombolToggle = row.querySelector('.act-toggle');
    if (tombolToggle) tombolToggle.addEventListener('click', () => {
      p.enabled = p.enabled === false;
      save(); renderSidebar(); renderHome(); renderProviderPage();
    });
    row.querySelector('.act-delete').addEventListener('click', () => confirmDeleteProvider(p));
    row.querySelector('.act-skill').addEventListener('click', () => {
      const m = sinkronAnggotaProvider(p);
      save(); renderSidebar();
      promptAturSkill(m);
    });
    wrap.appendChild(row);
  });
}
function promptProvider(existing) {
  const p = existing || { name: '', preset: 'openrouter', baseUrl: Gateway.presetById('openrouter').baseUrl, model: '', enabled: true };
  let daftarModelTes = [];
  const presetOptions = Gateway.PRESET.map((pr) =>
    '<option value="' + pr.id + '"' + (pr.id === p.preset ? ' selected' : '') + '>' + esc(pr.nama) + '</option>').join('');
  const grupOptions = state.groups.map((g) =>
    '<option value="' + g.id + '">' + esc(g.name) + '</option>').join('');
  openModal(existing ? 'Edit provider API' : 'Tambah provider API',
    '<label>Preset<select id="f-preset">' + presetOptions + '</select></label>' +
    '<p id="f-preset-catatan"></p>' +
    '<label>Nama tampil<input id="f-provider-nama" value="' + esc(p.name) + '" placeholder="mis. OpenRouter"></label>' +
    '<label>Base URL<input id="f-provider-url" value="' + esc(p.baseUrl) + '" placeholder="http://localhost:20128/v1"></label>' +
    '<label>API key<input id="f-provider-key" type="password" autocomplete="off" placeholder="' +
    (existing ? 'Biarkan kosong bila tidak diganti' : 'Tempel API key di sini bila provider membutuhkannya') + '"></label>' +
    '<label>Model<input id="f-provider-model" list="f-model-list" value="' + esc(p.model || '') + '" placeholder="Pilih dari tes koneksi atau ketik id model manual"></label>' +
    '<datalist id="f-model-list"></datalist>' +
    '<p id="f-provider-model-label"></p>' +
    '<div class="form-row provider-tes-row"><button type="button" class="btn ghost small" id="f-provider-tes">Tes koneksi</button>' +
    '<span class="test-status" id="f-provider-status"></span></div>' +
    '<div class="check-list provider-check-list">' +
    '<label class="check"><input type="checkbox" id="f-provider-aktif"' + (p.enabled === false ? '' : ' checked') + '> <span>Provider aktif</span></label>' +
    '<label class="check"><input type="checkbox" id="f-provider-grup" checked> <span>Tambahkan sebagai anggota grup</span></label></div>' +
    pemilihKategoriHtml(existing ? anggotaDariProvider(existing) : null) +
    '<label>Grup tujuan<select id="f-provider-grup-id">' + grupOptions + '</select></label>' +
    '<p>API key dikirim ke proses utama aplikasi dan disimpan terenkripsi di perangkat ini. Key tidak ditampilkan lagi sesudah disimpan.</p>',
    existing ? 'Simpan' : 'Tambah', () => {
      const modelInput = document.getElementById('f-provider-model');
      const cocokSimpan = Gateway.cocokkanModel(modelInput.value, daftarModelTes);
      if (cocokSimpan.model) {
        modelInput.value = cocokSimpan.model.id;
        modelInput.dataset.modelId = cocokSimpan.model.id;
        modelInput.dataset.modelLabel = cocokSimpan.model.label;
      }
      const hasil = Gateway.validasiProvider({
        name: fieldValue('f-provider-nama'),
        preset: fieldValue('f-preset'),
        baseUrl: fieldValue('f-provider-url'),
        model: fieldValue('f-provider-model'),
        modelLabel: (() => {
          const el = document.getElementById('f-provider-model');
          return el && el.dataset.modelId === el.value.trim() ? (el.dataset.modelLabel || '') : '';
        })(),
        enabled: document.getElementById('f-provider-aktif').checked
      });
      if (!hasil.ok) {
        setTimeout(() => openModal('Provider belum valid', '<p>' + esc(hasil.galat) + '</p>', 'Tutup', () => {}), 0);
        return;
      }
      const pilihanKategori = ambilPilihanKategori();
      const kategoriSiap = AgentKumpul.siapkanKategoriPilihan(
        state, pilihanKategori.categoryIds, pilihanKategori.kategoriBaru);
      if (!kategoriSiap.ok) {
        setTimeout(() => openModal('Kategori belum valid', '<p>' + esc(kategoriSiap.galat) + '</p>', 'Tutup', () => {}), 0);
        return;
      }
      const keyBaru = fieldValue('f-provider-key');
      const masukGrup = document.getElementById('f-provider-grup').checked;
      const grupId = Number(fieldValue('f-provider-grup-id'));
      let provider = existing;
      if (provider) Object.assign(provider, hasil.provider);
      else {
        provider = Object.assign({ id: nextId(state.providers) }, hasil.provider);
        state.providers.push(provider);
      }
      const anggota = sinkronAnggotaProvider(provider);
      anggota.categoryIds = kategoriSiap.categoryIds;
      if (masukGrup) {
        const g = groupById(grupId);
        if (g && !g.memberIds.includes(anggota.id)) g.memberIds.push(anggota.id);
      }
      save(); renderSidebar(); renderHome(); renderProviderPage();
      if (keyBaru) {
        window.api.providerSetKey(provider.id, keyBaru).then(() => {
          renderProviderPage();
        }).catch((err) => {
          openModal('API key gagal disimpan', '<p>' + esc(Gateway.pesanGalatBersih(err)) + '</p>', 'Tutup', () => {});
        });
      }
    });
  const presetEl = document.getElementById('f-preset');
  const catatanEl = document.getElementById('f-preset-catatan');
  const namaEl = document.getElementById('f-provider-nama');
  const urlEl = document.getElementById('f-provider-url');
  const tampilCatatan = () => {
    const preset = Gateway.presetById(presetEl.value);
    catatanEl.textContent = preset.catatan + (preset.butuhKey ? ' Provider ini membutuhkan API key.' : ' API key boleh kosong untuk preset ini.');
  };
  tampilCatatan();
  ikatPemilihKategori();
  presetEl.addEventListener('change', () => {
    const preset = Gateway.presetById(presetEl.value);
    tampilCatatan();
    if (preset.baseUrl) urlEl.value = preset.baseUrl;
    if (!namaEl.value.trim()) namaEl.value = preset.nama;
  });
  if (!existing && !namaEl.value) namaEl.value = Gateway.presetById(p.preset).nama;
  const modelElAwal = document.getElementById('f-provider-model');
  const labelModelEl = document.getElementById('f-provider-model-label');
  const tampilLabelModel = () => {
    const id = modelElAwal.value.trim();
    const label = modelElAwal.dataset.modelId === id ? (modelElAwal.dataset.modelLabel || '') : '';
    labelModelEl.textContent = label && label !== id
      ? 'Nama tampil: ' + label + '. Id yang dikirim ke provider: ' + id + '.'
      : 'Kolom ini menyimpan id model yang dikirim ke provider. Nama tampil muncul sesudah Tes koneksi.';
  };
  if (p.model && p.modelLabel) {
    modelElAwal.dataset.modelId = p.model;
    modelElAwal.dataset.modelLabel = p.modelLabel;
  }
  tampilLabelModel();
  modelElAwal.addEventListener('input', tampilLabelModel);
  document.getElementById('f-provider-tes').addEventListener('click', async () => {
    const status = document.getElementById('f-provider-status');
    status.textContent = 'Menghubungi provider…';
    try {
      const hasil = await window.api.providerTest({
        id: existing ? existing.id : 0,
        baseUrl: fieldValue('f-provider-url'),
        model: fieldValue('f-provider-model')
      }, fieldValue('f-provider-key'));
      const models = (hasil.models || []).map((m) => typeof m === 'string' ? { id: m, label: m } : m);
      daftarModelTes = models;
      const list = document.getElementById('f-model-list');
      list.innerHTML = models.map((m) => '<option value="' + esc(m.id) + '" label="' + esc(m.label) + '"></option>').join('');
      const modelEl = document.getElementById('f-provider-model');
      const cocok = Gateway.cocokkanModel(modelEl.value, models);
      let catatan = '';
      if (cocok.model) {
        if (cocok.berubah) catatan = ' Model tersimpan "' + modelEl.value.trim() + '" diganti ke id "' + cocok.model.id + '". Klik Simpan untuk menyimpan perbaikan ini.';
        modelEl.value = cocok.model.id;
        modelEl.dataset.modelId = cocok.model.id;
        modelEl.dataset.modelLabel = cocok.model.label;
      } else if (!modelEl.value.trim() && models.length) {
        modelEl.value = models[0].id;
        modelEl.dataset.modelId = models[0].id;
        modelEl.dataset.modelLabel = models[0].label;
      } else {
        delete modelEl.dataset.modelId;
        delete modelEl.dataset.modelLabel;
      }
      tampilLabelModel();
      status.textContent = 'Terhubung. ' + models.length + ' model ditemukan, pilih nama tampilnya di kolom Model.' + catatan;
    } catch (err) {
      status.textContent = 'Gagal: ' + Gateway.pesanGalatBersih(err);
    }
  });
}
function confirmDeleteProvider(p) {
  openModal('Hapus provider API',
    '<p>Hapus <b>' + esc(p.name) + '</b>? Anggota API-nya keluar dari semua grup dan API key tersimpannya ikut dihapus dari perangkat ini.</p>',
    'Hapus', () => {
      const anggota = anggotaDariProvider(p);
      if (anggota) {
        hapusAgentDesktop(anggota);
      } else {
        state.providers = state.providers.filter((x) => x.id !== p.id);
        save(); renderSidebar(); renderHome(); renderProviderPage();
        window.api.providerDeleteKey(p.id).catch(() => {});
      }
    });
}
function renderSkillPage() {
  const wrap = $('#skill-rows');
  if (!wrap) return;
  wrap.innerHTML = '';
  if (!(state.skills || []).length) {
    wrap.innerHTML = '<p class="empty-note">Belum ada skill. Upload berkas .md atau buat manual, lalu pasang ke anggota.</p>';
    return;
  }
  state.skills.forEach((s) => {
    const pemakai = state.members.filter((m) => (m.skillIds || []).includes(s.id)).map((m) => m.name);
    const row = document.createElement('div');
    row.className = 'row-card' + (s.enabled === false ? ' off' : '');
    row.innerHTML =
      '<div class="row-main"><div class="row-title">' + esc(s.name) + '</div>' +
      '<div class="row-sub">' + esc(s.description || 'Tanpa deskripsi') + '</div>' +
      '<div class="row-sub"><span class="pill ' + (s.enabled === false ? '' : 'on') + '">' + (s.enabled === false ? 'Nonaktif' : 'Aktif') + '</span>' +
      '<span class="pill">' + (s.bawaan ? 'Bawaan' : (s.source === 'upload' ? 'Upload .md' : 'Manual')) + '</span>' +
      '<span class="pill">' + Math.max(1, Math.round(SkillMd.ukuranByte(s.content) / 1024)) + ' KB</span>' +
      '<span class="pill">' + (pemakai.length ? 'Dipakai: ' + esc(pemakai.join(', ')) : 'Belum dipasang') + '</span></div></div>' +
      '<div class="row-actions">' +
      '<button class="btn ghost small act-lihat">Lihat isi</button>' +
      (s.bawaan ? '' :
        '<button class="btn ghost small act-toggle">' + (s.enabled === false ? 'Aktifkan' : 'Nonaktifkan') + '</button>' +
        '<button class="btn ghost small act-edit">Edit</button>' +
        '<button class="btn ghost small act-delete">Hapus</button>') + '</div>';
    const tombolEdit = row.querySelector('.act-edit');
    if (tombolEdit) tombolEdit.addEventListener('click', () => promptSkill(s));
    row.querySelector('.act-lihat').addEventListener('click', () => {
      openModal('Skill: ' + s.name,
        '<label>Isi skill<textarea class="skill-editor" readonly>' + esc(s.content) + '</textarea></label>',
        'Tutup', () => {});
    });
    const tombolToggle = row.querySelector('.act-toggle');
    if (tombolToggle) tombolToggle.addEventListener('click', () => {
      s.enabled = s.enabled === false;
      save(); renderSidebar(); renderHome(); renderSkillPage();
    });
    const tombolHapus = row.querySelector('.act-delete');
    if (tombolHapus) tombolHapus.addEventListener('click', () => {
      openModal('Hapus skill',
        '<p>Hapus skill <b>' + esc(s.name) + '</b>? Skill ini lepas dari semua anggota.</p>',
        'Hapus', () => {
          state.skills = state.skills.filter((x) => x.id !== s.id);
          state.members.forEach((m) => { m.skillIds = (m.skillIds || []).filter((id) => id !== s.id); });
          save(); renderSidebar(); renderHome(); renderSkillPage();
        });
    });
    wrap.appendChild(row);
  });
}
function promptSkill(existing, isiAwal, sumberAwal) {
  const isi = existing ? existing.content
    : (isiAwal != null ? isiAwal : '---\nname: skill-baru\ndescription: Keterangan singkat skill ini\n---\n\n# Skill Baru\n\nTulis instruksi untuk anggota di sini.\n');
  openModal(existing ? 'Edit skill' : 'Buat skill manual',
    '<p>Nama dan deskripsi dibaca dari frontmatter <b>name</b> dan <b>description</b> bila ada, selain itu dari judul pertama. Batas isi 200 KB.</p>' +
    '<label>Isi skill Markdown<textarea id="f-skill-isi" class="skill-editor">' + esc(isi) + '</textarea></label>' +
    '<p class="test-status" id="f-skill-status"></p>',
    existing ? 'Simpan' : 'Buat skill', () => {
      const teks = document.getElementById('f-skill-isi').value;
      const valid = SkillMd.validasiSkill(teks);
      if (!valid.ok) {
        setTimeout(() => openModal('Skill belum valid', '<p>' + esc(valid.galat) + '</p>', 'Tutup', () => {}), 0);
        return;
      }
      const terbaca = SkillMd.parseSkill(teks, existing ? existing.name : 'skill-manual.md');
      if (existing) {
        existing.name = terbaca.name;
        existing.description = terbaca.description;
        existing.content = teks;
        existing.updatedAt = Date.now();
      } else {
        state.skills.push({
          id: nextId(state.skills), name: terbaca.name, description: terbaca.description,
          content: teks, source: sumberAwal || 'manual', enabled: true, updatedAt: Date.now()
        });
      }
      save(); renderSidebar(); renderHome(); renderSkillPage();
    });
}
function prosesUploadSkill(file) {
  if (!file) return;
  if (file.size > SkillMd.UKURAN_MAKS) {
    openModal('Skill terlalu besar', '<p>Berkas ' + esc(file.name) + ' berukuran ' + Math.round(file.size / 1024) + ' KB, batasnya 200 KB.</p>', 'Tutup', () => {});
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const teks = String(reader.result || '');
    const valid = SkillMd.validasiSkill(teks);
    if (!valid.ok) {
      openModal('Skill belum valid', '<p>' + esc(valid.galat) + '</p>', 'Tutup', () => {});
      return;
    }
    const terbaca = SkillMd.parseSkill(teks, file.name);
    state.skills.push({
      id: nextId(state.skills), name: terbaca.name, description: terbaca.description,
      content: teks, source: 'upload', enabled: true, updatedAt: Date.now()
    });
    save(); renderSidebar(); renderHome(); renderSkillPage();
  };
  reader.readAsText(file);
}
function promptAturSkill(m) {
  if (!m) return;
  if (!(state.skills || []).length) {
    openModal('Atur skill ' + m.name,
      '<p>Belum ada skill. Upload berkas .md atau buat manual dulu di menu Skill.</p>',
      'Buka menu Skill', () => openSkillPage());
    return;
  }
  const daftar = state.skills.map((s) =>
    '<label class="check"><input type="checkbox" class="f-skill-pilih" value="' + s.id + '"' +
    ((m.skillIds || []).includes(s.id) ? ' checked' : '') + '> <span><b>' + esc(s.name) + '</b>' +
    (s.enabled === false ? ' (nonaktif)' : '') + '<br>' + esc(s.description || '') + '</span></label>').join('');
  openModal('Atur skill ' + m.name,
    '<p>Pilih skill yang dipakai ' + esc(m.name) + '. ' +
    (isApiMember(m)
      ? 'Isi skill aktif dikirim sebagai system prompt pada tiap panggilan API.'
      : 'Konteks skill ditempel di awal pesan grup berikutnya, lalu hanya dikirim ulang bila skill berubah atau kamu menekan Kirim ulang skill.') +
    '</p><div class="check-list">' + daftar + '</div>',
    'Simpan', () => {
      m.skillIds = Array.from(document.querySelectorAll('.f-skill-pilih:checked'))
        .map((el) => (el.value === SkillMd.HUMANIZER_ID ? el.value : Number(el.value)));
      SkillMd.aturPilihanHumanizer(m, m.skillIds.includes(SkillMd.HUMANIZER_ID));
      save(); renderSidebar(); renderHome();
      if (currentView === 'skill') renderSkillPage();
    });
}
/* ================= Plugin MCP (1.0.68) =================
 * Menu Plugin, izin per agent, eksekusi tool, persetujuan
 * tool pengubah data, dan log pemakaian. Klien MCP dan
 * rahasia variabel lingkungan hidup di proses main. */
function pluginDaftar() {
  return state && Array.isArray(state.plugins) ? state.plugins : [];
}
function pluginById(id) {
  return pluginDaftar().find((p) => p.id === Number(id)) || null;
}
function labelJenisPlugin(p) {
  if (p.jenis === 'drive') return 'Google Drive tertaut';
  if (p.jenis === 'http') return 'Remote HTTP';
  if (p.jenis === 'berkas') return 'Berkas lokal contoh';
  return 'Lokal stdio';
}
function labelStatusPlugin(p) {
  if (p.enabled === false) return 'Nonaktif';
  if (p.status === 'menunggu-masuk') return 'Menunggu masuk';
  if (p.status === 'perlu-masuk') return 'Perlu masuk';
  if (p.status === 'perlu-token') return 'Perlu token';
  if (p.status === 'terhubung') return 'Terhubung';
  if (p.status === 'galat') return 'Gagal terhubung';
  return 'Mati';
}
/* Logo katalog digambar vektor lokal sederhana dengan warna
 * merek tiap layanan (1.0.74), tanpa berkas gambar luar. */
function logoPluginSvg(id) {
  const bentuk = {
    'berkas-lokal': '<path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" fill="currentColor"/>',
    github: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M8.5 20c.6-1.6.5-2.6.4-4M15.5 20c-.6-1.6-.5-2.6-.4-4M9 10.5h.01M15 10.5h.01" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    notion: '<path d="M6 4h9l3 3v13H6z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9.5 17V8l5 7V8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    linear: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M6 15.5 15.5 6M8.5 18 18 8.5M5 12.5 12.5 5" stroke="currentColor" stroke-width="2"/>',
    slack: '<path d="M9 4v16M15 4v16M4 9h16M4 15h16" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
    gmail: '<rect x="3.5" y="6" width="17" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="m4.5 7.5 7.5 6 7.5-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
    exa: '<circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="m15 15 5 5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
    vercel: '<path d="M12 5 21 20H3z" fill="currentColor"/>',
    sentry: '<path d="M12 3.5 20 6v6c0 4.5-3.4 7.4-8 8.5C7.4 19.4 4 16.5 4 12V6z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="11.5" r="2.6" fill="currentColor"/>',
    'google-calendar': '<rect x="4" y="5" width="16" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 10h16M8 3v4M16 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><text x="12" y="17.5" text-anchor="middle" font-size="7" font-weight="700" fill="currentColor">31</text>',
    'google-drive': '<path d="M9 4h6l5 9-3 5H7L4 13z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M4 13h16M9 4l5 9M15 4l-5 9" stroke="currentColor" stroke-width="1.6"/>',
    atlassian: '<path d="M12 4 20 19h-4.5L12 12l-3.5 7H4z" fill="currentColor"/>',
    asana: '<circle cx="12" cy="7.5" r="3" fill="currentColor"/><circle cx="6.5" cy="16" r="3" fill="currentColor"/><circle cx="17.5" cy="16" r="3" fill="currentColor"/>',
    monday: '<circle cx="6" cy="15" r="3.2" fill="currentColor"/><path d="M12 19V8l6 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
    clickup: '<path d="M5 15a7 7 0 0 1 14 0" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="m8 19 4-6 4 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
    cloudflare: '<path d="M7 18a4.5 4.5 0 1 1 .8-8.9A6 6 0 0 1 19 11a3.8 3.8 0 0 1-1 7.5z" fill="currentColor"/>',
    'hugging-face': '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="9" cy="10" r=".6" fill="currentColor"/><circle cx="15" cy="10" r=".6" fill="currentColor"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    neon: '<path d="M6 19V6l12 13V6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
    posthog: '<path d="M5 19V9M12 19V5M19 19v-8" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
    zapier: '<path d="M13 3 5 13h5l-1 8 8-10h-5z" fill="currentColor"/>'
  };
  return '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    (bentuk[id] || '<path d="M9 3.5h6v3.2a2.3 2.3 0 1 0 3.2 2.3H21v6h-3.2a2.3 2.3 0 1 0-2.3 3.2v2.3H9v-2.3A2.3 2.3 0 1 0 6.8 15H3.5V9h3.3A2.3 2.3 0 1 0 9 6.7z" fill="none" stroke="currentColor" stroke-width="1.8"/>') +
    '</svg>';
}
function logoPluginHtml(katalogId, kecil) {
  const k = PluginMcp.katalogById(katalogId);
  const warna = k ? k.warna : '#0e7c86';
  return '<span class="plugin-logo' + (kecil ? ' plugin-logo-kecil' : '') +
    '" style="background:' + warna + '" aria-hidden="true">' +
    logoPluginSvg(katalogId) + '</span>';
}
function pluginKatalogTerpasang(k) {
  return pluginDaftar().find((p) => p.katalogId === k.id) ||
    (k.id === 'berkas-lokal'
      ? pluginDaftar().find((p) => p.jenis === 'berkas')
      : pluginDaftar().find((p) => p.name.toLowerCase() === k.name.toLowerCase() &&
          k.alamat && p.alamat === k.alamat)) || null;
}
async function hubungkanKatalog(k, tombol) {
  let p = pluginKatalogTerpasang(k);
  if (!p) {
    p = Object.assign(
      { id: nextId(pluginDaftar()), tools: [], status: 'mati', statusPesan: '',
        terakhirTerhubung: 0, serverInfo: '', alamatMasuk: '' },
      PluginMcp.pluginDariKatalog(k));
    state.plugins.push(p);
    save(); renderSidebar();
  }
  if (p.jenis === 'drive') { await hubungkanDriveKatalog(p, tombol); return; }
  if (p.status === 'perlu-token') { renderPluginPage(); return; }
  if (p.status === 'perlu-masuk') { masukPlugin(p); return; }
  if (p.status === 'menunggu-masuk') return;
  if ((p.jenis === 'berkas' && !p.folder) || (p.jenis === 'http' && !p.alamat)) {
    promptPlugin(p, k.petunjuk || '');
    return;
  }
  await hubungkanPlugin(p, tombol);
}
const pluginMasukDibatalkan = new Set();
function selesaiHasilHubungkan(p, hasil) {
  if (hasil && hasil.perluTokenManual) {
    p.status = 'perlu-token';
    p.statusPesan = hasil.pesan || '';
    return;
  }
  if (hasil && hasil.perluMasuk) {
    p.status = 'menunggu-masuk';
    p.statusPesan = 'Selesaikan masuk di browser.';
    return;
  }
  p.tools = (hasil && hasil.tools) || [];
  p.serverInfo = (hasil && hasil.serverInfo) || '';
  p.status = 'terhubung';
  p.statusPesan = '';
  p.alamatMasuk = '';
  p.terakhirTerhubung = Date.now();
}
async function masukPlugin(p) {
  pluginMasukDibatalkan.delete(p.id);
  p.status = 'menunggu-masuk';
  p.statusPesan = 'Selesaikan masuk di browser.';
  save(); renderSidebar(); renderPluginPage();
  try {
    const hasil = await window.api.pluginMasuk(p);
    if (pluginMasukDibatalkan.has(p.id)) return;
    selesaiHasilHubungkan(p, hasil);
  } catch (err) {
    if (pluginMasukDibatalkan.has(p.id)) return;
    p.status = 'galat';
    p.statusPesan = Gateway.pesanGalatBersih(err);
  }
  save(); renderSidebar(); renderPluginPage();
}
async function batalMasukPlugin(p) {
  pluginMasukDibatalkan.add(p.id);
  try { await window.api.pluginMasukBatal(p.id); } catch (err) { /* status tetap */ }
  p.status = 'mati';
  p.statusPesan = '';
  p.alamatMasuk = '';
  save(); renderSidebar(); renderPluginPage();
}
async function simpanTokenManualPlugin(p, kolom) {
  const token = kolom ? kolom.value.trim() : '';
  if (!token) { if (kolom) kolom.focus(); return; }
  try {
    await window.api.pluginTokenManual(p.id, token);
    kolom.value = '';
    p.status = 'mati';
    p.statusPesan = '';
    save();
    await hubungkanPlugin(p, null);
  } catch (err) {
    p.status = 'perlu-token';
    p.statusPesan = Gateway.pesanGalatBersih(err);
    save(); renderSidebar(); renderPluginPage();
  }
}
if (window.api && window.api.onPluginMasukDimulai) {
  window.api.onPluginMasukDimulai((isi) => {
    const p = pluginById(isi && isi.pluginId);
    if (!p || pluginMasukDibatalkan.has(p.id)) return;
    p.status = 'menunggu-masuk';
    p.statusPesan = 'Selesaikan masuk di browser.';
    save(); renderSidebar();
    if (currentView === 'plugin') renderPluginPage();
  });
}
/* Google Drive memakai tautan OAuth yang sudah ada di
 * Pengaturan. Belum tertaut berarti alur masuk Google yang
 * sama dijalankan dari kartu ini. */
async function hubungkanDriveKatalog(p, tombol) {
  let status = null;
  try { status = await window.api.driveStatus(); } catch (err) { status = null; }
  if (status && status.tertaut) { await hubungkanPlugin(p, tombol); return; }
  if (!status || !status.kredensialAda) {
    openModal('Google Drive belum siap',
      '<p>Isi client ID dan client secret Google dulu di Pengaturan bagian Google Drive, lalu tekan Hubungkan lagi di sini. Sesudah tertaut, agent bisa membaca daftar berkas yang dibuat KumpulMuse.</p>',
      'Tutup', () => {});
    return;
  }
  p.status = 'menunggu-masuk';
  p.statusPesan = 'Selesaikan masuk di browser.';
  save(); renderPluginPage();
  try {
    await window.api.driveTautkan();
    await hubungkanPlugin(p, null);
  } catch (err) {
    if (p.status === 'menunggu-masuk') {
      p.status = 'galat';
      p.statusPesan = Gateway.pesanGalatBersih(err);
      save(); renderSidebar(); renderPluginPage();
    }
  }
}
function renderPluginSidebar() {
  const wrap = $('#plugin-list');
  if (!wrap) return;
  wrap.innerHTML = '';
  pluginDaftar().forEach((p) => {
    const btn = document.createElement('button');
    btn.className = 'side-item';
    btn.innerHTML = logoPluginHtml(p.katalogId, true) +
      '<span class="grow">' + esc(p.name) + '<span class="sub">' +
      esc(labelJenisPlugin(p)) + ' · ' + esc(labelStatusPlugin(p)) +
      ((p.tools || []).length ? ' · ' + p.tools.length + ' tool' : '') + '</span></span>';
    btn.addEventListener('click', openPluginPage);
    wrap.appendChild(btn);
  });
  if (!pluginDaftar().length) {
    wrap.innerHTML = '<p class="side-desc">Belum ada plugin. Klik + untuk menambah plugin MCP lokal atau remote.</p>';
  }
}
function openPluginPage() {
  renderPluginPage();
  showView('plugin');
}
/* Halaman Aplikasi populer (1.0.76) mengikuti Apps MausBot:
 * pencarian, pil kategori, Disarankan untukmu, Model context
 * protocol, Akses agent per aplikasi, alur masuk di browser. */
let pluginCari = '';
let pluginKategori = 'semua';
let pluginHanyaTerhubung = false;
const pluginAksesTerbuka = new Set();
const pluginToolTerbuka = new Set();
const pluginSendiriToolTerbuka = new Set();
/* Chip tool disembunyikan di katalog (1.0.83): aplikasi
 * seperti Vercel punya ratusan tool dan memenuhi halaman.
 * Yang tampil jumlahnya saja, daftar lengkap terbuka saat
 * pengguna menekan rincian tool aplikasi itu. */
function daftarToolRingkasHtml(tools, terbuka, kelasTombol, labelJenis) {
  const daftar = tools || [];
  if (!daftar.length) return '';
  const tombol = '<button type="button" class="plugin-tool-ringkas ' +
    kelasTombol + '" aria-expanded="' + terbuka + '">' +
    (terbuka ? '▾' : '▸') + ' ' + daftar.length + ' tool</button>';
  if (!terbuka) return tombol;
  return tombol + '<div class="plugin-tools">' + daftar.map((t) =>
    '<span class="plugin-tool-chip' + (PluginMcp.toolPengubah(t) ? ' ubah' : '') +
    '" title="' + esc(t.description || '') + '">' + esc(t.name) +
    (labelJenis
      ? (PluginMcp.toolPengubah(t) ? ' · perlu persetujuan' : ' · membaca')
      : '') + '</span>').join('') + '</div>';
}
function pluginPastikanKatalog(k) {
  let p = pluginKatalogTerpasang(k);
  if (!p) {
    p = Object.assign(
      { id: nextId(pluginDaftar()), tools: [], status: 'mati', statusPesan: '',
        terakhirTerhubung: 0, serverInfo: '', alamatMasuk: '' },
      PluginMcp.pluginDariKatalog(k));
    state.plugins.push(p);
    save();
  }
  return p;
}
function kartuAplikasiHtml(k, terpasang) {
  const status = !terpasang ? '' : labelStatusPlugin(terpasang);
  const menunggu = terpasang && terpasang.status === 'menunggu-masuk';
  const perluToken = terpasang && terpasang.status === 'perlu-token';
  const terhubung = terpasang && terpasang.status === 'terhubung';
  const tombol = menunggu
    ? '<button type="button" class="btn ghost small act-batal-masuk">Batal</button>'
    : terhubung
      ? '<button type="button" class="btn ghost small" disabled>Terhubung</button>'
      : '<button type="button" class="btn ghost small act-katalog">Hubungkan</button>';
  const aksesTerbuka = pluginAksesTerbuka.has(k.id);
  const centangAgent = state.members.map((m) => {
    const boleh = terpasang && (m.pluginIds || []).includes(terpasang.id);
    return '<label class="check aplikasi-akses-baris"><input type="checkbox" class="f-akses-agent" data-member="' +
      m.id + '"' + (boleh ? ' checked' : '') + '> <span>' + esc(m.name) +
      (m.role ? ' <span class="aplikasi-peran">' + esc(m.role) + '</span>' : '') + '</span></label>';
  }).join('');
  const kartuMasuk = menunggu
    ? '<div class="aplikasi-masuk"><span class="aplikasi-masuk-putar" aria-hidden="true"></span>' +
      '<div><div>Selesaikan masuk di browser…</div>' +
      '<div class="aplikasi-desk">Sesudah kamu menyetujui di halaman resmi layanan, plugin terhubung sendiri.</div>' +
      '</div></div>'
    : perluToken
      ? '<div class="aplikasi-token"><div class="aplikasi-desk">' +
        esc(terpasang.statusPesan || 'Buat token akses pribadi di layanan itu, lalu tempel di sini.') +
        '</div><label>Token akses pribadi' +
        '<input type="password" class="f-token-manual" autocomplete="off" ' +
        'placeholder="Tempel token di sini"></label>' +
        '<div class="aplikasi-desk">Token tersimpan terenkripsi di perangkat ini dan dipakai sebagai header Authorization.</div>' +
        '<button type="button" class="btn primary small act-token-manual">Simpan token dan hubungkan</button></div>'
      : '';
  const daftarTool = terhubung
    ? daftarToolRingkasHtml(terpasang.tools, pluginToolTerbuka.has(k.id),
      'act-tool', false)
    : '';
  return '<div class="aplikasi-item" data-katalog="' + k.id + '">' +
    '<div class="aplikasi-baris">' + logoPluginHtml(k.id) +
    '<div class="aplikasi-teks"><div class="aplikasi-nama">' + esc(k.name) +
    (status && !menunggu && !perluToken ? ' <span class="pill' + (terhubung ? ' on' : '') + '">' + esc(status) + '</span>' : '') +
    '</div><div class="aplikasi-desk">' + esc(k.deskripsi) + '</div></div>' +
    tombol + '</div>' + kartuMasuk + daftarTool +
    '<button type="button" class="aplikasi-akses-tombol act-akses" aria-expanded="' + aksesTerbuka + '">' +
    (aksesTerbuka ? '▾' : '▸') + ' Akses agent</button>' +
    (aksesTerbuka ? '<div class="aplikasi-akses">' + centangAgent + '</div>' : '') +
    '</div>';
}
function ikatKartuAplikasi(wrap) {
  wrap.querySelectorAll('.aplikasi-item').forEach((el) => {
    const k = PluginMcp.katalogById(el.dataset.katalog);
    if (!k) return;
    const btn = el.querySelector('.act-katalog');
    if (btn) btn.addEventListener('click', () => hubungkanKatalog(k, btn));
    const batal = el.querySelector('.act-batal-masuk');
    if (batal) batal.addEventListener('click', () => {
      const p = pluginKatalogTerpasang(k);
      if (p) batalMasukPlugin(p);
    });
    const tokenBtn = el.querySelector('.act-token-manual');
    if (tokenBtn) tokenBtn.addEventListener('click', () => {
      const p = pluginKatalogTerpasang(k);
      if (p) simpanTokenManualPlugin(p, el.querySelector('.f-token-manual'));
    });
    const akses = el.querySelector('.act-akses');
    if (akses) akses.addEventListener('click', () => {
      if (pluginAksesTerbuka.has(k.id)) pluginAksesTerbuka.delete(k.id);
      else pluginAksesTerbuka.add(k.id);
      renderPluginPage();
    });
    const toolBtn = el.querySelector('.act-tool');
    if (toolBtn) toolBtn.addEventListener('click', () => {
      if (pluginToolTerbuka.has(k.id)) pluginToolTerbuka.delete(k.id);
      else pluginToolTerbuka.add(k.id);
      renderPluginPage();
    });
    el.querySelectorAll('.f-akses-agent').forEach((cek) => {
      cek.addEventListener('change', () => {
        const p = pluginPastikanKatalog(k);
        const m = memberById(Number(cek.dataset.member));
        if (!m) return;
        if (!Array.isArray(m.pluginIds)) m.pluginIds = [];
        if (cek.checked && !m.pluginIds.includes(p.id)) m.pluginIds.push(p.id);
        if (!cek.checked) m.pluginIds = m.pluginIds.filter((id) => id !== p.id);
        save(); renderSidebar();
      });
    });
  });
}
function renderPluginPage() {
  const wrap = $('#plugin-rows');
  if (!wrap) return;
  wrap.innerHTML = '';
  const cocok = (k) => {
    const terpasang = pluginKatalogTerpasang(k);
    if (pluginHanyaTerhubung && !(terpasang && terpasang.status === 'terhubung')) return false;
    if (pluginKategori !== 'semua' && k.kategori !== pluginKategori) return false;
    const cari = pluginCari.trim().toLowerCase();
    return !cari || (k.name + ' ' + k.deskripsi).toLowerCase().includes(cari);
  };
  const katalog = document.createElement('div');
  katalog.className = 'aplikasi-katalog';
  katalog.innerHTML =
    '<label class="aplikasi-cari"><span aria-hidden="true">⌕</span>' +
    '<input id="f-aplikasi-cari" type="search" placeholder="Cari aplikasi" value="' + esc(pluginCari) + '"></label>' +
    '<div class="aplikasi-pil-baris">' + PluginMcp.KATEGORI_APLIKASI.map((kat) =>
      '<button type="button" class="aplikasi-pil' + (pluginKategori === kat.id ? ' aktif' : '') +
      '" data-kategori="' + kat.id + '">' + esc(kat.label) + '</button>').join('') + '</div>' +
    '<button type="button" class="aplikasi-pil aplikasi-pil-mcp' +
    (pluginKategori === 'mcp' ? ' aktif' : '') + '" data-kategori="mcp">▦ Server MCP</button>';
  const disarankan = PluginMcp.KATALOG.filter((k) => k.disarankan && cocok(k));
  const mcp = PluginMcp.KATALOG.filter((k) => !k.disarankan && cocok(k));
  const bagian = (judul, daftar) => daftar.length
    ? '<div class="aplikasi-bagian"><div class="aplikasi-bagian-judul">' + judul + '</div>' +
      '<div class="aplikasi-grid">' + daftar.map((k) =>
        kartuAplikasiHtml(k, pluginKatalogTerpasang(k))).join('') + '</div></div>'
    : '';
  katalog.innerHTML += bagian('Disarankan untukmu', disarankan) +
    bagian('Model context protocol', mcp) +
    (!disarankan.length && !mcp.length
      ? '<p class="empty-note">Tidak ada aplikasi yang cocok. Coba kata atau kategori lain.</p>' : '');
  wrap.appendChild(katalog);
  const cariEl = katalog.querySelector('#f-aplikasi-cari');
  cariEl.addEventListener('input', () => {
    pluginCari = cariEl.value;
    const posisi = cariEl.selectionStart;
    renderPluginPage();
    const baru = document.getElementById('f-aplikasi-cari');
    if (baru) { baru.focus(); baru.setSelectionRange(posisi, posisi); }
  });
  katalog.querySelectorAll('[data-kategori]').forEach((pil) => {
    pil.addEventListener('click', () => {
      pluginKategori = pil.dataset.kategori;
      renderPluginPage();
    });
  });
  ikatKartuAplikasi(katalog);
  const kepalaTerpasang = document.createElement('div');
  kepalaTerpasang.innerHTML = '<div class="section-head"><div class="section-label">Server MCP sendiri</div></div>' +
    '<p class="empty-note">Plugin yang kamu tambah sendiri lewat tempelan URL, perintah claude mcp add, atau JSON mcpServers.</p>';
  wrap.appendChild(kepalaTerpasang);
  if (!pluginDaftar().some((p) => !p.katalogId)) {
    const kosong = document.createElement('p');
    kosong.className = 'empty-note';
    kosong.textContent = 'Belum ada server MCP sendiri. Tekan Tambah plugin untuk menempel URL, perintah claude mcp add, atau JSON mcpServers.';
    wrap.appendChild(kosong);
  }
  pluginDaftar().filter((p) => !p.katalogId).forEach((p) => {
    const pemakai = state.members
      .filter((m) => (m.pluginIds || []).includes(p.id)).map((m) => m.name);
    const rincian = p.jenis === 'http' ? p.alamat
      : p.jenis === 'berkas' ? (p.folder || 'Folder belum diatur, tekan Edit')
      : (p.perintah + (p.argumen ? ' ' + p.argumen : ''));
    const toolsHtml = (p.tools || []).length
      ? daftarToolRingkasHtml(p.tools, pluginSendiriToolTerbuka.has(p.id),
        'act-tool-sendiri', true)
      : '<div class="row-sub">Daftar tool belum terbaca. Tekan Hubungkan untuk mengambilnya.</div>';
    const row = document.createElement('div');
    row.className = 'row-card' + (p.enabled === false ? ' off' : '');
    row.innerHTML =
      '<div class="row-main"><div class="row-title" style="display:flex;align-items:center;gap:10px">' + logoPluginHtml(p.katalogId, true) + esc(p.name) + '</div>' +
      '<div class="row-sub">' + esc(labelJenisPlugin(p)) + ' · ' + esc(rincian) + '</div>' +
      '<div class="row-sub"><span class="pill ' + (p.status === 'terhubung' && p.enabled !== false ? 'on' : '') + '">' +
      esc(labelStatusPlugin(p)) + '</span>' +
      (p.serverInfo ? '<span class="pill">' + esc(p.serverInfo) + '</span>' : '') +
      '<span class="pill">' + (pemakai.length ? 'Dipakai: ' + esc(pemakai.join(', ')) : 'Belum diberi ke agent') + '</span>' +
      '<span class="pill plugin-env-status">Memeriksa variabel lingkungan…</span></div>' +
      ((p.status === 'galat' || p.status === 'perlu-masuk') && p.statusPesan
        ? '<div class="row-sub plugin-status-galat">' + esc(p.statusPesan) + '</div>' : '') +
      (p.status === 'menunggu-masuk'
        ? '<div class="aplikasi-masuk"><span class="aplikasi-masuk-putar" aria-hidden="true"></span>' +
          '<div><div>Selesaikan masuk di browser…</div>' +
          '<div class="aplikasi-desk">Sesudah kamu menyetujui di halaman resmi layanan, plugin terhubung sendiri.</div></div></div>'
        : p.status === 'perlu-token'
          ? '<div class="aplikasi-token"><div class="aplikasi-desk">' +
            esc(p.statusPesan || 'Buat token akses pribadi di layanan itu, lalu tempel di sini.') +
            '</div><label>Token akses pribadi<input type="password" class="f-token-manual" ' +
            'autocomplete="off" placeholder="Tempel token di sini"></label>' +
            '<div class="aplikasi-desk">Token tersimpan terenkripsi di perangkat ini dan dipakai sebagai header Authorization.</div>' +
            '<button type="button" class="btn primary small act-token-manual">Simpan token dan hubungkan</button></div>'
          : '') +
      toolsHtml + '</div>' +
      '<div class="row-actions">' +
      (p.status === 'terhubung'
        ? '<button class="btn ghost small act-putus">Putuskan</button>'
        : p.status === 'menunggu-masuk'
          ? '<button class="btn ghost small act-batal-masuk">Batal</button>'
          : p.status === 'perlu-masuk'
            ? '<button class="btn primary small act-masuk">Masuk</button>' +
              '<button class="btn ghost small act-hubung">Hubungkan</button>'
            : '<button class="btn ghost small act-hubung">Hubungkan</button>') +
      '<button class="btn ghost small act-toggle">' + (p.enabled === false ? 'Aktifkan' : 'Nonaktifkan') + '</button>' +
      '<button class="btn ghost small act-edit">Edit</button>' +
      '<button class="btn ghost small act-delete">Hapus</button></div>';
    if (window.api && window.api.pluginEnvStatus) {
      window.api.pluginEnvStatus(p.id).then((st) => {
        const el = row.querySelector('.plugin-env-status');
        if (el) {
          el.textContent = st.ada
            ? (st.terenkripsi ? 'Variabel lingkungan tersimpan terenkripsi'
              : 'Variabel lingkungan tersimpan, enkripsi sistem tidak tersedia')
            : 'Tanpa variabel lingkungan';
        }
      }).catch(() => {});
    }
    const toolSendiriBtn = row.querySelector('.act-tool-sendiri');
    if (toolSendiriBtn) toolSendiriBtn.addEventListener('click', () => {
      if (pluginSendiriToolTerbuka.has(p.id)) pluginSendiriToolTerbuka.delete(p.id);
      else pluginSendiriToolTerbuka.add(p.id);
      renderPluginPage();
    });
    const btnHubung = row.querySelector('.act-hubung');
    if (btnHubung) btnHubung.addEventListener('click', () => hubungkanPlugin(p, btnHubung));
    const btnMasuk = row.querySelector('.act-masuk');
    if (btnMasuk) btnMasuk.addEventListener('click', () => masukPlugin(p));
    const btnBatalMasuk = row.querySelector('.act-batal-masuk');
    if (btnBatalMasuk) btnBatalMasuk.addEventListener('click', () => batalMasukPlugin(p));
    const btnToken = row.querySelector('.act-token-manual');
    if (btnToken) btnToken.addEventListener('click', () =>
      simpanTokenManualPlugin(p, row.querySelector('.f-token-manual')));
    const btnPutus = row.querySelector('.act-putus');
    if (btnPutus) btnPutus.addEventListener('click', async () => {
      try { await window.api.pluginPutuskan(p.id); } catch (err) { /* status tetap diperbarui */ }
      p.status = 'mati';
      p.statusPesan = '';
      save(); renderSidebar(); renderPluginPage();
    });
    row.querySelector('.act-toggle').addEventListener('click', async () => {
      p.enabled = p.enabled === false;
      if (!p.enabled) {
        p.status = 'mati';
        try { await window.api.pluginPutuskan(p.id); } catch (err) { /* abaikan */ }
      }
      save(); renderSidebar(); renderPluginPage();
    });
    row.querySelector('.act-edit').addEventListener('click', () => promptPlugin(p));
    row.querySelector('.act-delete').addEventListener('click', () => {
      openModal('Hapus plugin',
        '<p>Hapus plugin <b>' + esc(p.name) + '</b>? Izin agent untuk plugin ini lepas dan variabel lingkungan tersimpannya ikut dihapus dari perangkat ini.</p>',
        'Hapus', async () => {
          state.plugins = pluginDaftar().filter((x) => x.id !== p.id);
          state.members.forEach((m) => {
            m.pluginIds = (m.pluginIds || []).filter((id) => id !== p.id);
          });
          save(); renderSidebar(); renderPluginPage();
          try {
            await window.api.pluginPutuskan(p.id);
            await window.api.pluginEnvHapus(p.id);
          } catch (err) { /* plugin sudah lepas dari daftar */ }
        });
    });
    wrap.appendChild(row);
  });
  renderPluginLog();
}
function renderPluginLog() {
  const wrap = $('#plugin-log');
  const hitung = $('#plugin-log-count');
  if (!wrap) return;
  const log = (state.pluginLog || []).slice(-20).reverse();
  if (hitung) hitung.textContent = log.length ? log.length + ' terakhir' : '';
  if (!log.length) {
    wrap.innerHTML = '<p class="empty-note">Belum ada pemakaian tool. Log muncul sesudah agent memakai tool plugin.</p>';
    return;
  }
  const labelKeadaan = {
    berhasil: 'Berhasil', gagal: 'Gagal', ditolak: 'Ditolak Bos', menunggu: 'Menunggu persetujuan'
  };
  wrap.innerHTML = log.map((x) =>
    '<div class="plugin-log-baris"><span class="plugin-log-waktu">' +
    esc(new Date(x.ts).toLocaleString('id-ID')) + '</span>' +
    '<b>' + esc(x.memberNama || 'Agent') + '</b><span>' +
    esc(x.pluginNama) + ' · ' + esc(x.tool) + '</span>' +
    '<span class="pill' + (x.keadaan === 'berhasil' ? ' on' : '') + '">' +
    esc(labelKeadaan[x.keadaan] || x.keadaan) + '</span>' +
    (x.pesan ? '<span class="plugin-log-pesan">' + esc(x.pesan) + '</span>' : '') +
    '</div>').join('');
}
async function hubungkanPlugin(p, tombol) {
  if (tombol) { tombol.disabled = true; tombol.textContent = 'Menghubungkan…'; }
  pluginMasukDibatalkan.delete(p.id);
  try {
    const hasil = await window.api.pluginHubungkan(p, '');
    if (pluginMasukDibatalkan.has(p.id)) return;
    selesaiHasilHubungkan(p, hasil);
  } catch (err) {
    if (pluginMasukDibatalkan.has(p.id)) return;
    p.status = 'galat';
    p.statusPesan = Gateway.pesanGalatBersih(err);
  }
  save(); renderSidebar(); renderPluginPage();
}
/* Tambah plugin satu kotak (1.0.74): tempel URL, perintah
 * claude mcp add, atau JSON mcpServers. Aplikasi mengurai
 * sendiri, menyimpan, lalu langsung mengetes sambungannya.
 * Form rinci tetap ada lewat Edit details. */
function promptPluginTambah() {
  openModal('Tambah plugin MCP',
    '<label>Tempel URL MCP, perintah claude mcp add, atau JSON mcpServers' +
    '<textarea id="f-plugin-tempel" rows="6" placeholder="https://mcp.exa.ai/mcp&#10;&#10;claude mcp add --transport http linear https://mcp.linear.app/mcp&#10;&#10;{&quot;mcpServers&quot;:{&quot;exa&quot;:{&quot;url&quot;:&quot;https://mcp.exa.ai/mcp&quot;}}}"></textarea></label>' +
    '<p>Sesudah ditambah, sambungannya langsung dites dan daftar toolnya diambil. Server yang meminta masuk menampilkan tombol Masuk untuk OAuth di browser sistem.</p>' +
    '<div class="form-row"><button type="button" class="btn ghost small" id="f-plugin-rinci">Edit details</button>' +
    '<span class="test-status" id="f-plugin-tempel-status"></span></div>',
    'Tambah dan tes', async () => {
      const hasil = PluginMcp.parseTempelan(document.getElementById('f-plugin-tempel').value);
      if (!hasil.ok) {
        setTimeout(() => openModal('Tempelan belum terbaca', '<p>' + esc(hasil.galat) + '</p>', 'Tutup', () => {}), 0);
        return;
      }
      const baru = [];
      for (const satu of hasil.daftar) {
        const plugin = Object.assign(
          { id: nextId(pluginDaftar().concat(baru)), tools: [], status: 'mati',
            statusPesan: '', terakhirTerhubung: 0, serverInfo: '', alamatMasuk: '' },
          satu.plugin);
        state.plugins.push(plugin);
        baru.push(plugin);
        const teksEnv = PluginMcp.envKeTeks(satu.env);
        if (teksEnv) {
          try { await window.api.pluginEnvSimpan(plugin.id, teksEnv); } catch (err) { /* status tampil di halaman */ }
        }
      }
      save(); renderSidebar(); renderPluginPage();
      for (const plugin of baru) await hubungkanPlugin(plugin, null);
    });
  document.getElementById('f-plugin-rinci').addEventListener('click', () => {
    closeModal();
    promptPlugin(null);
  });
}
function promptPlugin(existing, petunjuk) {
  const p = existing || {
    name: '', jenis: 'stdio', perintah: '', argumen: '', alamat: '', folder: '', enabled: true
  };
  const jenisOptions = [
    ['stdio', 'Lokal stdio, proses di komputer ini'],
    ['http', 'Remote HTTP'],
    ['berkas', 'Berkas lokal contoh']
  ].map(([id, label]) =>
    '<option value="' + id + '"' + (p.jenis === id ? ' selected' : '') + '>' + label + '</option>').join('');
  openModal(existing ? 'Edit plugin MCP' : 'Tambah plugin MCP',
    (petunjuk ? '<p>' + esc(petunjuk) + '</p>' : '') +
    '<label>Nama plugin<input id="f-plugin-nama" value="' + esc(p.name) + '" placeholder="mis. Berkas lokal"></label>' +
    '<label>Jenis jalur<select id="f-plugin-jenis">' + jenisOptions + '</select></label>' +
    '<div id="f-plugin-stdio"><label>Perintah<input id="f-plugin-perintah" value="' + esc(p.perintah || '') +
    '" placeholder="mis. npx atau node"></label>' +
    '<label>Argumen<input id="f-plugin-argumen" value="' + esc(p.argumen || '') +
    '" placeholder="mis. -y @modelcontextprotocol/server-filesystem &quot;D:\\Data Tim&quot;"></label></div>' +
    '<div id="f-plugin-http"><label>Alamat MCP<input id="f-plugin-alamat" value="' + esc(p.alamat || '') +
    '" placeholder="https://contoh.com/mcp"></label></div>' +
    '<div id="f-plugin-berkas"><label>Folder yang diizinkan<input id="f-plugin-folder" value="' + esc(p.folder || '') +
    '" placeholder="mis. D:\\Data Tim atau /home/nama/dokumen"></label>' +
    '<p>Tool berkas hanya boleh bekerja di dalam folder ini. Jalur keluar folder ditolak.</p></div>' +
    '<label>Variabel lingkungan, satu per baris KEY=VALUE<textarea id="f-plugin-env" rows="3" ' +
    'placeholder="' + (existing
      ? 'Biarkan kosong bila tidak diganti. Isi ulang untuk mengganti seluruhnya.'
      : 'mis. API_KEY=...') + '"></textarea></label>' +
    '<p>Variabel lingkungan dikirim ke proses utama aplikasi dan disimpan terenkripsi di perangkat ini. Nilainya tidak ditampilkan lagi sesudah disimpan. Untuk plugin remote, variabel berawalan HEADER_ menjadi header HTTP, contohnya HEADER_AUTHORIZATION=Bearer token-akses-pribadi.</p>' +
    '<div class="form-row"><button type="button" class="btn ghost small" id="f-plugin-tes">Tes koneksi</button>' +
    '<span class="test-status" id="f-plugin-status"></span></div>' +
    '<div class="check-list"><label class="check"><input type="checkbox" id="f-plugin-aktif"' +
    (p.enabled === false ? '' : ' checked') + '> <span>Plugin aktif</span></label></div>',
    existing ? 'Simpan' : 'Tambah plugin', () => {
      const hasil = PluginMcp.validasiPlugin({
        name: fieldValue('f-plugin-nama'),
        jenis: fieldValue('f-plugin-jenis'),
        perintah: fieldValue('f-plugin-perintah'),
        argumen: fieldValue('f-plugin-argumen'),
        alamat: fieldValue('f-plugin-alamat'),
        folder: fieldValue('f-plugin-folder'),
        enabled: document.getElementById('f-plugin-aktif').checked
      });
      if (!hasil.ok) {
        setTimeout(() => openModal('Plugin belum valid', '<p>' + esc(hasil.galat) + '</p>', 'Tutup', () => {}), 0);
        return;
      }
      const envBaru = document.getElementById('f-plugin-env').value;
      if (envBaru.trim()) {
        const cekEnv = PluginMcp.parseEnv(envBaru);
        if (!cekEnv.ok) {
          setTimeout(() => openModal('Variabel lingkungan belum valid', '<p>' + esc(cekEnv.galat) + '</p>', 'Tutup', () => {}), 0);
          return;
        }
      }
      let plugin = existing;
      if (plugin) {
        const berubahJalur = plugin.jenis !== hasil.plugin.jenis ||
          plugin.perintah !== hasil.plugin.perintah ||
          plugin.argumen !== hasil.plugin.argumen ||
          plugin.alamat !== hasil.plugin.alamat ||
          plugin.folder !== hasil.plugin.folder;
        Object.assign(plugin, hasil.plugin);
        if (berubahJalur) {
          plugin.tools = [];
          plugin.status = 'mati';
          plugin.statusPesan = '';
          window.api.pluginPutuskan(plugin.id).catch(() => {});
        }
      } else {
        plugin = Object.assign(
          { id: nextId(pluginDaftar()), tools: [], status: 'mati', statusPesan: '', terakhirTerhubung: 0, serverInfo: '' },
          hasil.plugin);
        state.plugins.push(plugin);
      }
      save(); renderSidebar(); renderPluginPage();
      if (envBaru.trim()) {
        window.api.pluginEnvSimpan(plugin.id, envBaru).then(() => {
          renderPluginPage();
        }).catch((err) => {
          openModal('Variabel lingkungan gagal disimpan',
            '<p>' + esc(Gateway.pesanGalatBersih(err)) + '</p>', 'Tutup', () => {});
        });
      }
    });
  const jenisEl = document.getElementById('f-plugin-jenis');
  const segarkanJenis = () => {
    document.getElementById('f-plugin-stdio').classList.toggle('hidden', jenisEl.value !== 'stdio');
    document.getElementById('f-plugin-http').classList.toggle('hidden', jenisEl.value !== 'http');
    document.getElementById('f-plugin-berkas').classList.toggle('hidden', jenisEl.value !== 'berkas');
  };
  segarkanJenis();
  jenisEl.addEventListener('change', segarkanJenis);
  document.getElementById('f-plugin-tes').addEventListener('click', async () => {
    const status = document.getElementById('f-plugin-status');
    const hasil = PluginMcp.validasiPlugin({
      name: fieldValue('f-plugin-nama') || 'Plugin tes',
      jenis: fieldValue('f-plugin-jenis'),
      perintah: fieldValue('f-plugin-perintah'),
      argumen: fieldValue('f-plugin-argumen'),
      alamat: fieldValue('f-plugin-alamat'),
      folder: fieldValue('f-plugin-folder'),
      enabled: true
    });
    if (!hasil.ok) { status.textContent = hasil.galat; return; }
    status.textContent = 'Menghubungi plugin…';
    try {
      const uji = await window.api.pluginHubungkan(
        Object.assign({ id: existing ? existing.id : 0 }, hasil.plugin),
        document.getElementById('f-plugin-env').value);
      status.textContent = 'Terhubung. ' + (uji.tools || []).length +
        ' tool ditemukan.';
    } catch (err) {
      status.textContent = 'Gagal: ' + Gateway.pesanGalatBersih(err);
    }
  });
}
/* Pemilih izin plugin pada form Tambah agent dan Atur agent. */
function pemilihPluginHtml(member) {
  const ids = new Set(((member && member.pluginIds) || []).map(Number));
  const centang = pluginDaftar().map((p) =>
    '<label class="check"><input type="checkbox" class="f-plugin-pilih" value="' + p.id + '"' +
    (ids.has(p.id) ? ' checked' : '') + '> <span><b>' + esc(p.name) + '</b> (' +
    esc(labelJenisPlugin(p)) + (p.enabled === false ? ', nonaktif' : '') + ')' +
    ((p.tools || []).length ? '<br>' + p.tools.length + ' tool' : '<br>Daftar tool belum terbaca') +
    '</span></label>').join('');
  return '<div class="plugin-picker"><span class="plugin-picker-label">Plugin MCP yang boleh dipakai</span>' +
    '<p>Agent hanya bisa memakai plugin yang dicentang di sini. Tool pengubah data tetap menunggu persetujuan Bos.</p>' +
    '<div class="check-list">' +
    (centang || '<span class="empty-note">Belum ada plugin. Tambah dulu di menu Plugin.</span>') +
    '</div></div>';
}
function ambilPilihanPlugin() {
  return Array.from(document.querySelectorAll('#modal-fields .f-plugin-pilih:checked'))
    .map((el) => Number(el.value));
}

/* Eksekusi tool dan persetujuan. Putaran tool per agent
 * dibatasi tiga kali beruntun supaya agent tidak berputar
 * tanpa henti. Penghitung reset saat Bos mengirim pesan. */
const putaranToolAgent = {};
const penjagaBatasTool = PluginMcp.buatPenjagaBatasTool();
function catatLogTool(m, plugin, tool, keadaan, pesan) {
  PluginMcp.tambahLog(state, {
    pluginId: plugin.id, pluginNama: plugin.name, tool: tool.name,
    memberId: m ? m.id : null, memberNama: m ? m.name : '',
    keadaan, pesan
  });
}
function catatToolKeKanban(m, plugin, tool, keadaan, pesan) {
  /* Pemakaian tool hanya dicatat ke log tugas yang sedang
   * berjalan. Tool tidak pernah menjadi kartu sendiri. */
  if (!m || typeof Kanban === 'undefined') return;
  const tugas = tugasDaftar();
  const eksekusi = eksekusiAktif[m.id];
  const aktif = (eksekusi && tugas.find((t) => t.id === eksekusi.tugasId)) || null;
  if (!aktif) return;
  const catatan = 'Tool ' + tool.name + ' (' + plugin.name + ') oleh ' + m.name + ': ' + keadaan +
    (pesan ? '. ' + String(pesan).slice(0, 200) : '');
  if (typeof EksekusiTugas !== 'undefined') {
    EksekusiTugas.tambahLogTugas(aktif, catatan);
  }
  if (keadaan === 'berhasil' && aktif.kolom === 'dikerjakan') {
    aktif.kemajuan = Math.max(Number(aktif.kemajuan) || 0, 60);
  }
}
async function jalankanTool(m, plugin, tool, argumen, konteks) {
  let teksHasil = '';
  let berhasil = true;
  try {
    const jawaban = await window.api.pluginPanggil(plugin, tool.name, argumen || {});
    const hasil = jawaban && jawaban.hasil;
    teksHasil = PluginMcp.hasilToolTeks(hasil);
    if (hasil && hasil.isError) berhasil = false;
    if (plugin.status !== 'terhubung') {
      plugin.status = 'terhubung';
      plugin.serverInfo = jawaban.serverInfo || plugin.serverInfo;
      plugin.terakhirTerhubung = Date.now();
    }
  } catch (err) {
    berhasil = false;
    teksHasil = Gateway.pesanGalatBersih(err);
    plugin.status = 'galat';
    plugin.statusPesan = teksHasil;
  }
  catatLogTool(m, plugin, tool, berhasil ? 'berhasil' : 'gagal', teksHasil.slice(0, 300));
  catatToolKeKanban(m, plugin, tool, berhasil ? 'berhasil' : 'gagal', teksHasil);
  save(); renderSidebar();
  if (currentView === 'plugin') renderPluginPage();
  if (currentView === 'kanban') renderKanban();
  const pesanBalik = '[Hasil tool ' + tool.name + ' dari plugin ' + plugin.name + ']\n' +
    (teksHasil || '(tool tidak mengembalikan teks)') +
    '\n\nLanjutkan tugasmu berdasarkan hasil ini. Bila masih perlu tool lain, kirim blok tool berikutnya.';
  kirimHasilToolKeAgent(m, pesanBalik, konteks);
  return { berhasil, teksHasil };
}
function kirimHasilToolKeAgent(m, teks, konteks) {
  if (!m) return;
  if (konteks && konteks.jenis === 'grup' && konteks.groupId != null) {
    addMessageToState({
      groupId: konteks.groupId, senderType: 'system', memberId: m.id,
      round: 1, verified: false,
      body: 'Hasil tool dikirim ke ' + m.name + ' lewat chat pribadinya.'
    });
    save();
    if (currentView === 'grup') renderGroupFeed();
  }
  /* Hasil tool tampil sebagai catatan sistem ringkas di chat
   * pribadi, bukan pesan Bos (1.0.84). Isi penuhnya tetap
   * dikirim ke agent lewat jalur sistem. */
  kirimPribadi(teks, false, null, m.id, { sistem: true });
}
function buatPersetujuanTool(m, plugin, tool, argumen, konteks) {
  const persetujuan = PluginMcp.normalisasiPersetujuan({
    id: nextId(state.pluginApprovals),
    memberId: m.id, pluginId: plugin.id, pluginNama: plugin.name,
    tool: tool.name, argumen: argumen || {},
    konteks: konteks || { jenis: 'pribadi' },
    status: 'menunggu', ts: Date.now()
  });
  /* Persetujuan tool tampil sebagai kartu di chat saja,
   * tidak menjadi kartu kanban sendiri (1.0.78). */
  const aktifTool = eksekusiAktif[m.id];
  persetujuan.tugasId = (konteks && konteks.tugasId) ||
    (aktifTool ? aktifTool.tugasId : null);
  state.pluginApprovals.push(persetujuan);
  catatLogTool(m, plugin, tool, 'menunggu',
    'Menunggu persetujuan Bos. Argumen: ' + PluginMcp.ringkasArgumen(argumen));
  save(); renderSidebar();
  if (currentView === 'grup') renderGroupFeed();
  if (currentView === 'pribadi') renderPribadiFeed();
  if (currentView === 'kanban') renderKanban();
  if (window.api && window.api.notifikasiAplikasi) {
    window.api.notifikasiAplikasi('Persetujuan tool',
      m.name + ' meminta menjalankan ' + tool.name + ' dari plugin ' + plugin.name + '.');
  }
  return persetujuan;
}
async function putuskanPersetujuanTool(id, keputusan) {
  const persetujuan = (state.pluginApprovals || []).find((x) => x.id === Number(id));
  if (!persetujuan || persetujuan.status !== 'menunggu') return;
  const m = memberById(persetujuan.memberId);
  const plugin = pluginById(persetujuan.pluginId);
  const tugas = tugasDaftar().find((t) => t.id === persetujuan.tugasId);
  if (keputusan !== 'setujui') {
    persetujuan.status = 'ditolak';
    if (m && plugin) {
      catatLogTool(m, plugin, { name: persetujuan.tool }, 'ditolak', 'Bos menolak tool ini.');
    }
    save(); renderSidebar();
    if (currentView === 'grup') renderGroupFeed();
    if (currentView === 'pribadi') renderPribadiFeed();
    if (currentView === 'kanban') renderKanban();
    if (currentView === 'plugin') renderPluginPage();
    const aktifTolak = m && eksekusiAktif[m.id];
    if (aktifTolak) {
      const tugasTolak = tugasById(aktifTolak.tugasId);
      delete eksekusiAktif[m.id];
      if (tugasTolak) {
        tandaiHambatanEksekusi(tugasTolak,
          'Tool ' + persetujuan.tool + ' ditolak Bos. Tugas berhenti sampai Bos menjalankan lagi.');
      }
    }
    if (m) {
      kirimHasilToolKeAgent(m,
        '[Tool ' + persetujuan.tool + ' dari plugin ' + persetujuan.pluginNama +
        ' ditolak Bos]\nLanjutkan tanpa tool itu, atau jelaskan kebutuhanmu ke Bos.',
        persetujuan.konteks);
    }
    return;
  }
  persetujuan.status = 'disetujui';
  save();
  if (currentView === 'grup') renderGroupFeed();
  if (currentView === 'pribadi') renderPribadiFeed();
  if (!m || !plugin) {
    persetujuan.status = 'gagal';
    persetujuan.hasil = 'Agent atau plugin sudah tidak ada.';
    save();
    return;
  }
  const tool = (plugin.tools || []).find((t) => t.name === persetujuan.tool) ||
    { name: persetujuan.tool };
  const hasil = await jalankanTool(m, plugin, tool, persetujuan.argumen, persetujuan.konteks);
  persetujuan.status = hasil.berhasil ? 'selesai' : 'gagal';
  persetujuan.hasil = hasil.teksHasil.slice(0, 2000);
  if (tugas && typeof EksekusiTugas !== 'undefined') {
    EksekusiTugas.tambahLogTugas(tugas, 'Tool ' + persetujuan.tool + ' ' +
      (hasil.berhasil ? 'berhasil dijalankan.' : 'gagal: ' + hasil.teksHasil.slice(0, 200)));
  }
  save();
  if (currentView === 'kanban') renderKanban();
  if (currentView === 'plugin') renderPluginPage();
}
function kartuPersetujuanToolHtml(memberId) {
  const menunggu = (state.pluginApprovals || [])
    .filter((x) => x.status === 'menunggu' && (!memberId || x.memberId === memberId));
  return menunggu.map((x) => {
    const m = x.memberId ? memberRiwayatById(x.memberId) : null;
    return '<div class="msg-card persetujuan persetujuan-tool" style="--warna-agent:' + warnaAgent(m) + '">' +
      '<div class="msg-head">' +
      (m ? '<span class="avatar" style="' + avatarStyle(m) + '">' + avatarInner(m) + '</span>' : '') +
      '<span class="msg-who"><span class="msg-name">' + esc(m ? m.name : 'Agent') + '</span>' +
      '<span class="msg-role">Meminta tool pengubah data</span></span>' +
      '<span class="msg-time">Menunggu persetujuan</span></div>' +
      '<div class="msg-body"><b>' + esc(x.tool) + '</b> dari plugin <b>' + esc(x.pluginNama) + '</b>' +
      '<span class="tool-argumen">' + esc(PluginMcp.ringkasArgumen(x.argumen)) + '</span></div>' +
      '<div class="msg-aksi">' +
      '<button type="button" class="btn primary small" data-tool-setujui="' + x.id + '">Setujui</button>' +
      '<button type="button" class="btn ghost small" data-tool-tolak="' + x.id + '">Tolak</button>' +
      '</div></div>';
  }).join('');
}
function ikatKartuPersetujuanTool(akar) {
  if (!akar) return;
  akar.querySelectorAll('[data-tool-setujui]').forEach((el) =>
    el.addEventListener('click', () => putuskanPersetujuanTool(Number(el.dataset.toolSetujui), 'setujui')));
  akar.querySelectorAll('[data-tool-tolak]').forEach((el) =>
    el.addEventListener('click', () => putuskanPersetujuanTool(Number(el.dataset.toolTolak), 'tolak')));
}
/* Penulisan di dalam folder tugas yang sedang dikerjakan
 * sudah diizinkan Bos lewat penugasan (1.0.76), jadi berjalan
 * langsung. Tool pengubah lain tetap kartu persetujuan. */
function toolTugasDiizinkan(m, plugin, tool, argumen, konteks) {
  if (!m || !plugin || plugin.jenis !== 'berkas' || tool.name !== 'tulis_berkas') return false;
  const aktif = eksekusiAktif[m.id];
  const tugasId = (konteks && konteks.tugasId) || (aktif && aktif.tugasId);
  const tugas = tugasId ? tugasById(tugasId) : null;
  if (!tugas || tugas.memberId !== m.id || !tugas.folderRelatif) return false;
  return EksekusiTugas.jalurToolDalamTugas(tugas.folderRelatif, argumen && argumen.path);
}
/* Permintaan tool dari balasan agent akun Muse, format blok
 * tool. Tool membaca jalan langsung, tool pengubah data
 * masuk kartu persetujuan chat dan kanban. */
function tanganiPermintaanTool(memberId, isi, konteks) {
  const permintaan = PluginMcp.parsePermintaanTool(isi);
  if (!permintaan) return false;
  const m = memberById(memberId);
  if (!m) return false;
  if (permintaan.galat) {
    kirimHasilToolKeAgent(m, '[Permintaan tool tidak terbaca]\n' + permintaan.galat +
      ' Kirim ulang dengan format blok tool yang benar.', konteks);
    return true;
  }
  const ketemu = PluginMcp.cariToolBerizin(m, pluginDaftar(), permintaan.plugin, permintaan.tool);
  if (ketemu.galat) {
    kirimHasilToolKeAgent(m, '[Tool tidak dijalankan]\n' + ketemu.galat, konteks);
    return true;
  }
  const putaran = (putaranToolAgent[m.id] || 0) + 1;
  putaranToolAgent[m.id] = putaran;
  if (putaran > 3) {
    /* Batas hanya tampil sekali per tugas (1.0.84). Sesudah
     * itu tugas berhenti dengan laporan sementara, hasil tool
     * atau permintaan tool berikutnya tidak memicu putaran baru. */
    if (!penjagaBatasTool.bolehTampil(m.id, konteks && konteks.tugasId)) return true;
    const tugasBatas = konteks && konteks.tugasId ? tugasById(konteks.tugasId) : null;
    const laporanBatas = PluginMcp.laporanSementaraTool(
      [{ nama: ketemu.tool.name, teks: 'Tool terakhir yang diminta: ' + ketemu.tool.name }],
      tugasBatas ? tugasBatas.judul : '');
    if (tugasBatas) {
      delete eksekusiAktif[m.id];
      tandaiHambatanEksekusi(tugasBatas,
        'Batas tool tercapai. Laporan sementara sudah dibuat, tugas berhenti di sini.');
      teruskanRantaiTugas(tugasBatas, { hasil: laporanBatas });
    }
    Proyek.tambahPesanPribadi(state.privateChats, m.id, 'sistem', laporanBatas);
    save(); renderPribadiFeedJika(m);
    return true;
  }
  if (PluginMcp.toolPengubah(ketemu.tool) &&
      !toolTugasDiizinkan(m, ketemu.plugin, ketemu.tool, permintaan.argumen, konteks)) {
    buatPersetujuanTool(m, ketemu.plugin, ketemu.tool, permintaan.argumen, konteks);
  } else {
    jalankanTool(m, ketemu.plugin, ketemu.tool, permintaan.argumen, konteks);
  }
  return true;
}

function riwayatUntukApi(g, m) {
  const pesan = state.messages.filter((x) => x.groupId === g.id && x.senderType !== 'system')
    .sort((a, b) => a.id - b.id);
  // Pesan pemilik terakhir adalah pemicu ronde ini dan dikirim
  // terpisah sebagai pesan user, jadi riwayat berhenti sebelum itu.
  const aturan = aturanGrupSetting();
  const jumlah = aturan.konteks === 'ringkas' ? 3 : 12;
  const riwayat = pesan.slice(0, -1).slice(-jumlah);
  return riwayat.map((x) => {
    const potong = (t) => aturan.konteks === 'ringkas' && String(t || '').length > 300
      ? String(t).slice(0, 299) + '…' : t;
    x = Object.assign({}, x, { body: potong(x.body) });
    if (x.senderType === 'owner') {
      const attRiwayat = x.attachment && !apakahVideo(x.attachment) ? x.attachment : null;
      return { role: 'user', content: Gateway.kontenDenganLampiran('Bos: ' + x.body, attRiwayat) };
    }
    const pengirim = memberById(x.memberId);
    if (pengirim && pengirim.id === m.id) return { role: 'assistant', content: x.body };
    return { role: 'user', content: (pengirim ? pengirim.name : 'Anggota') + ': ' + x.body };
  });
}
async function panggilApiDenganTool(m, p, messages, konteks) {
  const tools = PluginMcp.toolUntukProvider(m, pluginDaftar());
  const sistem = SkillMd.systemPrompt(m, state.skills) +
    (typeof OpsiPesan !== 'undefined' ? '\n\n' + OpsiPesan.instruksi() : '') +
    (tools.length ? '\n\n' + PluginMcp.konteksTool(m, pluginDaftar()) : '');
  const tugasAktif = konteks && konteks.tugasId ? tugasById(konteks.tugasId) : null;
  return PluginMcp.putaranToolApi({
    messages: [{ role: 'system', content: sistem }].concat(messages),
    judulTugas: tugasAktif ? tugasAktif.judul : '',
    panggil: (daftar, pakaiTool) => window.api.providerChat(
      { id: p.id, name: p.name, preset: p.preset, baseUrl: p.baseUrl, model: p.model, modelLabel: p.modelLabel || '' },
      daftar,
      pakaiTool && tools.length ? { tools } : {}
    ),
    jalankan: async (tc) => {
      const ketemu = PluginMcp.cariToolDariFungsi(m, pluginDaftar(), tc.name);
      if (ketemu.galat) {
        return { nama: tc.name, berhasil: false, teks: 'Tool tidak dijalankan. ' + ketemu.galat };
      }
      if (PluginMcp.toolPengubah(ketemu.tool) &&
          !toolTugasDiizinkan(m, ketemu.plugin, ketemu.tool, tc.argumen, konteks)) {
        buatPersetujuanTool(m, ketemu.plugin, ketemu.tool, tc.argumen, konteks);
        return {
          nama: ketemu.tool.name, berhasil: false,
          teks: 'Tool ' + ketemu.tool.name + ' pengubah data, menunggu persetujuan Bos. ' +
            'Hasilnya dikirim menyusul sesudah Bos memutuskan.'
        };
      }
      const jawaban = await window.api.pluginPanggil(
        ketemu.plugin, ketemu.tool.name, tc.argumen || {}).catch((err) => ({ galat: err }));
      let teksHasil;
      let berhasil = true;
      if (jawaban && jawaban.galat) {
        berhasil = false;
        teksHasil = 'Tool gagal: ' + Gateway.pesanGalatBersih(jawaban.galat);
      } else {
        teksHasil = PluginMcp.hasilToolTeks(jawaban && jawaban.hasil) || '(tool tidak mengembalikan teks)';
        berhasil = !(jawaban && jawaban.hasil && jawaban.hasil.isError);
      }
      catatLogTool(m, ketemu.plugin, ketemu.tool,
        berhasil ? 'berhasil' : 'gagal', teksHasil.slice(0, 300));
      catatToolKeKanban(m, ketemu.plugin, ketemu.tool,
        berhasil ? 'berhasil' : 'gagal', teksHasil);
      save();
      return {
        nama: ketemu.tool.name, berhasil, teks: teksHasil,
        berkasTertulis: berhasil && ketemu.tool.name === 'tulis_berkas'
      };
    }
  });
}
async function tanyaAnggotaApi(m, g, teks, att) {
  const p = providerUntukAnggota(m);
  if (!p) throw new Error('Provider untuk ' + m.name + ' sudah tidak ada. Buka menu Provider API untuk memeriksanya.');
  if (p.enabled === false) throw new Error('Provider ' + p.name + ' sedang nonaktif. Aktifkan dulu di menu Provider API.');
  const isiUser = Gateway.kontenDenganLampiran(teks, att);
  const messages = riwayatUntukApi(g, m).concat([{ role: 'user', content: isiUser }]);
  const hasil = await panggilApiDenganTool(m, p, messages, { jenis: 'grup', groupId: g.id, tugasId: eksekusiAktif[m.id] ? eksekusiAktif[m.id].tugasId : null });
  return olahHasilBalasan(hasil, m);
}
function teksDenganKonteksSkill(m, teks) {
  if (isApiMember(m)) return { teks, hash: '' };
  const konteks = SkillMd.perluKirimKonteks(m, state.skills);
  let hasil = teks;
  let hash = '';
  if (konteks) { hasil = konteks.teks + hasil; hash = konteks.hash; }
  /* Konteks tool plugin MCP (1.0.68) ditempel sekali per
   * perubahan daftar tool berizin, sama seperti skill. */
  const hashPlugin = PluginMcp.hashKonteks(m, pluginDaftar());
  if (hashPlugin && m.pluginContextHash !== hashPlugin) {
    hasil = PluginMcp.konteksTool(m, pluginDaftar()) + '\n' + hasil;
    hash = (hash ? hash + '|' : '') + 'plugin:' + hashPlugin;
  }
  /* Format pilihan opsi (1.0.82) ditempel sekali ke akun
   * Muse, grup dan chat pribadi sama sama mengenalnya. */
  if (typeof OpsiPesan !== 'undefined' && m.opsiContextHash !== 'opsi-1') {
    hasil = OpsiPesan.instruksi() + '\n\n' + hasil;
    hash = (hash ? hash + '|' : '') + 'opsi:opsi-1';
  }
  return { teks: hasil, hash };
}
function tandaiKonteksSkillTerkirim(m, hash) {
  if (!hash) return;
  const bagian = String(hash).split('|');
  bagian.forEach((b) => {
    if (b.startsWith('plugin:')) m.pluginContextHash = b.slice(7);
    else if (b.startsWith('opsi:')) m.opsiContextHash = b.slice(5);
    else if (b) m.skillContextHash = b;
  });
  save();
}

/* ================= Modal sederhana ================= */
let modalSubmit = null;
function openModal(title, fieldsHtml, okLabel, onSubmit) {
  $('#modal-title').textContent = title;
  $('#modal-fields').innerHTML = fieldsHtml;
  $('#modal-ok').textContent = okLabel || 'Simpan';
  modalSubmit = onSubmit;
  $('#modal-backdrop').classList.remove('hidden');
  const first = $('#modal-fields input:not([type="file"]):not([type="checkbox"]):not([type="color"])');
  if (first) first.focus();
}
function closeModal() {
  $('#modal-backdrop').classList.add('hidden');
  modalSubmit = null;
  stagedPhoto = undefined;
}
function fieldValue(id) {
  const el = document.getElementById(id);
  return el ? el.value.trim() : '';
}

/*
 * ================= SLOT AKUN 6–10 — mesin (1.0.31) =================
 * Alur Tambah Akun yang baru (menggantikan tambah lokal
 * murni versi lama — perubahan cara pakai ini dilaporkan
 * terbuka di catatan build 1.0.31):
 * 1. Token hub (Bos) belum terisi -> modal menjelaskan,
 *    tidak ada yang dibuat. Roster aplikasi = roster hub,
 *    jadi akun baru SELALU lahir di hub lebih dulu.
 * 2. Formulir nama (1–40) + peran (opsional, maks 60) —
 *    divalidasi helper murni blok slot.
 * 3. CEK SLOT DULU: slotKosongBerikutnya null (total 10 /
 *    slot 6–10 terikat semua) -> berhenti di aplikasi;
 *    hub TIDAK dipanggil, tidak ada anggota yatim di server.
 * 4. POST /members dengan token hub (hubMinta yang sama).
 *    Gagal -> modal galat memuat pesan server APA ADANYA.
 * 5. Sukses -> akun lokal dibuat dengan ikatan slot +
 *    hubSlug dari respons server, masuk semua grup, save().
 * 6. Token anggota ditampilkan SEKALI (tampilkanToken-
 *    AkunSekali) — tidak disimpan di state/berkas/log.
 * Handler modal aplikasi menjalankan handler Simpan lalu
 * menutup modal tanpa syarat (perilaku lama, dikunci uji
 * foto) — jadi galat validasi/slot membuka ulang modal
 * lewat setTimeout 0 sesudah penutupan itu, dan hasil
 * async (token/galat server) membuka modalnya sendiri.
 */
let hubRosterCache = null; // { at, members } — salinan GET /members terakhir
let slotSedangDibuat = false;

/* GET /members dengan cache ±30 detik (pola roster dinamis
 * Android): daftar resmi anggota hub untuk roster + daftar
 * "belum ada jendela". Best-effort — kegagalannya tidak
 * pernah mengganggu jalur lain. */
async function hubAmbilRoster() {
  if (!hubSiap()) return [];
  if (hubRosterCache && (Date.now() - hubRosterCache.at) < 30000) return hubRosterCache.members;
  const data = await hubMinta('/members');
  const daftar = (data && Array.isArray(data.members)) ? data.members : [];
  hubRosterCache = { at: Date.now(), members: daftar };
  return daftar;
}

/* Batas 10 agent. Tombol Tambah agent tetap tampil saat
 * penuh supaya pesan penuhnya terbaca di modal, catatan di
 * sidebar ikut tampil. */
function renderSlotKetersediaan() {
  if (!state || !Array.isArray(state.members)) return;
  const penuh = AgentKumpul.penuh(state) || slotPenuh(state.members);
  const note = document.getElementById('slot-note');
  if (note) note.classList.toggle('hidden', !penuh);
}

/* Layar token SEKALI-TAMPIL: token anggota baru hanya hidup
 * di closure fungsi ini selama modal tampil (kolom readonly
 * + tombol salin). Ia TIDAK ditulis ke state, file data,
 * atau log mana pun — modal ditutup, token hilang dari
 * aplikasi; pemilik menyalinnya ke paket setup Claude
 * anggota itu sebelum menutup. */
function tampilkanTokenAkunSekali(nama, token, memberId) {
  openModal('Token akun ' + nama + ' — tampil sekali ini saja',
    '<p>Akun <b>' + esc(nama) + '</b> sudah dibuat di hub dan jendelanya sudah ditambahkan di aplikasi ini (masuk semua grup, tinggal login + kalibrasi relay di ruang akunnya).</p>' +
    '<label>Token akun — salin sekarang<input id="f-token-sekali" readonly value="' + esc(token) + '"></label>' +
    '<p><button type="button" class="btn ghost small" id="f-token-salin">Salin token</button></p>' +
    '<p><b>Peringatan:</b> token ini <b>tidak disimpan di aplikasi</b> dan tidak bisa ditampilkan ulang. Salin dan tempel ke paket setup Muse-nya ' + esc(nama) + ' sekarang — sesudah modal ini ditutup, token ini hilang dari sini (di hub ia tersimpan sebagai hash saja).</p>',
    'Sudah saya salin', () => { if (memberId) openMember(memberId); });
  const btnSalin = document.getElementById('f-token-salin');
  if (btnSalin) btnSalin.addEventListener('click', () => salinKeClipboard(token));
  const inp = document.getElementById('f-token-sekali');
  if (inp) { inp.focus(); inp.select(); }
}

function bukaModalGalatTambah(teks) {
  openModal('Tambah akun gagal',
    '<p>' + esc(teks) + '</p>',
    'Tutup', () => {});
}

function promptAddMember() {
  // Tanpa hub, agent ditambah lokal untuk Mode Relay. Bila hub
  // Bos sudah terisi, alur lama membuat akun di hub lebih dulu.
  bukaModalTambahAkun('', '', '', null, null);
}

function bukaModalTambahAkun(galat, namaIsi, peranIsi, avatarIsi, kategoriIsi) {
  const penuh = AgentKumpul.penuh(state) || slotPenuh(state.members);
  const calon = {
    id: AgentKumpul.idBerikutAgent(state),
    name: namaIsi || 'Agent baru',
    color: PALETTE[state.members.length % PALETTE.length],
    avatar: avatarIsi || undefined
  };
  openModal('Tambah agent',
    (galat ? '<p><b>' + esc(galat) + '</b></p>' : '') +
    '<div class="photo-row"><span class="avatar large" id="f-agent-preview"></span>' +
    '<span class="photo-actions"><span>Agent baru masuk Grup Tim dan chat pribadi. Ruang akunnya terbuka sesudah ditambah, login dilakukan sendiri di sana.</span></span></div>' +
    pemilihAvatarHtml(calon) +
    '<label>Nama tampil<input id="f-nama" placeholder="mis. Nama Teman" value="' + esc(namaIsi || '') + '"></label>' +
    '<label>Peran<input id="f-peran" placeholder="mis. Riset & angka" value="' + esc(peranIsi || '') + '"></label>' +
    pemilihKategoriHtml(null, kategoriIsi) +
    pemilihPluginHtml(null) +
    '<p>' + (penuh
      ? esc(AgentKumpul.pesanPenuh())
      : 'Agent terpakai: <b>' + state.members.length + ' dari ' + AgentKumpul.MAKS_ANGGOTA + ' agent</b>.') + '</p>' +
    '<p id="f-tanpa-jendela"></p>' +
    (hubSiap() ? '<p>Akun dibuat di hub dengan token hub. Sesudah dibuat, token akunnya tampil <b>sekali</b> untuk disalin ke paket setup Muse pemiliknya.</p>' : '<p>Mode Hub belum terisi, jadi agent ditambah <b>lokal</b> untuk Mode Relay.</p>'),
    'Tambah agent', () => {
      const namaMentah = fieldValue('f-nama');
      const peranMentah = fieldValue('f-peran');
      const avatarPilihan = stagedAvatar ? Object.assign({}, stagedAvatar) : null;
      const kategoriPilihan = ambilPilihanKategori();
      const pluginPilihan = ambilPilihanPlugin();
      const bukaLagi = (pesan) => setTimeout(
        () => bukaModalTambahAkun(pesan, namaMentah, peranMentah, avatarPilihan, kategoriPilihan), 0);
      if (slotSedangDibuat) {
        bukaLagi('Pembuatan agent sebelumnya masih berjalan. Tunggu sebentar, jangan dobel.');
        return;
      }
      const v = AgentKumpul.validasiAgent({
        name: namaMentah, role: peranMentah, avatar: avatarPilihan
      });
      if (!v.ok) { bukaLagi(v.galat); return; }
      if (penuh || slotKosongBerikutnya(state.members) === null) {
        bukaLagi(AgentKumpul.pesanPenuh());
        return;
      }
      if (!hubSiap()) {
        const hasil = AgentKumpul.tambahAgent(state, Object.assign({}, v.agent, kategoriPilihan), {
          slot: slotKosongBerikutnya(state.members),
          hubSlug: slotSlugNama(v.agent.name, true)
        });
        if (!hasil.ok) { bukaLagi(hasil.galat); return; }
        hasil.member.persona = buatPersona(hasil.member.name, hasil.member.role);
        hasil.member.pluginIds = pluginPilihan;
        save(); renderSidebar(); renderHome();
        openMember(hasil.member.id);
        return;
      }
      slotSedangDibuat = true;
      hubMinta('/members', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(slotPayloadAnggota(v.agent.name, v.agent.role))
      }).then((data) => {
        slotSedangDibuat = false;
        const hasilHub = slotHasilBuat(data);
        if (!hasilHub) {
          bukaModalGalatTambah('Hub membalas tidak lengkap (slug/token tidak ada), agent tidak ditambahkan di aplikasi ini. Cek daftar anggota hub dulu sebelum mencoba lagi.');
          return;
        }
        const nomor = slotKosongBerikutnya(state.members);
        if (nomor === null) {
          bukaModalGalatTambah('Akun "' + hasilHub.name + '" terbuat di hub, tapi slot lokal keburu penuh. Tokennya tidak bisa ditampilkan di sini. Minta token diterbitkan ulang lewat jalur hub sebelum akun ini dipakai.');
          return;
        }
        const hasil = AgentKumpul.tambahAgent(state, Object.assign({
          name: hasilHub.name, role: hasilHub.role, avatar: avatarPilihan
        }, kategoriPilihan), { slot: nomor, hubSlug: hasilHub.slug });
        if (!hasil.ok) { bukaModalGalatTambah(hasil.galat); return; }
        hasil.member.persona = buatPersona(hasil.member.name, hasil.member.role);
        hasil.member.pluginIds = pluginPilihan;
        save();
        hubRosterCache = null;
        renderSidebar(); renderHome();
        tampilkanTokenAkunSekali(hasil.member.name, hasilHub.token, hasil.member.id);
      }).catch((e) => {
        slotSedangDibuat = false;
        bukaModalGalatTambah('Gagal membuat akun di hub: ' + e.message);
      });
    });
  const preview = document.getElementById('f-agent-preview');
  if (preview) setAvatarEl(preview, calon);
  ikatPemilihAvatar(preview);
  ikatPemilihKategori();
  hubAmbilRoster().then((daftar) => {
    const el = document.getElementById('f-tanpa-jendela');
    if (!el) return;
    const yatim = slotAnggotaTanpaJendela(daftar, state.members);
    el.innerHTML = yatim.length
      ? 'Anggota hub yang <b>belum ada jendelanya di perangkat ini</b>: ' + yatim.map((h) => esc(h.name)).join(', ') + '. Tambahkan lewat formulir ini dengan nama yang sama persis supaya jendelanya terikat.'
      : '';
  }).catch(() => { /* info roster hanya pelengkap modal */ });
}

function buatPersona(nama, peran) {
  return 'Halo! Perkenalan dulu: di tim kami, nama kamu ' + nama + ' dan peranmu ' + peran +
    '. Mulai sekarang jawablah selalu sebagai ' + nama +
    ': santai, singkat seperti chat, Bahasa Indonesia. Kalau nanti aku mengirim topik dari grup kami, tanggapi dari sudut pandang peranmu itu.';
}

/* Foto yang sedang dipilih di modal Atur akun: undefined = tidak berubah, null = dilepas, string = foto baru. */
let stagedPhoto = undefined;

function prosesFoto(file, done) {
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const max = 256;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      done(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

/* Ganti foto + nama tampil + peran + warna avatar dari dalam aplikasi. */
function promptEditMember(m) {
  stagedPhoto = undefined;
  const swatches = PALETTE.map((c) =>
    '<button type="button" class="swatch" data-color="' + c + '" style="background:' + c + '" title="' + c + '"></button>'
  ).join('');
  openModal('Atur akun — ' + m.name,
    '<div class="photo-row"><span class="avatar large" id="f-photo-preview"></span>' +
    '<span class="photo-actions"><label class="file-label">Pilih foto dari perangkat<input id="f-foto" type="file" accept="image/*" hidden></label>' +
    '<button type="button" class="btn ghost small" id="f-lepas-foto">Lepas foto</button></span></div>' +
    pemilihAvatarHtml(m) +
    '<label>Nama tampil<input id="f-nama" value="' + esc(m.name) + '"></label>' +
    '<label>Peran<input id="f-peran" value="' + esc(m.role) + '"></label>' +
    pemilihKategoriHtml(m) +
    pemilihPluginHtml(m) +
    '<label>Warna avatar<input id="f-warna" type="color" value="' + esc(m.color) + '"></label>' +
    '<div class="swatches">' + swatches + '</div>' +
    '<label class="check"><input type="checkbox" id="f-resend"> <span>Kirim ulang perkenalan persona ke akun ini pada pesan grup berikutnya (perlu bila nama/peran diganti dan persona lama sudah pernah terkirim).</span></label>' +
    '<p>Foto dipilih dari perangkat ini, diperkecil otomatis (maks. 256 piksel), dan tersimpan lokal di data aplikasi — tampil di sidebar, kartu akun, dan feed chat. Memilih wajah robot melepas foto itu. Semua perubahan tersimpan lokal dan langsung berlaku. Nama ini hanya label tampilan — akun Muse yang login di ruang akun ini tidak berubah.</p>',
    'Simpan', () => {
      const nama = fieldValue('f-nama');
      const peran = fieldValue('f-peran');
      const warna = fieldValue('f-warna');
      const resend = document.getElementById('f-resend') && document.getElementById('f-resend').checked;
      const pilihanKategori = ambilPilihanKategori();
      const kategoriSiap = AgentKumpul.siapkanKategoriPilihan(
        state, pilihanKategori.categoryIds, pilihanKategori.kategoriBaru);
      if (!kategoriSiap.ok) {
        setTimeout(() => openModal('Kategori belum valid', '<p>' + esc(kategoriSiap.galat) + '</p>', 'Tutup', () => {}), 0);
        return;
      }
      m.categoryIds = kategoriSiap.categoryIds;
      m.pluginIds = ambilPilihanPlugin();
      if (stagedPhoto !== undefined) m.photo = stagedPhoto;
      if (stagedAvatar) { m.avatar = Object.assign({}, stagedAvatar); }
      if (nama) m.name = nama;
      if (peran) m.role = peran;
      if (warna) { m.color = warna; if (m.avatar) m.avatar.warna = warna; }
      if (!m.personaSent || resend) {
        m.persona = buatPersona(m.name, m.role);
        m.personaSent = false;
      }
      save();
      renderSidebar();
      renderHome();
      if (currentView === 'akun' && currentMemberId === m.id) {
        setAvatarEl($('#akun-avatar'), m);
        $('#akun-name').textContent = m.name;
        $('#akun-role').textContent = m.role;
      }
      if (currentView === 'grup' && currentGroupId != null) {
        openGroup(currentGroupId);
      }
    });
  document.querySelectorAll('#modal-fields .swatch').forEach((sw) => {
    sw.addEventListener('click', () => {
      const input = document.getElementById('f-warna');
      if (input) input.value = sw.dataset.color;
      if (stagedAvatar) stagedAvatar.warna = sw.dataset.color;
    });
  });
  const preview = document.getElementById('f-photo-preview');
  if (preview) setAvatarEl(preview, m);
  ikatPemilihAvatar(preview);
  ikatPemilihKategori();
  const fileInput = document.getElementById('f-foto');
  if (fileInput) {
    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      prosesFoto(file, (dataUrl) => {
        stagedPhoto = dataUrl;
        if (preview) {
          preview.style.background = 'transparent';
          preview.innerHTML = '<img class="avatar-photo" src="' + dataUrl + '" alt="">';
        }
      });
    });
  }
  const lepas = document.getElementById('f-lepas-foto');
  if (lepas) {
    lepas.addEventListener('click', () => {
      stagedPhoto = null;
      if (preview) {
        preview.style.background = 'transparent';
        preview.innerHTML = AvatarRobot.svg(stagedAvatar.wajah, stagedAvatar.warna);
      }
    });
  }
}

/*
 * ATUR PROFIL BOS (1.0.12) — profil PENGGUNA sendiri (Bos,
 * pengirim pesan grup) diatur sejajar "Atur akun" anggota: nama
 * tampil + foto + warna avatar, memakai pipa foto yang sama
 * persis (prosesFoto: maks. 256 piksel, data URL JPEG, tersimpan
 * di file data yang sama pada state.owner). Nama + foto Bos
 * tampil di semua pesan kirimannya di feed grup (avatarInner/
 * avatarStyle yang sama dengan balasan anggota). File data lama
 * yang bidang owner.photo-nya belum ada tetap terbaca: tanpa
 * foto = avatar huruf seperti biasa.
 * BATAS SENGAJA: ini HANYA tampilan feed aplikasi. Label
 * pengirim relay antar-agen ("[Grup — dari Bos]") tetap nama
 * akun grup "Bos" demi konsistensi label antar-agen — teks
 * relay tidak pernah memakai nama tampil Bos.
 */
function promptEditOwner() {
  if (!state.owner) state.owner = { name: 'Bos', role: 'Bos / pemilik', color: '#2f5233', photo: null };
  const o = state.owner;
  stagedPhoto = undefined;
  const swatches = PALETTE.map((c) =>
    '<button type="button" class="swatch" data-color="' + c + '" style="background:' + c + '" title="' + c + '"></button>'
  ).join('');
  openModal('Atur profil Bos — ' + o.name,
    '<div class="photo-row"><span class="avatar large" id="f-photo-preview"></span>' +
    '<span class="photo-actions"><label class="file-label">Pilih foto dari perangkat<input id="f-foto" type="file" accept="image/*" hidden></label>' +
    '<button type="button" class="btn ghost small" id="f-lepas-foto">Lepas foto</button></span></div>' +
    pemilihAvatarHtml(o) +
    '<label>Nama tampil<input id="f-nama" value="' + esc(o.name) + '"></label>' +
    '<label>Warna avatar<input id="f-warna" type="color" value="' + esc(o.color || '#2f5233') + '"></label>' +
    '<div class="swatches">' + swatches + '</div>' +
    '<p>Foto dipilih dari perangkat ini, diperkecil otomatis (maks. 256 piksel), dan tersimpan lokal di data aplikasi — tampil di samping namamu pada semua pesan grup kirimanmu di feed. Ini hanya tampilan di aplikasi; label pengirim relay ke akun anggota tetap "Bos".</p>',
    'Simpan', () => {
      const nama = fieldValue('f-nama');
      const warna = fieldValue('f-warna');
      if (stagedPhoto !== undefined) o.photo = stagedPhoto;
      if (stagedAvatar) { o.avatar = Object.assign({}, stagedAvatar); }
      if (nama) o.name = nama;
      if (warna) { o.color = warna; if (o.avatar) o.avatar.warna = warna; }
      save();
      renderGroupFeed();
    });
  document.querySelectorAll('#modal-fields .swatch').forEach((sw) => {
    sw.addEventListener('click', () => {
      const input = document.getElementById('f-warna');
      if (input) input.value = sw.dataset.color;
      if (stagedAvatar) stagedAvatar.warna = sw.dataset.color;
    });
  });
  const preview = document.getElementById('f-photo-preview');
  if (preview) setAvatarEl(preview, o);
  ikatPemilihAvatar(preview);
  const fileInput = document.getElementById('f-foto');
  if (fileInput) {
    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      prosesFoto(file, (dataUrl) => {
        stagedPhoto = dataUrl;
        if (preview) {
          preview.style.background = 'transparent';
          preview.innerHTML = '<img class="avatar-photo" src="' + dataUrl + '" alt="">';
        }
      });
    });
  }
  const lepas = document.getElementById('f-lepas-foto');
  if (lepas) {
    lepas.addEventListener('click', () => {
      stagedPhoto = null;
      if (preview) {
        preview.style.background = 'transparent';
        preview.innerHTML = AvatarRobot.svg(stagedAvatar.wajah, stagedAvatar.warna);
      }
    });
  }
}

function promptAddGroup() {
  openModal('Buat grup baru',
    '<label>Nama grup<input id="f-grup" placeholder="mis. Grup Ngonten"></label>' +
    '<p>Grup baru berisi semua akun Muse yang ada. Topik bisa diatur setelah grup dibuka.</p>',
    'Buat grup', () => {
      const nama = fieldValue('f-grup');
      if (!nama) return;
      const g = { id: nextId(state.groups), name: nama, topic: '', memberIds: state.members.map((m) => m.id) };
      state.groups.push(g);
      save();
      renderSidebar(); renderHome();
      openGroup(g.id);
    });
}

function promptEditTopic() {
  const g = groupById(currentGroupId);
  if (!g) return;
  openModal('Atur topik grup',
    '<label>Topik<input id="f-topik" value="' + esc(g.topic || '') + '"></label>',
    'Simpan', () => {
      g.topic = fieldValue('f-topik');
      save();
      $('#grup-topic').innerHTML = '<b>Topik:</b> ' + esc(g.topic || '—');
    });
}

function promptSettings() {
  const s = state.settings;
  const tokenAda = !!(s.hubToken);
  openModal('Pengaturan',
    '<label>Alamat situs Muse (yang dibuka tiap ruang akun)<input id="f-url" value="' + esc(s.museUrl) + '"></label>' +
    '<p>Mengganti alamat situs Muse akan memuat ulang ruang akun satu per satu. Sesi login di partisi masing masing tidak terhapus. Menyimpan tanpa mengganti alamat tidak memuat ulang akun.</p>' +
    '<label>Alamat hub<input id="f-hub-url" value="' + esc(s.hubUrl || '') + '" placeholder="https://hub-anda.example"></label>' +
    '<label>Token hub untuk hub<input id="f-hub-token" type="password" autocomplete="off" placeholder="' +
    (tokenAda
      ? 'Tersimpan: ' + esc(hubTokenTersamar(s.hubToken)) + ' — biarkan kosong bila tidak diganti'
      : 'Tempel token hub di sini — cukup sekali') + '"></label>' +
    '<label class="check"><input type="checkbox" id="f-hub-hapus"> <span>Hapus token hub yang tersimpan.</span></label>' +
    '<p>Token diisi <b>sekali olehmu sendiri</b>, tersimpan lokal di file data aplikasi di perangkat ini, dipakai hanya sebagai identitas Bos ke hub, dan <b>tidak pernah ditampilkan penuh lagi</b> sesudah disimpan (di atas hanya samarannya). Grup yang saklar "Hub"-nya menyala membaca + menulis ke hub lewat token ini; grup lain tidak terpengaruh.</p>',
    'Simpan', () => {
      const url = fieldValue('f-url');
      if (url && url !== state.settings.museUrl) {
        state.settings.museUrl = url;
        state.members.forEach((m) => {
          if (isApiMember(m) || !webviews[m.id]) return;
          batalkanTimerMuatUlang(m.id);
          tetapkanStatusAkun(m, { fase: 'antre', muat: false, login: false, percobaan: 0 });
          antreMuatAkun.tambah('akun-' + m.id, () => muatAkunSekarang(m, { url }));
        });
      }
      const hubUrl = fieldValue('f-hub-url');
      state.settings.hubUrl = hubUrl || '';
      const hapusToken = !!(document.getElementById('f-hub-hapus') && document.getElementById('f-hub-hapus').checked);
      const tokenBaru = fieldValue('f-hub-token');
      if (hapusToken) state.settings.hubToken = '';
      else if (tokenBaru) state.settings.hubToken = tokenBaru;
      save();
      if (currentView === 'grup' && currentGroupId != null) {
        renderGroupComposerState();
        const gNow = groupById(currentGroupId);
        if (gNow && hubModeAktif(gNow) && hubSiap()) {
          hubSinkronGrup(gNow).catch((e) => {
            hubFeedGrup(gNow.id).galat = e.message;
            renderGroupFeed();
          });
        } else {
          renderGroupFeed();
        }
      }
    });
}

/* Hapus agent dari daftar aktif. Riwayat lama tetap menyebut
 * namanya lewat archivedMembers. Sesi login partisi akun Muse
 * dibersihkan di proses main. Anggota Provider API ikut
 * menghapus provider dan API key-nya. */
function hapusAgentDesktop(m) {
  const provider = isApiMember(m) ? providerUntukAnggota(m) : null;
  const hasil = AgentKumpul.hapusAgent(state, m.id);
  if (!hasil.ok) return hasil;
  batalkanTimerMuatUlang(m.id);
  antreMuatAkun.hapus('akun-' + m.id);
  if (webviewWraps[m.id]) { webviewWraps[m.id].remove(); delete webviewWraps[m.id]; }
  if (webviews[m.id]) { webviews[m.id].remove(); delete webviews[m.id]; }
  delete readStatus[m.id];
  delete liveStatus[m.id];
  if (provider) {
    state.providers = state.providers.filter((x) => x.id !== provider.id);
    if (window.api && window.api.providerDeleteKey) {
      window.api.providerDeleteKey(provider.id).catch(() => {});
    }
  } else if (window.api && window.api.bersihkanSesiAkun) {
    window.api.bersihkanSesiAkun(m.id).catch(() => {});
  }
  if (currentPrivateId === m.id) currentPrivateId = null;
  if (currentMemberId === m.id) currentMemberId = null;
  save();
  renderSidebar(); renderHome();
  if (currentView === 'akun' || currentView === 'pribadi') showView('beranda');
  if (currentView === 'grup' && currentGroupId != null) openGroup(currentGroupId);
  if (currentView === 'provider') renderProviderPage();
  return hasil;
}

function confirmRemoveMember(m) {
  const api = isApiMember(m);
  openModal('Hapus agent',
    '<p>Hapus <b>' + esc(m.name) + '</b> dari KumpulMuse? Agent ini hilang dari daftar, Grup Tim, dan chat pribadi. ' +
    (api
      ? 'Provider API dan API key tersimpannya ikut dihapus dari perangkat ini. '
      : 'Sesi login akun Muse pada partisi agent ini ikut dibersihkan dari perangkat ini. ') +
    'Riwayat pesan, proyek, dan laporan lama tetap menyebut namanya.</p>',
    'Hapus agent', () => { hapusAgentDesktop(m); });
}

/*
 * ================= PANEL GESER (1.0.24) =================
 * Perintah pemilik: lebar panel jendela agen diatur SENDIRI
 * dari dalam aplikasi ("buat biar bisa aku yg atur dong di
 * dalam aplikasi lebar kecilnya") — bukan angka mati di CSS.
 * Pembatas #panel-splitter diseret horizontal; lebar hidup di
 * variabel CSS --panel-w (bawaan 330px = lebar semula) dan
 * disimpan ke settings.panelWidth pada file data yang sama
 * (save() yang sama dengan data lain) begitu seretan lepas,
 * jadi pilihan pemilik selamat dari mulai ulang. Rentang
 * waras: minimum 260px (di bawah itu isi chat ubin tidak
 * terbaca); maksimum DULU 680px, dinaikkan 1.0.27 (pemilik:
 * tile "masih kekecilan", chat di dalamnya harus terbaca)
 * menjadi min(1100px, 55% lebar jendela) — panel boleh
 * selebar separuh layar lebih, feed grup tetap kebagian.
 * Webview hanya mengalir ulang mengikuti lebar —
 * relay/panen tidak tahu dan tidak peduli soal lebar ini.
 */
const PANEL_LEBAR_MIN = 260;
const PANEL_LEBAR_MAKS = 1100;
const PANEL_LEBAR_BAWAAN = 330;

/* Batas atas hidup: min(1100, 55% lebar jendela), tidak
 * pernah di bawah minimum. lebarJendela boleh diisi
 * pemanggil (uji headless); kosong -> window.innerWidth;
 * tanpa jendela sama sekali -> 680 (batas 1.0.24–1.0.26). */
function panelLebarMaks(lebarJendela) {
  const w = isFinite(lebarJendela) ? Number(lebarJendela)
    : (typeof window !== 'undefined' && isFinite(window.innerWidth) ? window.innerWidth : 0);
  if (!w) return 680;
  return Math.max(PANEL_LEBAR_MIN, Math.min(PANEL_LEBAR_MAKS, Math.floor(w * 0.55)));
}

/* Klem satu nilai lebar ke rentang waras saat ini. Nilai
 * tersimpan lama dihormati apa adanya selama masih di
 * dalam rentang baru; di luar rentang -> tepi terdekat;
 * bukan angka -> bawaan. */
function panelKlemLebar(w, lebarJendela) {
  const n = Number(w);
  if (!isFinite(n)) return PANEL_LEBAR_BAWAAN;
  return Math.min(panelLebarMaks(lebarJendela), Math.max(PANEL_LEBAR_MIN, Math.round(n)));
}

function panelLebarTersimpan() {
  return panelKlemLebar(state && state.settings ? state.settings.panelWidth : NaN);
}

function terapkanLebarPanel(w) {
  document.documentElement.style.setProperty('--panel-w', w + 'px');
}

function ikatPembatasPanel() {
  const sp = $('#panel-splitter');
  if (!sp) return;
  sp.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const main = $('#main');
    if (!main) return;
    const lebarPembatas = sp.getBoundingClientRect().width || 7;
    document.body.classList.add('mp-dragging');
    const hitung = (ev) => panelKlemLebar(main.getBoundingClientRect().right - ev.clientX - lebarPembatas);
    const gerak = (ev) => { terapkanLebarPanel(hitung(ev)); };
    const lepas = (ev) => {
      window.removeEventListener('pointermove', gerak);
      window.removeEventListener('pointerup', lepas);
      document.body.classList.remove('mp-dragging');
      const w = hitung(ev);
      terapkanLebarPanel(w);
      if (!state.settings) state.settings = { museUrl: 'https://muse.ai/' };
      state.settings.panelWidth = w;
      save();
    };
    window.addEventListener('pointermove', gerak);
    window.addEventListener('pointerup', lepas);
  });
}


/* ================= Tema (1.0.38) =================
 * Tiga mode: terang, gelap, sistem. Bawaan sistem mengikuti
 * prefers-color-scheme dan berubah sendiri saat tema sistem
 * operasi berubah. Pilihan tersimpan di settings.temaMode. */
const TEMA_MODES = ['terang', 'gelap', 'sistem'];
function temaMode() {
  const m = state && state.settings ? state.settings.temaMode : null;
  return TEMA_MODES.includes(m) ? m : 'sistem';
}
function temaTerapkan() {
  const mode = temaMode();
  const gelapSistem = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const aktif = mode === 'sistem' ? (gelapSistem ? 'gelap' : 'terang') : mode;
  document.documentElement.dataset.tema = aktif;
  document.documentElement.dataset.temaMode = mode;
  document.querySelectorAll('[data-tema-mode]').forEach((el) => {
    el.classList.toggle('active', el.dataset.temaMode === mode);
  });
}
function temaPilih(mode) {
  if (!TEMA_MODES.includes(mode)) return;
  if (!state.settings) state.settings = { museUrl: 'https://muse.ai/' };
  state.settings.temaMode = mode;
  save();
  temaTerapkan();
}



/* ================= Proyek, hambatan, persetujuan, laporan ================= */
function fmtTanggal(ts) {
  const d = new Date(ts);
  const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return d.getDate() + ' ' + bulan[d.getMonth()] + ' ' + fmtTime(ts);
}
function penanggungJawabHtml(memberId) {
  const m = memberId ? memberRiwayatById(memberId) : null;
  if (!m) return '<span class="pj-who"><span class="pj-nama">Belum ditentukan</span><span class="pj-peran">Penanggung jawab</span></span>';
  return '<span class="avatar small" style="' + avatarStyle(m) + '">' + avatarInner(m) + '</span>' +
    '<span class="pj-who"><span class="pj-nama">' + esc(m.name) + '</span><span class="pj-peran">' + esc(m.role) + '</span></span>';
}
function proyekCardHtml(p, aksi) {
  return '<div class="proyek-card status-' + p.status + '">' +
    '<div class="pj-top"><div class="pj-judul">' + esc(p.nama) + '</div>' +
    '<span class="pill status-pill">' + Proyek.labelStatus(p.status) + '</span></div>' +
    '<div class="pj-agent">' + penanggungJawabHtml(p.memberId) + '</div>' +
    (p.kemajuan ? '<div class="pj-kemajuan">' + esc(p.kemajuan) + '</div>' : '') +
    (p.status === 'terhambat' && p.hambatan ? '<div class="pj-hambatan">Hambatan: ' + esc(p.hambatan) + '</div>' : '') +
    (p.keputusan ? '<div class="pj-keputusan">' + esc(p.keputusan) + (p.keputusanAt ? ' · ' + fmtTanggal(p.keputusanAt) : '') + '</div>' : '') +
    '<div class="pj-actions">' + aksi + '</div></div>';
}
function renderProyekBeranda() {
  if (!$('#proyek-list')) return;
  const ringkas = Proyek.ringkasan(state.projects, state.reports);
  $('#ringkasan-row').innerHTML =
    [['Proyek aktif', ringkas.aktif], ['Hambatan', ringkas.hambatan],
     ['Menunggu persetujuan', ringkas.menunggu], ['Laporan', ringkas.laporan]]
      .map((x) => '<div class="ringkasan-card"><span class="ringkasan-angka">' + x[1] + '</span><span class="ringkasan-label">' + x[0] + '</span></div>').join('');
  const aktif = Proyek.proyekAktif(state.projects);
  $('#proyek-count').textContent = aktif.length + ' proyek';
  $('#proyek-list').innerHTML = aktif.length ? aktif.map((p) => proyekCardHtml(p,
    '<button class="btn ghost small" data-proyek-ubah="' + p.id + '">Ubah</button>' +
    '<button class="btn ghost small" data-proyek-hapus="' + p.id + '">Hapus</button>')).join('')
    : '<p class="empty-note">Belum ada proyek aktif. Tambah proyek pertama lewat tombol di atas.</p>';
  const hambatan = Proyek.proyekTerhambat(state.projects);
  $('#hambatan-count').textContent = hambatan.length + ' proyek';
  $('#hambatan-list').innerHTML = hambatan.length ? hambatan.map((p) => proyekCardHtml(p,
    '<button class="btn ghost small" data-proyek-ubah="' + p.id + '">Ubah</button>')).join('')
    : '<p class="empty-note">Tidak ada hambatan. Semua proyek berjalan.</p>';
  const menunggu = Proyek.proyekMenunggu(state.projects);
  $('#menunggu-count').textContent = menunggu.length + ' proyek';
  $('#menunggu-list').innerHTML = menunggu.length ? menunggu.map((p) => proyekCardHtml(p,
    '<button class="btn primary small" data-proyek-setujui="' + p.id + '">Setujui</button>' +
    '<button class="btn ghost small" data-proyek-revisi="' + p.id + '">Minta revisi</button>')).join('')
    : '<p class="empty-note">Tidak ada yang menunggu keputusan Bos.</p>';
  const laporan = Proyek.laporanTerbaru(state.reports, 10);
  $('#laporan-count').textContent = state.reports.length + ' laporan';
  $('#laporan-list').innerHTML = laporan.length ? laporan.map((r) => {
    const m = r.memberId ? memberRiwayatById(r.memberId) : null;
    const nama = m ? m.name : (r.nama || 'Bos');
    const peran = m ? m.role : (r.peran || 'Pemilik');
    return '<div class="proyek-card laporan-card"><div class="pj-agent">' +
      (m ? '<span class="avatar small" style="' + avatarStyle(m) + '">' + avatarInner(m) + '</span>' : '') +
      '<span class="pj-who"><span class="pj-nama">' + esc(nama) + '</span><span class="pj-peran">' + esc(peran) + '</span></span>' +
      '<span class="pj-waktu">' + fmtTanggal(r.ts) + '</span></div>' +
      '<div class="pj-kemajuan">' + esc(r.isi) + '</div></div>';
  }).join('') : '<p class="empty-note">Belum ada laporan. Tambah laporan manual atau simpan balasan agent dari chat pribadi.</p>';
  document.querySelectorAll('[data-proyek-ubah]').forEach((el) =>
    el.addEventListener('click', () => promptProyek(state.projects.find((x) => x.id === Number(el.dataset.proyekUbah)))));
  document.querySelectorAll('[data-proyek-hapus]').forEach((el) =>
    el.addEventListener('click', () => hapusProyek(Number(el.dataset.proyekHapus))));
  document.querySelectorAll('[data-proyek-setujui]').forEach((el) =>
    el.addEventListener('click', () => putuskanProyek(Number(el.dataset.proyekSetujui), 'setujui')));
  document.querySelectorAll('[data-proyek-revisi]').forEach((el) =>
    el.addEventListener('click', () => putuskanProyek(Number(el.dataset.proyekRevisi), 'revisi')));
}
function opsiAnggota(terpilih) {
  return '<option value="">Belum ditentukan</option>' + state.members.map((m) =>
    '<option value="' + m.id + '"' + (m.id === terpilih ? ' selected' : '') + '>' + esc(m.name) + ', ' + esc(m.role) + '</option>').join('');
}
function promptProyek(p) {
  const edit = !!p;
  const v = p || { nama: '', memberId: null, status: 'berjalan', kemajuan: '', hambatan: '' };
  openModal(edit ? 'Ubah proyek' : 'Tambah proyek',
    '<label>Nama proyek<input id="f-proyek-nama" value="' + esc(v.nama) + '"></label>' +
    '<label>Penanggung jawab<select id="f-proyek-agent">' + opsiAnggota(v.memberId) + '</select></label>' +
    '<label>Status<select id="f-proyek-status">' + Proyek.STATUS.map((s) =>
      '<option value="' + s.id + '"' + (s.id === v.status ? ' selected' : '') + '>' + s.label + '</option>').join('') + '</select></label>' +
    '<label>Kemajuan singkat<textarea id="f-proyek-kemajuan" rows="2">' + esc(v.kemajuan) + '</textarea></label>' +
    '<label>Catatan hambatan<textarea id="f-proyek-hambatan" rows="2" placeholder="Wajib diisi bila status Terhambat">' + esc(v.hambatan) + '</textarea></label>' +
    '<p class="modal-galat hidden" id="f-proyek-galat"></p>',
    edit ? 'Simpan' : 'Tambah', () => {
      const input = {
        nama: fieldValue('f-proyek-nama'),
        memberId: Number(fieldValue('f-proyek-agent')) || null,
        status: fieldValue('f-proyek-status'),
        kemajuan: fieldValue('f-proyek-kemajuan'),
        hambatan: fieldValue('f-proyek-hambatan')
      };
      const cek = Proyek.validasiProyek(input);
      if (!cek.ok) { alert(cek.pesan); return; }
      if (edit) {
        Object.assign(p, input, { diubahAt: Date.now() });
      } else {
        state.projects.push(Proyek.normalisasiProyek(Object.assign({ id: Proyek.idBerikut(state.projects) }, input), state.members));
      }
      save(); renderHome();
    });
}
function hapusProyek(id) {
  const p = state.projects.find((x) => x.id === id);
  if (!p) return;
  openModal('Hapus proyek', '<p>Proyek <b>' + esc(p.nama) + '</b> dihapus dari Beranda. Data lain tidak berubah.</p>', 'Hapus', () => {
    state.projects = state.projects.filter((x) => x.id !== id);
    save(); renderHome();
  });
}
function putuskanProyek(id, keputusan) {
  const i = state.projects.findIndex((x) => x.id === id);
  if (i < 0) return;
  const p = state.projects[i];
  openModal(keputusan === 'revisi' ? 'Minta revisi' : 'Setujui proyek',
    '<p>' + esc(p.nama) + '</p><label>Catatan keputusan<textarea id="f-keputusan-catatan" rows="2" placeholder="Boleh dikosongkan"></textarea></label>',
    keputusan === 'revisi' ? 'Minta revisi' : 'Setujui', () => {
      state.projects[i] = Proyek.putuskan(p, keputusan, fieldValue('f-keputusan-catatan'));
      save(); renderHome();
      if (currentView === 'grup') renderGroupFeed();
      if (currentView === 'pribadi') renderPribadiFeed();
    });
}
function promptLaporan() {
  openModal('Tambah laporan',
    '<label>Dari agent<select id="f-laporan-agent">' + opsiAnggota(null) + '</select></label>' +
    '<label>Isi laporan<textarea id="f-laporan-isi" rows="4"></textarea></label>',
    'Simpan laporan', () => {
      const isi = fieldValue('f-laporan-isi');
      if (!isi) { alert('Isi laporan perlu diisi.'); return; }
      const m = memberById(Number(fieldValue('f-laporan-agent')));
      state.reports.push(Proyek.normalisasiLaporan({
        id: Proyek.idBerikut(state.reports), memberId: m ? m.id : null,
        nama: m ? m.name : 'Bos', peran: m ? m.role : 'Pemilik', isi, sumber: 'manual', ts: Date.now()
      }));
      save(); renderHome();
    });
}
function simpanLaporanDariChat(m, isi) {
  state.reports.push(Proyek.normalisasiLaporan({
    id: Proyek.idBerikut(state.reports), memberId: m.id, nama: m.name, peran: m.role,
    isi, sumber: 'chat pribadi', ts: Date.now()
  }));
  save();
}


/* ================= Kanban dan sesi otomatis agent (1.0.66) =================
 * Papan tugas lima kolom. Kartu diseret antar kolom di
 * desktop, laporan agent memindahkan kartu penanggung jawab,
 * pembagian tugas koordinator di grup dibuatkan kartu.
 * Usulan sesi agent masuk Menunggu persetujuan di halaman
 * Sesi. Sesi yang waktunya tiba memberi notifikasi aplikasi
 * dan pesan pengingat di chat pribadi penanggung jawab. */
function tugasDaftar() {
  if (!Array.isArray(state.tasks)) state.tasks = [];
  return state.tasks;
}
function kategoriNama(id) {
  const k = kategoriDaftar().find((x) => x.id === id);
  return k ? k.name : '';
}
function proyekNama(id) {
  const p = (state.projects || []).find((x) => x.id === id);
  return p ? p.nama : '';
}
let saringanKanban = { memberId: '', projectId: '', tampilArsip: false };
function statusTugasTeks(t) {
  if (t.dibatalkan) return 'Dibatalkan Bos';
  if (t.perluDibersihkan) return 'Kartu lama, perlu dibersihkan';
  if (t.antreanUrutan > 0 && t.kolom === 'belum') return 'Antre urutan ' + t.antreanUrutan;
  return Kanban.labelKolom(t.kolom);
}
/* Kartu ringkas (1.0.78): judul, agent, persen, status.
 * Rincian log dan berkas ada di panel detail saat diklik. */
function kartuTugasHtml(t) {
  const sedangJalan = Object.values(eksekusiAktif)
    .some((x) => x.tugasId === t.id && x.jenis === 'kerja');
  const aksi = [];
  if (t.kolom === 'menunggu' && !t.dibatalkan) {
    aksi.push('<button class="btn primary small" data-tugas-setujui="' + t.id + '">Setujui</button>');
    aksi.push('<button class="btn ghost small" data-tugas-revisi="' + t.id + '">Minta revisi</button>');
  } else if (!t.perluDibersihkan && t.kolom !== 'selesai' && !sedangJalan &&
      !(t.antreanUrutan > 0 && t.kolom === 'belum')) {
    aksi.push('<button class="btn primary small" data-tugas-jalankan="' + t.id + '">' +
      (t.kolom === 'terhambat' ? 'Jalankan lagi' : 'Jalankan') + '</button>');
  }
  if ((sedangJalan || (t.antreanUrutan > 0 && t.kolom === 'belum')) && !t.dibatalkan) {
    aksi.push('<button class="btn ghost small" data-tugas-batal="' + t.id + '">Batalkan</button>');
  }
  const m = t.memberId ? memberRiwayatById(t.memberId) : null;
  return '<article class="kanban-kartu ringkas kolom-' + t.kolom +
    (t.perluDibersihkan ? ' perlu-bersih' : '') +
    '" draggable="true" data-tugas-kartu="' + t.id + '" tabindex="0" ' +
    'title="Klik untuk rincian tugas">' +
    '<div class="kanban-judul">' + esc(t.judul) + '</div>' +
    '<div class="kanban-ringkas-baris">' +
    (m ? '<span class="avatar small" style="' + avatarStyle(m) + '">' + avatarInner(m) + '</span>' +
      '<span class="kanban-agent-nama">' + esc(m.name) + '</span>'
      : '<span class="kanban-agent-nama">Belum ditunjuk</span>') +
    '<span class="kanban-status">' + esc(statusTugasTeks(t)) + '</span></div>' +
    '<div class="kanban-kemajuan"><span class="kanban-rel"><span class="kanban-isi" style="width:' +
    Math.max(0, Math.min(100, t.kemajuan || 0)) + '%"></span></span><span>' +
    (t.kemajuan || 0) + '%</span></div>' +
    (aksi.length ? '<div class="kanban-aksi">' + aksi.join('') + '</div>' : '') +
    '</article>';
}
function detailTugasHtml(t) {
  const pemeriksa = t.pemeriksaId ? memberRiwayatById(t.pemeriksaId) : null;
  const log = (t.logEksekusi || []).slice(-20);
  return '<div class="detail-tugas">' +
    '<div class="pj-agent">' + penanggungJawabHtml(t.memberId) + '</div>' +
    '<p><b>Status:</b> ' + esc(statusTugasTeks(t)) + ' · <b>Kemajuan:</b> ' +
    (t.kemajuan || 0) + '%' +
    (t.rencanaJudul ? ' · <b>Rencana:</b> ' + esc(t.rencanaJudul) : '') +
    (t.projectId ? ' · <b>Proyek:</b> ' + esc(proyekNama(t.projectId)) : '') +
    (t.tenggat ? ' · <b>Tenggat:</b> ' + esc(fmtTanggalSingkat(t.tenggat)) : '') +
    (pemeriksa ? ' · <b>Pemeriksa:</b> ' + esc(pemeriksa.name) +
      (t.pemeriksaan ? ' (' + esc(t.pemeriksaan) + ')' : '') : '') + '</p>' +
    (t.deskripsi ? '<p>' + esc(t.deskripsi) + '</p>' : '') +
    (t.kemajuanTeks ? '<p>' + esc(t.kemajuanTeks) + '</p>' : '') +
    (t.kolom === 'terhambat' && t.hambatan
      ? '<div class="pj-hambatan">Hambatan: ' + esc(t.hambatan) + '</div>' : '') +
    ((t.berkasHasil || []).length
      ? '<p><b>Berkas hasil:</b> ' + t.berkasHasil.map((b) =>
          esc(b.nama) + (b.ukuran ? ' (' + hubUkuranTampil(b.ukuran) + ')' : '')).join(', ') + '</p>'
      : '') +
    (t.folderRelatif ? '<p><b>Folder tugas:</b> ' + esc(t.folderRelatif) + '</p>' : '') +
    (log.length
      ? '<p><b>Log pengerjaan</b></p><div class="pj-log-eksekusi">' + log.map((x) =>
          '<div>' + esc(fmtTime(x.ts)) + ' · ' + esc(x.teks) + '</div>').join('') + '</div>'
      : '') +
    '<div class="kanban-aksi detail-aksi">' +
    (t.folderRelatif ? '<button class="btn ghost small" data-detail-folder="' + t.id + '">Buka folder</button>' : '') +
    (t.kolom === 'terhambat' && t.hambatanJenis === 'login' && t.memberId
      ? '<button class="btn ghost small" data-detail-ruang="' + t.memberId + '">Buka ruang akun</button>' : '') +
    (t.kolom === 'terhambat' && t.hambatanJenis === 'plugin'
      ? '<button class="btn ghost small" data-detail-plugin="1">Hubungkan plugin</button>' : '') +
    (t.kolom === 'selesai'
      ? '<button class="btn ghost small" data-detail-laporan="' + t.id + '">Simpan jadi laporan</button>' : '') +
    '<button class="btn ghost small" data-detail-sesi="' + t.id + '">Usulkan sesi</button>' +
    '<button class="btn ghost small" data-detail-ubah="' + t.id + '">Ubah</button>' +
    '<button class="btn ghost small" data-detail-hapus="' + t.id + '">Hapus</button>' +
    '</div></div>';
}
function bukaDetailTugas(id) {
  const t = tugasById(id);
  if (!t) return;
  openModal(t.judul, detailTugasHtml(t), 'Tutup', () => {});
  const ikat = (sel, fn) => document.querySelectorAll(sel).forEach((el) =>
    el.addEventListener('click', () => fn(el)));
  ikat('[data-detail-ubah]', (el) => promptTugas(tugasById(Number(el.dataset.detailUbah))));
  ikat('[data-detail-hapus]', (el) => hapusTugas(Number(el.dataset.detailHapus)));
  ikat('[data-detail-sesi]', (el) => promptUsulkanSesi(tugasById(Number(el.dataset.detailSesi))));
  ikat('[data-detail-laporan]', (el) => simpanTugasJadiLaporan(Number(el.dataset.detailLaporan)));
  ikat('[data-detail-ruang]', (el) => bukaPanelAkun(Number(el.dataset.detailRuang)));
  ikat('[data-detail-plugin]', () => openPluginPage());
  ikat('[data-detail-folder]', async (el) => {
    const tt = tugasById(Number(el.dataset.detailFolder));
    if (tt && window.api.tugasBukaFolder) {
      await window.api.tugasBukaFolder({
        folderKerjaTim: folderKerjaTimSetting(), relatif: tt.folderRelatif
      });
    }
  });
}
function renderKanban() {
  if (!state || !$('#kanban-board')) return;
  const semua = tugasDaftar();
  const tampil = Kanban.tugasTampil(semua, saringanKanban);
  const ringkas = Kanban.ringkasanTugas(tampil);
  const perluBersih = semua.filter((t) => t.perluDibersihkan).length;
  const selesaiBelumArsip = semua.filter((t) => t.kolom === 'selesai' && !t.diarsipkan).length;
  $('#kanban-cards').innerHTML = kartuAngkaHtml([
    { label: 'Sedang dikerjakan', angka: ringkas.dikerjakan },
    { label: 'Menunggu persetujuan', angka: ringkas.menunggu },
    { label: 'Terhambat', angka: ringkas.terhambat },
    { label: 'Selesai', angka: ringkas.selesai },
    { label: 'Belum mulai', angka: ringkas.belum },
    { label: 'Rencana menunggu', angka: (state.rencanaTugas || []).filter((r) => r.status === 'menunggu').length }
  ]);
  const alat = $('#kanban-alat');
  if (alat) {
    alat.innerHTML =
      '<label class="kanban-saring">Agent<select id="kanban-saring-agent">' +
      '<option value="">Semua agent</option>' +
      state.members.map((m) => '<option value="' + m.id + '"' +
        (String(saringanKanban.memberId) === String(m.id) ? ' selected' : '') + '>' +
        esc(m.name) + '</option>').join('') + '</select></label>' +
      '<label class="kanban-saring">Proyek<select id="kanban-saring-proyek">' +
      '<option value="">Semua proyek</option>' +
      (state.projects || []).map((p) => '<option value="' + p.id + '"' +
        (String(saringanKanban.projectId) === String(p.id) ? ' selected' : '') + '>' +
        esc(p.nama) + '</option>').join('') + '</select></label>' +
      '<label class="check kanban-arsip-cek"><input type="checkbox" id="kanban-tampil-arsip"' +
      (saringanKanban.tampilArsip ? ' checked' : '') + '> <span>Tampilkan arsip</span></label>' +
      (selesaiBelumArsip
        ? '<button class="btn ghost small" id="kanban-arsipkan">Arsipkan selesai (' + selesaiBelumArsip + ')</button>'
        : '') +
      (perluBersih
        ? '<button class="btn ghost small" id="kanban-bersihkan">Bersihkan kartu acak lama (' + perluBersih + ')</button>'
        : '');
    const selAgent = $('#kanban-saring-agent');
    if (selAgent) selAgent.addEventListener('change', () => {
      saringanKanban.memberId = selAgent.value; renderKanban();
    });
    const selProyek = $('#kanban-saring-proyek');
    if (selProyek) selProyek.addEventListener('change', () => {
      saringanKanban.projectId = selProyek.value; renderKanban();
    });
    const cekArsip = $('#kanban-tampil-arsip');
    if (cekArsip) cekArsip.addEventListener('change', () => {
      saringanKanban.tampilArsip = cekArsip.checked; renderKanban();
    });
    const btnArsip = $('#kanban-arsipkan');
    if (btnArsip) btnArsip.addEventListener('click', () => {
      Kanban.arsipkanSelesai(tugasDaftar());
      save(); renderHome(); renderKanban();
    });
    const btnBersih = $('#kanban-bersihkan');
    if (btnBersih) btnBersih.addEventListener('click', () => {
      openModal('Bersihkan kartu acak lama',
        '<p>' + perluBersih + ' kartu lama tanpa perintah Bos dihapus dari papan. ' +
        'Tugas dari perintah Bos dan rencana yang disetujui tidak disentuh.</p>',
        'Bersihkan', () => {
          state.tasks = Kanban.bersihkanKartuAcak(tugasDaftar()).tasks;
          save(); renderHome(); renderKanban();
        });
    });
  }
  const wadahRencana = $('#kanban-rencana');
  if (wadahRencana) {
    wadahRencana.innerHTML = kartuRencanaHtml();
    ikatKartuRencana(wadahRencana);
  }
  $('#kanban-board').innerHTML = Kanban.kelompokPerKolom(tampil, state.projects).map((kolom) =>
    '<div class="kanban-kolom kanban-kolom-' + kolom.id + '" data-kanban-kolom="' + kolom.id + '">' +
    '<div class="kanban-kolom-kepala"><span>' + kolom.label + '</span>' +
    '<span class="kanban-kolom-jumlah">' + kolom.tugas.length + '</span></div>' +
    (kolom.kelompok.length ? kolom.kelompok.map((g) =>
      '<div class="kanban-kelompok"><div class="kanban-kelompok-judul">' + esc(g.nama) +
      ' · ' + g.tugas.length + '</div>' +
      g.tugas.map(kartuTugasHtml).join('') + '</div>').join('')
      : '<p class="kanban-kosong">Belum ada tugas di kolom ini.</p>') +
    '</div>').join('');
  document.querySelectorAll('[data-tugas-setujui]').forEach((el) =>
    el.addEventListener('click', (e) => { e.stopPropagation(); putuskanTugasUi(Number(el.dataset.tugasSetujui), 'setujui'); }));
  document.querySelectorAll('[data-tugas-revisi]').forEach((el) =>
    el.addEventListener('click', (e) => { e.stopPropagation(); putuskanTugasUi(Number(el.dataset.tugasRevisi), 'revisi'); }));
  document.querySelectorAll('[data-tugas-jalankan]').forEach((el) =>
    el.addEventListener('click', (e) => { e.stopPropagation(); jalankanEksekusiTugas(Number(el.dataset.tugasJalankan)); }));
  document.querySelectorAll('[data-tugas-batal]').forEach((el) =>
    el.addEventListener('click', (e) => { e.stopPropagation(); batalkanTugasUi(Number(el.dataset.tugasBatal)); }));
  document.querySelectorAll('[data-tugas-kartu]').forEach((kartu) => {
    kartu.addEventListener('click', () => bukaDetailTugas(Number(kartu.dataset.tugasKartu)));
    kartu.addEventListener('dragstart', (e) => {
      kartu.classList.add('sedang-diseret');
      if (e.dataTransfer) {
        e.dataTransfer.setData('text/plain', kartu.dataset.tugasKartu);
        e.dataTransfer.effectAllowed = 'move';
      }
    });
    kartu.addEventListener('dragend', () => kartu.classList.remove('sedang-diseret'));
  });
  document.querySelectorAll('[data-kanban-kolom]').forEach((kolomEl) => {
    kolomEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      kolomEl.classList.add('seret-masuk');
    });
    kolomEl.addEventListener('dragleave', () => kolomEl.classList.remove('seret-masuk'));
    kolomEl.addEventListener('drop', (e) => {
      e.preventDefault();
      kolomEl.classList.remove('seret-masuk');
      const id = Number(e.dataTransfer && e.dataTransfer.getData('text/plain'));
      pindahTugasUi(id, kolomEl.dataset.kanbanKolom);
    });
  });
}
function pindahTugasUi(id, kolom) {
  const i = tugasDaftar().findIndex((x) => x.id === id);
  if (i < 0) return;
  const hasil = Kanban.pindahKolom(state.tasks[i], kolom);
  if (!hasil.ok) {
    promptTugas(Object.assign({}, state.tasks[i], { kolom }));
    return;
  }
  state.tasks[i] = hasil.tugas;
  save(); renderHome();
}
function opsiKategoriTugas(terpilih) {
  return '<option value="">Tanpa kategori</option>' + kategoriDaftar().map((k) =>
    '<option value="' + k.id + '"' + (k.id === terpilih ? ' selected' : '') + '>' +
    esc(k.name) + '</option>').join('');
}
function opsiProyekTugas(terpilih) {
  return '<option value="">Tanpa proyek</option>' + (state.projects || []).map((p) =>
    '<option value="' + p.id + '"' + (p.id === terpilih ? ' selected' : '') + '>' +
    esc(p.nama) + '</option>').join('');
}
function promptTugas(t) {
  const edit = !!(t && t.id);
  const v = t || {
    judul: '', deskripsi: '', memberId: null, pemeriksaId: null, tenggat: '',
    kemajuan: 0, kemajuanTeks: '', kategoriId: null, projectId: null,
    kolom: 'belum', hambatan: ''
  };
  openModal(edit ? 'Ubah tugas' : 'Tambah tugas',
    '<label>Judul tugas<input id="f-tugas-judul" value="' + esc(v.judul) +
    '" placeholder="Contoh: Riset bahan kampanye"></label>' +
    '<label>Rincian tugas<textarea id="f-tugas-deskripsi" rows="3" ' +
    'placeholder="Hasil yang diminta, bahan, dan batasannya">' + esc(v.deskripsi || '') + '</textarea></label>' +
    '<div class="form-row">' +
    '<label>Penanggung jawab<select id="f-tugas-agent">' + opsiAnggota(v.memberId) + '</select></label>' +
    '<label>Pemeriksa<select id="f-tugas-pemeriksa">' + opsiAnggota(v.pemeriksaId) + '</select></label>' +
    '</div>' +
    '<label>Lampiran awal tugas<input id="f-tugas-lampiran" type="file" multiple></label>' +
    '<p class="hint">Lampiran awal tersimpan di subfolder tugas bagian lampiran-awal. Berkas hasil agent dipanen dari folder tugas yang sama.</p>' +
    '<div class="check-list"><label class="check"><input type="checkbox" id="f-tugas-jalankan" checked> ' +
    '<span>Jalankan sekarang oleh agent penanggung jawab</span></label></div>' +
    '<div class="form-row">' +
    '<label>Kolom<select id="f-tugas-kolom">' + Kanban.KOLOM.map((k) =>
      '<option value="' + k.id + '"' + (k.id === v.kolom ? ' selected' : '') + '>' +
      k.label + '</option>').join('') + '</select></label>' +
    '<label>Tenggat<input id="f-tugas-tenggat" type="date" value="' + esc(v.tenggat || '') + '"></label>' +
    '</div>' +
    '<div class="form-row">' +
    '<label>Kategori<select id="f-tugas-kategori">' + opsiKategoriTugas(v.kategoriId) + '</select></label>' +
    '<label>Proyek terkait<select id="f-tugas-proyek">' + opsiProyekTugas(v.projectId) + '</select></label>' +
    '</div>' +
    '<label>Kemajuan persen<input id="f-tugas-kemajuan" type="number" min="0" max="100" value="' +
    (v.kemajuan || 0) + '"></label>' +
    '<label>Kemajuan singkat<textarea id="f-tugas-kemajuan-teks" rows="2">' +
    esc(v.kemajuanTeks || '') + '</textarea></label>' +
    '<label>Catatan hambatan<textarea id="f-tugas-hambatan" rows="2" ' +
    'placeholder="Wajib diisi bila kolom Terhambat">' + esc(v.hambatan || '') + '</textarea></label>',
    edit ? 'Simpan' : 'Tambah', async () => {
      const input = {
        judul: fieldValue('f-tugas-judul'),
        deskripsi: fieldValue('f-tugas-deskripsi'),
        memberId: Number(fieldValue('f-tugas-agent')) || null,
        pemeriksaId: Number(fieldValue('f-tugas-pemeriksa')) || null,
        kolom: fieldValue('f-tugas-kolom'),
        tenggat: fieldValue('f-tugas-tenggat'),
        kategoriId: Number(fieldValue('f-tugas-kategori')) || null,
        projectId: Number(fieldValue('f-tugas-proyek')) || null,
        kemajuan: Number(fieldValue('f-tugas-kemajuan')) || 0,
        kemajuanTeks: fieldValue('f-tugas-kemajuan-teks'),
        hambatan: fieldValue('f-tugas-hambatan')
      };
      const cek = Kanban.validasiTugas(input);
      if (!cek.ok) { alert(cek.pesan); return; }
      const jalankan = document.getElementById('f-tugas-jalankan').checked;
      const berkasPilihan = Array.from(
        document.getElementById('f-tugas-lampiran').files || []);
      const lampiranDaftar = [];
      for (const file of berkasPilihan.slice(0, 20)) {
        const dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => resolve('');
          reader.readAsDataURL(file);
        });
        if (dataUrl) {
          lampiranDaftar.push({
            name: file.name, mime: file.type || '', size: file.size, dataUrl
          });
        }
      }
      let tugas = null;
      if (edit) {
        const i = state.tasks.findIndex((x) => x.id === t.id);
        if (i >= 0) {
          state.tasks[i] = Kanban.normalisasiTugas(
            Object.assign({}, state.tasks[i], input, { diubahAt: Date.now() }),
            state.members, kategoriDaftar(), state.projects);
          tugas = state.tasks[i];
        }
      } else {
        tugas = Kanban.normalisasiTugas(
          Object.assign({ id: Kanban.idBerikut(state.tasks), sumber: 'manual' }, input),
          state.members, kategoriDaftar(), state.projects);
        state.tasks.push(tugas);
      }
      save(); renderHome(); renderKanban();
      if (jalankan && tugas && tugas.memberId && tugas.kolom !== 'selesai') {
        jalankanEksekusiTugas(tugas.id, { lampiranDaftar });
      } else if (lampiranDaftar.length && tugas) {
        jalankanEksekusiTugas(tugas.id, { lampiranDaftar });
      }
    });
}
function hapusTugas(id) {
  const t = tugasDaftar().find((x) => x.id === id);
  if (!t) return;
  openModal('Hapus tugas', '<p>Tugas <b>' + esc(t.judul) +
    '</b> dihapus dari papan. Data lain tidak berubah.</p>', 'Hapus', () => {
    state.tasks = state.tasks.filter((x) => x.id !== id);
    save(); renderHome();
  });
}
function putuskanTugasUi(id, keputusan) {
  const i = tugasDaftar().findIndex((x) => x.id === id);
  if (i < 0) return;
  const t = state.tasks[i];
  openModal(keputusan === 'revisi' ? 'Minta revisi tugas' : 'Setujui tugas',
    '<p>' + esc(t.judul) + '</p>' +
    '<label>Catatan keputusan<textarea id="f-tugas-keputusan" rows="2" ' +
    'placeholder="Boleh dikosongkan"></textarea></label>',
    keputusan === 'revisi' ? 'Minta revisi' : 'Setujui', () => {
      const catatan = fieldValue('f-tugas-keputusan');
      state.tasks[i] = Kanban.putuskanTugas(t, keputusan, catatan);
      catatEksekusi(state.tasks[i], keputusan === 'revisi'
        ? 'Bos minta revisi. ' + catatan
        : 'Bos menyetujui hasil tugas. ' + catatan);
      save(); renderHome(); renderKanban();
      if (keputusan === 'revisi') {
        jalankanEksekusiTugas(state.tasks[i].id, {
          jenis: 'revisi', catatan: catatan || 'Bos minta revisi hasil tugas ini.'
        });
      }
    });
}
function simpanTugasJadiLaporan(id) {
  const t = tugasDaftar().find((x) => x.id === id);
  if (!t) return;
  const m = t.memberId ? memberRiwayatById(t.memberId) : null;
  state.reports.push(Proyek.normalisasiLaporan({
    id: Proyek.idBerikut(state.reports),
    memberId: t.memberId,
    nama: m ? m.name : 'Bos',
    peran: m ? m.role : 'Pemilik',
    isi: 'Tugas selesai: ' + t.judul +
      (t.kemajuanTeks ? '. ' + t.kemajuanTeks : ''),
    sumber: 'kanban',
    ts: Date.now()
  }));
  save(); renderHome();
  openModal('Tersimpan jadi laporan',
    '<p>Tugas <b>' + esc(t.judul) + '</b> tersimpan di daftar Laporan Beranda.</p>',
    'Oke', () => {});
}

/* Usulan sesi dari tombol di kartu tugas atau halaman Sesi.
 * Usulan masuk Menunggu persetujuan, Bos atau Mate menyetujui
 * di halaman Sesi, sesudah itu sesi terjadwal seperti biasa. */
function promptUsulkanSesi(tugas) {
  const v = { judul: tugas ? 'Sesi: ' + tugas.judul : '',
    tanggal: tanggalKunci(new Date()), jam: '09:00', jamSelesai: '10:00',
    memberId: tugas ? tugas.memberId : null,
    pesertaIds: tugas && tugas.memberId ? [tugas.memberId] : [],
    ulangi: 'tidak', tampilSebagai: 'sibuk', catatan: '' };
  openModal('Usulkan sesi', formSesiHtml(v, 'f-usulan') +
    '<p class="hint">Usulan masuk daftar Menunggu persetujuan di halaman Sesi.</p>',
    'Kirim', () => {
      const input = Object.assign(bacaFormSesi('f-usulan'), { status: 'terjadwal' });
      const cek = Sesi.validasiSesi(input);
      if (!cek.ok) { alert(cek.pesan); return; }
      state.sessions.push(Sesi.normalisasiSesi(Object.assign(
        { id: Proyek.idBerikut(state.sessions) }, input,
        { persetujuan: 'menunggu', sumber: 'usulan', tugasId: tugas ? tugas.id : null }),
        state.members));
      save(); renderHome();
      openSesiPage();
    });
}
function putuskanUsulanSesi(id, keputusan) {
  const s = (state.sessions || []).find((x) => x.id === id);
  if (!s) return;
  if (keputusan === 'tolak') {
    s.persetujuan = 'ditolak';
  } else {
    s.persetujuan = 'disetujui';
    s.status = 'terjadwal';
  }
  s.diubahAt = Date.now();
  save(); renderHome();
}

/* Kartu rencana tugas koordinator (1.0.78). Satu kartu berisi
 * daftar tugas per agent. Setujui rencana membentuk kartu
 * anak dan menjalankannya, Tolak membatalkan semuanya. */
function kartuRencanaHtml() {
  const menunggu = (state.rencanaTugas || []).filter((r) => r.status === 'menunggu');
  return menunggu.map((r) => {
    const baris = r.items.map((item) => {
      const mm = memberRiwayatById(item.memberId);
      return '<div class="rencana-baris">' +
        (mm ? '<span class="avatar small" style="' + avatarStyle(mm) + '">' + avatarInner(mm) + '</span>' : '') +
        '<span class="rencana-agent">' + esc(mm ? mm.name : 'Agent') + '</span>' +
        '<span class="rencana-tugas">' + esc(item.judul) + '</span></div>';
    }).join('');
    return '<div class="msg-card persetujuan kartu-rencana">' +
      '<div class="msg-head"><span class="msg-who">' +
      '<span class="msg-name">Rencana tugas: ' + esc(r.judul) + '</span>' +
      '<span class="msg-role">Usulan koordinator, belum berjalan</span></span>' +
      '<span class="msg-time">Menunggu persetujuan Bos</span></div>' +
      '<div class="msg-body">' + baris +
      '<p class="hint">Setujui rencana membentuk ' + r.items.length +
      ' kartu tugas dan langsung menjalankannya. Tolak membatalkan semuanya.</p></div>' +
      '<div class="msg-aksi">' +
      '<button type="button" class="btn primary small" data-rencana-setujui="' + r.id + '">Setujui rencana</button>' +
      '<button type="button" class="btn ghost small" data-rencana-tolak="' + r.id + '">Tolak</button>' +
      '</div></div>';
  }).join('');
}
function ikatKartuRencana(akar) {
  if (!akar) return;
  akar.querySelectorAll('[data-rencana-setujui]').forEach((el) =>
    el.addEventListener('click', () => putuskanRencanaUi(Number(el.dataset.rencanaSetujui), 'setujui')));
  akar.querySelectorAll('[data-rencana-tolak]').forEach((el) =>
    el.addEventListener('click', () => putuskanRencanaUi(Number(el.dataset.rencanaTolak), 'tolak')));
}
function putuskanRencanaUi(id, keputusan) {
  const rencana = (state.rencanaTugas || []).find((r) => r.id === Number(id));
  if (!rencana || rencana.status !== 'menunggu') return;
  const dibuat = Kanban.putuskanRencana(tugasDaftar(), rencana, keputusan);
  save(); renderHome(); renderKanban();
  if (currentView === 'grup') renderGroupFeed();
  /* Rantai rencana (1.0.84): tugas pertama jalan dulu, tugas
   * berikutnya diteruskan sesudah laporan agent sebelumnya. */
  if (dibuat.length) {
    const pertama = dibuat[0];
    setTimeout(() => jalankanEksekusiTugas(pertama.id, { groupId: pertama.groupId }), 0);
  }
}

/* Laporan chat agent memperbarui kanban dan usulan sesi.
 * Dipanggil tiap balasan agent masuk, grup maupun pribadi.
 * Pembagian tugas hanya dari pesan grup koordinator. */
function prosesBalasanAgent(memberId, isi, dariGrup, groupId) {
  if (!state || typeof Kanban === 'undefined' || !isi) return;
  const m = memberById(memberId);
  if (!m) return;
  /* Laporan sementara batas tool yang sama tidak diproses
   * berulang dan tidak memicu putaran baru (1.0.84). */
  if (String(isi).includes('Laporan sementara dari aplikasi')) {
    const aktifBatas = eksekusiAktif[memberId];
    if (!penjagaBatasTool.laporanBaru(memberId,
        aktifBatas ? aktifBatas.tugasId : null, isi)) return;
    if (aktifBatas) {
      const tugasBatas = tugasById(aktifBatas.tugasId);
      delete eksekusiAktif[memberId];
      if (tugasBatas) {
        tandaiHambatanEksekusi(tugasBatas,
          'Batas tool tercapai. Laporan sementara sudah dibuat, tugas berhenti di sini.');
        teruskanRantaiTugas(tugasBatas, { hasil: isi });
      }
    }
  }
  let berubah = false;
  const laporan = Kanban.parseLaporan(isi);
  const aktifEksekusi = eksekusiAktif[memberId];
  if (laporan && aktifEksekusi && aktifEksekusi.jenis === 'periksa') {
    /* Laporan pemeriksa tidak membuat kartu baru untuk pemeriksa. */
    tanganiLaporanEksekusi(memberId, laporan);
    berubah = true;
  } else if (laporan) {
    Kanban.terapkanLaporan(tugasDaftar(), memberId, laporan);
    berubah = true;
    if (aktifEksekusi) tanganiLaporanEksekusi(memberId, laporan);
  }
  if (dariGrup) {
    /* Rencana koordinator (1.0.78): tampil satu kartu rencana,
     * Bos menyetujui sebagai paket baru kartu anak terbentuk
     * dan berjalan. Diskusi biasa tidak jadi rencana. */
    const pembagian = Kanban.parsePembagian(isi, state.members, m);
    if (pembagian.length) {
      if (!Array.isArray(state.rencanaTugas)) state.rencanaTugas = [];
      const rencana = Kanban.buatRencana(state.rencanaTugas, pembagian, {
        groupId: groupId == null ? currentGroupId : groupId,
        koordinatorId: m.id
      });
      if (rencana) berubah = true;
    }
  }
  const usulan = Kanban.parseUsulanSesi(isi);
  if (usulan) {
    const sudahAda = (state.sessions || []).some((s) =>
      s.memberId === memberId && s.tanggal === usulan.tanggal &&
      s.judul.toLowerCase() === usulan.judul.toLowerCase() &&
      s.persetujuan !== 'ditolak');
    if (!sudahAda) {
      state.sessions.push(Sesi.normalisasiSesi({
        id: Proyek.idBerikut(state.sessions),
        judul: usulan.judul,
        tanggal: usulan.tanggal,
        jam: usulan.jam,
        memberId,
        status: 'terjadwal',
        catatan: 'Usulan dari ' + m.name + ' lewat laporan chat.',
        persetujuan: 'menunggu',
        sumber: 'agent'
      }, state.members));
      berubah = true;
    }
  }
  if (berubah) {
    save();
    renderMonitor();
    renderKanban();
    renderSesi();
    renderAnalitik();
  }
  /* Permintaan tool plugin MCP dari balasan agent (1.0.69). */
  const aktifTool = eksekusiAktif[memberId];
  tanganiPermintaanTool(memberId, isi,
    dariGrup ? { jenis: 'grup', groupId: groupId == null ? currentGroupId : groupId,
        tugasId: aktifTool ? aktifTool.tugasId : null }
      : { jenis: 'pribadi', tugasId: aktifTool ? aktifTool.tugasId : null });
}

/* ================= Eksekusi tugas agent (1.0.76) =================
 * Agent tidak berhenti di diskusi. Tugas dari Bos, kartu
 * kanban, atau pembagian koordinator langsung menjadi
 * perintah kerja ke agent penanggung jawab. Berkas lokal
 * terhubung otomatis ke folder kerja tim dan dicentang untuk
 * agent bertugas. Berkas hasil di folder tugas dipanen masuk
 * chat dan tab Berkas, kartu menunggu persetujuan Bos.
 */
const eksekusiAktif = {}; // memberId -> { tugasId, groupId, jenis, relatif }
const antreanEksekusi = {}; // memberId -> [{ tugasId, opsi }] urut masuk
function jadwalkanTugasBerikutnya(memberId) {
  setTimeout(() => {
    if (!memberId || eksekusiAktif[memberId]) return;
    const antre = antreanEksekusi[memberId] || [];
    while (antre.length) {
      const berikut = antre.shift();
      const t = tugasById(berikut.tugasId);
      if (!t || t.dibatalkan || t.perluDibersihkan || t.kolom === 'selesai') continue;
      t.antreanUrutan = 0;
      jalankanEksekusiTugas(t.id, berikut.opsi || {});
      return;
    }
  }, 300);
}
/* Hentikan tugas yang sedang berjalan dan beri tahu agent
 * supaya berhenti. Dipakai tombol Batalkan dan Bersihkan
 * kanban. */
function hentikanTugasBerjalan(t, sebab) {
  const memberId = t.memberId;
  if (memberId && antreanEksekusi[memberId]) {
    antreanEksekusi[memberId] = antreanEksekusi[memberId]
      .filter((x) => x.tugasId !== t.id);
  }
  if (memberId && eksekusiAktif[memberId] &&
      eksekusiAktif[memberId].tugasId === t.id) {
    delete eksekusiAktif[memberId];
    const m = memberById(memberId);
    if (m) {
      Proyek.tambahPesanPribadi(state.privateChats, m.id, 'bos',
        '[Tugas dihentikan Bos] Berhenti mengerjakan tugas "' + t.judul +
        '". ' + sebab + ' Jangan menulis berkas hasil lagi untuk tugas ini.');
      kirimPribadi('[Tugas dihentikan Bos] Berhenti mengerjakan tugas "' +
        t.judul + '".', true, null, m.id);
    }
  }
}
function batalkanTugasUi(id) {
  const t = tugasById(id);
  if (!t) return;
  openModal('Batalkan tugas', '<p>Tugas <b>' + esc(t.judul) +
    '</b> dibatalkan. Agent berhenti mengerjakannya dan tugas berikutnya dalam antrean berjalan.</p>',
    'Batalkan tugas', () => {
      t.dibatalkan = true;
      t.antreanUrutan = 0;
      t.kolom = 'belum';
      t.kemajuanTeks = 'Dibatalkan Bos.';
      catatEksekusi(t, 'Dibatalkan Bos. Agent berhenti mengerjakan tugas ini.');
      const memberId = t.memberId;
      hentikanTugasBerjalan(t, 'Tugas ini dibatalkan.');
      save(); renderHome(); renderKanban();
      if (memberId) jadwalkanTugasBerikutnya(memberId);
    });
}
/* Bersihkan kanban (1.0.82): tombol di kepala papan dengan
 * tiga pilihan. Konfirmasi menyebut jumlah kartu. Tugas
 * berjalan yang ikut dibersihkan dihentikan dan agent
 * diberi tahu berhenti. Riwayat laporan tetap tersimpan. */
function promptBersihkanKanban() {
  const hitung = Kanban.hitungBersihkanKanban(tugasDaftar());
  if (!hitung.semua) {
    openModal('Bersihkan kanban',
      '<p>Papan kanban sudah kosong, tidak ada kartu untuk dibersihkan.</p>',
      'Tutup', () => {});
    return;
  }
  const radio = (nilai, label, jumlah, keterangan, dipilih) =>
    '<label class="check" style="display:flex;align-items:flex-start;gap:10px;margin:12px 0">' +
    '<input type="radio" name="bersihkan-kanban" value="' + nilai + '"' +
    (dipilih ? ' checked' : '') + (jumlah ? '' : ' disabled') + '>' +
    '<span><b>' + label + ' (' + jumlah + ' kartu)</b><br>' +
    '<span class="muted">' + keterangan + '</span></span></label>';
  openModal('Bersihkan kanban',
    '<p>Papan berisi ' + hitung.semua + ' kartu, ' + hitung.berjalan +
    ' sedang dikerjakan. Riwayat laporan tetap tersimpan.</p>' +
    radio('selesai', 'Bersihkan selesai saja', hitung.selesai,
      'Kartu selesai dihapus dari papan, kartu lain tetap.', hitung.selesai > 0) +
    radio('semua', 'Bersihkan semua kartu', hitung.semua,
      'Seluruh kartu dihapus dari papan. Tugas berjalan dihentikan dan agent diberi tahu berhenti.',
      hitung.selesai === 0) +
    radio('arsip-semua', 'Arsipkan semua', hitung.arsipSemua,
      'Seluruh kartu masuk arsip dan hilang dari papan. Tugas berjalan dihentikan dan agent diberi tahu berhenti. Arsip bisa ditampilkan lagi lewat centang Tampilkan arsip.',
      false),
    'Bersihkan', () => {
      const dipilih = document.querySelector('input[name="bersihkan-kanban"]:checked');
      const pilihan = dipilih ? dipilih.value : 'selesai';
      const hasil = Kanban.bersihkanKanban(tugasDaftar(), pilihan);
      state.tasks = hasil.tasks;
      hasil.dihentikan.forEach((t) => {
        catatEksekusi(t, 'Dihentikan Bos lewat Bersihkan kanban.');
        hentikanTugasBerjalan(t, 'Kartu tugas ini dibersihkan dari kanban.');
      });
      save(); renderHome(); renderKanban();
    });
}
function folderKerjaTimSetting() {
  return (state && state.settings && state.settings.folderKerjaTim) || '';
}
function tugasById(id) {
  return tugasDaftar().find((t) => t.id === Number(id)) || null;
}
function catatEksekusi(tugas, isi) {
  if (!tugas || typeof EksekusiTugas === 'undefined') return;
  EksekusiTugas.tambahLogTugas(tugas, isi);
}
function segarkanEksekusiUi() {
  save();
  renderSidebar();
  renderHome();
  if (currentView === 'kanban') renderKanban();
  if (currentView === 'grup') renderGroupFeed();
  if (currentView === 'pribadi') renderPribadiFeed();
  if (currentView === 'monitor') renderMonitor();
}
function tandaiHambatanEksekusi(tugas, pesan) {
  const klas = EksekusiTugas.klasifikasiHambatan(pesan);
  tugas.kolom = 'terhambat';
  tugas.hambatan = String(pesan || 'Tugas terhambat.').slice(0, 500);
  tugas.hambatanJenis = klas.jenis;
  tugas.kemajuanTeks = tugas.hambatan;
  catatEksekusi(tugas, 'Terhambat: ' + tugas.hambatan);
  const m = tugas.memberId ? memberById(tugas.memberId) : null;
  if (m) {
    Proyek.tambahPesanPribadi(state.privateChats, m.id, 'sistem',
      'Tugas "' + tugas.judul + '" terhambat. ' + tugas.hambatan +
      ' Perbaiki lewat tombol ' + klas.label + ' di kartu kanban, lalu jalankan lagi.');
  }
  if (tugas.groupId) {
    addMessageToState({
      groupId: tugas.groupId, senderType: 'system', memberId: tugas.memberId,
      round: 1, verified: false,
      body: 'Tugas "' + tugas.judul + '" terhambat. ' + tugas.hambatan +
        ' Tombol perbaikannya ada di kartu kanban.'
    });
  }
  segarkanEksekusiUi();
  if (tugas.memberId) jadwalkanTugasBerikutnya(tugas.memberId);
}
async function pastikanPluginBerkas(m, folderTim) {
  let p = pluginDaftar().find((x) => x.katalogId === 'berkas-lokal') ||
    pluginDaftar().find((x) => x.jenis === 'berkas');
  if (!p) {
    p = Object.assign(
      { id: nextId(pluginDaftar()), tools: [], status: 'mati', statusPesan: '',
        terakhirTerhubung: 0, serverInfo: '', alamatMasuk: '' },
      PluginMcp.pluginDariKatalog(PluginMcp.katalogById('berkas-lokal')));
    state.plugins.push(p);
  }
  const folderBerubah = p.folder !== folderTim;
  p.folder = folderTim;
  p.enabled = true;
  p.katalogId = 'berkas-lokal';
  if (!Array.isArray(m.pluginIds)) m.pluginIds = [];
  if (!m.pluginIds.includes(p.id)) m.pluginIds.push(p.id);
  save(); renderSidebar();
  if (folderBerubah || p.status !== 'terhubung' || !(p.tools || []).length) {
    await hubungkanPlugin(p, null);
  }
  if (p.status !== 'terhubung' || !(p.tools || []).some((t) => t.name === 'tulis_berkas')) {
    throw new Error('Plugin Berkas lokal belum terhubung ke folder kerja tim. ' +
      (p.statusPesan || 'Buka menu Plugin lalu tekan Hubungkan pada Berkas lokal.'));
  }
  return p;
}
function pemeriksaBawaan(tugas) {
  if (tugas.pemeriksaId) return memberById(tugas.pemeriksaId);
  return state.members.find((m) => m.id !== tugas.memberId &&
    (/^elsa$/i.test(m.name || '') || /qc|pemeriksa|tukang cek/i.test(m.role || ''))) || null;
}
async function jalankanEksekusiTugas(tugasId, pilihan) {
  const opsi = pilihan || {};
  const tugas = tugasById(tugasId);
  if (!tugas) return { ok: false, pesan: 'Tugas tidak ditemukan.' };
  if (Object.values(eksekusiAktif).some((x) => x.tugasId === tugas.id && x.jenis === 'kerja')) {
    return { ok: false, pesan: 'Tugas ini sedang dikerjakan.' };
  }
  if (tugas.perluDibersihkan) {
    return { ok: false, pesan: 'Kartu lama ini perlu dibersihkan dulu, tidak dijalankan otomatis.' };
  }
  if (tugas.dibatalkan) tugas.dibatalkan = false;
  const m = tugas.memberId ? memberById(tugas.memberId) : null;
  if (!m) {
    tandaiHambatanEksekusi(tugas,
      'Tugas belum punya penanggung jawab. Pilih agent di kartu kanban lalu jalankan lagi.');
    return { ok: false, pesan: tugas.hambatan };
  }
  if (opsi.groupId) tugas.groupId = opsi.groupId;
  /* Satu agent satu tugas berjalan (1.0.78). Tugas lain untuk
   * agent yang sama antre terlihat urutannya. */
  if (eksekusiAktif[m.id] && eksekusiAktif[m.id].tugasId !== tugas.id) {
    if (!antreanEksekusi[m.id]) antreanEksekusi[m.id] = [];
    if (!antreanEksekusi[m.id].some((x) => x.tugasId === tugas.id)) {
      antreanEksekusi[m.id].push({ tugasId: tugas.id, opsi });
    }
    tugas.antreanUrutan = Kanban.urutanAntreanBerikut(tugasDaftar(), m.id);
    tugas.kolom = 'belum';
    tugas.kemajuanTeks = 'Antre urutan ' + tugas.antreanUrutan + ' untuk ' + m.name +
      '. Berjalan sesudah tugas yang sedang dikerjakan selesai.';
    catatEksekusi(tugas, tugas.kemajuanTeks);
    segarkanEksekusiUi();
    return { ok: true, antre: true, tugas };
  }
  tugas.antreanUrutan = 0;
  tugas.kolom = 'dikerjakan';
  tugas.hambatan = '';
  tugas.hambatanJenis = '';
  tugas.pemeriksaan = '';
  tugas.eksekusiAt = Date.now();
  tugas.kemajuan = Math.max(Number(tugas.kemajuan) || 0, opsi.jenis === 'revisi' ? 50 : 10);
  tugas.kemajuanTeks = m.name + ' menerima perintah kerja dan mulai mengerjakan.';
  catatEksekusi(tugas, 'Perintah kerja dikirim ke ' + m.name + '.');
  segarkanEksekusiUi();
  let siap = null;
  try {
    if (!window.api || !window.api.tugasSiapkanFolder) {
      throw new Error('Folder kerja tim belum tersedia di aplikasi ini. Buka Pengaturan bagian Folder kerja tim.');
    }
    siap = await window.api.tugasSiapkanFolder({
      folderKerjaTim: folderKerjaTimSetting(),
      tugasId: tugas.id,
      judul: tugas.judul,
      lampiran: opsi.lampiran ? [opsi.lampiran] : (opsi.lampiranDaftar || [])
    });
    tugas.folderRelatif = siap.relatif;
    tugas.berkasAwal = siap.berkasAwal || [];
    catatEksekusi(tugas, 'Folder tugas siap: ' + siap.relatif +
      ((siap.lampiranTersimpan || []).length
        ? '. Lampiran awal: ' + siap.lampiranTersimpan.join(', ') + '.' : '.'));
    const plugin = await pastikanPluginBerkas(m, siap.folderTim);
    catatEksekusi(tugas, 'Plugin Berkas lokal terhubung ke folder kerja tim dan dicentang untuk ' + m.name + '.');
    if (!isApiMember(m)) {
      const ls = liveStatus[m.id];
      if (ls && ls.fase === 'belum-login') {
        throw new Error(m.name + ' belum login di muse.ai. Buka ruang akunnya dan login dulu, lalu jalankan lagi.');
      }
    }
    const pluginNames = PluginMcp.pluginUntukAgent(m, pluginDaftar())
      .filter((p) => (p.tools || []).length).map((p) => p.name);
    const perintah = EksekusiTugas.perintahKerja({
      tugas, member: m, relatif: siap.relatif, pluginNames,
      catatan: opsi.catatan || '', jenis: opsi.jenis || 'kerja',
      hasilPemeriksaan: opsi.hasilPemeriksaan || ''
    });
    eksekusiAktif[m.id] = {
      tugasId: tugas.id, groupId: tugas.groupId || null,
      jenis: 'kerja', relatif: siap.relatif, mulaiAt: Date.now()
    };
    putaranToolAgent[m.id] = 0;
    penjagaBatasTool.reset(m.id, tugas.id);
    Proyek.tambahPesanPribadi(state.privateChats, m.id, 'bos', perintah);
    save(); renderPribadiFeedJika(m);
    tetapkanStatusMenunggu(m, m.name + ' sedang mengerjakan tugas…', 'pribadi');
    const hasil = await kirimPribadi(perintah, true, null, m.id);
    if (hasil && hasil.ok === false) {
      delete eksekusiAktif[m.id];
      tandaiHambatanEksekusi(tugas, hasil.pesan || (m.name + ' gagal menerima perintah kerja.'));
      return { ok: false, pesan: tugas.hambatan };
    }
    return { ok: true, tugas };
  } catch (err) {
    delete eksekusiAktif[m.id];
    tandaiHambatanEksekusi(tugas, Gateway.pesanGalatBersih(err));
    return { ok: false, pesan: tugas.hambatan };
  }
}
function teruskanRantaiTugas(tugas, laporan) {
  if (!tugas || tugas.rantaiDiteruskanKe) return null;
  const berikut = Kanban.tugasBerikutRantai(tugasDaftar(), tugas);
  if (!berikut) return null;
  if (Object.values(eksekusiAktif).some((x) => x.tugasId === berikut.id)) return null;
  const pengirim = tugas.memberId ? memberById(tugas.memberId) : null;
  const bahan = Kanban.bahanRantaiDari(tugas, pengirim ? pengirim.name : '', laporan);
  berikut.bahanDariTugasId = tugas.id;
  berikut.bahanRantai = bahan;
  berikut.kolom = 'dikerjakan';
  berikut.kemajuan = Math.max(Number(berikut.kemajuan) || 0, 10);
  berikut.kemajuanTeks = 'Menerima bahan dari ' + (pengirim ? pengirim.name : 'agent sebelumnya') +
    ', tugas diteruskan sesuai rencana.';
  tugas.rantaiDiteruskanKe = berikut.id;
  catatEksekusi(berikut, 'Rantai diteruskan dari tugas "' + tugas.judul + '". ' + bahan);
  catatEksekusi(tugas, 'Rantai diteruskan ke tugas "' + berikut.judul + '".');
  segarkanEksekusiUi();
  setTimeout(() => jalankanEksekusiTugas(berikut.id, {
    groupId: berikut.groupId, catatan: bahan
  }), 0);
  return berikut;
}
async function panenHasilEksekusi(tugas, laporan) {
  let panen = null;
  try {
    panen = await window.api.tugasPanenFolder({
      folderKerjaTim: folderKerjaTimSetting(),
      relatif: tugas.folderRelatif || EksekusiTugas.namaFolderTugas(tugas),
      berkasAwal: tugas.berkasAwal || []
    });
  } catch (err) {
    catatEksekusi(tugas, 'Panen berkas hasil gagal: ' + Gateway.pesanGalatBersih(err));
    return null;
  }
  const hasil = panen.hasil || [];
  tugas.berkasHasil = hasil.map((b) => ({
    nama: b.nama, relatif: b.relatif, ukuran: b.ukuran,
    mime: b.mime, diubahAt: b.diubahAt
  }));
  if (!hasil.length) {
    tugas.kolom = 'terhambat';
    tugas.hambatan = 'Agent melapor selesai, tetapi berkas hasil belum ada di folder tugas ' +
      (tugas.folderRelatif || '') + '. Jalankan lagi supaya agent menulis berkas hasilnya.';
    tugas.hambatanJenis = 'lain';
    tugas.kemajuanTeks = tugas.hambatan;
    catatEksekusi(tugas, tugas.hambatan);
    segarkanEksekusiUi();
    return panen;
  }
  tugas.kolom = 'menunggu';
  tugas.kemajuan = 90;
  tugas.hambatan = '';
  tugas.hambatanJenis = '';
  tugas.kemajuanTeks = 'Berkas hasil: ' + hasil.map((b) => b.nama).join(', ') +
    '. Menunggu persetujuan Bos.';
  catatEksekusi(tugas, 'Berkas hasil dipanen: ' + hasil.map((b) => b.nama).join(', ') + '.');
  const m = tugas.memberId ? memberById(tugas.memberId) : null;
  const lampiran = hasil.map((b) => b.lampiran).filter(Boolean);
  const isiHasil = 'Hasil tugas "' + tugas.judul + '" dari ' + (m ? m.name : 'agent') +
    ' sudah masuk folder ' + (tugas.folderRelatif || '') + ': ' +
    hasil.map((b) => b.nama).join(', ') + '. Kartu kanban menunggu persetujuan Bos.';
  if (tugas.groupId) {
    addMessageToState({
      groupId: tugas.groupId, senderType: 'member', memberId: tugas.memberId,
      round: 1, verified: true, body: isiHasil,
      attachment: lampiran[0], attachments: lampiran.slice(1)
    });
  } else if (m) {
    Proyek.tambahPesanPribadi(state.privateChats, m.id, 'agent', isiHasil, null, lampiran);
  }
  state.reports.push(Proyek.normalisasiLaporan({
    id: Proyek.idBerikut(state.reports),
    memberId: tugas.memberId,
    nama: m ? m.name : 'Agent',
    peran: m ? m.role : '',
    isi: 'Tugas: ' + tugas.judul + '. Hasil: ' +
      ((laporan && laporan.hasil) || isiHasil) +
      '. Hambatan: ' + ((laporan && laporan.hambatan) || 'tidak ada') +
      '. Langkah berikutnya: ' + ((laporan && laporan.langkah) || 'menunggu persetujuan Bos') + '.',
    sumber: 'eksekusi tugas',
    ts: Date.now()
  }));
  segarkanEksekusiUi();
  teruskanRantaiTugas(tugas, laporan);
  const pemeriksa = pemeriksaBawaan(tugas);
  if (pemeriksa && tugas.pemeriksaan !== 'selesai') {
    tugas.pemeriksaId = pemeriksa.id;
    tugas.pemeriksaan = 'berjalan';
    catatEksekusi(tugas, pemeriksa.name + ' memeriksa berkas hasil.');
    segarkanEksekusiUi();
    jalankanPemeriksaanTugas(tugas, pemeriksa, hasil);
  }
  return panen;
}
async function jalankanPemeriksaanTugas(tugas, pemeriksa, berkas) {
  try {
    const siap = await window.api.tugasSiapkanFolder({
      folderKerjaTim: folderKerjaTimSetting(),
      tugasId: tugas.id, judul: tugas.judul, lampiran: []
    });
    await pastikanPluginBerkas(pemeriksa, siap.folderTim);
    const perintah = EksekusiTugas.perintahPeriksa({
      tugas, member: pemeriksa, relatif: tugas.folderRelatif, berkas
    });
    eksekusiAktif[pemeriksa.id] = {
      tugasId: tugas.id, groupId: tugas.groupId || null,
      jenis: 'periksa', relatif: tugas.folderRelatif, mulaiAt: Date.now()
    };
    putaranToolAgent[pemeriksa.id] = 0;
    Proyek.tambahPesanPribadi(state.privateChats, pemeriksa.id, 'bos', perintah);
    save(); renderPribadiFeedJika(pemeriksa);
    const hasil = await kirimPribadi(perintah, true, null, pemeriksa.id);
    if (hasil && hasil.ok === false) {
      delete eksekusiAktif[pemeriksa.id];
      tugas.pemeriksaan = 'gagal';
      catatEksekusi(tugas, 'Pemeriksaan ' + pemeriksa.name + ' gagal: ' + hasil.pesan);
      segarkanEksekusiUi();
    }
  } catch (err) {
    delete eksekusiAktif[pemeriksa.id];
    tugas.pemeriksaan = 'gagal';
    catatEksekusi(tugas, 'Pemeriksaan ' + pemeriksa.name + ' gagal: ' +
      Gateway.pesanGalatBersih(err));
    segarkanEksekusiUi();
  }
}
function tanganiLaporanEksekusi(memberId, laporan) {
  const aktif = eksekusiAktif[memberId];
  if (!aktif || !laporan) return false;
  const tugas = tugasById(aktif.tugasId);
  if (!tugas) { delete eksekusiAktif[memberId]; return false; }
  if (tugas.dibatalkan) {
    delete eksekusiAktif[memberId];
    jadwalkanTugasBerikutnya(memberId);
    return true;
  }
  if (aktif.jenis === 'periksa') {
    delete eksekusiAktif[memberId];
    tugas.pemeriksaan = 'selesai';
    const lolos = EksekusiTugas.pemeriksaanLolos(laporan);
    catatEksekusi(tugas, 'Pemeriksaan selesai: ' + (laporan.hasil || ''));
    if (!lolos) {
      tugas.kemajuanTeks = 'Pemeriksa minta revisi. Tugas dikirim ulang ke penanggung jawab.';
      segarkanEksekusiUi();
      jalankanEksekusiTugas(tugas.id, {
        jenis: 'revisi',
        hasilPemeriksaan: laporan.hasil || 'Pemeriksa minta revisi.'
      });
    } else {
      tugas.kemajuanTeks = 'Pemeriksaan lolos. Berkas hasil menunggu persetujuan Bos.';
      segarkanEksekusiUi();
    }
    jadwalkanTugasBerikutnya(memberId);
    if (tugas.memberId && tugas.memberId !== memberId) {
      jadwalkanTugasBerikutnya(tugas.memberId);
    }
    return true;
  }
  catatEksekusi(tugas, 'Laporan agent: ' + (laporan.hasil || laporan.tugas || ''));
  if (EksekusiTugas.laporanSelesai(laporan)) {
    delete eksekusiAktif[memberId];
    panenHasilEksekusi(tugas, laporan);
    jadwalkanTugasBerikutnya(memberId);
  } else if (laporan.hambatan &&
      !/^(tidak ada|tak ada|nihil|-|none|aman)\b/i.test(laporan.hambatan.trim())) {
    delete eksekusiAktif[memberId];
    tandaiHambatanEksekusi(tugas, laporan.hambatan);
    teruskanRantaiTugas(tugas, laporan);
  } else {
    segarkanEksekusiUi();
  }
  return true;
}
function bukaTabBerkasTugas() {
  const tugasBerberkas = tugasDaftar().filter((t) => (t.berkasHasil || []).length);
  const baris = tugasBerberkas.map((t) => {
    const m = t.memberId ? memberRiwayatById(t.memberId) : null;
    return '<div class="row-card"><div class="row-main">' +
      '<div class="row-title">' + esc(t.judul) + '</div>' +
      '<div class="row-sub">' + esc(m ? m.name : 'Agent') + ' · ' +
      esc(t.folderRelatif || '') + ' · ' + esc(Kanban.labelKolom(t.kolom)) + '</div>' +
      '<div class="row-sub">' + t.berkasHasil.map((b) =>
        esc(b.nama) + (b.ukuran ? ' (' + hubUkuranTampil(b.ukuran) + ')' : '')).join(', ') + '</div>' +
      '</div><div class="row-actions">' +
      '<button type="button" class="btn ghost small" data-berkas-folder="' + t.id + '">Buka folder</button>' +
      '</div></div>';
  }).join('');
  openModal('Berkas hasil tugas',
    baris || '<p>Belum ada berkas hasil tugas. Berkas hasil agent masuk ke sini sesudah tugas dikerjakan.</p>',
    'Tutup', () => {});
  document.querySelectorAll('[data-berkas-folder]').forEach((el) => {
    el.addEventListener('click', async () => {
      const t = tugasById(Number(el.dataset.berkasFolder));
      if (!t || !window.api.tugasBukaFolder) return;
      await window.api.tugasBukaFolder({
        folderKerjaTim: folderKerjaTimSetting(), relatif: t.folderRelatif
      });
    });
  });
}

/* Pengingat sesi: dicek berkala dan saat aplikasi dibuka.
 * Sesi yang waktunya tiba memberi notifikasi aplikasi dan
 * pesan pengingat di chat pribadi penanggung jawab, sekali
 * saja per sesi. */
function cekPengingatSesi() {
  if (!state || !Array.isArray(state.sessions)) return;
  const perlu = Kanban.sesiPerluPengingat(state.sessions);
  if (!perlu.length) return;
  perlu.forEach((s) => {
    s.pengingatAt = Date.now();
    if (s.status === 'terjadwal') s.status = 'berjalan';
    const m = s.memberId ? memberById(s.memberId) : null;
    const teksPengingat = 'Pengingat sesi: ' + s.judul + ' mulai sekarang' +
      (s.jam ? ' pukul ' + s.jam.replace(':', '.') : '') +
      (m ? '. Penanggung jawab ' + m.name + '.' : '.');
    if (m) {
      Proyek.tambahPesanPribadi(state.privateChats, m.id, 'sistem', teksPengingat);
      if (currentPrivateId === m.id) renderPribadiFeed();
    }
    if (window.api && window.api.notifikasiAplikasi) {
      window.api.notifikasiAplikasi('Sesi mulai: ' + s.judul, teksPengingat);
    }
    bunyiNotif();
  });
  save();
  renderMonitor();
  renderSesi();
}
let pengingatSesiTimer = null;
function mulaiPengingatSesi() {
  cekPengingatSesi();
  if (pengingatSesiTimer) clearInterval(pengingatSesiTimer);
  pengingatSesiTimer = setInterval(cekPengingatSesi, 30000);
}
function openKanbanPage() { renderKanban(); showView('kanban'); }

/* ================= Monitor, Sesi, Analitik (1.0.38) =================
 * Monitor tampilan awal: angka ringkas, kegiatan terdekat dari
 * sesi, dan proyek yang butuh perhatian. Beranda memegang
 * rincian proyek, laporan, akun, provider, skill, dan grup.
 * Sesi dan analitik dihitung modul murni sesi.js. */
const KAL_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const KAL_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli',
  'Agustus', 'September', 'Oktober', 'November', 'Desember'];
function fmtTanggalSesi(tanggal) {
  const cocok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(tanggal || ''));
  if (!cocok) return 'Tanggal belum diisi';
  const d = new Date(Number(cocok[1]), Number(cocok[2]) - 1, Number(cocok[3]));
  return KAL_HARI[d.getDay()] + ', ' + Number(cocok[3]) + ' ' + KAL_BULAN[Number(cocok[2]) - 1] + ' ' + cocok[1];
}
function fmtTanggalSingkat(tanggal) {
  const cocok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(tanggal || ''));
  if (!cocok) return '';
  return Number(cocok[3]) + ' ' + KAL_BULAN[Number(cocok[2]) - 1].slice(0, 3) + ' ' + cocok[1];
}
function kartuAngkaHtml(daftar) {
  return daftar.map((x) =>
    '<div class="ringkasan-card"><span class="ringkasan-angka"' +
    (x.id ? ' id="' + x.id + '"' : '') + '>' + esc(String(x.angka)) + '</span>' +
    '<span class="ringkasan-label">' + esc(x.label) + '</span></div>').join('');
}

/* Jumlah perangkat terhubung dibaca dari status sinkron dan
 * disegarkan paling sering tiap 10 detik. Gagal baca tampil
 * strip, supaya angka lama tidak dikira data sungguhan. */
let monitorPerangkat = { teks: '…', at: 0 };
function segarkanPerangkatMonitor() {
  if (!window.api || !window.api.sinkronStatus) { monitorPerangkat = { teks: '-', at: Date.now() }; return; }
  if (Date.now() - monitorPerangkat.at < 10000) return;
  monitorPerangkat.at = Date.now();
  window.api.sinkronStatus().then((st) => {
    const daftar = st && Array.isArray(st.perangkat) ? st.perangkat : [];
    monitorPerangkat.teks = String(daftar.filter((p) => p.terhubung).length);
    const el = $('#monitor-perangkat-angka');
    if (el) el.textContent = monitorPerangkat.teks;
  }).catch(() => {
    monitorPerangkat.teks = '-';
    const el = $('#monitor-perangkat-angka');
    if (el) el.textContent = '-';
  });
}

function renderMonitor() {
  if (!state || !$('#monitor-cards')) return;
  const a = Sesi.analitikDari(state);
  segarkanPerangkatMonitor();
  $('#monitor-cards').innerHTML = kartuAngkaHtml([
    { label: 'Proyek aktif', angka: a.ringkasan.proyekAktif },
    { label: 'Hambatan', angka: a.ringkasan.hambatan },
    { label: 'Menunggu persetujuan', angka: a.ringkasan.menunggu },
    { label: 'Laporan', angka: a.ringkasan.laporan },
    { label: 'Tugas dikerjakan', angka: a.ringkasan.tugasDikerjakan || 0 },
    { label: 'Agent aktif', angka: a.ringkasan.agentAktif },
    { label: 'Perangkat terhubung', angka: monitorPerangkat.teks, id: 'monitor-perangkat-angka' }
  ]);

  const kegiatan = Sesi.sesiTerdekat(state.sessions, 5);
  $('#monitor-kegiatan-count').textContent = a.ringkasan.sesiBelumSelesai + ' sesi belum selesai';
  $('#monitor-kegiatan').innerHTML = kegiatan.length ? kegiatan.map((s) =>
    '<div class="baris-item">' +
    '<div class="baris-waktu"><span class="baris-jam">' + esc(s.jam || 'Tanpa jam') + '</span>' +
    '<span class="baris-tanggal">' + esc(fmtTanggalSingkat(s.tanggal)) + '</span></div>' +
    '<div class="baris-isi"><div class="baris-judul">' + esc(s.judul) + '</div>' +
    '<div class="pj-agent">' + penanggungJawabHtml(s.memberId) + '</div></div>' +
    '<span class="pill status-pill sesi-' + s.status + '">' + Sesi.labelStatus(s.status) + '</span>' +
    '<button class="btn ghost small" data-monitor-ke-sesi="1">Ke Sesi</button></div>').join('')
    : '<p class="empty-note">Belum ada sesi terjadwal. Tambah sesi pertama di halaman Sesi.</p>';

  const perhatian = state.projects.filter((p) => p.status === 'terhambat' || p.status === 'menunggu');
  const tugasPerhatian = tugasDaftar().filter((t) => t.kolom === 'terhambat' || t.kolom === 'menunggu');
  const usulanPerhatian = Kanban.usulanMenunggu(state.sessions);
  $('#monitor-perhatian-count').textContent =
    (perhatian.length + tugasPerhatian.length + usulanPerhatian.length) + ' butuh keputusan';
  $('#monitor-perhatian').innerHTML = (perhatian.length ? perhatian.map((p) =>
    '<div class="baris-item">' +
    '<div class="baris-isi"><div class="baris-judul">' + esc(p.nama) + '</div>' +
    '<div class="pj-agent">' + penanggungJawabHtml(p.memberId) + '</div>' +
    (p.status === 'terhambat' && p.hambatan
      ? '<div class="pj-hambatan">Hambatan: ' + esc(p.hambatan) + '</div>'
      : (p.kemajuan ? '<div class="pj-kemajuan">' + esc(p.kemajuan) + '</div>' : '')) +
    '</div>' +
    '<span class="pill status-pill status-' + p.status + '">' + Proyek.labelStatus(p.status) + '</span>' +
    '<button class="btn ghost small" data-monitor-ke-beranda="1">Ke Beranda</button></div>').join('')
    : '') +
    tugasPerhatian.map((t) =>
      '<div class="baris-item"><div class="baris-isi">' +
      '<div class="baris-judul">' + esc(t.judul) + '</div>' +
      '<div class="pj-agent">' + penanggungJawabHtml(t.memberId) + '</div>' +
      (t.kolom === 'terhambat' && t.hambatan
        ? '<div class="pj-hambatan">Hambatan: ' + esc(t.hambatan) + '</div>'
        : (t.kemajuanTeks ? '<div class="pj-kemajuan">' + esc(t.kemajuanTeks) + '</div>' : '')) +
      '</div><span class="pill status-pill status-' + t.kolom + '">' + Kanban.labelKolom(t.kolom) + '</span>' +
      '<button class="btn ghost small" data-monitor-ke-kanban="1">Ke Kanban</button></div>').join('') +
    usulanPerhatian.map((x) =>
      '<div class="baris-item"><div class="baris-isi">' +
      '<div class="baris-judul">Usulan sesi: ' + esc(x.judul) + '</div>' +
      '<div class="pj-agent">' + penanggungJawabHtml(x.memberId) + '</div>' +
      '<div class="pj-kemajuan">' + esc(fmtTanggalSesi(x.tanggal)) +
      (x.jam ? ' pukul ' + esc(x.jam.replace(':', '.')) : '') + '</div></div>' +
      '<span class="pill status-pill sesi-usulan">Menunggu persetujuan</span>' +
      '<button class="btn ghost small" data-monitor-ke-sesi="1">Ke Sesi</button></div>').join('') +
    (!perhatian.length && !tugasPerhatian.length && !usulanPerhatian.length
      ? '<p class="empty-note">Tidak ada proyek atau tugas terhambat, menunggu persetujuan, atau usulan sesi.</p>' : '');

  /* Tugas aktif dan daftar agent (1.0.73): layar Monitor
   * terisi sampai bawah, bukan separuh kosong. */
  const urutanKolom = { dikerjakan: 0, menunggu: 1, terhambat: 2, belum: 3 };
  const tugasAktif = tugasDaftar().filter((t) => t.kolom !== 'selesai')
    .slice().sort((x, y) => (urutanKolom[x.kolom] ?? 9) - (urutanKolom[y.kolom] ?? 9));
  const elTugasCount = $('#monitor-tugas-count');
  if (elTugasCount) elTugasCount.textContent = tugasAktif.length + ' tugas belum selesai';
  const elTugas = $('#monitor-tugas');
  if (elTugas) elTugas.innerHTML = tugasAktif.length ? tugasAktif.slice(0, 8).map((t) => {
    const persen = Math.max(0, Math.min(100, Number(t.kemajuan) || 0));
    return '<div class="baris-item monitor-tugas-item"><div class="baris-isi">' +
      '<div class="baris-judul">' + esc(t.judul) + '</div>' +
      '<div class="pj-agent">' + penanggungJawabHtml(t.memberId) + '</div>' +
      '<div class="monitor-rel"><span style="width:' + persen + '%"></span></div>' +
      '</div><span class="pill status-pill status-' + t.kolom + '">' + Kanban.labelKolom(t.kolom) + '</span>' +
      '<button class="btn ghost small" data-monitor-ke-kanban="1">Ke Kanban</button></div>';
  }).join('') : '<p class="empty-note">Belum ada tugas aktif. Tambah tugas pertama di Kanban, atau minta koordinator membagi tugas di grup.</p>';

  const elAgentCount = $('#monitor-agent-count');
  const bekerja = state.members.filter((m) => statusMenungguAgent[m.id]).length;
  if (elAgentCount) elAgentCount.textContent = bekerja
    ? bekerja + ' sedang bekerja dari ' + state.members.length + ' agent'
    : state.members.length + ' agent';
  const elAgent = $('#monitor-agent');
  if (elAgent) elAgent.innerHTML = state.members.length ? state.members.map((m) => {
    const k = kuotaAgent(m);
    const status = statusMenungguAgent[m.id]
      ? '<span class="titik-berdenyut" aria-hidden="true"></span>' + esc(statusMenungguAgent[m.id])
      : esc(isApiMember(m) ? 'Anggota Provider API' : AkunMuat.labelStatusAkun(liveStatus[m.id]));
    return '<button type="button" class="baris-item monitor-agent-item" data-monitor-agent="' + m.id + '">' +
      '<span class="avatar" style="' + avatarStyle(m) + '">' + avatarInner(m) + '</span>' +
      '<span class="baris-isi"><span class="baris-judul">' + esc(m.name) + '</span>' +
      '<span class="monitor-agent-sub">' + esc(m.role || 'Agent') + ' · ' + status +
      (k && k.weekly ? ' · Weekly ' + esc(KuotaToken.formatPersenKuota(k.weekly.persen)) + ' used' : '') +
      '</span></span>' + akunDotHtml(m) + '</button>';
  }).join('') : '<p class="empty-note">Belum ada agent. Tambah agent pertama lewat tombol di kolom kiri.</p>';
  document.querySelectorAll('[data-monitor-agent]').forEach((el) =>
    el.addEventListener('click', () => openPribadi(Number(el.dataset.monitorAgent))));

  document.querySelectorAll('[data-monitor-ke-kanban]').forEach((el) =>
    el.addEventListener('click', openKanbanPage));
  document.querySelectorAll('[data-monitor-ke-sesi]').forEach((el) =>
    el.addEventListener('click', openSesiPage));
  document.querySelectorAll('[data-monitor-ke-beranda]').forEach((el) =>
    el.addEventListener('click', openBeranda));
}

function sesiAksiCepat(s) {
  if (s.status === 'terjadwal') return { ke: 'berjalan', label: 'Mulai' };
  if (s.status === 'berjalan') return { ke: 'selesai', label: 'Selesai' };
  return { ke: 'terjadwal', label: 'Jadwalkan lagi' };
}
/* ================= Bilah atas dan kalender Sesi (1.0.69) =================
 * Bilah atas ala Rusty Teams: nama aplikasi kiri, pencarian
 * global tengah, menu titik tiga kanan. Kalender Sesi mingguan:
 * kalender mini bulan di kolom kiri halaman, kisi jam hari
 * kerja, garis waktu sekarang, blok sesi pada jamnya. */
let sesiTabAktif = 'kalender';
let sesiMingguOffset = 0;
function zoomPersen() {
  const z = Number(state && state.settings && state.settings.zoomPersen);
  return z >= 70 && z <= 150 ? z : 100;
}
function terapkanZoom() {
  const app = document.getElementById('app');
  if (app) app.style.zoom = String(zoomPersen() / 100);
  const label = document.getElementById('zoom-persen');
  if (label) label.textContent = zoomPersen() + '%';
}
function aturZoom(persen) {
  if (!state.settings) state.settings = {};
  state.settings.zoomPersen = Math.max(70, Math.min(150, persen));
  save(); terapkanZoom();
}
function ikatBilahAtas() {
  const cari = document.getElementById('bilah-cari');
  if (cari) cari.addEventListener('click', () => bukaPencarianGlobal(''));
  const tombol = document.getElementById('btn-titik-tiga');
  const menu = document.getElementById('menu-titik-tiga');
  if (!tombol || !menu) return;
  const segarkanMenu = () => {
    const notif = document.getElementById('menu-notifikasi');
    if (notif) notif.textContent = 'Notifikasi: ' + (notifAktif() ? 'Nyala' : 'Mati');
    terapkanZoom();
  };
  tombol.addEventListener('click', (e) => {
    e.stopPropagation();
    menu.classList.toggle('hidden');
    segarkanMenu();
  });
  document.addEventListener('click', (e) => {
    if (!menu.contains(e.target)) menu.classList.add('hidden');
  });
  menu.querySelectorAll('[data-menu]').forEach((el) =>
    el.addEventListener('click', () => {
      menu.classList.add('hidden');
      const aksi = el.dataset.menu;
      if (aksi === 'pengaturan') { renderPengaturan(); showView('pengaturan'); }
      else if (aksi === 'daftar-chat') {
        document.body.classList.toggle('daftar-chat-sembunyi');
      } else if (aksi === 'notifikasi') {
        if (!state.settings) state.settings = {};
        state.settings.notifSound = !notifAktif();
        save(); renderNotifToggle(); segarkanMenu();
        if (notifAktif()) { notifBunyiTerakhir = 0; bunyiNotif(); }
      } else if (aksi === 'akun-bos') promptEditOwner();
    }));
  const kecil = document.getElementById('zoom-kecil');
  const besar = document.getElementById('zoom-besar');
  const reset = document.getElementById('zoom-reset');
  if (kecil) kecil.addEventListener('click', () => aturZoom(zoomPersen() - 10));
  if (besar) besar.addEventListener('click', () => aturZoom(zoomPersen() + 10));
  if (reset) reset.addEventListener('click', () => aturZoom(100));
  terapkanZoom();
}
function tanggalKunci(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
    '-' + String(d.getDate()).padStart(2, '0');
}
function seninMinggu(offset) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  const geser = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - geser + offset * 7);
  return d;
}
const KAL_HARI_KERJA = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
const KAL_BULAN_NAMA = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
function renderKalenderSesi() {
  const wadah = document.getElementById('sesi-kalender');
  if (!wadah || !state) return;
  document.querySelectorAll('[data-sesi-tab]').forEach((el) =>
    el.classList.toggle('active', el.dataset.sesiTab === sesiTabAktif));
  wadah.classList.toggle('hidden', sesiTabAktif !== 'kalender');
  const daftar = document.getElementById('sesi-daftar');
  if (daftar) daftar.classList.toggle('hidden', sesiTabAktif !== 'daftar');
  if (sesiTabAktif !== 'kalender') return;
  const senin = seninMinggu(sesiMingguOffset);
  const hari = [0, 1, 2, 3, 4].map((i) => {
    const d = new Date(senin); d.setDate(d.getDate() + i); return d;
  });
  const hariIniKunci = tanggalKunci(new Date());
  const terjadwal = (state.sessions || []).filter(
    (x) => x.persetujuan !== 'menunggu' && x.persetujuan !== 'ditolak');
  /* Kalender mini bulan dari hari Senin minggu tampil. */
  const tahun = senin.getFullYear();
  const bulan = senin.getMonth();
  const awalBulan = new Date(tahun, bulan, 1);
  const geserAwal = (awalBulan.getDay() + 6) % 7;
  const jumlahHari = new Date(tahun, bulan + 1, 0).getDate();
  let mini = '<div class="kal-mini-kepala"><button type="button" data-kal-bulan="-1">‹</button>' +
    '<span>' + KAL_BULAN_NAMA[bulan] + ' ' + tahun + '</span>' +
    '<button type="button" data-kal-bulan="1">›</button></div>' +
    '<div class="kal-mini-grid kal-mini-hari"><span>Sn</span><span>Sl</span><span>Rb</span>' +
    '<span>Km</span><span>Jm</span><span>Sb</span><span>Mg</span></div><div class="kal-mini-grid">';
  for (let i = 0; i < geserAwal; i++) mini += '<span></span>';
  for (let t = 1; t <= jumlahHari; t++) {
    const d = new Date(tahun, bulan, t);
    const kunci = tanggalKunci(d);
    const kelas = kunci === hariIniKunci ? ' class="hari-ini"' :
      (hari.some((h) => tanggalKunci(h) === kunci) ? ' class="minggu-ini"' : '');
    mini += '<button type="button" data-kal-tanggal="' + kunci + '"' + kelas + '>' + t + '</button>';
  }
  mini += '</div>';
  const jamMulai = 7;
  const jamSelesai = 21;
  const tinggiJam = 44;
  let kisi = '<div class="kal-kisi" style="grid-template-columns:52px repeat(5,1fr)">';
  kisi += '<div class="kal-sudut"></div>' + hari.map((d, i) =>
    '<div class="kal-kepala-hari' + (tanggalKunci(d) === hariIniKunci ? ' hari-ini' : '') + '">' +
    KAL_HARI_KERJA[i] + ' <b>' + d.getDate() + '</b></div>').join('');
  kisi += '<div class="kal-jam-kolom">' +
    Array.from({ length: jamSelesai - jamMulai + 1 }, (_, i) =>
      '<div class="kal-jam" style="height:' + tinggiJam + 'px">' +
      String(jamMulai + i).padStart(2, '0') + '.00</div>').join('') + '</div>';
  const sekarang = new Date();
  hari.forEach((d) => {
    const kunci = tanggalKunci(d);
    const blok = terjadwal.filter((x) => x.tanggal === kunci && x.jam).map((x) => {
      const mulai = Number(x.jam.slice(0, 2)) * 60 + Number(x.jam.slice(3, 5));
      const selesai = x.jamSelesai
        ? Number(x.jamSelesai.slice(0, 2)) * 60 + Number(x.jamSelesai.slice(3, 5))
        : mulai + 60;
      const atas = Math.max(0, (mulai - jamMulai * 60) / 60 * tinggiJam);
      const tinggi = Math.max(26, (selesai - mulai) / 60 * tinggiJam - 3);
      const m = memberById(x.memberId);
      return '<button type="button" class="kal-blok" data-kal-sesi="' + x.id +
        '" style="top:' + atas + 'px;height:' + tinggi + 'px;border-left-color:' +
        esc(m ? m.color : '#f97316') + '"><b>' + esc(x.judul) + '</b><span>' +
        esc(x.jam) + (x.jamSelesai ? ' sampai ' + esc(x.jamSelesai) : '') +
        (m ? ' · ' + esc(m.name) : '') + '</span></button>';
    }).join('');
    let garis = '';
    if (kunci === hariIniKunci) {
      const menit = sekarang.getHours() * 60 + sekarang.getMinutes();
      if (menit >= jamMulai * 60 && menit <= jamSelesai * 60) {
        garis = '<div class="kal-garis-sekarang" style="top:' +
          ((menit - jamMulai * 60) / 60 * tinggiJam) + 'px"></div>';
      }
    }
    kisi += '<div class="kal-hari-kolom" style="height:' +
      ((jamSelesai - jamMulai + 1) * tinggiJam) + 'px;background-size:100% ' +
      tinggiJam + 'px">' + garis + blok + '</div>';
  });
  kisi += '</div>';
  wadah.innerHTML =
    '<div class="kal-bilah"><button type="button" class="btn ghost small" id="kal-hari-ini">Hari ini</button>' +
    '<button type="button" class="btn ghost small" data-kal-minggu="-1">‹ Minggu lalu</button>' +
    '<button type="button" class="btn ghost small" data-kal-minggu="1">Minggu depan ›</button>' +
    '<span class="kal-rentang">' + hari[0].getDate() + ' ' + KAL_BULAN_NAMA[hari[0].getMonth()] +
    ' sampai ' + hari[4].getDate() + ' ' + KAL_BULAN_NAMA[hari[4].getMonth()] + ' ' +
    hari[4].getFullYear() + '</span>' +
    '</div>' +
    '<div class="kal-badan"><aside class="kal-mini">' + mini +
    '<p class="hint">Hari ini ditandai oranye. Klik tanggal untuk melompat ke minggunya, klik blok sesi untuk mengubahnya.</p></aside>' +
    '<div class="kal-kisi-wadah">' + kisi + '</div></div>';
  wadah.querySelector('#kal-hari-ini').addEventListener('click', () => {
    sesiMingguOffset = 0; renderSesi();
  });
  wadah.querySelectorAll('[data-kal-minggu]').forEach((el) =>
    el.addEventListener('click', () => {
      sesiMingguOffset += Number(el.dataset.kalMinggu); renderSesi();
    }));
  wadah.querySelectorAll('[data-kal-bulan]').forEach((el) =>
    el.addEventListener('click', () => {
      sesiMingguOffset += Number(el.dataset.kalBulan) * 4; renderSesi();
    }));
  wadah.querySelectorAll('[data-kal-tanggal]').forEach((el) =>
    el.addEventListener('click', () => {
      const tujuan = new Date(el.dataset.kalTanggal + 'T00:00:00');
      const seninTujuan = new Date(tujuan);
      seninTujuan.setDate(tujuan.getDate() - ((tujuan.getDay() + 6) % 7));
      sesiMingguOffset = Math.round((seninTujuan - seninMinggu(0)) / (7 * 86400000));
      renderSesi();
    }));
  wadah.querySelectorAll('[data-kal-sesi]').forEach((el) =>
    el.addEventListener('click', () =>
      promptSesi(state.sessions.find((x) => x.id === Number(el.dataset.kalSesi)))));
}
/* Form modal Sesi baru ala acuan: judul fokus garis oranye,
 * peserta agent, tanggal, mulai, selesai, ulangi, tampil
 * sebagai, rincian. Dipakai Sesi baru dan usulan sesi. */
function formSesiHtml(v, awalan) {
  const peserta = new Set(v.pesertaIds && v.pesertaIds.length
    ? v.pesertaIds : (v.memberId ? [v.memberId] : []));
  return '<div class="form-sesi">' +
    '<label>Judul<input id="' + awalan + '-judul" value="' + esc(v.judul || '') +
    '" placeholder="Contoh: Review hasil mingguan"></label>' +
    '<div class="form-sesi-label">Peserta</div><div class="form-sesi-peserta">' +
    (state.members || []).map((m) =>
      '<label class="form-sesi-agent"><input type="checkbox" data-peserta="' + m.id + '"' +
      (peserta.has(m.id) ? ' checked' : '') + '>' + '<span class="avatar small" style="' + avatarStyle(m) + '">' + avatarInner(m) + '</span>' +
      '<span>' + esc(m.name) + '<small>' + esc(m.role || '') + '</small></span></label>').join('') +
    '</div>' +
    '<div class="form-row"><label>Tanggal<input id="' + awalan + '-tanggal" type="date" value="' +
    esc(v.tanggal || '') + '"></label>' +
    '<label>Mulai<input id="' + awalan + '-jam" type="time" value="' + esc(v.jam || '') + '"></label>' +
    '<label>Selesai<input id="' + awalan + '-selesai" type="time" value="' +
    esc(v.jamSelesai || '') + '"></label></div>' +
    '<div class="form-row"><label>Ulangi<select id="' + awalan + '-ulangi">' +
    [['tidak', 'Tidak berulang'], ['harian', 'Setiap hari'], ['mingguan', 'Setiap minggu'],
     ['bulanan', 'Setiap bulan']].map(([id, label]) =>
      '<option value="' + id + '"' + (v.ulangi === id ? ' selected' : '') + '>' + label + '</option>').join('') +
    '</select></label>' +
    '<label>Tampil sebagai<select id="' + awalan + '-tampil">' +
    [['sibuk', 'Sibuk'], ['bebas', 'Bebas'], ['tentatif', 'Tentatif']].map(([id, label]) =>
      '<option value="' + id + '"' + (v.tampilSebagai === id ? ' selected' : '') + '>' + label + '</option>').join('') +
    '</select></label></div>' +
    '<label>Rincian<textarea id="' + awalan + '-catatan" rows="3" ' +
    'placeholder="Boleh dikosongkan">' + esc(v.catatan || '') + '</textarea></label></div>';
}
function bacaFormSesi(awalan) {
  const pesertaIds = Array.from(document.querySelectorAll('[data-peserta]:checked'))
    .map((el) => Number(el.dataset.peserta));
  return {
    judul: fieldValue(awalan + '-judul'),
    tanggal: fieldValue(awalan + '-tanggal'),
    jam: fieldValue(awalan + '-jam'),
    jamSelesai: fieldValue(awalan + '-selesai'),
    ulangi: fieldValue(awalan + '-ulangi'),
    tampilSebagai: fieldValue(awalan + '-tampil'),
    pesertaIds,
    memberId: pesertaIds[0] || null,
    catatan: fieldValue(awalan + '-catatan')
  };
}

function renderSesi() {
  if (!state || !$('#sesi-list')) return;
  renderKalenderSesi();
  const usulan = Kanban.usulanMenunggu(state.sessions);
  const wadahUsulan = document.getElementById('sesi-usulan');
  if (wadahUsulan) {
    wadahUsulan.innerHTML = usulan.length
      ? '<div class="sesi-usulan-blok"><div class="section-label">Usulan sesi menunggu persetujuan ' +
        '<span class="section-count">' + usulan.length + ' usulan</span></div>' +
        '<div class="daftar-baris">' + usulan.map((x) =>
          '<div class="baris-item">' +
          '<div class="baris-waktu"><span class="baris-jam">' + esc(x.jam || 'Tanpa jam') + '</span>' +
          '<span class="baris-tanggal">' + esc(fmtTanggalSingkat(x.tanggal)) + '</span></div>' +
          '<div class="baris-isi"><div class="baris-judul">' + esc(x.judul) + '</div>' +
          '<div class="pj-agent">' + penanggungJawabHtml(x.memberId) + '</div>' +
          (x.catatan ? '<div class="pj-kemajuan">' + esc(x.catatan) + '</div>' : '') + '</div>' +
          '<span class="pill status-pill sesi-usulan">Menunggu persetujuan</span>' +
          '<div class="baris-aksi">' +
          '<button class="btn primary small" data-usulan-setujui="' + x.id + '">Setujui</button>' +
          '<button class="btn ghost small" data-usulan-tolak="' + x.id + '">Tolak</button>' +
          '</div></div>').join('') + '</div></div>'
      : '';
    wadahUsulan.querySelectorAll('[data-usulan-setujui]').forEach((el) =>
      el.addEventListener('click', () => putuskanUsulanSesi(Number(el.dataset.usulanSetujui), 'setujui')));
    wadahUsulan.querySelectorAll('[data-usulan-tolak]').forEach((el) =>
      el.addEventListener('click', () => putuskanUsulanSesi(Number(el.dataset.usulanTolak), 'tolak')));
  }
  const terjadwal = (state.sessions || []).filter((x) => x.persetujuan !== 'menunggu' && x.persetujuan !== 'ditolak');
  const grup = Sesi.grupPerTanggal(terjadwal);
  $('#sesi-list').innerHTML = grup.length ? grup.map((g) =>
    '<div class="sesi-grup"><div class="sesi-tanggal">' + esc(fmtTanggalSesi(g.tanggal)) + '</div>' +
    '<div class="daftar-baris">' + g.sesi.map((s) => {
      const cepat = sesiAksiCepat(s);
      return '<div class="baris-item sesi-item' + (s.status === 'selesai' ? ' sesi-selesai' : '') + '">' +
        '<div class="baris-waktu"><span class="baris-jam">' + esc(s.jam || 'Tanpa jam') + '</span></div>' +
        '<div class="baris-isi"><div class="baris-judul">' + esc(s.judul) + '</div>' +
        '<div class="pj-agent">' + penanggungJawabHtml(s.memberId) + '</div>' +
        (s.catatan ? '<div class="pj-kemajuan">' + esc(s.catatan) + '</div>' : '') + '</div>' +
        '<span class="pill status-pill sesi-' + s.status + '">' + Sesi.labelStatus(s.status) + '</span>' +
        '<div class="baris-aksi">' +
        '<button class="btn primary small" data-sesi-status="' + s.id + '" data-ke="' + cepat.ke + '">' + cepat.label + '</button>' +
        '<button class="btn ghost small" data-sesi-ubah="' + s.id + '">Ubah</button>' +
        '<button class="btn ghost small" data-sesi-hapus="' + s.id + '">Hapus</button>' +
        '</div></div>';
    }).join('') + '</div></div>').join('')
    : '<p class="empty-note">Belum ada sesi. Klik Tambah sesi untuk membuat jadwal pertama.</p>';
  document.querySelectorAll('[data-sesi-ubah]').forEach((el) =>
    el.addEventListener('click', () => promptSesi(state.sessions.find((x) => x.id === Number(el.dataset.sesiUbah)))));
  document.querySelectorAll('[data-sesi-hapus]').forEach((el) =>
    el.addEventListener('click', () => hapusSesi(Number(el.dataset.sesiHapus))));
  document.querySelectorAll('[data-sesi-status]').forEach((el) =>
    el.addEventListener('click', () => ubahStatusSesi(Number(el.dataset.sesiStatus), el.dataset.ke)));
}
function promptSesi(s) {
  const edit = !!s;
  const v = s || { judul: '', tanggal: tanggalKunci(new Date()), jam: '09:00',
    jamSelesai: '10:00', memberId: null, pesertaIds: [], status: 'terjadwal',
    ulangi: 'tidak', tampilSebagai: 'sibuk', catatan: '' };
  openModal(edit ? 'Ubah sesi' : 'Sesi baru', formSesiHtml(v, 'f-sesi'),
    edit ? 'Simpan' : 'Kirim', () => {
      const input = Object.assign(bacaFormSesi('f-sesi'),
        { status: edit ? s.status : 'terjadwal' });
      const cek = Sesi.validasiSesi(input);
      if (!cek.ok) { alert(cek.pesan); return; }
      if (edit) {
        Object.assign(s, Sesi.normalisasiSesi(
          Object.assign({}, s, input, { diubahAt: Date.now() }), state.members));
      } else {
        state.sessions.push(Sesi.normalisasiSesi(
          Object.assign({ id: Proyek.idBerikut(state.sessions) }, input), state.members));
      }
      save(); renderHome(); renderSesi();
    });
}
function hapusSesi(id) {
  const s = state.sessions.find((x) => x.id === id);
  if (!s) return;
  openModal('Hapus sesi', '<p>Sesi <b>' + esc(s.judul) + '</b> pada ' + esc(fmtTanggalSesi(s.tanggal)) +
    ' dihapus. Data lain tidak berubah.</p>', 'Hapus', () => {
      state.sessions = state.sessions.filter((x) => x.id !== id);
      save(); renderHome();
    });
}
function ubahStatusSesi(id, status) {
  const s = state.sessions.find((x) => x.id === id);
  if (!s) return;
  s.status = status;
  s.diubahAt = Date.now();
  save(); renderHome();
}

function grafikBatangHtml(items, pesanKosong) {
  const total = items.reduce((n, x) => n + x.jumlah, 0);
  if (!total) return '<p class="empty-note">' + esc(pesanKosong) + '</p>';
  const maks = Math.max.apply(null, items.map((x) => x.jumlah).concat([1]));
  return items.map((x) =>
    '<div class="grafik-baris"><span class="grafik-label">' + esc(x.label) +
    (x.peran ? '<span class="grafik-peran">' + esc(x.peran) + '</span>' : '') + '</span>' +
    '<span class="grafik-rel"><span class="grafik-isi" style="width:' +
    Math.round((x.jumlah / maks) * 100) + '%"></span></span>' +
    '<span class="grafik-angka">' + x.jumlah + '</span></div>').join('');
}
function renderAnalitik() {
  if (!state || !$('#analitik-cards')) return;
  const a = Sesi.analitikDari(state);
  $('#analitik-cards').innerHTML = kartuAngkaHtml([
    { label: 'Total proyek', angka: a.ringkasan.totalProyek },
    { label: 'Proyek aktif', angka: a.ringkasan.proyekAktif },
    { label: 'Laporan', angka: a.ringkasan.laporan },
    { label: 'Sesi belum selesai', angka: a.ringkasan.sesiBelumSelesai },
    { label: 'Tugas selesai', angka: a.ringkasan.tugasSelesai || 0 },
    { label: 'Disetujui', angka: a.persetujuan.disetujui },
    { label: 'Minta revisi', angka: a.persetujuan.mintaRevisi }
  ]);
  const grafikTugas = document.getElementById('grafik-tugas');
  if (grafikTugas) {
    grafikTugas.innerHTML = grafikBatangHtml(
      (a.tugasPerKolom || []).map((x) => ({ label: x.label, jumlah: x.jumlah })),
      'Belum ada tugas. Tambah tugas di halaman Kanban, grafiknya muncul di sini.');
  }
  $('#grafik-proyek').innerHTML = grafikBatangHtml(
    a.proyekPerStatus.map((x) => ({ label: x.label, jumlah: x.jumlah })),
    'Belum ada proyek. Tambah proyek di Beranda, grafiknya muncul di sini.');
  $('#grafik-sesi').innerHTML = grafikBatangHtml(
    a.sesiPerStatus.map((x) => ({ label: x.label, jumlah: x.jumlah })),
    'Belum ada sesi. Tambah sesi di halaman Sesi, grafiknya muncul di sini.');
  $('#grafik-laporan').innerHTML = grafikBatangHtml(
    a.laporanPerAgent.map((x) => ({ label: x.nama, peran: x.peran, jumlah: x.jumlah })),
    'Belum ada laporan dari agent mana pun.');
  $('#analitik-tabel').innerHTML = a.perAgent.length
    ? '<table class="tabel-agent"><thead><tr><th>Agent</th><th>Proyek aktif</th><th>Tugas aktif</th><th>Tugas selesai</th><th>Laporan</th><th>Sesi</th></tr></thead><tbody>' +
      a.perAgent.map((x) =>
        '<tr><td><span class="pj-who"><span class="pj-nama">' + esc(x.nama) + '</span>' +
        '<span class="pj-peran">' + esc(x.peran) + '</span></span></td>' +
        '<td>' + x.proyekAktif + '</td><td>' + (x.tugasAktif || 0) + '</td><td>' + (x.tugasSelesai || 0) + '</td><td>' + x.laporan + '</td><td>' + x.sesi + '</td></tr>').join('') +
      '</tbody></table>'
    : '<p class="empty-note">Belum ada agent. Tambah akun Muse atau provider API dulu.</p>';
}

function openBeranda() { renderHome(); showView('beranda'); }
function openMonitor() { renderMonitor(); showView('monitor'); }
function openSesiPage() { renderSesi(); showView('sesi'); }
function openAnalitikPage() { renderAnalitik(); showView('analitik'); }

/* ================= Chat pribadi per agent ================= */
function openPribadi(id) {
  const m = memberById(id);
  if (!m) return;
  if (currentView === 'pribadi' && currentPrivateId != null && currentPrivateId !== id) {
    simpanDrafComposer('agent', currentPrivateId, $('#pribadi-input'));
  }
  currentPrivateId = id;
  currentMemberId = id;
  if (!isApiMember(m)) {
    ensureWebview(m);
    Object.entries(webviews).forEach(([mid, wv]) => {
      wv.classList.toggle('active', Number(mid) === id);
      if (webviewWraps[mid]) webviewWraps[mid].classList.toggle('active', Number(mid) === id);
    });
  }
  setAvatarEl($('#pribadi-avatar'), m);
  $('#pribadi-name').textContent = m.name;
  $('#pribadi-input').placeholder = 'Tulis pesan untuk ' + m.name;
  $('#pribadi-role').textContent = m.role;
  $('#btn-pribadi-ruang').classList.toggle('hidden', isApiMember(m));
  $('#btn-pribadi-muat-ulang').classList.toggle('hidden', isApiMember(m) || !liveStatus[m.id] || liveStatus[m.id].fase !== 'gangguan');
  $('#pribadi-status').textContent = statusMenungguAgent[m.id] || '';
  if (typeof DiscordKumpul !== 'undefined') {
    DiscordKumpul.tandaiDibaca(dState(),
      DiscordKumpul.kunciChat('agent', id));
  }
  const terakhirBosPribadi = (state.privateChats[String(id)] || [])
    .filter((x) => x.dari === 'bos').slice(-1)[0];
  muatDrafComposer('agent', id, $('#pribadi-input'),
    terakhirBosPribadi ? terakhirBosPribadi.isi : '');
  save();
  renderPribadiFeed();
  if (typeof renderDiscordDaftar === 'function') renderDiscordDaftar();
  segarkanTombolKirim();
  showView('pribadi');
  fokusComposer($('#pribadi-input'));
}
function renderPribadiFeed() {
  const m = memberById(currentPrivateId);
  const wrap = $('#pribadi-feed');
  if (!m || !wrap) return;
  const pesan = (state.privateChats[String(m.id)] || []);
  wrap.innerHTML = pesan.length ? pesan.map((x) => {
    if (x.dari === 'sistem') {
      const isiSistem = /^\[(Hasil tool|Tool |Batas tool|Permintaan tool)/.test(String(x.isi || ''))
        ? PluginMcp.ringkasHasilTool(x.isi) : x.isi;
      return '<div class="msg-card system"><div class="msg-body">' + esc(isiSistem) + '</div></div>';
    }
    const bos = x.dari === 'bos';
    const pengirim = bos ? state.owner : m;
    return '<div class="msg-card' + (bos ? ' owner' : '') + '" style="--warna-agent:' + warnaAgent(pengirim) + '"><div class="msg-head">' +
      '<span class="avatar" style="' + avatarStyle(pengirim) + '">' + avatarInner(pengirim) + '</span>' +
      '<span class="msg-who"><span class="msg-name">' + esc(bos ? state.owner.name : m.name) + '</span>' +
      '<span class="msg-role">' + esc(bos ? 'Pemilik' : m.role) + '</span></span>' +
      '<span class="msg-time">' + fmtTanggal(x.ts) + '</span></div>' +
      '<div class="msg-body">' +
      isiPesanHtml(x.dari === 'agent' && typeof OpsiPesan !== 'undefined'
        ? OpsiPesan.untukPesan(x).teks : x.isi) +
      '</div>' + lampiranSemuaHtml(x) +
      (x.dari === 'agent' ? opsiPesanHtml(x, 'pribadi') : '') + '</div>';
  }).join('') + kartuAmbilBalasanHtml(m) + kartuPersetujuanHtml(m.id) + kartuPersetujuanToolHtml(m.id) : '<p class="empty-note">Belum ada pesan pribadi dengan ' + esc(m.name) + '. Tulis pesan pertama di bawah.</p>' + kartuAmbilBalasanHtml(m) + kartuPersetujuanHtml(m.id) + kartuPersetujuanToolHtml(m.id);
  indikatorKerja.daftar({ konteks: 'pribadi', memberId: m.id }).forEach((entri) => {
    const wadah = document.createElement('div');
    wadah.innerHTML = indikatorKerjaHtml(m, entri);
    const kartuPending = wrap.querySelector('[data-ambil-balasan]');
    if (kartuPending && kartuPending.closest('.msg-card')) {
      wrap.insertBefore(wadah.firstChild, kartuPending.closest('.msg-card'));
    } else {
      wrap.appendChild(wadah.firstChild);
    }
  });
  ikatKartuPersetujuan(wrap);
  ikatKartuPersetujuanTool(wrap);
  ikatOpsiPesan(wrap);
  const btnAmbil = wrap.querySelector('[data-ambil-balasan]');
  if (btnAmbil) btnAmbil.addEventListener('click', ambilBalasanTerakhir);
  wrap.scrollTop = wrap.scrollHeight;
}

/* Panen tertunda chat pribadi (1.0.51): pesan sudah terbukti
 * terkirim ke akun Muse, balasannya belum terpanen. Keadaan
 * ini disimpan supaya tombol Ambil balasan terakhir bisa
 * memanen ulang tanpa mengirim ulang, juga sesudah aplikasi
 * dibuka lagi. */
function kartuAmbilBalasanHtml(m) {
  const pending = state.privatePending && state.privatePending[String(m.id)];
  if (!pending) return '';
  return '<div class="msg-card system"><div class="msg-body">' +
    'Pesanmu sudah terkirim ke ' + esc(m.name) + ' dan balasannya terlihat di ruang akunnya. ' +
    'Ambil balasannya ke sini tanpa mengirim ulang.' +
    '<div style="margin-top:10px"><button class="btn primary small" data-ambil-balasan>Ambil balasan terakhir</button></div>' +
    '</div></div>';
}
/* Status chat pribadi hanya ditulis ke layar agent tujuan.
 * Agent lain yang sedang menjawab tidak menimpa status dan
 * tidak mengunci composer agent ini. */
/* Teks status panen (1.0.64): indikator pekerjaan media
 * terbaca status agent sedang membuat video atau gambar,
 * bukan sekadar mencari balasan. */
function teksStatusPanen(m, kode) {
  if (kode === 'sedang-bekerja-video') return m.name + ' sedang membuat video…';
  if (kode === 'sedang-bekerja-gambar') return m.name + ' sedang membuat gambar…';
  if (kode === 'sedang-bekerja-berkas') return m.name + ' sedang memeriksa berkas…';
  if (kode === 'sedang-bekerja-memikir') return m.name + ' sedang memikir…';
  if (kode === 'sedang-bekerja-mengetik') return m.name + ' sedang mengetik…';
  if (kode && kode.indexOf('sedang-bekerja') === 0) return m.name + ' sedang bekerja…';
  return m.name + ' sedang mencari balasan…';
}
function statusPribadiUntuk(m) {
  return {
    set textContent(teks) {
      const aktif = teks && /menunggu|mencari|mengirim|menyiapkan|sedang|membuat|memeriksa/i.test(teks)
        ? teks : null;
      tetapkanStatusMenunggu(m, aktif, 'pribadi');
      if (currentPrivateId === m.id) {
        $('#pribadi-status').textContent = teks;
        renderPribadiFeed();
      }
    },
    get textContent() {
      return currentPrivateId === m.id ? $('#pribadi-status').textContent : '';
    }
  };
}
function renderPribadiFeedJika(m) {
  if (currentPrivateId === m.id) renderPribadiFeed();
}
async function ambilBalasanTerakhir() {
  const m = memberById(currentPrivateId);
  const pending = m && state.privatePending && state.privatePending[String(m.id)];
  if (!m || !pending) return;
  return jalanPerAgent(m, 'Mencari balasan ' + m.name + '.', async () => {
  const status = statusPribadiUntuk(m);
  try {
    status.textContent = 'Mencari balasan ' + m.name + ' di ruang akunnya.';
    const siap = await siapkanRelay(m, (teks) => { status.textContent = teks; });
    status.textContent = 'Mencari balasan ' + m.name + '.';
    const hasilAmbil = await Relay.waitReplyDetail(siap.wv, siap.calib, {
      baseline: pending.baseline || '', baselineNodeKey: pending.baselineNodeKey || '',
      timeout: 60000, sentText: pending.sentText || '',
      beforeRows: Array.isArray(pending.beforeRows) ? pending.beforeRows : null,
      beforeMeta: pending.beforeMeta || null,
      onStatus: (kode) => { status.textContent = teksStatusPanen(m, kode); }
    });
    const olahAmbil = hasilAmbil ? await olahHasilBalasan(hasilAmbil, m) : null;
    const balasan = olahAmbil ? olahAmbil.text : null;
    if (!balasan && !(olahAmbil && olahAmbil.attachment)) {
      status.textContent = 'Balasan ' + m.name + ' belum terpanen. Balasannya ada di ruang akun, coba Ambil balasan terakhir lagi.';
      return;
    }
    delete state.privatePending[String(m.id)];
    if (pending.jenis === 'persona') {
      m.personaSent = true;
      save(); renderPribadiFeedJika(m);
      status.textContent = 'Perkenalan ' + m.name + ' beres. Mengirim pesanmu.';
      if (pending.antreText || pending.antreAttachment) {
        kirimPribadi(pending.antreText, true, pending.antreAttachment, m.id);
      }
      return;
    }
    Proyek.tambahPesanPribadi(state.privateChats, m.id, 'agent', balasan, null,
      olahAmbil.attachment ? [olahAmbil.attachment].concat(olahAmbil.attachments || []) : null);
    if (typeof DiscordKumpul !== 'undefined' && typeof catatPesanMasukDiscord === 'function') {
      catatPesanMasukDiscord(DiscordKumpul.kunciChat('agent', m.id), m.name, balasan, 0,
        currentView === 'pribadi' && currentPrivateId === m.id);
    }
    prosesBalasanAgent(m.id, balasan, false);
    tandaiAkunTerhubung(m);
    status.textContent = 'Balasan ' + m.name + ' masuk.';
    bunyiNotif();
  } catch (err) {
    tandaiIndikatorGagal(m, 'pribadi', null,
      m.name + ' gagal menjawab sampai batas waktu. Tekan Ambil balasan terakhir untuk mencoba lagi tanpa mengirim ulang.');
    status.textContent = 'Ambil balasan gagal: ' + err.message;
  } finally {
    save(); renderPribadiFeedJika(m);
  }
  }, 'ambil-pribadi:' + m.id);
}
async function kirimPribadi(teksDariPerangkat, sudahTercatat, lampiranDariPerangkat, memberIdTujuan, opsiKirim) {
  const m = memberById(memberIdTujuan != null ? memberIdTujuan : currentPrivateId);
  const input = $('#pribadi-input');
  const attMentah = lampiranDariPerangkat || stagedPribadiAttachment;
  let text = String(teksDariPerangkat || input.value).trim();
  if (!m || (!text && !attMentah)) return;
  let lampiranKirim = null;
  if (attMentah && !sudahTercatat) {
    try {
      lampiranKirim = await siapkanLampiranKirim(attMentah, m.name);
    } catch (err) {
      $('#pribadi-status').textContent = err.message + ' Lampiran tetap terpasang, pesan belum terkirim.';
      return;
    }
  } else if (attMentah) {
    lampiranKirim = attMentah;
  }
  if (!text) text = lampiranKirim && apakahVideo(lampiranKirim) ? 'Lihat video ini.'
    : lampiranKirim && apakahDokumen(lampiranKirim) ? 'Lihat dokumen terlampir ini.' : 'Lihat gambar ini.';
  const sidikPribadi = 'pribadi:' + text;
  if (antreanAgent.sidikSama(m.id, sidikPribadi)) {
    statusPribadiUntuk(m).textContent =
      'Pesan yang sama sedang dikirim ke ' + m.name + '.';
    return null;
  }
  if (!sudahTercatat) {
    if (!String(text).startsWith('[Hasil tool') && !String(text).startsWith('[Tool ') &&
        !(opsiKirim && opsiKirim.sistem)) {
      putaranToolAgent[m.id] = 0;
      penjagaBatasTool.reset(m.id,
        eksekusiAktif[m.id] ? eksekusiAktif[m.id].tugasId : null);
    }
    Proyek.tambahPesanPribadi(state.privateChats, m.id,
      opsiKirim && opsiKirim.sistem ? 'sistem' : 'bos', text, null, lampiranKirim);
    stagedPribadiAttachment = null;
    renderLampiranPribadiChip();
  }
  save();
  if (currentPrivateId === m.id && !teksDariPerangkat) {
    kosongkanComposer('agent', m.id, input);
  }
  renderPribadiFeedJika(m);
  segarkanTombolKirim();
  return jalanPerAgent(m, 'Menunggu balasan ' + m.name + '…', async () => {
  const status = statusPribadiUntuk(m);
  try {
    let balasan;
    let hasilBalasan = null;
    if (isApiMember(m)) {
      status.textContent = m.name + ' sedang menjawab lewat API.';
      const riwayat = (state.privateChats[String(m.id)] || []).slice(-12)
        .filter((x) => x.dari !== 'sistem' ||
          /^\[(Hasil tool|Tool |Batas tool|Permintaan tool)/.test(String(x.isi || '')))
        .map((x) => ({
          role: x.dari === 'agent' ? 'assistant' : 'user',
          content: x.attachment
            ? Gateway.kontenDenganLampiran(x.isi, x.attachment) : x.isi
        }));
      const p = providerUntukAnggota(m);
      if (!p) throw new Error('Provider untuk ' + m.name + ' sudah tidak ada.');
      if (p.enabled === false) throw new Error('Provider ' + p.name + ' sedang nonaktif.');
      const hasil = await panggilApiDenganTool(m, p, riwayat, { jenis: 'pribadi', tugasId: eksekusiAktif[m.id] ? eksekusiAktif[m.id].tugasId : null });
      hasilBalasan = await olahHasilBalasan(hasil, m);
      balasan = hasilBalasan.text;
    } else {
      status.textContent = 'Menyiapkan sesi ' + m.name + '.';
      const siapPribadi = await siapkanRelay(m, (teks) => { status.textContent = teks; });
      const wv = siapPribadi.wv;
      const calib = siapPribadi.calib;
      const sj = await Relay.sidikJariUntukPanen(wv, calib);
      let fingerprint = sj.fingerprint || null;
      if (fingerprint && calib && (!calib.fingerprint || calib.fingerprint.anchorText !== fingerprint.anchorText)) {
        calib.fingerprint = fingerprint; calib.anchorText = fingerprint.anchorText; delete calib.url; save();
      }
      if (!m.personaSent) {
        status.textContent = 'Mengirim perkenalan ke ' + m.name + '.';
        const basePersona = await Relay.readBaseline(wv, calib);
        const snapPersona = await Relay.snapshotRows(wv, calib);
        await Relay.sendWithRetry(wv, calib, m.persona, { nama: m.name });
        status.textContent = 'Mencari balasan ' + m.name + '.';
        const balasanPersona = await Relay.waitReply(wv, calib, {
          baseline: basePersona.text, baselineNodeKey: basePersona.nodeKey, timeout: 90000,
          sentText: m.persona, beforeRows: snapPersona.rows, beforeMeta: snapPersona.meta, fingerprint,
          onStatus: (kode) => { status.textContent = teksStatusPanen(m, kode); }
        });
        if (!balasanPersona) {
          state.privatePending[String(m.id)] = {
            jenis: 'persona', sentText: m.persona, antreText: text, antreAttachment: lampiranKirim,
            baseline: basePersona.text, baselineNodeKey: basePersona.nodeKey,
            beforeRows: snapPersona.rows, beforeMeta: snapPersona.meta, ts: Date.now()
          };
          save();
          const errPersona = new Error('Pesan perkenalan sudah terkirim ke ' + m.name + ' dan balasannya terlihat di ruang akunnya, tetapi belum terpanen ke chat pribadi. Tekan Ambil balasan terakhir, pesanmu menyusul tanpa kirim ulang.');
          errPersona.terkirim = true;
          throw errPersona;
        }
        m.personaSent = true; save();
      }
      const base = await Relay.readBaseline(wv, calib);
      const snap = await Relay.snapshotRows(wv, calib);
      const teksKirim = teksLampiranRelay(text, lampiranKirim);
      const kiriman = teksDenganKonteksSkill(m, teksKirim);
      status.textContent = lampiranKirim
        ? m.name + ' sedang memeriksa berkas…'
        : 'Mengirim ke ' + m.name + '…';
      try {
        await Relay.sendWithRetry(wv, calib, kiriman.teks, {
          nama: m.name,
          attachment: lampiranUntukRelay(lampiranKirim),
          onStatus: (teks) => { status.textContent = teks; }
        });
      } catch (errKirim) {
        if (errKirim && errKirim.masihMengirim) {
          state.privatePending[String(m.id)] = {
            jenis: 'pesan', sentText: kiriman.teks,
            baseline: base.text, baselineNodeKey: base.nodeKey,
            beforeRows: snap.rows, beforeMeta: snap.meta, ts: Date.now()
          };
          save();
          errKirim.terkirim = true;
        }
        throw errKirim;
      }
      tandaiKonteksSkillTerkirim(m, kiriman.hash);
      status.textContent = 'Menunggu balasan ' + m.name + '…';
      const hasilPanenPribadi = await Relay.waitReplyDetail(wv, calib, {
        baseline: base.text, baselineNodeKey: base.nodeKey, timeout: 150000,
        sentText: kiriman.teks, diag: {}, beforeRows: snap.rows, beforeMeta: snap.meta, fingerprint,
        onStatus: (kode) => { status.textContent = teksStatusPanen(m, kode); }
      });
      hasilBalasan = hasilPanenPribadi ? await olahHasilBalasan(hasilPanenPribadi, m) : null;
      balasan = hasilBalasan ? hasilBalasan.text : null;
      if (!balasan && !(hasilBalasan && hasilBalasan.attachment)) {
        state.privatePending[String(m.id)] = {
          jenis: 'pesan', sentText: kiriman.teks,
          baseline: base.text, baselineNodeKey: base.nodeKey,
          beforeRows: snap.rows, beforeMeta: snap.meta, ts: Date.now()
        };
        save();
        const errPanen = new Error('Pesanmu sudah terkirim ke ' + m.name + ' dan balasannya terlihat di ruang akunnya, tetapi belum terpanen ke chat pribadi. Tekan Ambil balasan terakhir untuk mengambilnya tanpa mengirim ulang.');
        errPanen.terkirim = true;
        throw errPanen;
      }
      if (state.privatePending) delete state.privatePending[String(m.id)];
    }
    Proyek.tambahPesanPribadi(state.privateChats, m.id, 'agent', balasan, null,
      hasilBalasan && hasilBalasan.attachment
        ? [hasilBalasan.attachment].concat(hasilBalasan.attachments || []) : null);
    if (typeof DiscordKumpul !== 'undefined' && typeof catatPesanMasukDiscord === 'function') {
      catatPesanMasukDiscord(DiscordKumpul.kunciChat('agent', m.id), m.name, balasan, 0,
        currentView === 'pribadi' && currentPrivateId === m.id);
    }
    prosesBalasanAgent(m.id, balasan, false);
    tandaiAkunTerhubung(m);
    status.textContent = 'Balasan ' + m.name + ' masuk.';
    bunyiNotif();
    return { ok: true, balasan };
  } catch (err) {
    tandaiIndikatorGagal(m, 'pribadi', null,
      m.name + ' gagal menjawab sampai batas waktu. Rincian dan langkah berikutnya ada di catatan chat ini.');
    if (err && err.terkirim) {
      Proyek.tambahPesanPribadi(state.privateChats, m.id, 'sistem', err.message);
      status.textContent = 'Pesan terkirim. Balasan belum terpanen, tekan Ambil balasan terakhir.';
    } else {
      Proyek.tambahPesanPribadi(state.privateChats, m.id, 'sistem', 'Pesan pribadi gagal: ' + Gateway.pesanGalatBersih(err, isApiMember(m) ? providerUntukAnggota(m) : null));
      status.textContent = 'Gagal. Rincian ada di riwayat chat pribadi.';
    }
    return { ok: false, pesan: Gateway.pesanGalatBersih(err, isApiMember(m) ? providerUntukAnggota(m) : null) };
  } finally {
    save(); renderPribadiFeedJika(m);
  }
  }, sidikPribadi);
}


/* ================= Sinkron perangkat Android =================
 * HP terhubung lewat QR code seperti WhatsApp Web. Renderer
 * mengirim snapshot data ke proses main, server sinkron di
 * sana meneruskannya terenkripsi ke HP. Aksi dari HP masuk
 * lewat onSinkronAksi dan dijalankan fungsi yang sama dengan
 * aksi di desktop, jadi balasan agent kembali ke HP lewat
 * snapshot berikutnya. */
let sinkronTimerSnapshot = null;
function lampiranSnapshot(att) {
  if (!att) return null;
  return {
    name: att.name || 'lampiran',
    mime: att.mime || '',
    size: att.size || 0,
    dataUrl: att.dataUrl && att.dataUrl.length <= 8 * 1024 * 1024 ? att.dataUrl : '',
    url: att.url || '',
    jenis: att.jenis || '',
    sumber: att.sumber || '',
    perluDrive: att.perluDrive === true,
    poster: att.poster && att.poster.length <= 2 * 1024 * 1024 ? att.poster : '',
    lebar: Math.max(0, Math.min(20000, Math.round(Number(att.lebar) || 0))),
    tinggi: Math.max(0, Math.min(20000, Math.round(Number(att.tinggi) || 0))),
    cuplikan: String(att.cuplikan || '').slice(0, 4000),
    isiTeks: String(att.isiTeks || '').slice(0, 120000)
  };
}
function bangunSnapshot() {
  if (!state) return null;
  const pesanGrup = {};
  state.groups.forEach((g) => {
    pesanGrup[g.id] = state.messages
      .filter((x) => x.groupId === g.id)
      .slice(-60)
      .map((x) => ({
        id: x.id, senderType: x.senderType, memberId: x.memberId,
        body: String(typeof OpsiPesan !== 'undefined' && x.senderType === 'member'
          ? OpsiPesan.untukPesan(x).teks : x.body || '').slice(0, 8000), ts: x.ts,
        opsi: typeof OpsiPesan !== 'undefined' && x.senderType === 'member'
          ? OpsiPesan.untukPesan(x).opsi : [],
        opsiTerpilih: typeof OpsiPesan !== 'undefined' && x.senderType === 'member'
          ? OpsiPesan.untukPesan(x).terpilih : -1,
        // Lampiran ikut ke HP supaya bisa dipratinjau dan
        // disimpan di sana. Data URL dibatasi 8 MB teks,
        // di atas itu HP menerima nama dan jenisnya saja.
        attachment: lampiranSnapshot(x.attachment),
        attachments: (x.attachments || []).map(lampiranSnapshot).filter(Boolean)
      }));
  });
  return {
    versi: 3,
    owner: { name: state.owner.name, role: state.owner.role || 'Pemilik', color: state.owner.color, avatar: state.owner.avatar },
    categories: kategoriDaftar().map((k) => ({ id: k.id, name: k.name })),
    members: state.members.map((m) => ({
      id: m.id, name: m.name, role: m.role, color: m.color, kind: m.kind || 'muse', avatar: m.avatar,
      categoryIds: AgentKumpul.idsKategoriValid(state, m.categoryIds),
      kuota: kuotaAgent(m)
    })),
    archivedMembers: (state.archivedMembers || []).map((m) => ({
      id: m.id, name: m.name, role: m.role, color: m.color, kind: m.kind || 'muse', avatar: m.avatar,
      categoryIds: AgentKumpul.idsKategoriValid(state, m.categoryIds)
    })),
    groups: state.groups.map((g) => ({ id: g.id, name: g.name, topic: g.topic || '', memberIds: g.memberIds })),
    indikatorKerja: indikatorKerja.daftar().map((x) => ({
      konteks: x.konteks, groupId: x.groupId, memberId: x.memberId,
      keadaan: x.keadaan, teks: x.teks, mulaiAt: x.mulaiAt, urutan: x.urutan
    })),
    projects: state.projects,
    tasks: state.tasks || [],
    rencanaTugas: state.rencanaTugas || [],
    discord: typeof DiscordKumpul !== 'undefined' ? DiscordKumpul.normalisasi(state.discord) : null,
    reports: Proyek.laporanTerbaru(state.reports, 30),
    sessions: state.sessions || [],
    plugins: pluginDaftar().map((pl) => ({
      id: pl.id, name: pl.name, jenis: pl.jenis,
      enabled: pl.enabled !== false, status: pl.status,
      serverInfo: pl.serverInfo || '',
      tools: (pl.tools || []).map((t) => ({
        name: t.name, description: t.description || '',
        pengubah: PluginMcp.toolPengubah(t)
      })),
      memberIds: state.members.filter((m) => (m.pluginIds || []).includes(pl.id)).map((m) => m.id)
    })),
    pluginApprovals: (state.pluginApprovals || [])
      .filter((x) => x.status === 'menunggu')
      .map((x) => ({
        id: x.id, memberId: x.memberId, pluginNama: x.pluginNama,
        tool: x.tool, argumen: PluginMcp.ringkasArgumen(x.argumen), ts: x.ts
      })),
    skills: (state.skills || []).map((sk) => ({
      id: sk.id,
      name: sk.name,
      description: sk.description || '',
      enabled: sk.enabled !== false,
      source: sk.source || 'manual',
      memberIds: state.members.filter((m) => (m.skillIds || []).includes(sk.id)).map((m) => m.id)
    })),
    pesanGrup,
    privateChats: Object.fromEntries(Object.entries(state.privateChats || {}).map(([k, daftar]) => [
      k,
      (daftar || []).slice(-60).map((x) => ({
        id: x.id, dari: x.dari,
        isi: String(typeof OpsiPesan !== 'undefined' && x.dari === 'agent'
          ? OpsiPesan.untukPesan(x).teks : x.isi || '').slice(0, 8000), ts: x.ts,
        opsi: typeof OpsiPesan !== 'undefined' && x.dari === 'agent'
          ? OpsiPesan.untukPesan(x).opsi : [],
        opsiTerpilih: typeof OpsiPesan !== 'undefined' && x.dari === 'agent'
          ? OpsiPesan.untukPesan(x).terpilih : -1,
        attachment: lampiranSnapshot(x.attachment),
        attachments: (x.attachments || []).map(lampiranSnapshot).filter(Boolean)
      }))
    ]))
  };
}
function jadwalKirimSnapshot() {
  if (!window.api || !window.api.sinkronKirimSnapshot) return;
  if (sinkronTimerSnapshot) clearTimeout(sinkronTimerSnapshot);
  sinkronTimerSnapshot = setTimeout(() => {
    const snapshot = bangunSnapshot();
    if (snapshot) window.api.sinkronKirimSnapshot(snapshot);
  }, 400);
}
function kirimHasilAksiPerangkat(isi, ok, pesan) {
  if (window.api && window.api.sinkronKirimHasilAksi && isi && isi.perangkat) {
    window.api.sinkronKirimHasilAksi({
      deviceId: isi.perangkat.id, ok: !!ok, pesan: String(pesan || '')
    });
  }
}
function tanganiAksiPerangkat(isi) {
  const pesan = isi && isi.pesan;
  if (!pesan || pesan.jenis !== 'aksi') return;
  if (pesan.aksi === 'agent-tambah' || pesan.aksi === 'agent-ubah' || pesan.aksi === 'agent-hapus') {
    tanganiAksiAgentPerangkat(isi, pesan);
  } else if (pesan.aksi === 'kategori-tambah' || pesan.aksi === 'kategori-ubah' ||
      pesan.aksi === 'kategori-hapus') {
    tanganiAksiKategoriPerangkat(isi, pesan);
  } else if (pesan.aksi && pesan.aksi.indexOf('tugas-') === 0) {
    tanganiAksiTugasPerangkat(isi, pesan);
  } else if (pesan.aksi === 'sesi-usulan' || pesan.aksi === 'usulan-putuskan') {
    tanganiAksiSesiPerangkat(isi, pesan);
  } else if (pesan.aksi === 'putuskan') {
    const i = state.projects.findIndex((x) => x.id === Number(pesan.projectId));
    if (i < 0) return;
    state.projects[i] = Proyek.putuskan(
      state.projects[i],
      pesan.keputusan === 'revisi' ? 'revisi' : 'setujui',
      String(pesan.catatan || ''));
    save(); renderHome();
  } else if (pesan.aksi === 'kirim-grup') {
    const g = groupById(Number(pesan.groupId)) || state.groups[0];
    const teks = String(pesan.teks || '').trim();
    const att = Proyek.normalisasiLampiran(pesan.attachment);
    if (!g || (!teks && !att)) return;
    openGroup(g.id);
    kirimGrup(teks, att || null);
  } else if (pesan.aksi === 'pilih-opsi') {
    /* Klik tombol pilihan dari HP (1.0.82) diteruskan ke
     * jalan yang sama dengan klik desktop. */
    const ok = pilihOpsiPesan(
      pesan.konteks === 'pribadi' ? 'pribadi' : 'grup',
      Number(pesan.messageId), Number(pesan.indeks),
      Number(pesan.memberId) || null);
    kirimHasilAksiPerangkat(isi, ok,
      ok ? 'Pilihan terkirim dari HP.' : 'Desktop menolak pilihan. Opsi mungkin sudah dipilih.');
  } else if (pesan.aksi === 'kirim-pribadi') {
    const m = memberById(Number(pesan.memberId));
    const teks = String(pesan.teks || '').trim();
    const att = Proyek.normalisasiLampiran(pesan.attachment);
    if (!m || (!teks && !att)) return;
    kirimPribadi(teks, false, att, m.id);
  }
}


/* Kanban dan sesi dari HP (1.0.66). Desktop yang memutuskan,
 * hasilnya dikirim balik dan snapshot berikutnya mencerminkan
 * papan terbaru. */
function tanganiAksiTugasPerangkat(isi, pesan) {
  const input = {
    judul: pesan.judul,
    memberId: Number(pesan.memberId) || null,
    kolom: pesan.kolom,
    tenggat: pesan.tenggat || '',
    kategoriId: Number(pesan.kategoriId) || null,
    projectId: Number(pesan.projectId) || null,
    kemajuan: Number(pesan.kemajuan) || 0,
    kemajuanTeks: pesan.kemajuanTeks || '',
    hambatan: pesan.hambatan || ''
  };
  if (pesan.aksi === 'tugas-tambah') {
    const cek = Kanban.validasiTugas(input);
    if (!cek.ok) { kirimHasilAksiPerangkat(isi, false, 'Desktop menolak tugas. ' + cek.pesan); return; }
    const tugas = Kanban.normalisasiTugas(
      Object.assign({ id: Kanban.idBerikut(tugasDaftar()) }, input, { sumber: 'hp' }),
      state.members, kategoriDaftar(), state.projects);
    state.tasks.push(tugas);
    save(); renderHome();
    kirimHasilAksiPerangkat(isi, true, 'Tugas ' + tugas.judul + ' ditambah di desktop.');
    if (tugas.memberId && tugas.kolom !== 'selesai') jalankanEksekusiTugas(tugas.id);
    return;
  }
  const i = tugasDaftar().findIndex((x) => x.id === Number(pesan.taskId));
  if (i < 0) {
    kirimHasilAksiPerangkat(isi, false, 'Desktop menolak perubahan tugas. Tugas tidak ditemukan.');
    return;
  }
  if (pesan.aksi === 'tugas-hapus') {
    const nama = state.tasks[i].judul;
    state.tasks = state.tasks.filter((x) => x.id !== state.tasks[i].id);
    save(); renderHome();
    kirimHasilAksiPerangkat(isi, true, 'Tugas ' + nama + ' dihapus di desktop.');
    return;
  }
  if (pesan.aksi === 'tugas-pindah') {
    const hasil = Kanban.pindahKolom(state.tasks[i], pesan.kolom, pesan.hambatan || '');
    if (!hasil.ok) { kirimHasilAksiPerangkat(isi, false, 'Desktop menolak pindah kolom. ' + hasil.pesan); return; }
    state.tasks[i] = hasil.tugas;
    save(); renderHome();
    kirimHasilAksiPerangkat(isi, true,
      'Tugas ' + hasil.tugas.judul + ' pindah ke ' + Kanban.labelKolom(hasil.tugas.kolom) + '.');
    return;
  }
  if (pesan.aksi === 'tugas-putuskan') {
    const keputusanHp = pesan.keputusan === 'revisi' ? 'revisi' : 'setujui';
    state.tasks[i] = Kanban.putuskanTugas(
      state.tasks[i], keputusanHp, String(pesan.catatan || ''));
    save(); renderHome();
    kirimHasilAksiPerangkat(isi, true, 'Keputusan tugas tersimpan di desktop.');
    if (keputusanHp === 'revisi') {
      jalankanEksekusiTugas(state.tasks[i].id, {
        jenis: 'revisi', catatan: String(pesan.catatan || 'Bos minta revisi dari HP.')
      });
    }
    return;
  }
  const cek = Kanban.validasiTugas(input);
  if (!cek.ok) { kirimHasilAksiPerangkat(isi, false, 'Desktop menolak tugas. ' + cek.pesan); return; }
  state.tasks[i] = Kanban.normalisasiTugas(
    Object.assign({}, state.tasks[i], input, { diubahAt: Date.now() }),
    state.members, kategoriDaftar(), state.projects);
  save(); renderHome();
  kirimHasilAksiPerangkat(isi, true, 'Tugas ' + state.tasks[i].judul + ' diperbarui di desktop.');
}
function tanganiAksiSesiPerangkat(isi, pesan) {
  if (pesan.aksi === 'usulan-putuskan') {
    const s = (state.sessions || []).find((x) => x.id === Number(pesan.sessionId));
    if (!s) { kirimHasilAksiPerangkat(isi, false, 'Desktop menolak keputusan sesi. Sesi tidak ditemukan.'); return; }
    putuskanUsulanSesi(s.id, pesan.keputusan === 'tolak' ? 'tolak' : 'setujui');
    kirimHasilAksiPerangkat(isi, true,
      pesan.keputusan === 'tolak' ? 'Usulan sesi ditolak di desktop.' : 'Usulan sesi disetujui di desktop.');
    return;
  }
  const input = {
    judul: pesan.judul,
    tanggal: pesan.tanggal,
    jam: pesan.jam || '',
    memberId: Number(pesan.memberId) || null,
    status: 'terjadwal',
    catatan: pesan.catatan || ''
  };
  const cek = Sesi.validasiSesi(input);
  if (!cek.ok) { kirimHasilAksiPerangkat(isi, false, 'Desktop menolak usulan sesi. ' + cek.pesan); return; }
  state.sessions.push(Sesi.normalisasiSesi(Object.assign(
    { id: Proyek.idBerikut(state.sessions) }, input,
    { persetujuan: 'menunggu', sumber: 'hp', tugasId: Number(pesan.tugasId) || null }),
    state.members));
  save(); renderHome();
  kirimHasilAksiPerangkat(isi, true, 'Usulan sesi masuk daftar menunggu persetujuan di desktop.');
}

/* Tambah, ubah, hapus agent dari HP saat terhubung. Desktop
 * yang memutuskan, hasilnya dikirim balik ke HP dan snapshot
 * berikutnya mencerminkan daftar agent terbaru. Agent baru
 * dari HP lahir sebagai akun Muse lokal untuk Mode Relay.
 * Saat Mode Hub terisi, tambah agent ditolak dengan pesan
 * jelas karena akun hub harus dibuat dari desktop supaya
 * tokennya bisa disalin sekali tampil. */
function tanganiAksiAgentPerangkat(isi, pesan) {
  const masukan = {
    name: pesan.name,
    role: pesan.role,
    avatar: pesan.avatar || null,
    categoryIds: Array.isArray(pesan.categoryIds) ? pesan.categoryIds : [],
    kategoriBaru: Array.isArray(pesan.kategoriBaru) ? pesan.kategoriBaru : []
  };
  if (pesan.aksi === 'agent-tambah') {
    if (hubSiap()) {
      kirimHasilAksiPerangkat(isi, false,
        'Desktop menolak tambah agent dari HP saat Mode Hub terisi. Tambah agent dari desktop supaya token hub bisa disalin.');
      return;
    }
    if (slotKosongBerikutnya(state.members) === null) {
      kirimHasilAksiPerangkat(isi, false, AgentKumpul.pesanPenuh());
      return;
    }
    const hasil = AgentKumpul.tambahAgent(state, masukan, {
      slot: slotKosongBerikutnya(state.members),
      hubSlug: slotSlugNama(String(pesan.name || ''), true)
    });
    if (!hasil.ok) {
      kirimHasilAksiPerangkat(isi, false, 'Desktop menolak tambah agent. ' + hasil.galat);
      return;
    }
    hasil.member.persona = buatPersona(hasil.member.name, hasil.member.role);
    save(); renderSidebar(); renderHome();
    kirimHasilAksiPerangkat(isi, true,
      'Agent ' + hasil.member.name + ' ditambah di desktop. Login akun Muse-nya dilakukan di ruang akun desktop.');
    return;
  }
  const m = memberById(Number(pesan.memberId));
  if (!m) {
    kirimHasilAksiPerangkat(isi, false,
      'Desktop menolak perubahan agent. Agent tidak ditemukan, daftar mungkin sudah berubah di desktop.');
    return;
  }
  if (pesan.aksi === 'agent-ubah') {
    const hasil = AgentKumpul.ubahAgent(state, m.id, masukan);
    if (!hasil.ok) {
      kirimHasilAksiPerangkat(isi, false, 'Desktop menolak ubah agent. ' + hasil.galat);
      return;
    }
    if (!m.personaSent) {
      m.persona = buatPersona(m.name, m.role);
    }
    save(); renderSidebar(); renderHome();
    if (currentView === 'grup' && currentGroupId != null) openGroup(currentGroupId);
    kirimHasilAksiPerangkat(isi, true, 'Agent ' + m.name + ' diperbarui di desktop.');
    return;
  }
  const nama = m.name;
  const hasil = hapusAgentDesktop(m);
  if (!hasil.ok) {
    kirimHasilAksiPerangkat(isi, false, 'Desktop menolak hapus agent. ' + hasil.galat);
    return;
  }
  kirimHasilAksiPerangkat(isi, true, 'Agent ' + nama + ' dihapus di desktop.');
}
function tanganiAksiKategoriPerangkat(isi, pesan) {
  let hasil;
  if (pesan.aksi === 'kategori-tambah') {
    hasil = AgentKumpul.tambahKategori(state, pesan.name);
  } else if (pesan.aksi === 'kategori-ubah') {
    hasil = AgentKumpul.ubahKategori(state, Number(pesan.categoryId), pesan.name);
  } else {
    const kategori = AgentKumpul.kategoriById(state, Number(pesan.categoryId));
    hasil = AgentKumpul.hapusKategori(state, Number(pesan.categoryId));
    if (hasil.ok && filterKategoriId === Number(pesan.categoryId)) filterKategoriId = null;
    if (hasil.ok && kategori) hasil.kategori = kategori;
  }
  if (!hasil.ok) {
    kirimHasilAksiPerangkat(isi, false, 'Desktop menolak perubahan kategori. ' + hasil.galat);
    return;
  }
  save(); renderFilterKategori(); renderSidebar(); renderHome();
  if (currentView === 'grup' && currentGroupId != null) {
    segarkanAnggotaGrupTampil(groupById(currentGroupId));
  }
  const nama = hasil.kategori ? hasil.kategori.name : 'Kategori';
  kirimHasilAksiPerangkat(isi, true,
    pesan.aksi === 'kategori-hapus'
      ? 'Kategori ' + nama + ' dihapus di desktop. Agentnya tetap ada.'
      : 'Kategori ' + nama + ' tersimpan di desktop.');
}
let sinkronQrTimer = null;
function tampilStatusSinkron(st) {
  if (!st) return;
  const status = $('#sinkron-status');
  if (st.galat) {
    status.textContent = st.galat;
  } else if (st.kodeAktif) {
    const sisa = Math.max(0, Math.round((st.kedaluwarsa - Date.now()) / 1000));
    status.textContent = 'Kode pairing aktif di ' + st.url + ', berlaku ' +
      Math.floor(sisa / 60) + ' menit ' + (sisa % 60) + ' detik lagi. Kode hanya bisa dipakai sekali.';
  } else {
    status.textContent = 'Server sinkron jalan di ' + st.url + '. Tekan Tampilkan QR pairing saat HP siap memindai.';
    $('#sinkron-qr-wrap').classList.add('hidden');
  }
  $('#btn-sinkron-batal').classList.toggle('hidden', !st.kodeAktif);
  const daftar = $('#sinkron-perangkat-list');
  daftar.innerHTML = (st.perangkat || []).length ? st.perangkat.map((p) =>
    '<div class="sinkron-perangkat">' +
    '<span class="sinkron-titik' + (p.terhubung ? ' terhubung' : '') + '"></span>' +
    '<span><span class="sinkron-perangkat-nama">' + esc(p.nama) + '</span><br>' +
    '<span class="sinkron-perangkat-sub">' + (p.terhubung
      ? 'Terhubung sekarang' + (p.jalur === 'relay' ? ' lewat relay online' : ' lewat jaringan lokal') :
      'Terakhir terhubung ' + fmtTanggal(p.terakhirAt)) + '</span></span>' +
    '<button class="btn ghost small" data-sinkron-cabut="' + esc(p.id) + '">Cabut</button></div>'
  ).join('') : '<p class="empty-note">Belum ada HP terpasang.</p>';
  daftar.querySelectorAll('[data-sinkron-cabut]').forEach((el) => {
    el.addEventListener('click', async () => {
      tampilStatusSinkron(await window.api.sinkronCabut(el.dataset.sinkronCabut));
    });
  });
}
async function segarkanSinkron() {
  try { tampilStatusSinkron(await window.api.sinkronStatus()); }
  catch (err) { /* status belum terbaca */ }
}
function renderSinkron() {
  segarkanSinkron();
  if (sinkronQrTimer) clearInterval(sinkronQrTimer);
  sinkronQrTimer = setInterval(() => {
    if (currentView === 'pengaturan') segarkanSinkron();
  }, 2000);
}
function ikatSinkron() {
  $('#btn-sinkron-qr').addEventListener('click', async () => {
    const st = await window.api.sinkronBuatQr();
    $('#sinkron-qr').innerHTML = st.svg || '';
    $('#sinkron-qr-keterangan').textContent =
      'Pindai kode ini dari aplikasi KumpulMuse di HP. Kode berlaku 5 menit dan hanya bisa dipakai sekali.';
    $('#sinkron-qr-wrap').classList.remove('hidden');
    tampilStatusSinkron(st);
  });
  $('#btn-sinkron-batal').addEventListener('click', async () => {
    $('#sinkron-qr-wrap').classList.add('hidden');
    tampilStatusSinkron(await window.api.sinkronBatalQr());
  });
  if (window.api.onSinkronAksi) window.api.onSinkronAksi(tanganiAksiPerangkat);
  if (window.api.onSinkronPerangkat) {
    window.api.onSinkronPerangkat(() => {
      segarkanSinkron(); jadwalKirimSnapshot();
      monitorPerangkat.at = 0; renderMonitor();
    });
  }
}

/* ================= Pengaturan dan pembaruan (1.0.38) ================= */
let updateVersiBaru = '';
function renderDriveStatus(st) {
  const el = $('#drive-status');
  if (!el || !st) return;
  el.textContent = st.tertaut
    ? 'Akun Google tertaut' + (st.akun && st.akun.email ? ': ' + st.akun.email : '') +
      '. Video tersimpan di folder KumpulMuse Google Drive.'
    : st.kredensialAda
      ? 'Kredensial tersimpan' + (st.terenkripsi ? ' terenkripsi' : '') + '. Tekan Tautkan akun Google, lalu login di browser sistem.'
      : 'Belum tertaut. Isi client ID dan client secret, simpan, lalu tautkan akun Google.';
  $('#btn-drive-putuskan').classList.toggle('hidden', !st.tertaut);
  $('#btn-drive-tautkan').classList.toggle('hidden', !!st.tertaut);
}
function renderRelayStatus(st) {
  const el = $('#relay-online-status');
  if (!el || !st) return;
  el.textContent = st.terhubung
    ? 'Terhubung ke relay ' + st.alamat + '. HP bisa sinkron dari jaringan mana pun.'
    : st.aktif
      ? (st.pesan || 'Menghubungi relay ' + st.alamat + '.')
      : st.alamat
        ? 'Relay terputus. Alamat tersimpan: ' + st.alamat + '.'
        : 'Relay belum diatur. Sinkron lokal satu jaringan tetap jalan.';
  const kolom = $('#relay-alamat');
  if (kolom && st.alamat && document.activeElement !== kolom) kolom.value = st.alamat;
  $('#btn-relay-putuskan').classList.toggle('hidden', !st.aktif);
  $('#btn-relay-hubungkan').textContent = st.aktif ? 'Hubungkan ulang relay' : 'Hubungkan relay';
}
function ikatRelay() {
  $('#btn-relay-hubungkan').addEventListener('click', async () => {
    const alamat = $('#relay-alamat').value.trim();
    if (!alamat) { $('#relay-online-status').textContent = 'Isi alamat relay dulu, contoh wss://relay.contoh.com/relay.'; return; }
    try { renderRelayStatus(await window.api.relayHubungkan(alamat)); }
    catch (err) { $('#relay-online-status').textContent = Gateway.pesanGalatBersih(err); }
  });
  $('#btn-relay-putuskan').addEventListener('click', async () => {
    try { renderRelayStatus(await window.api.relayPutuskan()); }
    catch (err) { $('#relay-online-status').textContent = Gateway.pesanGalatBersih(err); }
  });
  if (window.api.onRelayStatus) window.api.onRelayStatus(renderRelayStatus);
}
async function renderPengaturan() {
  temaTerapkan();
  const saklarPanel = document.getElementById('saklar-panel-akun');
  if (saklarPanel) saklarPanel.checked = panelAkunSelalu();
  const aturan = aturanGrupSetting();
  const aturEl = (id, nilai) => {
    const el = document.getElementById(id);
    if (el) el.value = nilai;
  };
  aturEl('aturan-tanpa-mention', aturan.tanpaMention);
  aturEl('aturan-diskusi', aturan.diskusi);
  aturEl('aturan-konteks', aturan.konteks);
  const peranEl = document.getElementById('aturan-peran-ketat');
  if (peranEl) peranEl.checked = aturan.peranKetat;
  const folderKerjaEl = document.getElementById('folder-kerja-tim');
  if (folderKerjaEl) folderKerjaEl.value = (state.settings && state.settings.folderKerjaTim) || '';
  const folderStatus = document.getElementById('folder-kerja-status');
  if (folderStatus) {
    folderStatus.textContent = state.settings && state.settings.folderKerjaTim
      ? 'Folder kerja tim memakai jalur yang kamu isi.'
      : 'Folder kerja tim memakai folder data KumpulMuse bagian tugas.';
  }
  renderSinkron();
  if (window.api && window.api.relayStatus) {
    try { renderRelayStatus(await window.api.relayStatus()); } catch (err) { /* status relay pelengkap */ }
  }
  if (window.api && window.api.driveStatus) {
    try { renderDriveStatus(await window.api.driveStatus()); } catch (err) { /* status Drive pelengkap */ }
  }
  try {
    const st = await window.api.updateStatus();
    $('#pengaturan-versi').textContent = 'KumpulMuse v' + st.versi +
      (st.dukungOtomatis ? '. Paket ini bisa memasang pembaruan sendiri.' : '. Paket ini memasang pembaruan secara manual dari halaman rilis.');
    $('#update-token-status').textContent = st.tokenAda
      ? 'Token tersimpan' + (st.tokenTerenkripsi ? ' terenkripsi' : ', enkripsi sistem tidak tersedia di perangkat ini') + '. Token tidak ditampilkan lagi.'
      : 'Belum ada token tersimpan.';
    $('#btn-update-token-hapus').classList.toggle('hidden', !st.tokenAda);
    if (st.siapPasang) {
      $('#btn-update-pasang').classList.remove('hidden');
      $('#update-status').textContent = 'Pembaruan sudah terunduh. Pasang sekarang untuk mulai ulang dengan versi baru.';
    }
  } catch (err) {
    $('#pengaturan-versi').textContent = 'Versi tidak terbaca.';
  }
}
function tampilHasilCek(hasil) {
  $('#update-status').textContent = hasil.pesan || 'Hasil cek tidak terbaca.';
  const catatan = $('#update-catatan');
  if (hasil.catatan) {
    catatan.textContent = hasil.catatan;
    catatan.classList.remove('hidden');
  } else {
    catatan.classList.add('hidden');
  }
  updateVersiBaru = hasil.versiBaru || '';
  const tersedia = hasil.keadaan === 'tersedia';
  $('#btn-update-unduh').classList.toggle('hidden', !(tersedia && hasil.dukungOtomatis));
  $('#btn-update-tautan').classList.toggle('hidden', !(tersedia && !hasil.dukungOtomatis));
  renderPengaturanTokenSaja(hasil);
}
function renderPengaturanTokenSaja(st) {
  if (!st || typeof st.tokenAda !== 'boolean') return;
  $('#update-token-status').textContent = st.tokenAda
    ? 'Token tersimpan' + (st.tokenTerenkripsi ? ' terenkripsi' : ', enkripsi sistem tidak tersedia di perangkat ini') + '. Token tidak ditampilkan lagi.'
    : 'Belum ada token tersimpan.';
  $('#btn-update-token-hapus').classList.toggle('hidden', !st.tokenAda);
}
function ikatPembaruan() {
  $('#btn-update-cek').addEventListener('click', async () => {
    $('#update-status').textContent = 'Mengecek pembaruan.';
    $('#btn-update-unduh').classList.add('hidden');
    $('#btn-update-tautan').classList.add('hidden');
    try {
      tampilHasilCek(await window.api.updateCheck());
    } catch (err) {
      $('#update-status').textContent = 'Cek pembaruan gagal. Periksa koneksi internet, lalu coba lagi.';
    }
  });
  $('#btn-update-unduh').addEventListener('click', async () => {
    $('#update-progres').classList.remove('hidden');
    $('#update-status').textContent = 'Mengunduh pembaruan.';
    try {
      const hasil = await window.api.updateDownload();
      if (hasil.keadaan === 'galat' || hasil.keadaan === 'manual') tampilHasilCek(hasil);
    } catch (err) {
      $('#update-status').textContent = 'Unduhan pembaruan gagal. Periksa koneksi internet, lalu coba lagi.';
    }
  });
  $('#btn-update-pasang').addEventListener('click', () => { window.api.updateInstall(); });
  $('#btn-update-tautan').addEventListener('click', () => { window.api.updateOpenRelease(updateVersiBaru); });
  $('#btn-update-token-simpan').addEventListener('click', async () => {
    const token = $('#update-token').value.trim();
    if (!token) {
      $('#update-token-status').textContent = 'Kolom token masih kosong.';
      return;
    }
    const st = await window.api.updateSetToken(token);
    $('#update-token').value = '';
    renderPengaturanTokenSaja(st);
    $('#update-status').textContent = 'Token tersimpan. Klik Cek pembaruan untuk memeriksa versi baru.';
  });
  $('#btn-update-token-hapus').addEventListener('click', async () => {
    renderPengaturanTokenSaja(await window.api.updateDeleteToken());
    $('#update-status').textContent = 'Token dihapus dari perangkat ini.';
  });
  if (window.api.onUpdateProgress) {
    window.api.onUpdateProgress((progres) => {
      $('#update-progres').classList.remove('hidden');
      $('#update-progres-isi').style.width = progres.persen + '%';
      $('#update-progres-teks').textContent = progres.teks;
    });
    window.api.onUpdateDownloaded((isi) => {
      $('#update-progres-isi').style.width = '100%';
      $('#update-status').textContent = 'Versi ' + isi.versiBaru + ' sudah terunduh. Pasang sekarang untuk mulai ulang dengan versi baru.';
      $('#btn-update-unduh').classList.add('hidden');
      $('#btn-update-pasang').classList.remove('hidden');
    });
    window.api.onUpdateError((isi) => {
      $('#update-status').textContent = isi.pesan;
    });
  }
}

function ikatDrive() {
  if (!window.api || !window.api.driveStatus) return;
  $('#btn-drive-simpan-kredensial').addEventListener('click', async () => {
    try {
      const st = await window.api.driveSimpanKredensial({
        clientId: $('#drive-client-id').value,
        clientSecret: $('#drive-client-secret').value
      });
      $('#drive-client-secret').value = '';
      renderDriveStatus(st);
    } catch (err) {
      $('#drive-status').textContent = err.message;
    }
  });
  $('#btn-drive-tautkan').addEventListener('click', async () => {
    $('#drive-status').textContent = 'Browser sistem terbuka untuk login Google. Selesaikan login di sana, lalu kembali ke sini.';
    try {
      renderDriveStatus(await window.api.driveTautkan());
    } catch (err) {
      $('#drive-status').textContent = err.message;
    }
  });
  $('#btn-drive-putuskan').addEventListener('click', async () => {
    renderDriveStatus(await window.api.drivePutuskan());
  });
}


/* ================= Tampilan Discord (1.0.69) =================
 * Rel ikon berlencana, kolom kedua terkelompok belum dibaca,
 * pin, kategori, mention, draf, tersimpan, panel anggota
 * berkuota, tab Chat Kanban Berkas Laporan, pencarian global
 * Ctrl K. Logika murni di discord.js, keadaan di
 * state.discord. */
function dState() { return DiscordKumpul.pastikan(state); }
function lencanaEl(id, jumlah) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = jumlah > 99 ? '99+' : String(jumlah);
  el.classList.toggle('hidden', !jumlah);
}
function renderLencanaRail() {
  if (!state) return;
  const d = dState();
  const tugasAktif = (state.tasks || []).filter((t) => t.kolom !== 'selesai').length;
  const menunggu = (state.tasks || []).filter((t) => t.kolom === 'menunggu').length +
    (state.pluginApprovals || []).filter((x) => x.status === 'menunggu').length;
  const sesiMenunggu = (state.sessions || []).filter((s) => s.persetujuan === 'menunggu').length;
  lencanaEl('lencana-kanban', tugasAktif);
  lencanaEl('lencana-sesi', sesiMenunggu);
  lencanaEl('lencana-plugin', menunggu);
  lencanaEl('lencana-belum-dibaca', DiscordKumpul.totalBelumDibaca(d));
  const nama = document.getElementById('profil-bos-nama');
  if (nama) nama.textContent = state.owner.name || 'Bos';
  const av = document.getElementById('profil-bos-avatar');
  if (av) setAvatarEl(av, state.owner);
}
function namaDariKunci(kunci) {
  const [jenis, id] = String(kunci).split(':');
  if (jenis === 'grup') {
    const g = groupById(Number(id));
    return g ? { judul: g.name, sub: g.memberIds.length + ' anggota', jenis, id: Number(id) } : null;
  }
  const m = memberById(Number(id));
  return m ? { judul: m.name, sub: m.role || 'Agent', jenis, id: Number(id), member: m } : null;
}
function bukaKunciChat(kunci) {
  const info = namaDariKunci(kunci);
  if (!info) return;
  if (info.jenis === 'grup') openGroup(info.id); else openPribadi(info.id);
}
function discordItemHtml(kunci, subTambahan) {
  const info = namaDariKunci(kunci);
  if (!info) return '';
  const d = dState();
  const belum = d.unread[kunci] || 0;
  const terpin = d.pins.includes(kunci);
  const ikon = info.member
    ? '<span class="avatar" style="' + avatarStyle(info.member) + '">' + avatarInner(info.member) + '</span>'
    : '<span class="discord-ikon">' + esc(initials(info.judul)) + '</span>';
  return '<div class="discord-item" data-discord-kunci="' + esc(kunci) + '" role="button" tabindex="0">' + ikon +
    '<span class="grow">' + esc(info.judul) +
    '<span class="sub">' + esc(subTambahan || info.sub) + '</span></span>' +
    (belum ? '<span class="discord-badge">' + belum + '</span>' : '') +
    '<button type="button" class="discord-pin-btn' + (terpin ? ' aktif' : '') +
    '" data-discord-pin="' + esc(kunci) + '" title="' + (terpin ? 'Lepas pin' : 'Pin chat ini') + '">📌</button></div>';
}
function renderDiscordDaftar() {
  const wadah = document.getElementById('discord-daftar');
  if (!wadah || !state) return;
  const d = dState();
  const belumKunci = Object.keys(d.unread).filter((k) => d.unread[k] > 0);
  let html = '';
  if (belumKunci.length) {
    html += '<div class="discord-seksi"><span>Belum dibaca</span><span>' +
      DiscordKumpul.totalBelumDibaca(d) + '</span></div>' +
      belumKunci.map((k) => discordItemHtml(k)).join('');
  }
  if (d.pins.length) {
    html += '<div class="discord-seksi"><span>Pin</span></div>' +
      d.pins.map((k) => discordItemHtml(k)).join('');
  }
  const kategori = kategoriDaftar();
  if (kategori.length) {
    html += '<div class="discord-seksi"><span>Kategori</span></div>' + kategori.map((k) => {
      const jumlah = state.members.filter((m) => AgentKumpul.agentDalamKategori(m, k.id)).length;
      return '<button type="button" class="discord-item" data-discord-kategori="' + k.id + '">' +
        '<span class="discord-ikon">#</span><span class="grow">' + esc(k.name) +
        '<span class="sub">' + jumlah + ' agent</span></span></button>';
    }).join('');
  }
  const mentionBaru = DiscordKumpul.mentionBelumDibaca(d);
  const jumlahDraf = Object.keys(d.drafts).length;
  html += '<div class="discord-seksi"><span>Lainnya</span></div>' +
    '<button type="button" class="discord-item" data-discord-lain="mention">' +
    '<span class="discord-ikon">@</span><span class="grow">Mention</span>' +
    (mentionBaru ? '<span class="discord-badge">' + mentionBaru + '</span>' : '') + '</button>' +
    '<button type="button" class="discord-item" data-discord-lain="draf">' +
    '<span class="discord-ikon">✎</span><span class="grow">Draf</span>' +
    (jumlahDraf ? '<span class="discord-badge">' + jumlahDraf + '</span>' : '') + '</button>' +
    '<button type="button" class="discord-item" data-discord-lain="tersimpan">' +
    '<span class="discord-ikon">⚑</span><span class="grow">Tersimpan</span>' +
    (d.saved.length ? '<span class="discord-badge">' + d.saved.length + '</span>' : '') + '</button>';
  wadah.innerHTML = html;
  wadah.querySelectorAll('[data-discord-kunci]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-discord-pin]')) return;
      bukaKunciChat(el.dataset.discordKunci);
    });
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      DiscordKumpul.tandaiBelumDibaca(dState(), el.dataset.discordKunci, 1);
      save(); renderDiscordDaftar(); renderLencanaRail();
    });
  });
  wadah.querySelectorAll('[data-discord-pin]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      DiscordKumpul.togglePin(dState(), el.dataset.discordPin);
      save(); renderDiscordDaftar();
    });
  });
  wadah.querySelectorAll('[data-discord-kategori]').forEach((el) => {
    el.addEventListener('click', () => terapkanFilterKategori(Number(el.dataset.discordKategori)));
  });
  wadah.querySelectorAll('[data-discord-lain]').forEach((el) => {
    el.addEventListener('click', () => bukaDaftarDiscord(el.dataset.discordLain));
  });
  renderLencanaRail();
}
function bukaDaftarDiscord(jenis) {
  const d = dState();
  let judul = 'Mention';
  let baris = [];
  if (jenis === 'mention') {
    baris = d.mentions.map((m) => ({ kunci: m.kunci, judul: m.dari, isi: m.isi, ts: m.ts }));
  } else if (jenis === 'draf') {
    judul = 'Draf';
    baris = Object.entries(d.drafts).map(([kunci, isi]) => {
      const info = namaDariKunci(kunci);
      return { kunci, judul: info ? info.judul : kunci, isi, ts: 0 };
    });
  } else {
    judul = 'Pesan tersimpan';
    baris = d.saved.map((s) => ({ kunci: s.kunci, judul: s.dari, isi: s.isi, ts: s.ts }));
  }
  const isiHtml = baris.length
    ? baris.map((b, i) => '<button type="button" class="discord-item" data-discord-buka="' + i + '">' +
      '<span class="discord-ikon">' + (jenis === 'mention' ? '@' : jenis === 'draf' ? '✎' : '⚑') + '</span>' +
      '<span class="grow">' + esc(b.judul) + '<span class="sub">' + esc(String(b.isi).slice(0, 140)) + '</span></span></button>').join('')
    : '<p class="side-desc">Belum ada isinya. ' +
      (jenis === 'mention' ? 'Mention ke Bos dari agent masuk ke sini.'
        : jenis === 'draf' ? 'Draf composer tersimpan sendiri per chat.'
        : 'Klik kanan pesan lalu pilih Simpan pesan.') + '</p>';
  openModal(judul, '<div>' + isiHtml + '</div>', 'Tutup', () => {});
  document.querySelectorAll('[data-discord-buka]').forEach((el) => {
    el.addEventListener('click', () => {
      closeModal();
      bukaKunciChat(baris[Number(el.dataset.discordBuka)].kunci);
    });
  });
}
function renderPanelAnggota() {
  const panel = document.getElementById('panel-anggota');
  if (!panel || !state) return;
  const d = dState();
  panel.classList.toggle('tutup', !d.panelAnggota);
  const g = currentGroupId != null ? groupById(currentGroupId) : null;
  const anggota = g ? g.memberIds.map(memberById).filter(Boolean) : state.members;
  const menunggu = (state.pluginApprovals || []).filter((x) => x.status === 'menunggu');
  panel.innerHTML = '<div class="discord-seksi"><span>Anggota · ' + (anggota.length + 1) + '</span></div>' +
    '<div class="panel-anggota-baris"><span class="avatar" style="' + avatarStyle(state.owner) + '">' +
    avatarInner(state.owner) + '</span><span class="grow"><span class="panel-anggota-nama">' +
    esc(state.owner.name) + '</span><span class="panel-anggota-sub">Pemilik · online</span></span></div>' +
    anggota.map((m) => {
      const k = kuotaAgent(m);
      const persen = k && k.weekly ? Math.max(0, Math.min(100, Number(k.weekly.persen) || 0)) : null;
      const kelas = persen == null ? '' : persen >= 90 ? 'panas' : persen >= 60 ? 'hangat' : '';
      return '<button type="button" class="panel-anggota-baris" data-panel-agent="' + m.id + '">' +
        '<span class="avatar" style="' + avatarStyle(m) + '">' + avatarInner(m) + '</span>' +
        '<span class="grow"><span class="panel-anggota-atas"><span class="panel-anggota-nama" style="color:' + warnaAgent(m) + '">' +
        esc(m.name) + '</span>' +
        (persen != null ? '<span class="panel-kuota-teks">Weekly ' + esc(KuotaToken.formatPersenKuota(persen)) + '</span>' : '') +
        '</span><span class="panel-anggota-sub">' + esc(m.role || '') + '</span>' +
        (persen != null
          ? '<span class="panel-kuota-rel"><span class="panel-kuota-isi ' + kelas + '" style="width:' +
            Math.max(persen, 3) + '%"></span></span>'
          : '') +
        '</span>' + akunDotHtml(m) + '</button>';
    }).join('') +
    (menunggu.length
      ? '<div class="discord-seksi"><span>Persetujuan</span><span>' + menunggu.length + '</span></div>' +
        menunggu.map((x) => '<div class="panel-anggota-baris"><span class="discord-ikon">!</span>' +
          '<span class="grow"><span class="panel-anggota-nama">Tool plugin ' + esc(x.pluginNama || '') +
          '</span><span class="panel-anggota-sub">Menunggu keputusan Bos</span></span></div>').join('')
      : '');
  panel.querySelectorAll('[data-panel-agent]').forEach((el) => {
    el.addEventListener('click', () => openPribadi(Number(el.dataset.panelAgent)));
  });
}
function bukaTabChat(tab) {
  if (tab === 'kanban') { openKanbanPage(); return; }
  if (tab === 'laporan') { openBeranda(); return; }
  if (tab === 'berkas') { bukaTabBerkasTugas(); return; }
}
let cariTerpilih = 0;
let cariAksiDaftar = [];
function bukaPencarianGlobal(awal) {
  const overlay = document.getElementById('cari-overlay');
  const input = document.getElementById('cari-input');
  if (!overlay || !input) return;
  overlay.classList.remove('hidden');
  input.value = awal || '';
  renderHasilCari();
  setTimeout(() => input.focus(), 0);
}
function tutupPencarianGlobal() {
  const overlay = document.getElementById('cari-overlay');
  if (overlay) overlay.classList.add('hidden');
}
function renderHasilCari() {
  const input = document.getElementById('cari-input');
  const wadah = document.getElementById('cari-hasil');
  if (!input || !wadah) return;
  const kata = input.value.trim();
  if (!kata) {
    cariAksiDaftar = [];
    wadah.innerHTML = '<div class="cari-kosong">Ketik nama agent, grup, isi pesan, judul tugas, atau nama berkas. Hasil terkelompok agent, grup, pesan, tugas kanban, dan berkas.</div>';
    return;
  }
  const hasil = DiscordKumpul.cari(state, kata, 6);
  cariAksiDaftar = [];
  if (!hasil.length) {
    wadah.innerHTML = '<div class="cari-kosong">Tidak ada hasil untuk "' + esc(kata) + '".</div>';
    return;
  }
  wadah.innerHTML = hasil.map((grup) =>
    '<div class="cari-grup-label">' + esc(grup.label) + '</div>' +
    grup.items.map((item) => {
      const idx = cariAksiDaftar.length;
      cariAksiDaftar.push(item.aksi);
      return '<button type="button" class="cari-item' + (idx === cariTerpilih ? ' terpilih' : '') +
        '" data-cari-idx="' + idx + '">' + esc(item.judul) +
        '<span class="sub">' + esc(item.sub) + '</span></button>';
    }).join('')
  ).join('');
  wadah.querySelectorAll('[data-cari-idx]').forEach((el) => {
    el.addEventListener('click', () => jalankanAksiCari(Number(el.dataset.cariIdx)));
  });
}
function jalankanAksiCari(idx) {
  const aksi = cariAksiDaftar[idx];
  if (!aksi) return;
  tutupPencarianGlobal();
  if (aksi.jenis === 'agent') openPribadi(aksi.id);
  else if (aksi.jenis === 'grup') openGroup(aksi.id);
  else if (aksi.jenis === 'kanban') openKanbanPage();
}
function catatPesanMasukDiscord(kunci, dari, isi, pesanId, sedangDibuka) {
  const d = dState();
  if (!sedangDibuka) DiscordKumpul.tandaiBelumDibaca(d, kunci, 1);
  if (/@bos\b/i.test(String(isi || '')) ||
      (state.owner && String(isi || '').toLowerCase().includes('@' + state.owner.name.toLowerCase()))) {
    DiscordKumpul.catatMention(d, { kunci, dari, isi, pesanId, ts: Date.now() });
    if (sedangDibuka) DiscordKumpul.tandaiDibaca(d, kunci);
  }
  renderDiscordDaftar();
}
function ikatDiscord() {
  const railPengaturan = document.getElementById('rail-pengaturan');
  if (railPengaturan) railPengaturan.addEventListener('click', () => {
    renderPengaturan(); showView('pengaturan');
  });
  const overlay = document.getElementById('cari-overlay');
  const input = document.getElementById('cari-input');
  if (overlay) overlay.addEventListener('click', (e) => {
    if (e.target === overlay) tutupPencarianGlobal();
  });
  if (input) {
    input.addEventListener('input', () => { cariTerpilih = 0; renderHasilCari(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        cariTerpilih = Math.max(0, Math.min(cariAksiDaftar.length - 1,
          cariTerpilih + (e.key === 'ArrowDown' ? 1 : -1)));
        renderHasilCari();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        jalankanAksiCari(cariTerpilih);
      } else if (e.key === 'Escape') {
        tutupPencarianGlobal();
      }
    });
  }
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k') {
      e.preventDefault();
      bukaPencarianGlobal('');
    }
  });
  document.querySelectorAll('[data-tab-grup], [data-tab-pribadi]').forEach((el) => {
    el.addEventListener('click', () => bukaTabChat(el.dataset.tabGrup || el.dataset.tabPribadi));
  });
  /* Menu kepala grup dan chat pribadi (1.0.71): tombol
   * sekunder masuk menu titik tiga supaya kepala satu baris. */
  [['btn-menu-grup', 'menu-grup'], ['btn-menu-pribadi', 'menu-pribadi']].forEach(([idTombol, idMenu]) => {
    const tombol = document.getElementById(idTombol);
    const menu = document.getElementById(idMenu);
    if (!tombol || !menu) return;
    const tutup = () => { menu.classList.add('hidden'); tombol.setAttribute('aria-expanded', 'false'); };
    tombol.addEventListener('click', (e) => {
      e.stopPropagation();
      const buka = menu.classList.contains('hidden');
      document.querySelectorAll('.kepala-menu').forEach((m) => m.classList.add('hidden'));
      document.querySelectorAll('.kepala-menu-tombol').forEach((t) => t.setAttribute('aria-expanded', 'false'));
      if (buka) { menu.classList.remove('hidden'); tombol.setAttribute('aria-expanded', 'true'); }
    });
    menu.addEventListener('click', (e) => {
      if (e.target.closest('button')) tutup();
    });
    document.addEventListener('click', (e) => {
      if (!menu.classList.contains('hidden') && !menu.contains(e.target)) tutup();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') tutup();
    });
  });
  const btnPanel = document.getElementById('btn-panel-anggota');
  if (btnPanel) btnPanel.addEventListener('click', () => {
    const d = dState();
    d.panelAnggota = !d.panelAnggota;
    save(); renderPanelAnggota();
    if (currentGroupId != null) segarkanAnggotaGrupTampil(groupById(currentGroupId));
    const panel = document.getElementById('panel-anggota');
    if (panel && window.innerWidth <= 1100) panel.classList.toggle('buka-sempit', d.panelAnggota);
  });
  const composerGrup = document.getElementById('composer-input');
  if (composerGrup) composerGrup.addEventListener('input', () => {
    if (currentGroupId != null) {
      DiscordKumpul.simpanDraf(dState(), DiscordKumpul.kunciChat('grup', currentGroupId), composerGrup.value);
      save(); renderDiscordDaftar();
    }
  });
  ikatFokusAreaPesan('grup-feed', 'composer-input');
  ikatFokusAreaPesan('pribadi-feed', 'pribadi-input');
  const composerPribadi = document.getElementById('pribadi-input');
  if (composerPribadi) composerPribadi.addEventListener('input', () => {
    if (currentPrivateId != null) {
      DiscordKumpul.simpanDraf(dState(), DiscordKumpul.kunciChat('agent', currentPrivateId), composerPribadi.value);
      save(); renderDiscordDaftar();
    }
  });
}

/* ================= Ikat tombol & mulai ================= */
function bind() {
  if (typeof ikatDiscord === 'function') ikatDiscord();
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', () => {
      const tujuan = el.dataset.nav;
      if (tujuan === 'beranda') openBeranda();
      else if (tujuan === 'monitor') openMonitor();
      else if (tujuan === 'kanban') openKanbanPage();
      else if (tujuan === 'sesi') openSesiPage();
      else if (tujuan === 'analitik') openAnalitikPage();
      else if (tujuan === 'skill') openSkillPage();
      else if (tujuan === 'plugin') openPluginPage();
      else if (tujuan === 'provider') openProviderPage();
      else if (tujuan === 'pengaturan') { renderPengaturan(); showView('pengaturan'); }
    });
  });
  $('#btn-monitor-ke-sesi').addEventListener('click', openSesiPage);
  $('#btn-monitor-ke-beranda').addEventListener('click', openBeranda);
  const btnMonitorKanban = document.getElementById('btn-monitor-ke-kanban');
  if (btnMonitorKanban) btnMonitorKanban.addEventListener('click', openKanbanPage);
  const btnMonitorBeranda2 = document.getElementById('btn-monitor-ke-beranda2');
  if (btnMonitorBeranda2) btnMonitorBeranda2.addEventListener('click', openBeranda);
  $('#btn-sesi-tambah').addEventListener('click', () => promptSesi(null));
  document.querySelectorAll('[data-sesi-tab]').forEach((el) =>
    el.addEventListener('click', () => { sesiTabAktif = el.dataset.sesiTab; renderSesi(); }));
  ikatBilahAtas();
  const tombolUsulkanSesi = document.getElementById('btn-sesi-usulkan');
  if (tombolUsulkanSesi) tombolUsulkanSesi.addEventListener('click', () => promptUsulkanSesi(null));
  const tombolTugasTambah = document.getElementById('btn-tugas-tambah');
  if (tombolTugasTambah) tombolTugasTambah.addEventListener('click', () => promptTugas(null));
  const tombolBersihkanKanban = document.getElementById('btn-kanban-bersihkan');
  if (tombolBersihkanKanban) {
    tombolBersihkanKanban.addEventListener('click', promptBersihkanKanban);
  }
  $('#btn-add-member').addEventListener('click', promptAddMember);
  $('#btn-home-add-member').addEventListener('click', promptAddMember);
  const tombolKelolaKategori = document.getElementById('btn-kelola-kategori');
  if (tombolKelolaKategori) {
    tombolKelolaKategori.addEventListener('click', () => promptKelolaKategori());
  }
  ['sidebar-filter-kategori', 'filter-grup-kategori'].forEach((id) => {
    const select = document.getElementById(id);
    if (select) {
      select.addEventListener('change', () => {
        terapkanFilterKategori(select.value ? Number(select.value) : null);
      });
    }
  });
  $('#btn-add-group').addEventListener('click', promptAddGroup);
  $('#btn-home-add-group').addEventListener('click', promptAddGroup);
  $('#btn-proyek-tambah').addEventListener('click', () => promptProyek(null));
  $('#btn-laporan-tambah').addEventListener('click', promptLaporan);
  $('#btn-pribadi-kirim').addEventListener('click', () => kirimPribadi());
  $('#pribadi-input').addEventListener('input', segarkanTombolKirim);
  $('#composer-input').addEventListener('input', segarkanTombolKirim);
  $('#btn-pribadi-lampirkan').addEventListener('click', () => $('#f-pribadi-lampiran').click());
  $('#f-pribadi-lampiran').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    prosesLampiran(file, (att) => {
      stagedPribadiAttachment = att;
      renderLampiranPribadiChip();
      $('#pribadi-status').textContent = 'Lampiran siap: ' + att.name + '. Tekan Kirim untuk mengirimnya.';
    }, (teks) => { $('#pribadi-status').textContent = teks; });
  });
  $('#btn-pribadi-lampiran-lepas').addEventListener('click', () => {
    stagedPribadiAttachment = null;
    renderLampiranPribadiChip();
  });
  $('#pribadi-input').addEventListener('keydown', (e) => {
    if (!(e.key === 'Enter' && !e.shiftKey && !e.isComposing)) return;
    e.preventDefault(); kirimPribadi();
  });
  $('#btn-pribadi-ruang').addEventListener('click', () => bukaPanelAkun(currentPrivateId));
  $('#btn-pribadi-muat-ulang').addEventListener('click', () => {
    const m = memberById(currentPrivateId);
    if (m) muatUlangAkunManual(m);
  });
  $('#btn-pribadi-simpan-laporan').addEventListener('click', () => {
    const m = memberById(currentPrivateId);
    const pesan = (state.privateChats[String(currentPrivateId)] || []).filter((x) => x.dari === 'agent');
    if (!m || !pesan.length) { $('#pribadi-status').textContent = 'Belum ada balasan agent untuk disimpan jadi laporan.'; return; }
    simpanLaporanDariChat(m, pesan[pesan.length - 1].isi);
    $('#pribadi-status').textContent = 'Balasan terakhir ' + m.name + ' tersimpan jadi laporan di Beranda.';
  });
  $('#btn-pengaturan-lanjutan').addEventListener('click', promptSettings);
  const tombolTutupPanel = document.getElementById('btn-panel-akun-tutup');
  if (tombolTutupPanel) tombolTutupPanel.addEventListener('click', tutupPanelAkun);
  const tombolRuangGrup = document.getElementById('btn-grup-ruang');
  if (tombolRuangGrup) tombolRuangGrup.addEventListener('click', () => {
    const pilih = document.getElementById('pilih-ruang-akun');
    if (pilih && pilih.value) bukaPanelAkun(Number(pilih.value));
  });
  const saklarPanel = document.getElementById('saklar-panel-akun');
  if (saklarPanel) saklarPanel.addEventListener('change', () => {
    if (!state.settings) state.settings = {};
    state.settings.panelAkunSelalu = saklarPanel.checked === true;
    save();
    segarkanPanelAkun();
  });
  const btnFolderSimpan = document.getElementById('btn-folder-kerja-simpan');
  if (btnFolderSimpan) btnFolderSimpan.addEventListener('click', () => {
    if (!state.settings) state.settings = {};
    state.settings.folderKerjaTim = document.getElementById('folder-kerja-tim').value.trim();
    save(); renderPengaturan();
  });
  const btnFolderBuka = document.getElementById('btn-folder-kerja-buka');
  if (btnFolderBuka) btnFolderBuka.addEventListener('click', async () => {
    const status = document.getElementById('folder-kerja-status');
    try {
      const hasil = await window.api.tugasBukaFolder({
        folderKerjaTim: (state.settings && state.settings.folderKerjaTim) || ''
      });
      if (status) status.textContent = hasil && hasil.folder
        ? 'Folder kerja tim: ' + hasil.folder : 'Folder kerja tim dibuka.';
    } catch (err) {
      if (status) status.textContent = 'Folder gagal dibuka: ' + Gateway.pesanGalatBersih(err);
    }
  });
  ikatPembaruan();
  ikatDrive();
  ikatRelay();
  ikatSinkron();
  document.querySelectorAll('[data-tema-mode]').forEach((el) => {
    el.addEventListener('click', () => temaPilih(el.dataset.temaMode));
  });
  if (window.matchMedia) {
    const mqTema = window.matchMedia('(prefers-color-scheme: dark)');
    const dengarTema = () => { if (temaMode() === 'sistem') temaTerapkan(); };
    if (mqTema.addEventListener) mqTema.addEventListener('change', dengarTema);
    else if (mqTema.addListener) mqTema.addListener(dengarTema);
  }
  $('#btn-add-provider').addEventListener('click', () => promptProvider(null));
  $('#btn-provider-tambah').addEventListener('click', () => promptProvider(null));
  $('#btn-add-skill').addEventListener('click', openSkillPage);
  $('#btn-add-plugin').addEventListener('click', () => promptPlugin(null));
  $('#btn-plugin-tambah').addEventListener('click', () => promptPluginTambah());
  const btnTerhubung = $('#btn-plugin-terhubung');
  if (btnTerhubung) btnTerhubung.addEventListener('click', () => {
    pluginHanyaTerhubung = !pluginHanyaTerhubung;
    btnTerhubung.classList.toggle('aktif', pluginHanyaTerhubung);
    renderPluginPage();
  });
  const btnMuatUlang = $('#btn-plugin-muat-ulang');
  if (btnMuatUlang) btnMuatUlang.addEventListener('click', async () => {
    btnMuatUlang.disabled = true;
    for (const p of pluginDaftar().filter((x) => x.status === 'terhubung')) {
      await hubungkanPlugin(p, null);
    }
    btnMuatUlang.disabled = false;
    renderPluginPage();
  });
  $('#btn-skill-buat').addEventListener('click', () => promptSkill(null));
  $('#skill-upload').addEventListener('change', (e) => {
    prosesUploadSkill(e.target.files && e.target.files[0]);
    e.target.value = '';
  });
  $('#btn-akun-skill').addEventListener('click', () => {
    const m = memberById(currentMemberId);
    if (m) promptAturSkill(m);
  });
  $('#btn-akun-skill-ulang').addEventListener('click', () => {
    const m = memberById(currentMemberId);
    if (!m) return;
    m.skillContextHash = '';
    save();
    openModal('Konteks skill akan dikirim ulang',
      '<p>Konteks skill aktif untuk <b>' + esc(m.name) + '</b> akan ditempel lagi di awal pesan grup berikutnya.</p>',
      'Oke', () => {});
  });
  $('#btn-akun-edit').addEventListener('click', () => {
    const m = memberById(currentMemberId);
    if (m) promptEditMember(m);
  });
  $('#btn-akun-reload').addEventListener('click', () => {
    const m = memberById(currentMemberId);
    if (m) muatUlangAkunManual(m);
  });
  $('#btn-akun-calibrate').addEventListener('click', startCalibration);
  $('#btn-akun-lock').addEventListener('click', kunciChatSekarang);
  // Saklar suara notifikasi (1.0.5): tersimpan di state.settings pada
  // file data yang sama; menyalakan saklar membunyikan contoh bunyi
  // (klik ini juga gestur yang membuka AudioContext).
  $('#btn-notif').addEventListener('click', () => {
    if (!state.settings) state.settings = { museUrl: 'https://muse.ai/' };
    state.settings.notifSound = !notifAktif();
    save();
    renderNotifToggle();
    if (notifAktif()) {
      notifBunyiTerakhir = 0; // lewati cooldown supaya contoh bunyi selalu terdengar
      bunyiNotif();
    }
  });
  $('#btn-grup-topic').addEventListener('click', promptEditTopic);
  $('#btn-owner-edit').addEventListener('click', promptEditOwner);
  // Saklar router per grup (1.0.24): keadaan tersimpan di objek
  // grup pada file data yang sama; menyalakan/mematikan
  // meninggalkan catatan sistem di feed grup itu supaya Bos
  // bisa mengaudit kapan router hidup.
  $('#btn-router').addEventListener('click', () => {
    const g = groupById(currentGroupId);
    if (!g) return;
    g.routerOn = !routerAktif(g);
    save();
    renderRouterToggle();
    const round = state.messages.filter((x) => x.groupId === g.id).reduce((mx, x) => Math.max(mx, x.round || 1), 1);
    catatSistemGrup(g, round, g.routerOn
      ? '🔀 Router agen-ke-agen DINYALAKAN di grup ini — pesan Bos diantar berlabel pengirim, balasan ber-@ diteruskan berantai antar anggota; ronde diskusi otomatis mati selama router menyala.'
      : '🔀 Router agen-ke-agen DIMATIKAN di grup ini — relay kembali ke perilaku biasa persis seperti sebelumnya (termasuk ronde diskusi).');
  });
  // Tombol berhenti darurat rantai (1.0.24; pengaman desain 9):
  // membatalkan rantai aktif grup yang sedang dibuka; mesin
  // rantai menulis catatan penutup sebabnya sendiri.
  $('#btn-stop-rantai').addEventListener('click', () => {
    if (currentGroupId != null && rantaiAktifPerGrup[currentGroupId]) {
      batalkanRantaiAktif('stop', currentGroupId);
    }
  });
  // Saklar Mode Hub per grup (1.0.25): keadaan tersimpan di
  // objek grup pada file data yang sama (g.hubMode, bawaan
  // mati). Menyalakan: feed grup ini langsung membaca hub
  // (relay berhenti total di grup ini). Mematikan: grup
  // kembali persis ke perilaku relay 1.0.24. Catatan sistem
  // ditinggalkan di riwayat relay grup supaya bisa diaudit
  // (terlihat saat Mode Hub mati).
  $('#btn-hub').addEventListener('click', () => {
    const g = groupById(currentGroupId);
    if (!g) return;
    g.hubMode = !hubModeAktif(g);
    save();
    renderHubToggle();
    renderGroupComposerState();
    const round = state.messages.filter((x) => x.groupId === g.id).reduce((mx, x) => Math.max(mx, x.round || 1), 1);
    if (g.hubMode) {
      renderGroupFeed();
      catatSistemGrup(g, round, '🌐 Mode Hub DINYALAKAN di grup ini — feed membaca + menulis ke hub (channel "' + hubSlugChannel(g.name) + '"); relay tidak jalan selama Mode Hub menyala.');
      if (hubSiap()) {
        hubSinkronGrup(g).catch((e) => {
          hubFeedGrup(g.id).galat = e.message;
          if (currentView === 'grup' && currentGroupId === g.id) renderGroupFeed();
        });
      }
    } else {
      catatSistemGrup(g, round, '🌐 Mode Hub DIMATIKAN di grup ini — grup kembali ke perilaku relay biasa persis seperti sebelumnya.');
      renderGroupFeed();
    }
  });
  // Pil "Pesan baru ↓" Mode Hub (1.0.26): klik melompat ke
  // pesan terbaru + pil hilang; user scroll sendiri sampai
  // dekat dasar -> pil hilang juga. Pendengar scroll ini
  // global untuk #grup-feed, tapi pil hanya pernah tampil
  // di Mode Hub — di mode relay ia selalu tersembunyi.
  $('#btn-pesan-baru').addEventListener('click', () => {
    const feedEl = $('#grup-feed');
    feedEl.scrollTop = feedEl.scrollHeight;
    hubSembunyikanPilBaru();
  });
  $('#grup-feed').addEventListener('scroll', () => {
    const feedEl = $('#grup-feed');
    if (feedEl.scrollHeight - feedEl.scrollTop - feedEl.clientHeight <= HUB_SCROLL_AMBANG_PX) hubSembunyikanPilBaru();
  });
  ikatPembatasPanel();
  // Menu pesan (1.0.30): klik di luar menu / Escape menutupnya.
  document.addEventListener('click', (e) => {
    const menu = $('#pesan-menu');
    if (menu && !menu.classList.contains('hidden') && !menu.contains(e.target)) tutupMenuPesan();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') tutupMenuPesan(); });
  $('#btn-kirim').addEventListener('click', kirimGrup);
  const btnDiskusi = document.getElementById('btn-diskusi');
  if (btnDiskusi) btnDiskusi.addEventListener('click', () => promptDiskusi(''));
  ['aturan-tanpa-mention', 'aturan-diskusi', 'aturan-konteks', 'aturan-peran-ketat']
    .forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('change', () => {
        if (!state.settings) state.settings = {};
        state.settings.aturanGrup = AturanGrup.normalisasi({
          tanpaMention: document.getElementById('aturan-tanpa-mention').value,
          diskusi: document.getElementById('aturan-diskusi').value,
          konteks: document.getElementById('aturan-konteks').value,
          peranKetat: document.getElementById('aturan-peran-ketat').checked
        });
        save();
        const status = document.getElementById('aturan-grup-status');
        if (status) status.textContent = 'Aturan jawab grup tersimpan.';
      });
    });
  $('#btn-lampirkan').addEventListener('click', () => $('#f-lampiran').click());
  $('#f-lampiran').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    // MODE HUB (1.0.29): file diunggah BENERAN ke hub, jadi
    // tipe apa pun boleh dan byte-nya dibaca mentah (tanpa
    // perkecil foto ala relay) — satu-satunya penolakan =
    // ukuran di atas 30 MB, disebut jelas di status.
    const gLamp = groupById(currentGroupId);
    if (gLamp && hubModeAktif(gLamp)) {
      if (hubLampiranDitolak(file.size)) {
        setRelayStatus('Lampiran ditolak: ukuran ' + hubUkuranTampil(file.size) + ' melebihi batas 30 MB untuk Mode Hub.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        stagedAttachment = {
          name: file.name,
          mime: file.type || 'application/octet-stream',
          dataUrl: reader.result,
          size: file.size
        };
        renderLampiranChip();
        setRelayStatus('Lampiran siap: ' + file.name + ' (' + hubUkuranTampil(file.size) + ') — tekan Enter/Kirim untuk mengunggah + mengirim.');
      };
      reader.onerror = () => setRelayStatus('Lampiran gagal dibaca dari disk: ' + file.name);
      reader.readAsDataURL(file);
      return;
    }
    prosesLampiran(file, (att) => {
      stagedAttachment = att;
      renderLampiranChip();
      setRelayStatus('Lampiran siap: ' + att.name + ' — tekan Enter/Kirim untuk mengirim pesan + lampiran.');
    });
  });
  $('#btn-lampiran-lepas').addEventListener('click', () => {
    stagedAttachment = null;
    renderLampiranChip();
  });
  // Popup saran mention (1.0.5): pendengar keydown ini didaftarkan
  // SEBELUM pendengar Enter=kirim di bawah — selama popup terbuka,
  // Enter/Tab MEMILIH anggota (dan menghentikan pendengar kirim lewat
  // stopImmediatePropagation), panah berpindah pilihan, Esc menutup.
  $('#composer-input').addEventListener('keydown', (e) => {
    if (!mentionState) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = mentionState.items.length;
      mentionState.active = (mentionState.active + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
      renderMentionPopup();
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      if (e.isComposing) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      pilihMention(mentionState.items[mentionState.active]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeMentionPopup();
    }
  });
  $('#composer-input').addEventListener('input', updateMentionPopup);
  $('#composer-input').addEventListener('click', updateMentionPopup);
  $('#composer-input').addEventListener('keyup', (e) => {
    if (e.key.indexOf('Arrow') === 0 || e.key === 'Home' || e.key === 'End') updateMentionPopup();
  });
  $('#composer-input').addEventListener('blur', () => setTimeout(closeMentionPopup, 150));
  // Enter = kirim pesan grup, Shift+Enter = baris baru (seperti aplikasi
  // chat biasa; berlaku di semua ruang grup karena composer-nya satu).
  // Enter menghormati keadaan tombol Kirim: selama tombol nonaktif (relay
  // belum siap — ada anggota belum dikalibrasi — atau relay sedang sibuk),
  // Enter TIDAK mengirim apa pun.
  $('#composer-input').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    if (!$('#btn-kirim').disabled) kirimGrup();
  });
  $('#modal-cancel').addEventListener('click', closeModal);
  $('#modal-ok').addEventListener('click', () => {
    const fn = modalSubmit;
    // PENTING (perbaikan 1.0.2): jalankan handler Simpan DULU, baru tutup
    // modal. closeModal() mengosongkan stagedPhoto — di 1.0.1 modal ditutup
    // duluan, jadi foto yang baru dipilih tidak pernah ter-commit ke data
    // (nama/peran/warna selamat karena dibaca dari field DOM, foto tidak).
    if (fn) fn();
    closeModal();
  });
  $('#modal-backdrop').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });
}

/* Startup aman (1.0.57): layar muat tampil sejak HTML pertama,
 * error startup menggantinya dengan layar pemulihan berisi
 * tombol Muat ulang dan Buka folder data. Error dicatat ke
 * renderer.log di folder data lewat proses main. */
let startupSelesai = false;
function catatErrorStartup(err, konteks) {
  const teks = '[' + new Date().toISOString() + '] ' + konteks + ': ' +
    String((err && err.stack) || err || 'error tidak dikenal');
  try { if (window.api && window.api.catatErrorRenderer) window.api.catatErrorRenderer(teks); } catch (e) { /* log gagal, layar pemulihan tetap tampil */ }
  return teks;
}
function tampilLayarPulih(err) {
  const muat = document.getElementById('layar-muat');
  const pulih = document.getElementById('layar-pulih');
  const pesan = document.getElementById('layar-pulih-pesan');
  if (muat) muat.classList.add('hidden');
  if (pesan) {
    pesan.textContent = 'Ada gangguan saat memuat data: ' +
      String((err && err.message) || err || 'error tidak dikenal') +
      '. Data lama kamu tidak dihapus. Coba Muat ulang, atau buka folder data untuk melihat catatan errornya.';
  }
  if (pulih) pulih.classList.remove('hidden');
}
function ikatLayarPulih() {
  const btnMuat = document.getElementById('btn-pulih-muat-ulang');
  if (btnMuat) btnMuat.addEventListener('click', () => window.location.reload());
  const btnFolder = document.getElementById('btn-pulih-folder-data');
  if (btnFolder) btnFolder.addEventListener('click', () => {
    if (window.api && window.api.bukaFolderData) window.api.bukaFolderData();
  });
}
window.addEventListener('error', (e) => {
  catatErrorStartup(e.error || e.message, 'error renderer');
  if (!startupSelesai) tampilLayarPulih(e.error || e.message);
});
window.addEventListener('unhandledrejection', (e) => {
  catatErrorStartup(e.reason, 'promise renderer gagal');
  if (!startupSelesai) tampilLayarPulih(e.reason);
});

async function init() {
  ikatLayarPulih();
  // Pengawas startup di renderer: 25 detik belum selesai
  // berarti startup macet, layar pemulihan menggantikan
  // layar muat. Proses main tetap tanpa timer startup.
  setTimeout(() => {
    if (!startupSelesai) {
      catatErrorStartup(new Error('startup tidak siap dalam 25 detik'), 'pengawas startup');
      tampilLayarPulih(new Error('startup tidak siap dalam 25 detik'));
    }
  }, 25000);
  try {
    await initUtama();
    startupSelesai = true;
    const muat = document.getElementById('layar-muat');
    if (muat) muat.classList.add('hidden');
    if (window.api && window.api.appSiap) window.api.appSiap();
  } catch (err) {
    catatErrorStartup(err, 'startup gagal');
    tampilLayarPulih(err);
  }
}

async function initUtama() {
  state = await window.api.loadData();
  if (!state.settings) state.settings = { museUrl: 'https://muse.ai/' };
  if (!state.calibrations) state.calibrations = {};
  // Pengaturan hub (1.0.25): file data lama tanpa bidang ini
  // terbaca dengan bawaan — alamat hub terisi alamat live,
  // token kosong (diisi pemilik sekali lewat Pengaturan).
  if (typeof state.settings.hubUrl !== 'string') state.settings.hubUrl = HUB_URL_BAWAAN;
  if (typeof state.settings.hubToken !== 'string') state.settings.hubToken = '';
  if (!TEMA_MODES.includes(state.settings.temaMode)) state.settings.temaMode = 'sistem';
  normalisasiStateBaru();
  temaTerapkan();
  terapkanLebarPanel(panelLebarTersimpan()); // lebar panel pilihan pemilik (1.0.24)
  currentGroupId = state.groups.length ? state.groups[0].id : null;
  bind();
  renderSidebar();
  renderHome();
  mulaiPengingatSesi();
  /* Monitor tampilan awal. Beranda tetap memegang rincian. */
  showView('monitor');
  // Ruang akun dimuat berurutan sejak 1.0.51. Antrean memberi
  // jeda antar akun, error jaringan jadi kartu muat ulang, dan
  // uji diri hanya berjalan sesudah akun terbukti terhubung.
  state.members.forEach((m) => {
    if (isApiMember(m)) return;
    ensureWebview(m, { tunda: true });
    mintaMuatAkun(m, false);
  });
  // Pengawas balasan baru di ruang personal (1.0.5) — best-effort,
  // lihat catatan kejujuran di pollRuangPersonal.
  setInterval(() => { pollRuangPersonal().catch(() => {}); }, 4000);
  // Polling hub (1.0.25): menyinkronkan grup Mode Hub yang
  // sedang terbuka tiap ±5 detik; grup lain tidak disentuh.
  setInterval(() => { hubPollTick().catch(() => {}); }, HUB_POLL_MS);
}

document.addEventListener('DOMContentLoaded', init);
