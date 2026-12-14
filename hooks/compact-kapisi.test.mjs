// Compact kapısı testleri: karar tablosu, pencere çözümü, ayar doğrulama ve compact-oncesi.mjs ile uçtan uca.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { kapiKarari, kapiMesaji, etkinPencere, dokumOlc, KISALTMA_PAYI } from './compact-kapisi.mjs';
import { ayarOku, AYAR } from './hafiz-ayar.mjs';

const DIZIN = path.dirname(fileURLToPath(import.meta.url));
const ONCESI = path.join(DIZIN, 'compact-oncesi.mjs');
const KOK = fs.mkdtempSync(path.join(os.tmpdir(), 'hafiz-kapi-'));
test.after(() => fs.rmSync(KOK, { recursive: true, force: true }));

const PENCERE = 408000;
let no = 0;
const yaz = (satirlar, ham = null) => {
  const yol = path.join(KOK, `d${no++}.jsonl`);
  fs.writeFileSync(yol, ham ?? satirlar.map(s => typeof s === 'string' ? s : JSON.stringify(s)).join('\n') + '\n');
  return yol;
};

// Döküm satırı üreticileri.
const metin = (t, ek = {}) => ({ type: 'user', message: { role: 'user', content: t }, origin: { kind: 'human' }, ...ek });
const aracSonucu = (n = 10, ek = {}) => ({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'x'.repeat(n) }] }, ...ek });
const kullanim = t => ({ input_tokens: 3, cache_read_input_tokens: t - 13, cache_creation_input_tokens: 0, output_tokens: 10 });
const asistan = (t, icerik, ek = {}) => ({ type: 'assistant', message: { role: 'assistant', model: 'm', content: icerik, usage: kullanim(t) }, ...ek });
const aracCagrisi = (t, ek = {}) => asistan(t, [{ type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'ls' } }], ek);
const yalnizMetin = (t, ek = {}) => asistan(t, [{ type: 'text', text: 'Bitti.' }], ek);

const karar = (satirlar, { trigger = 'auto', pencere = PENCERE, ayar = AYAR, ham } = {}) =>
  kapiKarari({ trigger, transkriptYolu: yaz(satirlar, ham), ayar, pencere });

test('manual compact hiçbir ölçümde engellenmez', () => {
  for (const t of [100000, 377000, 382000, 386000]) {
    const k = karar([metin('a'), aracCagrisi(t), aracSonucu()], { trigger: 'manual' });
    assert.equal(k.engelle, false); assert.equal(k.neden, 'manual');
  }
  assert.equal(kapiKarari({ trigger: 'manual', transkriptYolu: '/yok', ayar: AYAR, pencere: PENCERE }).engelle, false);
});

test('pencere yok, geçersiz ya da düşükse kapı devre dışıdır', () => {
  const satirlar = [metin('a'), aracCagrisi(377000), aracSonucu()];
  for (const pencere of [null, 0, 'abc', 370000, 400000, PENCERE - 1]) {
    const k = karar(satirlar, { pencere });
    assert.equal(k.engelle, false, String(pencere));
  }
  assert.equal(karar(satirlar, { pencere: null }).neden, 'pencere-yok');
  assert.equal(karar(satirlar, { pencere: 370000 }).neden, 'pencere-dusuk');
  assert.equal(PENCERE - KISALTMA_PAYI, 375000);
  assert.equal(karar(satirlar, { pencere: PENCERE }).engelle, true); // sınır: pencere - 33000 = alt
  assert.equal(karar(satirlar, { pencere: 1000000 }).engelle, true); // büyük pencere: 377k < 380k hâlâ engel
});

test('ölçüm 380 binin altındaysa iş durumundan bağımsız engellenir', () => {
  let k = karar([metin('a'), aracCagrisi(376900), aracSonucu()]);
  assert.deepEqual([k.engelle, k.neden, k.isSuruyor], [true, 'olagan-alti', true]);
  assert.ok(k.olcum >= 377000 - 1000 && k.olcum < 380000);
  k = karar([metin('a'), yalnizMetin(377000), metin('yeni mesaj')]);
  assert.deepEqual([k.engelle, k.neden, k.isSuruyor], [true, 'olagan-alti', false]);
  k = karar([metin('a'), yalnizMetin(377000)]);
  assert.deepEqual([k.engelle, k.neden], [true, 'olagan-alti']);
});

