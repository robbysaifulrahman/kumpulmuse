'use strict';
/*
 * Plugin MCP KumpulMuse (1.0.68), tahap 1.
 * Modul murni tanpa Electron: validasi konfigurasi plugin,
 * izin per agent, konteks tool untuk agent, format permintaan
 * tool, klasifikasi tool pengubah data, dan log pemakaian.
 * Klien MCP sungguhan hidup di src/mcp-klien.js (proses main),
 * server contoh berkas lokal di src/mcp-berkas.js.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.PluginMcp = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const MAKS_LOG = 100;
  const JENIS = ['stdio', 'http', 'berkas', 'drive'];

  function teks(nilai) {
    return typeof nilai === 'string' ? nilai.trim() : '';
  }

  /* Argumen perintah ditulis satu baris, tanda kutip menjaga
   * argumen yang mengandung spasi, mis. --folder "D:\Data Tim". */
  function parseArgumen(baris) {
    const hasil = [];
    const s = String(baris == null ? '' : baris);
    let kini = '';
    let kutip = '';
    let ada = false;
    for (let i = 0; i < s.length; i += 1) {
      const c = s[i];
      if (kutip) {
        if (c === kutip) kutip = '';
        else kini += c;
      } else if (c === '"' || c === "'") {
        kutip = c;
        ada = true;
      } else if (/\s/.test(c)) {
        if (ada || kini) { hasil.push(kini); kini = ''; ada = false; }
      } else {
        kini += c;
        ada = true;
      }
    }
    if (ada || kini) hasil.push(kini);
    return hasil;
  }

  /* Variabel lingkungan ditulis satu per baris KEY=VALUE.
   * Nilai boleh mengandung tanda sama dengan. Baris kosong dan
   * baris diawali # dilewati. */
  function parseEnv(isi) {
    const env = {};
    const baris = String(isi == null ? '' : isi).split(/\r?\n/);
    for (const b of baris) {
      const t = b.trim();
      if (!t || t.startsWith('#')) continue;
      const pisah = t.indexOf('=');
      if (pisah < 1) {
        return { ok: false, galat: 'Baris variabel lingkungan "' + t.slice(0, 40) + '" tidak berbentuk KEY=VALUE.' };
      }
      const kunci = t.slice(0, pisah).trim();
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(kunci)) {
        return { ok: false, galat: 'Nama variabel lingkungan "' + kunci + '" tidak valid. Pakai huruf, angka, dan garis bawah, diawali huruf atau garis bawah.' };
      }
      env[kunci] = t.slice(pisah + 1).trim();
    }
    return { ok: true, env };
  }

  function validasiPlugin(input) {
    const nama = teks(input && input.name);
    if (!nama) return { ok: false, galat: 'Nama plugin wajib diisi.' };
    if (nama.length > 40) return { ok: false, galat: 'Nama plugin maksimal 40 karakter.' };
    const jenis = JENIS.includes(input && input.jenis) ? input.jenis : 'stdio';
    const plugin = {
      name: nama,
      jenis,
      perintah: '',
      argumen: '',
      alamat: '',
      folder: '',
      enabled: !(input && input.enabled === false)
    };
    if (jenis === 'stdio') {
      plugin.perintah = teks(input.perintah);
      plugin.argumen = String((input && input.argumen) || '').trim();
      if (!plugin.perintah) {
        return { ok: false, galat: 'Perintah plugin lokal wajib diisi, mis. npx atau node.' };
      }
    } else if (jenis === 'http') {
      plugin.alamat = teks(input.alamat);
      let parsed = null;
      try { parsed = new URL(plugin.alamat); } catch (err) { parsed = null; }
      if (!parsed || !/^https?:$/.test(parsed.protocol)) {
        return { ok: false, galat: 'Alamat plugin remote tidak valid. Contoh: https://contoh.com/mcp' };
      }
    } else if (jenis === 'drive') {
      /* Google Drive memakai tautan OAuth yang sudah ada di
       * Pengaturan. Alamat MCP resmi Google disimpan sebagai
       * keterangan, tool bawaannya jalan lewat tautan itu. */
      plugin.alamat = teks(input.alamat);
    } else {
      plugin.folder = teks(input.folder);
      if (!plugin.folder) {
        return { ok: false, galat: 'Folder yang diizinkan wajib diisi untuk plugin berkas lokal.' };
      }
    }
    return { ok: true, plugin };
  }

  function normalisasiTool(tool) {
    if (!tool || typeof tool !== 'object' || !teks(tool.name)) return null;
    return {
      name: teks(tool.name),
      description: teks(tool.description),
      inputSchema: tool.inputSchema && typeof tool.inputSchema === 'object'
        ? tool.inputSchema : { type: 'object', properties: {} },
      annotations: tool.annotations && typeof tool.annotations === 'object'
        ? tool.annotations : {}
    };
  }

  function normalisasiPlugin(x) {
    if (!x || typeof x !== 'object') return null;
    const hasil = validasiPlugin(Object.assign({}, x, {
      folder: x.jenis === 'berkas' && !teks(x.folder) ? '(belum diatur)' : x.folder
    }));
    const dasar = hasil.ok ? hasil.plugin : {
      name: teks(x.name) || 'Plugin', jenis: 'stdio', perintah: '', argumen: '',
      alamat: '', folder: '', enabled: x.enabled !== false
    };
    if (dasar.folder === '(belum diatur)') dasar.folder = '';
    return Object.assign(dasar, {
      id: Number(x.id) || 0,
      tools: (Array.isArray(x.tools) ? x.tools : []).map(normalisasiTool).filter(Boolean),
      status: ['terhubung', 'mati', 'galat', 'perlu-masuk', 'menunggu-masuk', 'perlu-token'].includes(x.status) ? x.status : 'mati',
      katalogId: teks(x.katalogId),
      alamatMasuk: teks(x.alamatMasuk),
      statusPesan: teks(x.statusPesan),
      terakhirTerhubung: Number(x.terakhirTerhubung) || 0,
      serverInfo: teks(x.serverInfo)
    });
  }

  /* Tool pengubah data meminta persetujuan Bos sebelum jalan.
   * Anotasi MCP readOnlyHint dan destructiveHint dihormati.
   * Tanpa anotasi, nama tool dinilai: pola membaca jelas boleh
   * jalan langsung, sisanya dianggap pengubah supaya aman. */
  const POLA_BACA = /(^|[_-])(get|list|read|search|fetch|find|show|view|check|status|daftar|baca|cari|lihat|cek|ambil)([_-]|$)/i;
  const POLA_UBAH = /(^|[_-])(write|create|update|delete|remove|edit|move|rename|send|post|put|patch|upload|execute|run|tulis|buat|ubah|hapus|kirim|pindah|ganti|jalan)([_-]|$)/i;
  function toolPengubah(tool) {
    if (!tool) return true;
    const a = tool.annotations || {};
    if (a.readOnlyHint === true) return false;
    if (a.destructiveHint === true) return true;
    const nama = String(tool.name || '');
    if (POLA_UBAH.test(nama)) return true;
    if (POLA_BACA.test(nama)) return false;
    return true;
  }

  function pluginUntukAgent(member, plugins) {
    const ids = new Set(((member && member.pluginIds) || []).map(Number));
    return (plugins || []).filter((p) => p && p.enabled !== false && ids.has(Number(p.id)));
  }

  /* Konteks tool yang ditempel ke pesan agent akun Muse dan
   * system prompt anggota Provider API. Format permintaan tool
   * satu blok kode tool berisi JSON. */
  function konteksTool(member, plugins) {
    const daftar = pluginUntukAgent(member, plugins)
      .filter((p) => (p.tools || []).length);
    if (!daftar.length) return '';
    const baris = [
      '[Plugin MCP yang boleh kamu pakai]',
      'Bila tugasmu membutuhkan tool di bawah ini, balas dengan satu blok kode tool berisi JSON persis seperti contoh, tanpa teks lain di blok itu:',
      '```tool',
      '{"plugin":"NamaPlugin","tool":"nama_tool","argumen":{"kunci":"nilai"}}',
      '```',
      'Hasil tool akan dikirim balik kepadamu sebagai pesan berikutnya. Tool pengubah data menunggu persetujuan Bos dulu. Jangan mengarang hasil tool.',
      ''
    ];
    daftar.forEach((p) => {
      baris.push('Plugin "' + p.name + '":');
      (p.tools || []).forEach((t) => {
        const skema = t.inputSchema && t.inputSchema.properties
          ? Object.keys(t.inputSchema.properties).join(', ') : '';
        baris.push('- ' + t.name + (toolPengubah(t) ? ' (pengubah data, perlu persetujuan Bos)' : ' (membaca)') +
          (t.description ? ': ' + t.description : '') +
          (skema ? ' Argumen: ' + skema + '.' : ''));
      });
      baris.push('');
    });
    return baris.join('\n');
  }

  function hashKonteks(member, plugins) {
    const isi = konteksTool(member, plugins);
    let h = 0;
    for (let i = 0; i < isi.length; i += 1) {
      h = ((h << 5) - h + isi.charCodeAt(i)) | 0;
    }
    return isi ? String(h) : '';
  }

  /* Permintaan tool dari balasan agent: blok ```tool berisi
   * JSON {plugin, tool, argumen}. Satu permintaan per balasan. */
  function parsePermintaanTool(isi) {
    const cocok = /```tool\s*\n([\s\S]*?)```/.exec(String(isi || ''));
    if (!cocok) return null;
    let data = null;
    try { data = JSON.parse(cocok[1].trim()); } catch (err) { return { galat: 'Blok tool tidak terbaca sebagai JSON.' }; }
    const plugin = teks(data && data.plugin);
    const tool = teks(data && data.tool);
    if (!plugin || !tool) return { galat: 'Blok tool wajib menyebut plugin dan tool.' };
    const argumen = data.argumen && typeof data.argumen === 'object' && !Array.isArray(data.argumen)
      ? data.argumen : {};
    return { plugin, tool, argumen };
  }

  function cariToolBerizin(member, plugins, namaPlugin, namaTool) {
    const semua = plugins || [];
    const plugin = semua.find((p) =>
      String(p.name || '').toLowerCase() === String(namaPlugin || '').toLowerCase());
    if (!plugin) return { galat: 'Plugin "' + namaPlugin + '" tidak terdaftar.' };
    if (plugin.enabled === false) return { galat: 'Plugin "' + plugin.name + '" sedang nonaktif.' };
    if (!pluginUntukAgent(member, semua).some((p) => p.id === plugin.id)) {
      return { galat: 'Agent ini belum diberi izin memakai plugin "' + plugin.name + '". Atur izinnya di Atur agent.' };
    }
    const tool = (plugin.tools || []).find((t) => t.name === namaTool);
    if (!tool) {
      return { galat: 'Tool "' + namaTool + '" tidak ada di plugin "' + plugin.name + '". Hubungkan plugin di menu Plugin untuk memperbarui daftar tool.' };
    }
    return { plugin, tool };
  }

  /* Nama fungsi untuk function calling Provider API. Bentuk
   * plugin_<id>_<tool> supaya bisa diurai balik tanpa ambigu. */
  function namaFungsi(plugin, tool) {
    return 'plugin_' + plugin.id + '_' +
      String(tool.name || '').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 48);
  }
  function toolUntukProvider(member, plugins) {
    const hasil = [];
    pluginUntukAgent(member, plugins).forEach((p) => {
      (p.tools || []).forEach((t) => {
        hasil.push({
          type: 'function',
          function: {
            name: namaFungsi(p, t),
            description: ('Plugin ' + p.name + '. ' + (t.description || '')).trim(),
            parameters: t.inputSchema && typeof t.inputSchema === 'object'
              ? t.inputSchema : { type: 'object', properties: {} }
          }
        });
      });
    });
    return hasil;
  }
  function cariToolDariFungsi(member, plugins, nama) {
    const cocok = /^plugin_(\d+)_(.+)$/.exec(String(nama || ''));
    if (!cocok) return { galat: 'Nama fungsi tool tidak dikenal.' };
    const plugin = (plugins || []).find((p) => Number(p.id) === Number(cocok[1]));
    if (!plugin) return { galat: 'Plugin untuk fungsi itu sudah tidak ada.' };
    const tool = (plugin.tools || []).find((t) => namaFungsi(plugin, t) === nama);
    if (!tool) return { galat: 'Tool untuk fungsi itu tidak ditemukan.' };
    return cariToolBerizin(member, plugins, plugin.name, tool.name);
  }

  /* Hasil tools/call MCP menjadi teks untuk agent dan log. */
  function hasilToolTeks(hasil) {
    if (!hasil || typeof hasil !== 'object') return '';
    const bagian = [];
    (Array.isArray(hasil.content) ? hasil.content : []).forEach((c) => {
      if (!c || typeof c !== 'object') return;
      if (c.type === 'text' && c.text) bagian.push(String(c.text));
      else if (c.type === 'image') bagian.push('[gambar dari tool]');
      else if (c.type === 'resource' && c.resource && c.resource.text) bagian.push(String(c.resource.text));
      else if (c.type) bagian.push('[' + c.type + ' dari tool]');
    });
    if (!bagian.length && hasil.structuredContent != null) {
      try { bagian.push(JSON.stringify(hasil.structuredContent, null, 2)); } catch (err) { /* abaikan */ }
    }
    return bagian.join('\n').slice(0, 12000);
  }

  /* Putaran tool Provider API (1.0.84). Batas dihitung dari
   * panggilan tool sungguhan, bukan jumlah balasan provider.
   * Sesudah berkas hasil tertulis, provider diminta laporan
   * akhir tanpa tool. Batas tercapai, aplikasi menyusun
   * laporan sementara dari hasil tool terakhir. */
  const BATAS_PUTARAN_TOOL_API = 12;

  function ringkasHasilTool(teksHasil) {
    const baris = String(teksHasil || '').split(/\r?\n/)
      .map((b) => b.replace(/^\[|\]$/g, '').trim()).filter(Boolean);
    const ringkas = baris.slice(0, 2).join(' ');
    return ringkas.length > 180 ? ringkas.slice(0, 179) + '…' : ringkas;
  }

  function laporanSementaraTool(daftarHasil, judulTugas) {
    const terakhir = (daftarHasil || []).slice(-3);
    const hasilTeks = terakhir.length
      ? terakhir.map((h) => h.nama + ': ' + ringkasHasilTool(h.teks)).join('\n')
      : 'Belum ada hasil tool yang tercatat.';
    return 'Tugas: ' + (judulTugas || 'Pekerjaan lewat tool') + '\n' +
      'Hasil: Laporan sementara dari aplikasi. Batas ' + BATAS_PUTARAN_TOOL_API +
      ' panggilan tool tercapai sebelum laporan akhir agent keluar.\n' +
      hasilTeks + '\n' +
      'Hambatan: Agent belum sempat menulis laporan akhir.\n' +
      'Langkah berikutnya: Periksa berkas hasil di folder tugas, lalu minta agent melanjutkan laporan atau jalankan tugas lagi.';
  }

  async function putaranToolApi(opsi) {
    const o = opsi || {};
    const batas = Number(o.batas) > 0 ? Number(o.batas) : BATAS_PUTARAN_TOOL_API;
    let daftar = (o.messages || []).slice();
    const daftarHasil = [];
    let panggilanTool = 0;
    while (true) {
      const hasil = await o.panggil(daftar, true);
      const panggilan = (hasil && hasil.toolCalls) || [];
      if (!panggilan.length) return hasil;
      daftar = daftar.concat([{
        role: 'assistant',
        content: hasil.balasan || '',
        tool_calls: panggilan.map((tc) => ({
          id: tc.id, type: 'function',
          function: { name: tc.name, arguments: JSON.stringify(tc.argumen || {}) }
        }))
      }]);
      let berkasTertulis = false;
      for (const tc of panggilan) {
        if (panggilanTool >= batas) {
          return { balasan: laporanSementaraTool(daftarHasil, o.judulTugas), batasTool: true };
        }
        panggilanTool += 1;
        const jawaban = await o.jalankan(tc);
        const teksHasil = String((jawaban && jawaban.teks) || '(tool tidak mengembalikan teks)');
        daftarHasil.push({
          nama: (jawaban && jawaban.nama) || tc.name,
          teks: teksHasil,
          berhasil: !jawaban || jawaban.berhasil !== false
        });
        if (jawaban && jawaban.berkasTertulis) berkasTertulis = true;
        daftar = daftar.concat([{ role: 'tool', tool_call_id: tc.id, content: teksHasil }]);
      }
      if (berkasTertulis) {
        daftar = daftar.concat([{
          role: 'user',
          content: 'Berkas hasil sudah tertulis. Tulis laporan akhir sekarang tanpa memanggil tool lagi. ' +
            'Formatnya persis: Tugas, Hasil, Hambatan, Langkah berikutnya. ' +
            'Sebut nama berkas hasil dan ringkasan isinya.'
        }]);
        const akhir = await o.panggil(daftar, false);
        if (akhir && akhir.balasan && !(akhir.toolCalls || []).length) return akhir;
        return { balasan: laporanSementaraTool(daftarHasil, o.judulTugas), batasTool: true };
      }
      if (panggilanTool >= batas) {
        return { balasan: laporanSementaraTool(daftarHasil, o.judulTugas), batasTool: true };
      }
    }
  }

  /* Penjaga pengulangan batas tool (1.0.84): pesan batas dan
   * laporan sementara hanya sekali per tugas. Hasil tool atau
   * pesan yang sama sesudahnya tidak memicu putaran baru. */
  function buatPenjagaBatasTool() {
    const tampil = {};
    const laporanTerakhir = {};
    return {
      kunci(memberId, tugasId) {
        return String(memberId) + ':' + (tugasId == null ? 'chat' : String(tugasId));
      },
      bolehTampil(memberId, tugasId) {
        const k = this.kunci(memberId, tugasId);
        if (tampil[k]) return false;
        tampil[k] = true;
        return true;
      },
      sudahTampil(memberId, tugasId) {
        return !!tampil[this.kunci(memberId, tugasId)];
      },
      reset(memberId, tugasId) {
        delete tampil[this.kunci(memberId, tugasId)];
        delete laporanTerakhir[this.kunci(memberId, tugasId)];
      },
      laporanBaru(memberId, tugasId, isi) {
        const k = this.kunci(memberId, tugasId);
        const sidik = String(isi || '').trim();
        if (!sidik || laporanTerakhir[k] === sidik) return false;
        laporanTerakhir[k] = sidik;
        return true;
      }
    };
  }

  function tambahLog(state, entri) {
    if (!Array.isArray(state.pluginLog)) state.pluginLog = [];
    const bersih = {
      id: state.pluginLog.reduce((maks, x) => Math.max(maks, x.id || 0), 0) + 1,
      ts: Date.now(),
      pluginId: Number(entri.pluginId) || 0,
      pluginNama: teks(entri.pluginNama),
      tool: teks(entri.tool),
      memberId: entri.memberId == null ? null : Number(entri.memberId),
      memberNama: teks(entri.memberNama),
      keadaan: ['berhasil', 'gagal', 'ditolak', 'menunggu'].includes(entri.keadaan)
        ? entri.keadaan : 'berhasil',
      pesan: String(entri.pesan || '').slice(0, 500)
    };
    state.pluginLog.push(bersih);
    if (state.pluginLog.length > MAKS_LOG) {
      state.pluginLog = state.pluginLog.slice(-MAKS_LOG);
    }
    return bersih;
  }

  function normalisasiPersetujuan(x) {
    if (!x || typeof x !== 'object') return null;
    return {
      id: Number(x.id) || 0,
      memberId: x.memberId == null ? null : Number(x.memberId),
      pluginId: Number(x.pluginId) || 0,
      pluginNama: teks(x.pluginNama),
      tool: teks(x.tool),
      argumen: x.argumen && typeof x.argumen === 'object' ? x.argumen : {},
      konteks: x.konteks && typeof x.konteks === 'object' ? x.konteks : { jenis: 'pribadi' },
      status: ['menunggu', 'disetujui', 'ditolak', 'selesai', 'gagal'].includes(x.status)
        ? x.status : 'menunggu',
      tugasId: x.tugasId == null ? null : Number(x.tugasId),
      ts: Number(x.ts) || Date.now(),
      hasil: String(x.hasil || '').slice(0, 2000)
    };
  }

  function ringkasArgumen(argumen) {
    try {
      const teksJson = JSON.stringify(argumen || {});
      return teksJson.length > 300 ? teksJson.slice(0, 300) + '…' : teksJson;
    } catch (err) {
      return '{}';
    }
  }


  /* Katalog Aplikasi populer (1.0.75) mengikuti halaman Apps
   * MausBot: pencarian, pil kategori, bagian Disarankan
   * untukmu dan Model context protocol, logo, deskripsi
   * singkat, tombol Hubungkan, dan Akses agent per aplikasi.
   * Alamat Exa, Vercel, Sentry, Atlassian, Asana, monday.com,
   * ClickUp, Cloudflare, Hugging Face, Neon, PostHog, dan
   * Zapier terverifikasi dari panduan MCP MausBot. Gmail,
   * Google Calendar, dan Google Drive memakai alamat MCP
   * resmi Google Workspace. GitHub, Notion, dan Linear
   * memakai alamat MCP resmi layanan itu. Slack alamatnya
   * diisi pengguna karena jalur resminya bergantung ruang
   * kerja, petunjuknya tampil di form. Google Drive memakai
   * tautan OAuth yang sudah ada di Pengaturan. */
  const KATEGORI_APLIKASI = [
    { id: 'semua', label: 'Semua' },
    { id: 'mcp', label: 'Model context protocol' },
    { id: 'developer', label: 'Developer tools' },
    { id: 'analytics', label: 'Analytics' },
    { id: 'social', label: 'Social' },
    { id: 'marketing', label: 'Marketing' },
    { id: 'lainnya', label: 'Lainnya' }
  ];
  const KATALOG = [
    { id: 'gmail', name: 'Gmail', jenis: 'http', alamat: 'https://gmailmcp.googleapis.com/mcp/v1', warna: '#ea4335',
      kategori: 'social', disarankan: true, deskripsi: 'Baca dan kirim email',
      petunjuk: 'Server MCP resmi Gmail dari Google. Perlu proyek Google Cloud dan OAuth client sendiri, lalu masuk di browser.' },
    { id: 'google-calendar', name: 'Google Calendar', jenis: 'http', alamat: 'https://calendarmcp.googleapis.com/mcp/v1', warna: '#4285f4',
      kategori: 'lainnya', disarankan: true, deskripsi: 'Baca dan buat acara',
      petunjuk: 'Server MCP resmi Google Calendar dari Google. Perlu proyek Google Cloud dan OAuth client sendiri, lalu masuk di browser.' },
    { id: 'slack', name: 'Slack', jenis: 'http', alamat: '', warna: '#611f69',
      kategori: 'social', disarankan: true, deskripsi: 'Posting pembaruan dan baca channel',
      petunjuk: 'Isi alamat MCP Slack dari pengaturan ruang kerjamu, lalu tekan Hubungkan.' },
    { id: 'notion', name: 'Notion', jenis: 'http', alamat: 'https://mcp.notion.com/mcp', warna: '#111111',
      kategori: 'mcp', disarankan: true, deskripsi: 'Halaman dan database' },
    { id: 'google-drive', name: 'Google Drive', jenis: 'drive', alamat: 'https://drivemcp.googleapis.com/mcp/v1', warna: '#34a853',
      kategori: 'lainnya', disarankan: true, deskripsi: 'Telusuri dan kelola berkas',
      petunjuk: 'Memakai tautan akun Google yang sudah ada di Pengaturan bagian Google Drive.' },
    { id: 'linear', name: 'Linear', jenis: 'http', alamat: 'https://mcp.linear.app/mcp', warna: '#5e6ad2',
      kategori: 'developer', disarankan: true, deskripsi: 'Issue, proyek, dan komentar' },
    { id: 'berkas-lokal', name: 'Berkas lokal', jenis: 'berkas', alamat: '', warna: '#0e7c86',
      kategori: 'lainnya', deskripsi: 'Baca dan tulis berkas di folder yang kamu izinkan' },
    { id: 'github', name: 'GitHub', jenis: 'http', alamat: 'https://api.githubcopilot.com/mcp/', warna: '#24292f',
      kategori: 'developer', deskripsi: 'Repo, issue, dan pull request' },
    { id: 'exa', name: 'Exa', jenis: 'http', alamat: 'https://mcp.exa.ai/mcp', warna: '#1f4cff',
      kategori: 'mcp', deskripsi: 'Pencarian web dan isi halaman' },
    { id: 'vercel', name: 'Vercel', jenis: 'http', alamat: 'https://mcp.vercel.com', warna: '#000000',
      kategori: 'developer', deskripsi: 'Proyek, deployment, dan log' },
    { id: 'sentry', name: 'Sentry', jenis: 'http', alamat: 'https://mcp.sentry.dev/mcp', warna: '#362d59',
      kategori: 'developer', deskripsi: 'Error dan issue untuk diperiksa' },
    { id: 'atlassian', name: 'Jira dan Confluence', jenis: 'http', alamat: 'https://mcp.atlassian.com/v1/mcp', warna: '#0052cc',
      kategori: 'developer', deskripsi: 'Issue Jira dan halaman Confluence' },
    { id: 'asana', name: 'Asana', jenis: 'http', alamat: 'https://mcp.asana.com/v2/mcp', warna: '#f06a6a',
      kategori: 'lainnya', deskripsi: 'Tugas dan proyek Asana' },
    { id: 'monday', name: 'monday.com', jenis: 'http', alamat: 'https://mcp.monday.com/mcp', warna: '#ff3d57',
      kategori: 'marketing', deskripsi: 'Board dan item monday.com' },
    { id: 'clickup', name: 'ClickUp', jenis: 'http', alamat: 'https://mcp.clickup.com/mcp', warna: '#7b68ee',
      kategori: 'lainnya', deskripsi: 'Tugas dan dokumen ClickUp' },
    { id: 'cloudflare', name: 'Cloudflare', jenis: 'http', alamat: 'https://mcp.cloudflare.com/mcp', warna: '#f38020',
      kategori: 'developer', deskripsi: 'Zona, DNS, dan layanan Cloudflare' },
    { id: 'hugging-face', name: 'Hugging Face', jenis: 'http', alamat: 'https://huggingface.co/mcp', warna: '#ff9d00',
      kategori: 'mcp', deskripsi: 'Model, dataset, dan Spaces' },
    { id: 'neon', name: 'Neon', jenis: 'http', alamat: 'https://mcp.neon.tech/mcp', warna: '#00e599',
      kategori: 'developer', deskripsi: 'Database Postgres Neon' },
    { id: 'posthog', name: 'PostHog', jenis: 'http', alamat: 'https://mcp.posthog.com/mcp', warna: '#1d4aff',
      kategori: 'analytics', deskripsi: 'Analitik produk dan feature flag' },
    { id: 'zapier', name: 'Zapier', jenis: 'http', alamat: 'https://mcp.zapier.com/api/mcp/mcp', warna: '#ff4f00',
      kategori: 'marketing', deskripsi: 'Otomasi antar aplikasi lewat Zapier' }
  ];
  function katalogById(id) {
    return KATALOG.find((k) => k.id === id) || null;
  }
  function pluginDariKatalog(k) {
    return {
      name: k.name, jenis: k.jenis, perintah: '', argumen: '',
      alamat: k.alamat || '', folder: '', enabled: true, katalogId: k.id
    };
  }

  /* Satu kotak tempel (1.0.74) mengikuti Add server MausBot:
   * terima URL MCP, perintah claude mcp add, atau blok JSON
   * mcpServers. Hasilnya daftar plugin siap simpan beserta
   * variabel lingkungannya. Rahasia dari tempelan hanya
   * berjalan ke vault proses utama, tidak disimpan di state. */
  function namaDariAlamat(alamat) {
    try {
      const host = new URL(alamat).hostname.replace(/^mcp\./, '').replace(/^www\./, '');
      const inti = host.split('.')[0] || 'Plugin';
      return inti.charAt(0).toUpperCase() + inti.slice(1);
    } catch (err) { return 'Plugin'; }
  }
  function pluginDariObjek(nama, cfg) {
    if (!cfg || typeof cfg !== 'object') return null;
    const env = {};
    if (cfg.env && typeof cfg.env === 'object') {
      Object.keys(cfg.env).forEach((k) => { env[k] = String(cfg.env[k]); });
    }
    if (cfg.headers && typeof cfg.headers === 'object') {
      Object.keys(cfg.headers).forEach((k) => {
        env['HEADER_' + k.toUpperCase().replace(/[^A-Z0-9]/g, '_')] = String(cfg.headers[k]);
      });
    }
    const alamat = teks(cfg.url || cfg.alamat || cfg.endpoint);
    if (alamat) {
      return { plugin: { name: teks(nama) || namaDariAlamat(alamat), jenis: 'http',
        perintah: '', argumen: '', alamat, folder: '', enabled: true, katalogId: '' }, env };
    }
    const perintah = teks(cfg.command || cfg.perintah);
    if (perintah) {
      const argumen = Array.isArray(cfg.args)
        ? cfg.args.map((a) => (/\s/.test(String(a)) ? '"' + String(a) + '"' : String(a))).join(' ')
        : teks(cfg.argumen);
      return { plugin: { name: teks(nama) || perintah, jenis: 'stdio',
        perintah, argumen, alamat: '', folder: '', enabled: true, katalogId: '' }, env };
    }
    return null;
  }
  function parseTempelan(isi) {
    const t = String(isi || '').trim();
    if (!t) return { ok: false, galat: 'Tempel dulu URL MCP, perintah claude mcp add, atau blok JSON mcpServers.' };
    if (/^https?:\/\/\S+$/.test(t)) {
      const satu = pluginDariObjek('', { url: t });
      const cek = validasiPlugin(satu.plugin);
      if (!cek.ok) return cek;
      return { ok: true, daftar: [satu] };
    }
    if (/^claude\s+mcp\s+add\b/.test(t)) {
      const token = parseArgumen(t.replace(/^claude\s+mcp\s+add\s*/, ''));
      const env = {};
      let transport = '';
      const sisa = [];
      for (let i = 0; i < token.length; i += 1) {
        const tk = token[i];
        if (tk === '--') { sisa.push.apply(sisa, token.slice(i + 1)); break; }
        if (tk === '--transport' || tk === '-t') { transport = token[i + 1] || ''; i += 1; continue; }
        if (tk.startsWith('--transport=')) { transport = tk.slice(12); continue; }
        if (tk === '-e' || tk === '--env') {
          const pasangan = token[i + 1] || '';
          const pisah = pasangan.indexOf('=');
          if (pisah > 0) env[pasangan.slice(0, pisah)] = pasangan.slice(pisah + 1);
          i += 1; continue;
        }
        if (tk === '-H' || tk === '--header') {
          const pasangan = token[i + 1] || '';
          const pisah = pasangan.indexOf(':');
          if (pisah > 0) {
            env['HEADER_' + pasangan.slice(0, pisah).trim().toUpperCase().replace(/[^A-Z0-9]/g, '_')] =
              pasangan.slice(pisah + 1).trim();
          }
          i += 1; continue;
        }
        if (tk === '-s' || tk === '--scope') { i += 1; continue; }
        sisa.push(tk);
      }
      if (sisa.length < 2) {
        return { ok: false, galat: 'Perintah claude mcp add belum lengkap. Bentuknya: claude mcp add nama -- perintah argumen, atau claude mcp add --transport http nama https://alamat/mcp' };
      }
      const nama = sisa[0];
      const rest = sisa.slice(1);
      let satu = null;
      if (/^https?:\/\//.test(rest[0]) || transport === 'http' || transport === 'sse') {
        satu = pluginDariObjek(nama, { url: rest[0] });
      } else {
        satu = { plugin: { name: nama, jenis: 'stdio', perintah: rest[0],
          argumen: rest.slice(1).map((a) => (/\s/.test(a) ? '"' + a + '"' : a)).join(' '),
          alamat: '', folder: '', enabled: true, katalogId: '' }, env: {} };
      }
      if (!satu) return { ok: false, galat: 'Perintah itu tidak terbaca. Periksa lagi tempelannya.' };
      Object.assign(satu.env, env);
      const cek = validasiPlugin(satu.plugin);
      if (!cek.ok) return cek;
      return { ok: true, daftar: [satu] };
    }
    let data = null;
    try { data = JSON.parse(t); } catch (err) { data = null; }
    if (data && typeof data === 'object') {
      const peta = data.mcpServers && typeof data.mcpServers === 'object'
        ? data.mcpServers : null;
      const daftar = [];
      if (peta) {
        Object.keys(peta).forEach((nama) => {
          const satu = pluginDariObjek(nama, peta[nama]);
          if (satu) daftar.push(satu);
        });
      } else {
        const satu = pluginDariObjek(data.name || '', data);
        if (satu) daftar.push(satu);
      }
      if (!daftar.length) {
        return { ok: false, galat: 'JSON terbaca, isinya belum berbentuk mcpServers dengan url atau command.' };
      }
      for (const satu of daftar) {
        const cek = validasiPlugin(satu.plugin);
        if (!cek.ok) return cek;
      }
      return { ok: true, daftar };
    }
    return { ok: false, galat: 'Tempelan belum dikenali. Tempel URL MCP, perintah claude mcp add, atau blok JSON mcpServers.' };
  }
  function envKeTeks(env) {
    return Object.keys(env || {}).map((k) => k + '=' + env[k]).join('\n');
  }
  /* Server yang meminta masuk OAuth menjawab 401 atau 403.
   * Statusnya Perlu masuk, tombol Masuk membuka browser
   * sistem, mengikuti Needs sign in pada MausBot. */
  function deteksiPerluMasuk(pesan) {
    return /HTTP 401|HTTP 403|unauthorized|forbidden|oauth|sign in|needs sign|perlu masuk/i
      .test(String(pesan || ''));
  }

  return {
    MAKS_LOG, JENIS, KATALOG, KATEGORI_APLIKASI, katalogById, pluginDariKatalog,
    parseTempelan, envKeTeks, deteksiPerluMasuk,
    parseArgumen, parseEnv, validasiPlugin,
    normalisasiTool, normalisasiPlugin,
    toolPengubah, pluginUntukAgent, konteksTool, hashKonteks,
    parsePermintaanTool, cariToolBerizin,
    namaFungsi, toolUntukProvider, cariToolDariFungsi,
    hasilToolTeks, BATAS_PUTARAN_TOOL_API, ringkasHasilTool,
    laporanSementaraTool, putaranToolApi, buatPenjagaBatasTool, tambahLog, normalisasiPersetujuan, ringkasArgumen
  };
});
