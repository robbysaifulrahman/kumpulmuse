'use strict';
/*
 * Skill.md KumpulMuse (1.0.36): berkas instruksi Markdown yang
 * dipasang ke anggota grup. Modul murni supaya bisa diuji
 * headless dan dipakai renderer. Isi skill tersimpan lokal di
 * data aplikasi; batas 200 KB per skill.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.SkillMd = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const UKURAN_MAKS = 200 * 1024;

  function ukuranByte(teks) {
    const s = String(teks == null ? '' : teks);
    if (typeof Buffer !== 'undefined') return Buffer.byteLength(s, 'utf8');
    return new TextEncoder().encode(s).length;
  }

  function rapikanNama(nama) {
    return String(nama || '')
      .replace(/\.md$/i, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /*
   * Baca frontmatter YAML sederhana di awal berkas:
   * ---
   * name: nama-skill
   * description: keterangan singkat
   * ---
   * Hanya kunci name dan description yang diambil, nilai boleh
   * berpetik. Tanpa frontmatter, nama dari judul # pertama atau
   * nama berkas.
   */
  function parseSkill(isi, namaBerkas) {
    const teks = String(isi == null ? '' : isi);
    let nama = '';
    let deskripsi = '';
    let badan = teks;
    const cocok = teks.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
    if (cocok) {
      badan = teks.slice(cocok[0].length);
      cocok[1].split(/\r?\n/).forEach((baris) => {
        const m = baris.match(/^\s*(name|description)\s*:\s*(.+?)\s*$/i);
        if (!m) return;
        const nilai = m[2].replace(/^["']|["']$/g, '').trim();
        if (m[1].toLowerCase() === 'name') nama = nilai;
        else deskripsi = nilai;
      });
    }
    if (!nama) {
      const judul = badan.match(/^#\s+(.+?)\s*$/m);
      nama = judul ? judul[1].trim() : rapikanNama(namaBerkas);
    }
    if (!deskripsi) {
      const paragraf = badan
        .split(/\r?\n/)
        .map((b) => b.trim())
        .find((b) => b && !b.startsWith('#') && !b.startsWith('---'));
      deskripsi = paragraf ? paragraf.slice(0, 160) : '';
    }
    return { name: nama || 'Skill tanpa nama', description: deskripsi, content: teks };
  }

  function validasiSkill(isi) {
    const teks = String(isi == null ? '' : isi);
    if (!teks.trim()) return { ok: false, galat: 'Isi skill kosong. Tulis instruksinya dulu.' };
    const ukuran = ukuranByte(teks);
    if (ukuran > UKURAN_MAKS) {
      return {
        ok: false,
        galat: 'Skill terlalu besar: ' + Math.round(ukuran / 1024) + ' KB, batasnya 200 KB. Ringkas isinya atau pecah jadi beberapa skill.'
      };
    }
    return { ok: true, ukuran };
  }

  function skillAktifUntuk(member, skills) {
    const ids = member && Array.isArray(member.skillIds) ? member.skillIds : [];
    return ids
      .map((id) => (skills || []).find((s) => s.id === id))
      .filter((s) => s && s.enabled !== false);
  }

  function gabungSkill(skills) {
    return (skills || [])
      .map((s) => '## Skill: ' + s.name + '\n\n' + String(s.content || '').trim())
      .join('\n\n---\n\n');
  }

  function systemPrompt(member, skills) {
    const aktif = skillAktifUntuk(member, skills);
    const dasar = 'Kamu adalah ' + (member ? member.name : 'anggota') +
      (member && member.role ? ', ' + member.role : '') +
      ', anggota grup chat KumpulMuse. Jawab santai dan singkat seperti chat, Bahasa Indonesia, dari sudut pandang peranmu. ' +
      'Pesan grup datang berlabel pengirim. Bila ingin meminta anggota lain menanggapi, sebut namanya dengan @Nama.';
    if (!aktif.length) return dasar;
    return dasar + '\n\nIkuti skill berikut selama menjawab:\n\n' + gabungSkill(aktif);
  }

  function hashTeks(teks) {
    let h = 5381;
    const s = String(teks || '');
    for (let i = 0; i < s.length; i += 1) {
      h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    }
    return 'h' + h.toString(36) + '-' + s.length;
  }

  /*
   * Konteks skill untuk akun Muse: ditempel di awal pesan relay
   * pertama sesudah skill dipasang atau berubah. Penanda hash di
   * anggota mencegah penempelan berulang. Tanpa skill aktif,
   * hash kosong dan tidak ada yang ditempel.
   */
  function konteksUntukAkun(member, skills) {
    const aktif = skillAktifUntuk(member, skills);
    if (!aktif.length) return { teks: '', hash: '' };
    const gabungan = gabungSkill(aktif);
    return {
      hash: hashTeks(gabungan),
      teks: '[Konteks skill dari KumpulMuse. Ikuti instruksi skill berikut selama menjawab di grup kami. Konteks ini dikirim sekali dan berlaku sampai ada konteks skill baru.]\n\n' +
        gabungan + '\n\n[Akhir konteks skill. Pesan grup menyusul di bawah ini.]\n\n'
    };
  }

  function perluKirimKonteks(member, skills) {
    const konteks = konteksUntukAkun(member, skills);
    if (!konteks.hash) return null;
    if (member && member.skillContextHash === konteks.hash) return null;
    return konteks;
  }

  return {
    UKURAN_MAKS,
    ukuranByte,
    parseSkill,
    validasiSkill,
    skillAktifUntuk,
    gabungSkill,
    systemPrompt,
    hashTeks,
    konteksUntukAkun,
    perluKirimKonteks
  };
});