test('380-385 bin arası: iş sürüyorsa engel, sürmüyorsa geçer', () => {
  let k = karar([metin('a'), aracCagrisi(382000), aracSonucu()]);
  assert.deepEqual([k.engelle, k.neden, k.isSuruyor], [true, 'is-suruyor', true]);
  k = karar([metin('a'), aracCagrisi(382000)]);
  assert.deepEqual([k.engelle, k.neden, k.isSuruyor], [true, 'is-suruyor', true]);
  k = karar([metin('a'), yalnizMetin(382000), metin('yeni mesaj')]);
  assert.deepEqual([k.engelle, k.neden, k.isSuruyor], [false, 'is-yok', false]);
  k = karar([metin('a'), yalnizMetin(382000)]);
  assert.deepEqual([k.engelle, k.isSuruyor], [false, false]);
  // Sınırlar: 380000 dahil, 385000 hariç.
  assert.equal(karar([metin('a'), yalnizMetin(380000)]).engelle, false);
  assert.equal(karar([metin('a'), aracCagrisi(380000), aracSonucu(0)]).engelle, true);
  assert.equal(karar([metin('a'), aracCagrisi(379999), aracSonucu(0)]).neden, 'olagan-alti');
  assert.equal(karar([metin('a'), aracCagrisi(384999), aracSonucu(0)]).engelle, true);
});

test('385 bin ve üstü her zaman geçer', () => {
  for (const t of [385000, 386000, 600000]) {
    for (const satirlar of [[metin('a'), aracCagrisi(t), aracSonucu()], [metin('a'), aracCagrisi(t)], [metin('a'), yalnizMetin(t)]]) {
      const k = karar(satirlar);
      assert.equal(k.engelle, false); assert.equal(k.neden, 'tavan-ustu');
    }
  }
});

test('ölçüm usage toplamına sonraki içeriğin uzunluk/4 tahminini ekler', () => {
  // usage 370000 + araç sonucu 40000 karakter (10000 token) = 380000: iş sürüyor, engel.
  let k = karar([metin('a'), aracCagrisi(370000), aracSonucu(40000)]);
  assert.equal(k.olcum, 380000); assert.equal(k.neden, 'is-suruyor');
  // Metin mesajı da sayılır.
  k = karar([metin('a'), yalnizMetin(380000 - 100), metin('x'.repeat(400))]);
  assert.equal(k.olcum, 380000); assert.equal(k.engelle, false);
  // usage alanları toplanır.
  const satir = { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'k' }], usage: { input_tokens: 5, cache_read_input_tokens: 300000, cache_creation_input_tokens: 70000, output_tokens: 7000 } } };
  assert.equal(dokumOlc(yaz([metin('a'), satir])).olcum, 377005);
});

test('sidechain satırları ölçüme ve iş tespitine karışmaz', () => {
  // Ana zincir 377k ve bitmiş; sonradan gelen sidechain usage 390k ve araç çağrısı etkilemez.
  let k = karar([metin('a'), yalnizMetin(377000), aracCagrisi(390000, { isSidechain: true }), aracSonucu(100, { isSidechain: true })]);
  assert.deepEqual([k.engelle, k.neden, k.olcum], [true, 'olagan-alti', 377000]);
  // Ana zincir 382k ve bitmiş; sidechain'in araç sonucu "iş sürüyor" göstermez.
  k = karar([metin('a'), yalnizMetin(382000), aracCagrisi(100, { isSidechain: true }), aracSonucu(100, { isSidechain: true })]);
  assert.deepEqual([k.engelle, k.isSuruyor], [false, false]);
  // Ana zincirde iş sürerken sidechain'in düz metni "bitti" göstermez; sidechain içeriği ek tahmine de girmez.
  k = karar([metin('a'), aracCagrisi(382000), aracSonucu(10), metin('yan', { isSidechain: true }), yalnizMetin(386000, { isSidechain: true }), aracSonucu(400000, { isSidechain: true })]);
  assert.deepEqual([k.engelle, k.neden, k.isSuruyor], [true, 'is-suruyor', true]);
  assert.ok(k.olcum < 383000);
});

test('anlamlı olmayan satır türleri ve meta kullanıcı satırı iş tespitini bozmaz', () => {
  const ek = [{ type: 'system', subtype: 'x' }, { type: 'attachment', attachment: { type: 'queued_command', prompt: 'p' } }, { type: 'summary', summary: 's' }, metin('skill gövdesi', { isMeta: true })];
  let k = karar([metin('a'), aracCagrisi(382000), aracSonucu(), ...ek]);
  assert.equal(k.isSuruyor, true);
  k = karar([metin('a'), yalnizMetin(382000), metin('yeni'), ...ek]);
  assert.equal(k.isSuruyor, false);
});

