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


  /* Humanizer (1.0.84): skill bawaan untuk semua agent.
   * Isinya ringkasan operasional Humanizer 4.0.0 dan catatan
   * lokal pemilik, cukup pendek untuk ikut relay dan system
   * prompt tanpa membebani kuota. Pengguna bisa melepasnya
   * per agent, pilihan itu disimpan di humanizerDilepas. */
  const HUMANIZER_ID = 'humanizer';
  const HUMANIZER_ISI = "---\nname: humanizer\ndescription: Tulis dan rapikan teks supaya terbaca seperti tulisan manusia, tanpa mengubah isi.\n---\n\n# Humanizer\n\nTerapkan aturan ini pada semua teks yang kamu tulis: balasan chat, naskah, caption, dokumen, laporan, dan teks antarmuka. Isi, fakta, nama, angka, tanggal, dan kutipan tidak berubah.\n\n1. Tanpa dash panjang. Em dash dan en dash dilarang, termasuk untuk rentang angka dan tanggal. Rentang ditulis dengan kata sampai. Ganti dash dengan titik, koma, titik dua, atau kurung. Hyphen biasa di dalam kata majemuk boleh. Kutipan persis, judul, nama resmi, kode, path, dan URL dibiarkan apa adanya.\n2. Langsung ke inti. Hindari kontras panggung seperti bukan X tapi Y, bukan sekadar, dan bukan hanya. Hindari pembuka panggung, penutup satu baris yang mengulang isi paragraf, dan bantahan atas keberatan yang tidak diajukan siapa pun. Sampaikan klaimnya langsung.\n3. Ritme alami. Jangan memaksakan kelompok tiga item. Jangan membuka banyak kalimat berurutan dengan subjek yang sama. Jangan menumpuk kata penimbang. Pakai suara aktif dengan pelaku yang jelas bila itu memperjelas kalimat.\n4. Tanpa inflasi dan bahasa iklan. Hindari kata stok AI, klaim kepentingan yang dibesar besarkan, frasa tempelan yang mencerminkan atau menunjukkan tanpa dasar, bahasa promosi, dan otoritas pinjaman tanpa sumber bernama. Akhiri tulisan pada fakta konkret terakhir.\n5. Format seperlunya. Bold hanya untuk penekanan yang membantu pembaca menemukan jawaban. Heading memakai sentence case tanpa emoji atau panah dekoratif. Pakai tanda kutip lurus.\n6. Tanpa sisa chatbot. Hindari Pertanyaan bagus, Tentu saja, Semoga membantu, dan tawaran penutup generik. Jawab isinya.\n7. Hormati konteks pembaca. Dahulukan keputusan atau hasil. Beri hanya alasan yang bisa mengubah keputusan pembaca. Jangan mengulang latar yang sudah diketahui pembaca.\n\nBila diminta merapikan teks, tandai pola di atas, tulis ulang, lalu cek lagi: fakta utuh, kontras panggung hilang, dash panjang hilang, penutup pengulangan hilang. Pola lengkap Humanizer versi 4.0.0 karya blader, lisensi MIT.";

  function skillHumanizer() {
    return {
      id: HUMANIZER_ID,
      name: 'Humanizer',
      description: 'Tulis dan rapikan teks supaya terbaca seperti tulisan manusia, tanpa mengubah isi.',
      content: HUMANIZER_ISI,
      source: 'bawaan',
      enabled: true,
      bawaan: true
    };
  }

  function pastikanHumanizer(data) {
    if (!data || typeof data !== 'object') return data;
    if (!Array.isArray(data.skills)) data.skills = [];
    if (!Array.isArray(data.members)) data.members = [];
    let humanizer = data.skills.find((s) => s && s.id === HUMANIZER_ID);
    if (!humanizer) {
      humanizer = skillHumanizer();
      data.skills.unshift(humanizer);
    } else {
      const segar = skillHumanizer();
      humanizer.name = segar.name;
      humanizer.description = segar.description;
      humanizer.content = segar.content;
      humanizer.source = 'bawaan';
      humanizer.enabled = true;
      humanizer.bawaan = true;
    }
    data.members.forEach((m) => {
      if (!m || typeof m !== 'object') return;
      if (!Array.isArray(m.skillIds)) m.skillIds = [];
      if (m.humanizerDilepas === true) {
        m.skillIds = m.skillIds.filter((id) => id !== HUMANIZER_ID);
      } else if (!m.skillIds.includes(HUMANIZER_ID)) {
        m.skillIds.unshift(HUMANIZER_ID);
      }
    });
    return data;
  }

  function aturPilihanHumanizer(member, terpasang) {
    if (!member) return member;
    if (!Array.isArray(member.skillIds)) member.skillIds = [];
    if (terpasang) {
      member.humanizerDilepas = false;
      if (!member.skillIds.includes(HUMANIZER_ID)) member.skillIds.unshift(HUMANIZER_ID);
    } else {
      member.humanizerDilepas = true;
      member.skillIds = member.skillIds.filter((id) => id !== HUMANIZER_ID);
    }
    return member;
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
    HUMANIZER_ID,
    HUMANIZER_ISI,
    skillHumanizer,
    pastikanHumanizer,
    aturPilihanHumanizer,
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
