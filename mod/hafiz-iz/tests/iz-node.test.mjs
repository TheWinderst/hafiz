// hafiz-iz'in Node ile koşan kısa sınaması: modun çalışma ortamı (claude-code) gerekmez.
// Mod kodu geçici klasöre kopyalanır, 'claude-code' paketinin yerine küçük bir taklit konur.
// Modun asıl sınamaları (gerçek çalışma ortamında): `claude plugin test mod/hafiz-iz`.
// Node bu sürümde TypeScript'i doğrudan çalıştıramıyorsa testler atlanır.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const MOD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const atla = process.features.typescript ? false : 'Node bu sürümde TypeScript dosyası çalıştıramıyor';

const TAKLIT = `export async function update($, ref, fn, secenek) {
  const { value } = await $.state.get(ref);
  await $.state.set({ ...ref, value: fn(value), ...secenek });
}
`;

async function yukle() {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'hafiz-iz-'));
  fs.writeFileSync(path.join(kok, 'package.json'), '{"type":"module"}\n');
  fs.mkdirSync(path.join(kok, 'node_modules', 'claude-code'), { recursive: true });
  fs.writeFileSync(path.join(kok, 'node_modules', 'claude-code', 'package.json'), '{"name":"claude-code","type":"module","main":"index.js"}\n');
  fs.writeFileSync(path.join(kok, 'node_modules', 'claude-code', 'index.js'), TAKLIT);
  fs.mkdirSync(path.join(kok, 'hooks'));
  fs.mkdirSync(path.join(kok, 'types'));
  fs.copyFileSync(path.join(MOD, 'hooks', 'register.ts'), path.join(kok, 'hooks', 'register.ts'));
  fs.copyFileSync(path.join(MOD, 'types', 'index.d.ts'), path.join(kok, 'types', 'index.d.ts'));
  return { kok, modul: await import(pathToFileURL(path.join(kok, 'hooks', 'register.ts')).href) };
}

// Motorun yerini tutan küçük ortam: olaylar modun kancasından geçer, alttaki iş olduğu gibi döner.
function ortam(register, ortamDegiskenleri = {}, envHata = false) {
  const kancalar = new Map();
  register((ad, kanca) => kancalar.set(ad, kanca));
  const durum = new Map();
  const yazimlar = [];
  let saat = 1_700_000_000_000;
  const $ = {
    state: {
      get: async (ref) => ({ value: durum.get(ref.key) }),
      set: async (e) => { durum.set(e.key, e.value); yazimlar.push({ key: e.key, lasts: e.lasts }); },
    },
    clock: { now: async () => (saat += 1000) },
    env: { get: async (ad) => { if (envHata) throw new Error('env yok'); return ortamDegiskenleri[ad]; } },
  };
  const cagir = (ad, e, taban) => kancalar.get(ad)($, e, async (x) => taban(x));
  const taban = { sections: [{ id: 'taban', text: 'taban metin', scope: 'shared' }] };
  return {
    yaz: (text, ek = {}) => cagir('prompt.submit', { text, ...ek }, (x) => ({ text: x.text })),
    arac: (girdi) => cagir('tool.call', girdi, () => ({ result: {} })),
    kisalt: () => cagir('session.compact', { trigger: 'manual', messages: [] }, () => ({ messages: [] })),
    olustur: () => cagir('prompt.compose', {}, () => ({ sections: [...taban.sections] })),
    iz: () => durum.get('iz'),
    yazimlar,
  };
}

const sonBolum = async (o) => (await o.olustur()).sections.at(-1);

