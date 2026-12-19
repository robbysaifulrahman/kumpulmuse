'use strict';
/* Uji Skill.md (1.0.36): frontmatter, batas ukuran, system prompt
 * anggota API, dan konteks sekali-kirim untuk akun Muse. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const SkillMd = require('../src/renderer/skill');

const denganFrontmatter = '---\nname: gaya-singkat\ndescription: "Jawab ringkas dan jelas"\n---\n\n# Gaya Singkat\n\nMaksimal dua kalimat.\n';
const terbaca = SkillMd.parseSkill(denganFrontmatter, 'apa-saja.md');
assert.strictEqual(terbaca.name, 'gaya-singkat');
assert.strictEqual(terbaca.description, 'Jawab ringkas dan jelas');

const tanpaFrontmatter = SkillMd.parseSkill('# Judul Skill\n\nIsi instruksi di sini.\n', 'nama-berkas.md');
assert.strictEqual(tanpaFrontmatter.name, 'Judul Skill');
assert.strictEqual(tanpaFrontmatter.description, 'Isi instruksi di sini.');

const dariBerkas = SkillMd.parseSkill('Isi tanpa judul.\n', 'skill-riset-pasar.md');
assert.strictEqual(dariBerkas.name, 'skill riset pasar');

assert.strictEqual(SkillMd.validasiSkill('').ok, false);
assert.strictEqual(SkillMd.validasiSkill('# Kecil\nIsi.').ok, true);
const terlaluBesar = '# Besar\n' + 'x'.repeat(SkillMd.UKURAN_MAKS);
const hasilBesar = SkillMd.validasiSkill(terlaluBesar);
assert.strictEqual(hasilBesar.ok, false);
assert.ok(hasilBesar.galat.includes('200 KB'));

const skills = [
  { id: 1, name: 'Satu', description: '', content: '# Satu\nInstruksi satu.', source: 'manual', enabled: true },
  { id: 2, name: 'Dua', description: '', content: '# Dua\nInstruksi dua.', source: 'upload', enabled: false },
  { id: 3, name: 'Tiga', description: '', content: '# Tiga\nInstruksi tiga.', source: 'manual', enabled: true }
];
const memberApi = { id: 9, name: 'ApiSatu', role: 'Custom · model-a', kind: 'api', skillIds: [1, 2, 3] };
const prompt = SkillMd.systemPrompt(memberApi, skills);
assert.ok(prompt.includes('Instruksi satu'));
assert.ok(prompt.includes('Instruksi tiga'));
assert.ok(!prompt.includes('Instruksi dua'), 'skill nonaktif tidak boleh ikut');

const memberMuse = { id: 1, name: 'Mate', role: 'Koordinator', kind: 'muse', skillIds: [1, 3], skillContextHash: '' };
const konteks = SkillMd.perluKirimKonteks(memberMuse, skills);
assert.ok(konteks && konteks.teks.includes('Instruksi satu') && konteks.hash);
memberMuse.skillContextHash = konteks.hash;
assert.strictEqual(SkillMd.perluKirimKonteks(memberMuse, skills), null, 'konteks sama tidak dikirim ulang');
// Skill berubah: hash beda, konteks dikirim lagi.
skills[0].content = '# Satu\nInstruksi satu versi baru.';
assert.ok(SkillMd.perluKirimKonteks(memberMuse, skills));
// Tanpa skill: tidak ada konteks.
assert.strictEqual(SkillMd.perluKirimKonteks({ id: 2, skillIds: [] }, skills), null);

// Pemasangan UI.
const appJs = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
assert.ok(html.includes('id="view-skill"') && html.includes('id="skill-upload"'), 'menu Skill dan upload harus ada');
assert.ok(html.includes('id="btn-akun-skill"') && html.includes('id="btn-akun-skill-ulang"'), 'tombol Atur skill dan Kirim ulang skill harus ada');
assert.ok(appJs.includes('prosesUploadSkill'), 'upload skill terpasang');
assert.ok(appJs.includes('promptSkill(null)'), 'buat skill manual terpasang');
assert.ok(appJs.includes('promptAturSkill'), 'pemasangan skill per anggota terpasang');
assert.ok(appJs.includes('teksDenganKonteksSkill(m, teksUntukSasaran(m))'), 'konteks skill akun Muse ditempel di ronde utama');
assert.ok(appJs.includes('SkillMd.systemPrompt(m, state.skills)'), 'system prompt anggota API memakai skill');


/* Humanizer bawaan (1.0.84): semua agent lama dan baru,
 * akun Muse dan Provider API, pilihan lepas dihormati. */