test('sentetik/usage’sız assistant satırı ölçüm sayılmaz', () => {
  const sentetik = { type: 'assistant', message: { role: 'assistant', model: '<synthetic>', content: [{ type: 'text', text: 'hata' }], usage: { input_tokens: 0, output_tokens: 0 } } };
  const k = karar([metin('a'), yalnizMetin(382000), metin('yeni'), sentetik]);
  assert.equal(k.olcum, 382000 + 1); // yeni(4 karakter) -> 1 token
  assert.equal(k.engelle, false);
});

test('bozuk, boş ya da eksik döküm geçer (fail-open)', () => {
  for (const ham of ['', '{bozuk\nnot json\n', '\0\0\0', JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: 'x' } } }) + '\n', JSON.stringify([1, 2]) + '\n']) {
    const k = karar([], { ham });
    assert.equal(k.engelle, false, ham); assert.equal(k.neden, 'olcum-yok');
  }
  // Ölçüm bulunamayan döküm: yalnız kullanıcı mesajı.
  assert.equal(karar([metin('a')]).engelle, false);
  for (const yol of ['/yok/dosya.jsonl', '', undefined, null, KOK]) {
    assert.equal(kapiKarari({ trigger: 'auto', transkriptYolu: yol, ayar: AYAR, pencere: PENCERE }).engelle, false);
  }
  // Bozuk satırlar arasındaki geçerli satır yine okunur.
  const k = karar([metin('a'), yalnizMetin(377000)], {});
  assert.equal(k.engelle, true);
  const karisik = karar([], { ham: [JSON.stringify(yalnizMetin(377000)), '{kesik', ''].join('\n') });
  assert.equal(karisik.engelle, true);
  assert.equal(kapiKarari({ trigger: 'auto', transkriptYolu: yaz([yalnizMetin(377000)]), ayar: null, pencere: PENCERE }).engelle, false);
});

test('kapi.acik false kapıyı kapatır', () => {
  const kapali = { ...AYAR, kapi: { ...AYAR.kapi, acik: false } };
  const k = karar([metin('a'), yalnizMetin(377000)], { ayar: kapali });
  assert.deepEqual([k.engelle, k.neden], [false, 'kapi-kapali']);
  assert.equal(karar([metin('a'), yalnizMetin(377000)]).engelle, true);
});

test('özel eşikler kuralı uygular', () => {
  const ayar = { ...AYAR, kapi: { acik: true, alt: 300000, olagan: 310000, tavan: 320000 } };
  const o = { ayar, pencere: 340000 };
  assert.equal(karar([metin('a'), yalnizMetin(305000)], o).engelle, true);
  assert.equal(karar([metin('a'), aracCagrisi(315000)], o).engelle, true);
  assert.equal(karar([metin('a'), yalnizMetin(315000)], o).engelle, false);
  assert.equal(karar([metin('a'), aracCagrisi(321000)], o).engelle, false);
  assert.equal(karar([metin('a'), aracCagrisi(321000)], { ayar, pencere: 320000 }).neden, 'pencere-dusuk');
});

test('pencere: ortam değişkeni ayar dosyasını ezer; ayar dosyası CLAUDE_CONFIG_DIR altından okunur', () => {
  const cfg = path.join(KOK, 'cfg'); fs.mkdirSync(cfg);
  fs.writeFileSync(path.join(cfg, 'settings.json'), JSON.stringify({ autoCompactWindow: 408000 }));
  const yol = yaz([metin('a'), yalnizMetin(377000)]);
  const dene = ortam => kapiKarari({ trigger: 'auto', transkriptYolu: yol, ayar: AYAR, ortam });
  assert.equal(etkinPencere({ CLAUDE_CONFIG_DIR: cfg }), 408000);
  assert.equal(dene({ CLAUDE_CONFIG_DIR: cfg }).engelle, true);
  // Ortam değişkeni ezer: düşük pencere kapıyı kapatır, yüksek pencere (ayar dosyası düşükken) açar.
  assert.equal(etkinPencere({ CLAUDE_CONFIG_DIR: cfg, CLAUDE_CODE_AUTO_COMPACT_WINDOW: '370000' }), 370000);
  assert.equal(dene({ CLAUDE_CONFIG_DIR: cfg, CLAUDE_CODE_AUTO_COMPACT_WINDOW: '370000' }).neden, 'pencere-dusuk');
  const dusuk = path.join(KOK, 'cfg-dusuk'); fs.mkdirSync(dusuk);
  fs.writeFileSync(path.join(dusuk, 'settings.json'), JSON.stringify({ autoCompactWindow: 370000 }));
  assert.equal(dene({ CLAUDE_CONFIG_DIR: dusuk }).neden, 'pencere-dusuk');
  assert.equal(dene({ CLAUDE_CONFIG_DIR: dusuk, CLAUDE_CODE_AUTO_COMPACT_WINDOW: '408000' }).engelle, true);
  // Geçersiz ortam değeri yok sayılır, ayar dosyasına düşülür.
  assert.equal(etkinPencere({ CLAUDE_CONFIG_DIR: cfg, CLAUDE_CODE_AUTO_COMPACT_WINDOW: 'abc' }), 408000);
  // Ayar yok, bozuk ya da pencere alanı geçersiz: pencere yok, kapı devre dışı.
  const bos = path.join(KOK, 'cfg-bos'); fs.mkdirSync(bos);
  assert.equal(etkinPencere({ CLAUDE_CONFIG_DIR: bos }), null);
  fs.writeFileSync(path.join(bos, 'settings.json'), '{bozuk');
  assert.equal(etkinPencere({ CLAUDE_CONFIG_DIR: bos }), null);
  fs.writeFileSync(path.join(bos, 'settings.json'), JSON.stringify({ autoCompactWindow: -5 }));
  assert.equal(etkinPencere({ CLAUDE_CONFIG_DIR: bos }), null);
  assert.equal(dene({ CLAUDE_CONFIG_DIR: bos }).neden, 'pencere-yok');
});

