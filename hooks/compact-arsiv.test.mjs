// Karar arşivi, övgü ayıklama, şişen özet geri bildirimi ve yarım kalmış geçici dosya temizliği (24.12.2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DIZIN = path.dirname(fileURLToPath(import.meta.url));
const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'compact-arsiv-'));
process.env.HAFIZ_DURUM_DIZIN = kok;
process.env.HAFIZ_TEST = '1';
const O = await import('./compact-ortak.mjs');
const C = await import('../codex/hooks/codex-ortak.mjs');
test.after(() => fs.rmSync(kok, { recursive: true, force: true }));
const zaman = i => new Date(Date.UTC(2026, 0, 1) + i * 60000).toISOString();
const mesaj = (i, metin, rol) => ({ zaman: zaman(i), metin, ...(rol ? { rol } : {}) });

test('150 devirde basılan listeden düşen her kullanıcı kararı arşivde birebir durur', () => {
  const sid = 'uzun';
  const hepsi = [];
  for (let d = 0; d < 150; d++) {
    const kararlar = [0, 1, 2].map(k => `Bölüm ${d} parça ${k} için kırmızı kapı asla kullanılmasın.`);
    hepsi.push(...kararlar);
    O.durumYaz(sid, 'auto', { mesajlar: kararlar.map((m, k) => mesaj(d * 10 + k, m)).reverse(), skiller: [] });
  }
  const v = O.durumOku(sid);
  assert.ok(v.iz.kararlar.length <= 120);
  const metin = fs.readFileSync(O.kararArsiviYolu(sid), 'utf8');
  const eksik = hepsi.filter(k => !metin.includes(k));
  assert.deepEqual(eksik, []);
  const a = O.arsivOku(O.kararArsiviYolu(sid));
  assert.equal(a.kararlar.length, 450);
  assert.ok(a.kararlar[0].zaman < a.kararlar.at(-1).zaman, 'eskiden yeniye');
  for (const m of [[1, 2, 3].map(i => O.parcaMetni(i, v, sid)).join('\n'), C.geriBasimMetni(v, sid)]) assert.ok(m.includes(O.kararArsiviYolu(sid)) && m.includes('450'));
  assert.ok(Buffer.byteLength(C.geriBasimMetni(v, sid)) <= C.EK_BAGLAM_BAYT_GUVENLI);
  const once = fs.readFileSync(O.kararArsiviYolu(sid), 'utf8');
  O.kararArsivle(sid, v.iz);
  assert.equal(fs.readFileSync(O.kararArsiviYolu(sid), 'utf8'), once, 'aynı iz ikinci kez eklenmez');
});

test('arşiv satır tavanını aşmaz, sır maskelenir, kısa oturumda önsöze satır eklenmez', () => {
  const sid = 'tavan';
  O.kararArsivle(sid, { kararlar: Array.from({ length: 3000 }, (_, i) => mesaj(i, `Kural ${i}: bu dosyaya asla dokunma.`)) });
  assert.equal(O.arsivOku(O.kararArsiviYolu(sid)).kararlar.length, O.ARSIV.satir);
  const k = 'kisa';
  const v = O.durumYaz(k, 'auto', { mesajlar: [mesaj(1, 'Anahtar password=Example12345678 asla paylaşma.')], skiller: [] });
  assert.doesNotMatch(fs.readFileSync(O.kararArsiviYolu(k), 'utf8'), /Example12345678/);
  assert.ok(!O.parcaMetni(1, v, k).includes('karar-arsivi.md'));
});

test('iyi dilek ve övgü karar sayılmaz, gerçek istek sayılır', () => {
  for (const c of ['helal olsun kanka', 'Kolay gelsin.', 'geçmiş olsun', 'Bilgin olsun.', 'eline sağlık, afiyet olsun']) assert.deepEqual(O.kararCumleleri(c), [], c);
  for (const c of ['oyun zorlamamali biz kesfetmeliyiz konusmalar dogal degil', 'Bu ekranda sağ panel açılmamalı.', 'bunu istemiyorum', 'Arka plan siyah olsun.', 'Helal olsun ama düğme mavi olsun.']) assert.equal(O.kararCumleleri(c).length, 1, c);
});