test('etiket ayarsızken başlık nötr: "Kullanıcının son mesajları"', { skip: atla }, async () => {
  const { kok, modul } = await yukle();
  try {
    const o = ortam(modul.register);
    await o.yaz('ilk mesaj');
    await o.arac({ tool: 'TodoWrite', todos: [{ content: 'bir', status: 'in_progress', activeForm: 'bir' }] });
    await o.kisalt();
    const bolum = await sonBolum(o);
    assert.equal(bolum.id, 'hafiz-iz:iz');
    assert.equal(bolum.scope, 'session');
    assert.match(bolum.text, /Kullanıcının son mesajları \(yeni → eski\):/);
    assert.match(bolum.text, /\[>\] bir/);
    assert.match(bolum.text, /ilk mesaj/);
    assert.doesNotMatch(bolum.text, /Son mesajlar \(/);
  } finally { fs.rmSync(kok, { recursive: true, force: true }); }
});

test('etiket ayarlıyken başlıkta görünür; boşlukları toplanır, 60 karaktere kesilir', { skip: atla }, async () => {
  const { kok, modul } = await yukle();
  try {
    const o = ortam(modul.register, { HAFIZ_KULLANICI_ETIKETI: '  Ayşe   Örnek ' + 'x'.repeat(100) });
    await o.yaz('ilk mesaj');
    await o.kisalt();
    const metin = (await sonBolum(o)).text;
    const baslik = metin.split('\n').find((s) => s.startsWith('Son mesajlar ('));
    assert.ok(baslik, 'etiketli başlık yok');
    assert.ok(baslik.startsWith('Son mesajlar (Ayşe Örnek x'));
    assert.equal(baslik.length, 'Son mesajlar ('.length + 60 + '; yeni → eski):'.length);
    assert.doesNotMatch(metin, /Kullanıcının son mesajları/);
  } finally { fs.rmSync(kok, { recursive: true, force: true }); }
});

test('boş etiket ya da okunamayan ortam değişkeni nötr başlığa döner', { skip: atla }, async () => {
  const { kok, modul } = await yukle();
  try {
    for (const o of [ortam(modul.register, { HAFIZ_KULLANICI_ETIKETI: '   ' }), ortam(modul.register, {}, true)]) {
      await o.yaz('ilk mesaj');
      await o.kisalt();
      assert.match((await sonBolum(o)).text, /Kullanıcının son mesajları \(yeni → eski\):/);
    }
  } finally { fs.rmSync(kok, { recursive: true, force: true }); }
});

test('compact öncesi bölüm eklenmez; sır kalıpları maskelenir; her yazım konuşmaya bağlı', { skip: atla }, async () => {
  const { kok, modul } = await yukle();
  try {
    const o = ortam(modul.register);
    assert.equal((await o.yaz('/compact')).text, '/compact');
    assert.equal(o.iz(), undefined);
    await o.yaz('anahtar sk-abcdefghijklmnopqrstuv1234 ve password: hunter2 kalsın');
    assert.deepEqual((await o.olustur()).sections.map((s) => s.id), ['taban']);
    await o.kisalt();
    const metin = (await sonBolum(o)).text;
    assert.doesNotMatch(metin, /hunter2|sk-abcdefghijkl/);
    assert.match(metin, /\[gizli\]/);
    assert.ok(o.yazimlar.length >= 2);
    for (const y of o.yazimlar) assert.deepEqual(y, { key: 'iz', lasts: 'transcript' });
  } finally { fs.rmSync(kok, { recursive: true, force: true }); }
});

test('mesajlar 12 ile sınırlanır ve toplam metin 8000 karakteri aşmaz', { skip: atla }, async () => {
  const { kok, modul } = await yukle();
  try {
    const o = ortam(modul.register);
    for (let i = 1; i <= 14; i++) await o.yaz(`M${String(i).padStart(2, '0')} ` + 'k'.repeat(1400));
    assert.equal(o.iz().mesajlar.length, 12);
    await o.kisalt();
    const metin = (await sonBolum(o)).text;
    assert.ok(metin.length <= 8000);
    assert.ok(metin.includes('M14 '));
    assert.ok(!metin.includes('M01 '));
    assert.ok(metin.indexOf('M14 ') < metin.indexOf('M13 '));
  } finally { fs.rmSync(kok, { recursive: true, force: true }); }
});