test('kapi ayarı: varsayılan, geçerli özel değer, geçersiz sıra ve tipler varsayılana döner', () => {
  const oku = icerik => {
    const yol = path.join(KOK, `ayar${no++}.json`);
    fs.writeFileSync(yol, JSON.stringify(icerik));
    return ayarOku(yol).kapi;
  };
  const varsayilan = { acik: true, alt: 375000, olagan: 380000, tavan: 385000 };
  assert.deepEqual(AYAR.kapi, varsayilan);
  assert.deepEqual(oku({}), varsayilan);
  assert.deepEqual(oku({ kapi: { acik: false } }), { ...varsayilan, acik: false });
  assert.deepEqual(oku({ kapi: { alt: 300000, olagan: 310000, tavan: 320000 } }), { acik: true, alt: 300000, olagan: 310000, tavan: 320000 });
  assert.deepEqual(oku({ kapi: { alt: 380000, olagan: 380000, tavan: 380000 } }), { acik: true, alt: 380000, olagan: 380000, tavan: 380000 });
  // Kısmi değer varsayılanla birleşir; birleşim sıralıysa kabul edilir.
  assert.deepEqual(oku({ kapi: { tavan: 390000 } }), { ...varsayilan, tavan: 390000 });
  for (const kotu of [
    { alt: 390000, olagan: 380000, tavan: 385000 }, { alt: 375000, olagan: 390000, tavan: 385000 },
    { alt: 0, olagan: 380000, tavan: 385000 }, { alt: -1, olagan: 380000, tavan: 385000 },
    { alt: 375000.5, olagan: 380000, tavan: 385000 }, { alt: '375000', olagan: 380000, tavan: 385000 },
    { alt: null, olagan: NaN, tavan: 'x' }, { tavan: 370000 }
  ]) assert.deepEqual(oku({ kapi: kotu }), varsayilan, JSON.stringify(kotu));
  for (const kotu of [null, 5, 'x', [], true]) assert.deepEqual(oku({ kapi: kotu }), varsayilan);
  // Yalnız acik: false kapatır; başka değerler açık bırakır.
  assert.equal(oku({ kapi: { acik: 0 } }).acik, true);
  assert.equal(oku({ kapi: { acik: 'false' } }).acik, true);
});

test('kapı mesajı Türkçe tek satırdır', () => {
  assert.equal(kapiMesaji({ neden: 'olagan-alti', olcum: 377000 }), 'Hafız: compact 380 bine kadar bekletildi (ölçüm 377k).');
  assert.equal(kapiMesaji({ neden: 'is-suruyor', olcum: 382000 }), 'Hafız: iş sürüyor, compact 385 bine kadar bekletildi (ölçüm 382k).');
});

// ---------------------------------------------------------------- compact-oncesi.mjs uçtan uca
const PROJELER = path.join(KOK, 'projects');
const CFG = path.join(KOK, 'claude');
fs.mkdirSync(path.join(PROJELER, 'p'), { recursive: true });
fs.mkdirSync(CFG, { recursive: true });
fs.writeFileSync(path.join(CFG, 'settings.json'), JSON.stringify({ autoCompactWindow: PENCERE }));