test('eski sürümün sakladığı övgü sonraki kayıtta listeden ve arşivden çıkar, yanındaki karar kalır', () => {
  const sid = 'eski-ovgu';
  O.durumYaz(sid, 'auto', { mesajlar: [mesaj(5, 'Devam et.')], skiller: [], iz: { kararlar: [mesaj(1, 'Ooo baba durmuyorsun ya, helal olsun.'), mesaj(2, 'Kapı mavi olsun.')] } });
  fs.unlinkSync(O.kararArsiviYolu(sid)); // eski sürümde arşiv yoktu, yalnız durum kaydı vardı
  const v = O.durumYaz(sid, 'auto', { mesajlar: [mesaj(9, 'Sırada ne var.')], skiller: [] });
  const m = O.arsivOku(O.kararArsiviYolu(sid)).kararlar.map(x => x.metin);
  assert.deepEqual(m, ['Kapı mavi olsun.']);
  assert.deepEqual(v.iz.kararlar.map(x => x.metin), m);
});

const arsivle = (sid, metinler) => { O.durumYaz(sid, 'auto', { mesajlar: metinler.map((m, i) => mesaj(i, m)).reverse(), skiller: [] }); return O.arsivOku(O.kararArsiviYolu(sid)).kararlar.map(x => x.metin); };

test('övgüyle başlayan ya da övgü kalıbına benzeyen gerçek karar kayda geçer', () => {
  const uzun = 'Helal olsun kanka ' + 'bu ekran çok güzel '.repeat(18) + 've ödeme sayfasına asla dokunma';
  const l = ['Helal olsun "Kaydet" düğmesi her zaman altta kalsın.', uzun, 'Soldaki sekmenin adı geçmiş olsun.', 'Varsayılan kategori sağlık olsun.', 'Cevapların sonunda kolay gelsin de.'];
  const a = arsivle('ovgu-karar', l);
  for (const m of l.slice(0, 4)) assert.ok(a.includes(m), m);
  const b = O.parcaMetni(1, { ...O.durumOku('ovgu-karar'), mesajlar: [] }, 'ovgu-karar') + O.izMetni(O.durumOku('ovgu-karar').iz, 6000);
  assert.ok(b.includes('asla dokunma'), 'basılan kısa halde karar görünür');
  assert.ok(O.kararKisa(uzun).length <= 325);
  // Eski sürümün kestiği kayıt tam hali gelince iki kez durmaz.
  O.kararArsivle('kesik', { kararlar: [mesaj(1, uzun.slice(0, 319) + '…')] });
  O.kararArsivle('kesik', { kararlar: [mesaj(1, uzun)] });
  assert.deepEqual(O.arsivOku(O.kararArsiviYolu('kesik')).kararlar.map(x => x.metin), [uzun]);
});

test('kesim yerine denk gelen parola maskelenir', () => {
  for (const dolgu of [1960, 1975, 1985]) {
    const m = 'Bu ayara asla dokunma ' + 'a'.repeat(dolgu - 22) + ' password="Example12345678 uzun deger" kalsın';
    const [k] = O.kararCumleleri(m);
    assert.ok(k && !k.includes('Example1'), String(dolgu));
  }
});

test('"Son kararım" ilgisiz kararları birbirinin yerine geçirmez, adlı tercih geçirir', () => {
  const a = arsivle('son-karar', ['Son kararım: main dalına asla push yapma.', 'Son kararım: yazı tipi Inter olsun.', 'Renk tercihim: mavi olsun.', 'Renk tercihim: beyaz olsun.']);
  assert.ok(a.some(x => x.includes('push')) && a.some(x => x.includes('Inter')) && !a.some(x => x.includes('mavi')));
});