const dataLama = {
  members: [
    { id: 1, name: 'Mate', kind: 'muse', skillIds: [] },
    { id: 2, name: 'Ciora', kind: 'api', skillIds: [7] },
    { id: 3, name: 'Elsa', kind: 'muse', skillIds: [], humanizerDilepas: true }
  ],
  skills: [{ id: 7, name: 'Lain', content: '# Lain', enabled: true }]
};
SkillMd.pastikanHumanizer(dataLama);
assert.strictEqual(dataLama.skills[0].id, 'humanizer');
assert.strictEqual(dataLama.skills[0].bawaan, true);
assert.ok(dataLama.members[0].skillIds.includes('humanizer'), 'agent lama akun Muse dapat Humanizer');
assert.ok(dataLama.members[1].skillIds.includes('humanizer'), 'agent Provider API dapat Humanizer');
assert.ok(!dataLama.members[2].skillIds.includes('humanizer'), 'pilihan lepas dihormati');
SkillMd.pastikanHumanizer(dataLama);
assert.strictEqual(dataLama.skills.filter((x) => x.id === 'humanizer').length, 1, 'Humanizer tidak dobel');
assert.ok(!dataLama.members[2].skillIds.includes('humanizer'), 'lepas tetap sesudah normalisasi ulang');
const promptApi = SkillMd.systemPrompt(dataLama.members[1], dataLama.skills);
assert.ok(promptApi.includes('Tanpa dash panjang'), 'Humanizer ikut system prompt Provider API');
const konteksMuse = SkillMd.perluKirimKonteks(
  Object.assign({}, dataLama.members[0], { skillContextHash: '' }), dataLama.skills);
assert.ok(konteksMuse && konteksMuse.teks.includes('Langsung ke inti'), 'Humanizer ikut konteks relay akun Muse');
SkillMd.aturPilihanHumanizer(dataLama.members[0], false);
assert.strictEqual(dataLama.members[0].humanizerDilepas, true);
SkillMd.pastikanHumanizer(dataLama);
assert.ok(!dataLama.members[0].skillIds.includes('humanizer'), 'lepas dari menu Skill tidak dipasang lagi');
SkillMd.aturPilihanHumanizer(dataLama.members[0], true);
assert.ok(dataLama.members[0].skillIds.includes('humanizer'), 'pasang lagi dari menu Skill jalan');
assert.ok(!/[\u2014\u2013]/.test(SkillMd.HUMANIZER_ISI), 'isi Humanizer bebas dash panjang');
const agentJs = fs.readFileSync(path.join(__dirname, '../src/renderer/agent.js'), 'utf8');
assert.ok(agentJs.includes("skillIds: ['humanizer']"), 'agent baru langsung dapat Humanizer');
assert.ok(appJs.includes('SkillMd.pastikanHumanizer(state)'), 'normalisasi memasang Humanizer');
assert.ok(appJs.includes('aturPilihanHumanizer'), 'pilihan lepas per agent tersimpan');

console.log('SEMUA TES SKILL LOLOS: frontmatter name/description, fallback judul dan nama berkas, batas 200 KB, gabungan skill aktif saja, system prompt anggota API, konteks akun Muse sekali kirim per perubahan, UI upload/manual/atur/kirim ulang terpasang, Humanizer bawaan semua agent dan pilihan lepas dihormati.');