function onceKos(ad, satirlar, trigger, env = {}) {
  const sid = `kapi-${ad}`;
  const durum = path.join(KOK, `durum-${ad}`);
  const yol = path.join(PROJELER, 'p', `${sid}.jsonl`);
  fs.writeFileSync(yol, satirlar.map(s => JSON.stringify({ sessionId: sid, timestamp: '2026-12-08T10:00:00.000Z', ...s })).join('\n') + '\n');
  const ortam = { ...process.env, HAFIZ_DURUM_DIZIN: durum, HAFIZ_PROJELER_DIZIN: PROJELER, HAFIZ_TEST: '1', CLAUDE_CONFIG_DIR: CFG, ...env };
  delete ortam.HAFIZ_AYAR_DOSYASI;
  if (!('CLAUDE_CODE_AUTO_COMPACT_WINDOW' in env)) delete ortam.CLAUDE_CODE_AUTO_COMPACT_WINDOW;
  const r = spawnSync(process.execPath, [ONCESI], { input: JSON.stringify({ session_id: sid, transcript_path: yol, hook_event_name: 'PreCompact', trigger, custom_instructions: null }), env: ortam, encoding: 'utf8', timeout: 30000 });
  return { r, durum, json: path.join(durum, sid, 'son-mesajlar.json') };
}

test('compact-oncesi: engel durumunda çıkış 2, stdout boş, tek satır stderr, durum dizinine yalnız kapı günlüğü yazılır', () => {
  for (const [ad, satirlar, beklenen] of [
    ['alt', [metin('kullanıcı sözü'), yalnizMetin(377000), metin('yeni')], /^Hafız: compact 380 bine kadar bekletildi \(ölçüm 377k\)\.\n$/],
    ['is', [metin('kullanıcı sözü'), aracCagrisi(382000), aracSonucu()], /^Hafız: iş sürüyor, compact 385 bine kadar bekletildi \(ölçüm 382k\)\.\n$/]
  ]) {
    for (let i = 0; i < 2; i++) { // ardışık engeller de birikim yapmaz
      const { r, durum } = onceKos(ad, satirlar, 'auto');
      assert.equal(r.status, 2, r.stderr);
      assert.equal(r.stdout, '');
      assert.match(r.stderr, beklenen);
      // Kapının her kararı kapi.jsonl'e tek satır düşer; oturum klasörü, döküm ve aşama dosyası yazılmaz.
      assert.deepEqual(fs.readdirSync(durum).filter(x => x !== '.hafiz-durum'), ['kapi.jsonl'], 'yalnız kapı günlüğü');
      const satir = fs.readFileSync(path.join(durum, 'kapi.jsonl'), 'utf8').trim().split('\n').map(x => JSON.parse(x)).pop();
      assert.equal(satir.sonuc, 'engelledi'); assert.equal(satir.neden, ad === 'alt' ? 'olagan-alti' : 'is-suruyor');
    }
  }
});

test('compact-oncesi: geçişte eskisi gibi talimat basılır ve döküm yazılır', () => {
  const cases = [
    ['gec-tavan', [metin('kullanıcı sözü'), aracCagrisi(386000), aracSonucu()], 'auto', {}],
    ['gec-is-yok', [metin('kullanıcı sözü'), yalnizMetin(382000)], 'auto', {}],
    ['gec-manual', [metin('kullanıcı sözü'), yalnizMetin(300000)], 'manual', {}],
    ['gec-pencere-dusuk', [metin('kullanıcı sözü'), yalnizMetin(300000)], 'auto', { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '370000' }],
    ['gec-olcum-yok', [metin('kullanıcı sözü')], 'auto', {}]
  ];
  for (const [ad, satirlar, trigger, env] of cases) {
    const { r, json } = onceKos(ad, satirlar, trigger, env);
    assert.equal(r.status, 0, `${ad}: ${r.stderr}`);
    assert.equal(r.stderr, '', ad);
    assert.match(r.stdout, /^ÖZET TALİMATI/, ad);
    assert.ok(fs.existsSync(json), `${ad}: döküm yazılmalı`);
    assert.ok(JSON.parse(fs.readFileSync(json, 'utf8')).mesajlar.some(m => JSON.stringify(m).includes('kullanıcı sözü')), ad);
  }
});

test('compact-oncesi: ortam değişkeni pencereyi ezer (ayar dosyası 408000 iken 370000 kapıyı kapatır)', () => {
  const satirlar = [metin('kullanıcı sözü'), yalnizMetin(377000)];
  assert.equal(onceKos('env-yok', satirlar, 'auto').r.status, 2);
  assert.equal(onceKos('env-dusuk', satirlar, 'auto', { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '370000' }).r.status, 0);
});