test('Codex: kırpılan uzun mesajdaki bütün kararlar arşive girer', () => {
  const kararlar = Array.from({ length: 9 }, (_, i) => `Kapı ${i} asla kırmızı olmasın.`);
  const metin = kararlar.map(k => k + '\n' + 'Uzun açıklama satırı burada sürüyor '.repeat(40)).join('\n');
  const yol = path.join(kok, 'codex-uzun.jsonl');
  fs.writeFileSync(yol, JSON.stringify({ type: 'event_msg', timestamp: zaman(1), payload: { type: 'item_completed', item: { type: 'UserMessage', id: '1', content: [{ type: 'text', text: metin }] } } }) + '\n');
  const v = O.durumYaz('codex-uzun', 'auto', C.topla(yol));
  assert.ok(v.mesajlar[0].kirpik);
  const a = O.arsivOku(O.kararArsiviYolu('codex-uzun')).kararlar.map(x => x.metin);
  assert.deepEqual(kararlar.filter(k => !a.includes(k)), []);
});

test('geçici dosya silinince sınırın altına inen klasörler korunur', () => {
  const k = fs.mkdtempSync(path.join(os.tmpdir(), 'compact-boyut-'));
  try {
    const kur = (ad, dk) => { const p = path.join(k, ad); fs.mkdirSync(p); fs.writeFileSync(path.join(p, 'son-mesajlar.json'), 'x'.repeat(1000)); return () => { const t = new Date(Date.now() - dk * 60000); fs.utimesSync(p, t, t); }; };
    const a = kur('A', 60), b = kur('B', 1);
    const t = path.join(k, 'B', '.son-mesajlar.json.1.2.tmp'); fs.writeFileSync(t, 'x'.repeat(1000)); const z = new Date(Date.now() - 7200000); fs.utimesSync(t, z, z); a(); b();
    assert.deepEqual(O.temizlik(k, { boyutSiniri: 2500 }), []);
    assert.ok(!fs.existsSync(t));
  } finally { fs.rmSync(k, { recursive: true, force: true }); }
});

function oncesi(sid, dil = 'tr') {
  const ayar = path.join(kok, 'ayar'), proje = path.join(ayar, 'projects', 'p');
  fs.mkdirSync(proje, { recursive: true });
  const dokum = path.join(proje, sid + '.jsonl');
  fs.writeFileSync(dokum, JSON.stringify({ type: 'user', uuid: 'a', sessionId: sid, timestamp: zaman(1), message: { role: 'user', content: 'Kapı asla kırmızı olmasın.' } }) + '\n');
  return spawnSync(process.execPath, [path.join(DIZIN, 'compact-oncesi.mjs')], { input: JSON.stringify({ session_id: sid, transcript_path: dokum, trigger: 'manual' }), encoding: 'utf8', env: { ...process.env, HAFIZ_PROJELER_DIZIN: path.join(ayar, 'projects'), HAFIZ_DURUM_DIZIN: kok, HAFIZ_DIL: dil } });
}

test('önceki özet şişmişse talimata ölçüsü eklenir, normalse eklenmez', () => {
  for (const [sid, boy, bekle] of [['sisen', 41000, true], ['normal', 9000, false]]) {
    const dizin = O.oturumKlasoru(sid);
    fs.mkdirSync(dizin, { recursive: true });
    fs.writeFileSync(path.join(dizin, 'ozet-2026-01-01T00-00-00-000Z.md'), 'x'.repeat(boy));
    const r = oncesi(sid);
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.stdout.length > 200, 'özet talimatı basıldı');
    assert.equal(r.stdout.includes(String(boy)) && r.stdout.includes(String(O.OZET.enCok)), bekle, sid);
    if (bekle) assert.ok(r.stdout.includes('onay kapıları') && r.stdout.includes(O.kararArsiviYolu(sid)), r.stdout.slice(-900));
  }
});

test('temizlik yarım kalmış eski geçici dosyayı siler, yenisine ve kayda dokunmaz', () => {
  const dizin = O.oturumKlasoru('gecici');
  fs.mkdirSync(dizin, { recursive: true });
  const yaz = (ad, saat) => { const p = path.join(dizin, ad); fs.writeFileSync(p, ''); const t = new Date(Date.now() - saat * 3600000); fs.utimesSync(p, t, t); return p; };
  const eski = yaz('.son-mesajlar.json.123.1700000000000.tmp', 2), yeni = yaz('.son-mesajlar.json.124.1700000000001.tmp', 0), kayit = yaz('son-mesajlar.json', 2);
  O.temizlik(O.durumKok());
  assert.deepEqual([eski, yeni, kayit].map(p => fs.existsSync(p)), [false, true, true]);
});
