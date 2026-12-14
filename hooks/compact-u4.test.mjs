// Asistan kararları, son 20 mesaj garantisi, yeni ayarlar, günlükler ve aşama dosyası: node --test hooks/compact-u4.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DIZIN = path.dirname(fileURLToPath(import.meta.url));
const ONCESI = path.join(DIZIN, 'compact-oncesi.mjs');
const KAYDET = path.join(DIZIN, 'compact-sonrasi-kaydet.mjs');
const YUKLE = path.join(DIZIN, 'compact-geri-yukle.mjs');

const KOK = fs.mkdtempSync(path.join(DIZIN, '..', '.test-u4-'));
const DURUM = path.join(KOK, 'durum');
const PROJELER = path.join(KOK, 'projects');
fs.mkdirSync(path.join(PROJELER, 'p'), { recursive: true });
process.env.HAFIZ_DURUM_DIZIN = DURUM;
process.env.HAFIZ_PROJELER_DIZIN = PROJELER;
process.env.HAFIZ_TEST = '1';
delete process.env.HAFIZ_AYAR_DOSYASI;
const O = await import('./compact-ortak.mjs');
const { ayarOku } = await import('./hafiz-ayar.mjs');
const { dosyalariKopyala } = await import('../kurulum-ortak.mjs');
test.after(() => fs.rmSync(KOK, { recursive: true, force: true }));

const ORTAM = { ...process.env };
function calistir(betik, girdi, args = [], env = {}) {
  const r = spawnSync(process.execPath, [betik, ...args], { input: JSON.stringify(girdi), env: { ...ORTAM, ...env }, encoding: 'utf8', timeout: 30000 });
  return { cikti: r.stdout, hata: r.stderr, kod: r.status };
}

let sayac = 0;
const zaman = () => new Date(Date.UTC(2026, 11, 11, 9, 0, sayac++)).toISOString();
const kullanici = metin => JSON.stringify({ type: 'user', message: { role: 'user', content: metin }, timestamp: zaman(), uuid: `k${sayac}`, origin: { kind: 'human' } });
const asistan = (metin, id = `m${sayac}`) => JSON.stringify({ type: 'assistant', uuid: `a${sayac}`, message: { id, role: 'assistant', model: 'claude', content: [{ type: 'text', text: metin }] }, timestamp: zaman() });
const arac = () => JSON.stringify({ type: 'assistant', uuid: `t${sayac}`, message: { id: `m${sayac}`, role: 'assistant', content: [{ type: 'tool_use', id: `c${sayac}`, name: 'Bash', input: { command: 'ls' } }] }, timestamp: zaman() });
const aracSonucu = () => JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'c', content: 'çıktı' }] }, timestamp: zaman(), uuid: `r${sayac}` });
function transkript(ad, satirlar) {
  const yol = path.join(PROJELER, 'p', ad);
  const sessionId = path.basename(ad, '.jsonl');
  fs.writeFileSync(yol, satirlar.map(s => JSON.stringify({ ...JSON.parse(s), sessionId })).join('\n') + '\n');
  return yol;
}
const geriYukle = (sid, yol) => [1, 2, 3].map(n => calistir(YUKLE, { session_id: sid, transcript_path: yol, source: 'compact' }, ['--parca', String(n)]).cikti).join('\n');
const jsonl = yol => fs.readFileSync(yol, 'utf8').trim().split('\n').map(x => JSON.parse(x));

// =========================================================== K1: asistanın kararları ve sözleri
test('K1 kalıplar: söz, seçim ve ret yakalanır; anlık durum, kod bloğu ve alıntı yakalanmaz', () => {
  const metin = [
    'Testleri koştuktan sonra raporu güncelleyeceğim.',
    'Şimdi dosyayı okuyorum.',
    'Bunun yerine atomik yazım kullanıyorum, çünkü yarım dosya kalmamalı.',
    'Kurulumu çalıştırmadım çünkü onay gerekiyor.',
    'Sonucu bekliyorum.',
    '```', 'Bunu kesinlikle yapacağım ve sonra silmeyeceğim.', '```',
    '> Alıntıda yapacağım dediğim satır sayılmaz.',
    '- **Karar:** eşik değişmeyecek.'
  ].join('\n');
  const c = O.asistanKararCumleleri(metin);
  assert.deepEqual(c, [
    'Testleri koştuktan sonra raporu güncelleyeceğim.',
    'Bunun yerine atomik yazım kullanıyorum, çünkü yarım dosya kalmamalı.',
    'Kurulumu çalıştırmadım çünkü onay gerekiyor.',
    'Karar: eşik değişmeyecek.'
  ]);
  const uzun = O.asistanKararCumleleri('Bu işi bitirince ' + 'çok '.repeat(150) + 'uzun raporu yazacağım.');
  assert.equal(uzun.length, 1); assert.ok(uzun[0].length <= 240);
});

test('K1 uçtan uca: kararlar ayrı listede saklanır, ayrı başlıkla basılır, compact\'tan compact\'a birikir, tavan 40', () => {
  const yol = transkript('k1-uc.jsonl', [
    kullanici('Raporu hazırla.'),
    asistan('Önce ölçümü yapacağım. Şimdi dosyayı okuyorum.'),
    arac(), aracSonucu(),
    asistan('Kurulumu iş sonunda ana oturuma bırakıyorum.'),
    kullanici('Tamam.')
  ]);
  const r = calistir(ONCESI, { session_id: 'k1-uc', transcript_path: yol, trigger: 'auto' });
  assert.equal(r.kod, 0);
  const kayit = JSON.parse(fs.readFileSync(path.join(DURUM, 'k1-uc', 'son-mesajlar.json'), 'utf8'));
  assert.deepEqual(kayit.iz.asistanKararlar.map(x => x.metin), ['Kurulumu iş sonunda ana oturuma bırakıyorum.', 'Önce ölçümü yapacağım.']);
  assert.ok(!(kayit.iz.kararlar || []).some(x => /ölçümü yapacağım/.test(x.metin)), 'kullanıcı kararlarına karışmaz');
  const cikti = geriYukle('k1-uc', yol);
  assert.match(cikti, /Asistanın kararları ve sözleri[^\n]*\n- \([^)]*\) Kurulumu iş sonunda ana oturuma bırakıyorum\.\n- \([^)]*\) Önce ölçümü yapacağım\./);
  assert.doesNotMatch(cikti.split('Asistanın kararları ve sözleri')[1], /dosyayı okuyorum/);
  // İkinci compact: eski karar dökümden düşse de birikimden gelir.
  fs.writeFileSync(yol, [kullanici('Devam.'), asistan('Belgeleri en son güncelleyeceğim.')].map(s => JSON.stringify({ ...JSON.parse(s), sessionId: 'k1-uc' })).join('\n') + '\n');
  calistir(ONCESI, { session_id: 'k1-uc', transcript_path: yol, trigger: 'auto' });
  const ikinci = JSON.parse(fs.readFileSync(path.join(DURUM, 'k1-uc', 'son-mesajlar.json'), 'utf8'));
  assert.deepEqual(ikinci.iz.asistanKararlar.map(x => x.metin), ['Belgeleri en son güncelleyeceğim.', 'Kurulumu iş sonunda ana oturuma bırakıyorum.', 'Önce ölçümü yapacağım.']);
  const elli = Array.from({ length: 50 }, (_, i) => ({ zaman: `2026-12-11T10:${String(i).padStart(2, '0')}:00Z`, metin: `Söz ${i}` }));
  assert.equal(O.kararBirlestir(elli, [], O.AYAR.asistanKararTavani).length, 40);
});

// =========================================================== K2: son 20 mesaj garantisi
test('K2 garanti: bütçe yetmese de son 20 metin mesajı (kullanıcı tam, asistan işaret dahil en çok 1200: baş 2/3, son 1/3) sırayla gelir, araç satırı sayılmaz', () => {
  const satirlar = [];
  for (let i = 0; i < 15; i++) {
    satirlar.push(kullanici(`K${i} ` + 'k'.repeat(i === 14 ? 5000 : 50)));
    satirlar.push(arac(), aracSonucu());
    satirlar.push(asistan(`A${i} ` + 'a'.repeat(i === 14 ? 3000 : 50)));
  }
  const yol = transkript('k2-garanti.jsonl', satirlar);
  const { mesajlar } = O.topla(yol, { toplam: 1000 });
  assert.equal(mesajlar.length, 20);
  assert.deepEqual(mesajlar.slice(0, 4).map(m => [m.metin.slice(0, 3).trim(), m.rol]), [['A14', 'asistan'], ['K14', undefined], ['A13', 'asistan'], ['K13', undefined]]);
  assert.equal(mesajlar[1].metin.length, 5004, 'kullanıcı mesajı tam');
  const a = mesajlar[0];
  assert.equal(a.uzunluk, 3004);
  assert.match(a.metin, /^A14 a{778}\n\[…1831 karakter atlandı…\]\na{391}$/);
  assert.equal(a.metin.length, 1200);
  assert.ok(a.u.length === 1 && a.u[0].startsWith('a'));
  // Ayar 0: eski davranış (yalnız kullanıcı mesajları, bütçe sınırı).
  const eski = O.topla(yol, { toplam: 1000, garanti: 0 }).mesajlar;
  assert.ok(eski.every(m => m.rol !== 'asistan'));
});

test('K2 emniyet: 20 mesaj 60.000 karakteri geçerse asistan mesajları 600\'e iner, kullanıcı mesajı tam kalır', () => {
  const satirlar = [];
  for (let i = 0; i < 10; i++) { satirlar.push(kullanici(`K${i} ` + 'k'.repeat(5500))); satirlar.push(asistan(`A${i} ` + 'a'.repeat(4000))); }
  const { mesajlar } = O.topla(transkript('k2-emniyet.jsonl', satirlar));
  assert.equal(mesajlar.length, 20);
  for (const m of mesajlar) {
    if (m.rol === 'asistan') assert.ok(m.metin.length < 650 && /karakter atlandı/.test(m.metin), m.metin.length);
    else assert.equal(m.metin.length, 5503);
  }
});

test('K2 korunan kuyruk: Claude\'un sakladığı mesaj tekrar basılmaz, sayısı tek satırda görünür; sınır okunamazsa hepsi basılır', () => {
  const satirlar = [kullanici('ESKI-KULLANICI'), asistan('ESKI-ASISTAN'), kullanici('KORUNAN-KULLANICI'), asistan('KORUNAN-ASISTAN')];
  const uuidler = satirlar.slice(2).map(s => JSON.parse(s).uuid);
  const yol = transkript('k2-korunan.jsonl', satirlar);
  assert.equal(calistir(ONCESI, { session_id: 'k2-korunan', transcript_path: yol, trigger: 'auto' }).kod, 0);
  const sinir = d => JSON.stringify({ type: 'system', subtype: 'compact_boundary', sessionId: 'k2-korunan', timestamp: new Date().toISOString(), compactMetadata: d });
  fs.appendFileSync(yol, sinir({ preservedMessages: { anchorUuid: 'x', uuids: uuidler, allUuids: uuidler } }) + '\n');
  let c = geriYukle('k2-korunan', yol);
  assert.ok(c.includes('ESKI-KULLANICI') && c.includes('ESKI-ASISTAN'));
  assert.ok(!c.includes('KORUNAN-KULLANICI') && !c.includes('KORUNAN-ASISTAN'));
  assert.match(c, /2 mesaj/);
  // Bozuk sınır kaydı: kesişim hesaplanamaz, güvenli taraf hepsini basmaktır.
  fs.writeFileSync(yol, satirlar.map(s => JSON.stringify({ ...JSON.parse(s), sessionId: 'k2-korunan' })).join('\n') + '\n' + sinir({ preservedMessages: 'bozuk' }) + '\n');
  c = geriYukle('k2-korunan', yol);
  assert.ok(c.includes('KORUNAN-KULLANICI') && c.includes('KORUNAN-ASISTAN'));
  assert.equal(O.korunaniAyikla({ mesajlar: [{ u: ['x'] }] }, null).mesajlar.length, 1);
});

// =========================================================== K3: ayar dosyası
test('K3 ayar: dosya yoksa varsayılanlar, yeni anahtarlar okunur ve sınırlanır; kurulum var olan ayar dosyasını ezmez', () => {
  const yok = ayarOku(path.join(KOK, 'yok.json'));
  assert.deepEqual([yok.sonMesajAdedi, yok.asistanMesajKarakter, yok.asistanKararTavani, yok.ozetDili], [20, 1200, 40, 'tr']);
  const dosya = path.join(KOK, 'ayar.json');
  fs.writeFileSync(dosya, JSON.stringify({ sonMesajAdedi: 30, asistanMesajKarakter: 50, asistanKararTavani: 999, ozetDili: 'en' }));
  const a = ayarOku(dosya);
  assert.deepEqual([a.sonMesajAdedi, a.asistanMesajKarakter, a.asistanKararTavani, a.ozetDili], [30, 300, 200, 'en']);
  fs.writeFileSync(dosya, JSON.stringify({ ozetDili: 'de', dil: 'en' }));
  assert.equal(ayarOku(dosya).ozetDili, 'en', 'geçersiz özet dili arayüz diline döner');
  const hedef = path.join(KOK, 'kurulum-hedef');
  fs.mkdirSync(hedef);
  const eski = '{ "dil": "tr", "parcaSayisi": 3 }\n';
  fs.writeFileSync(path.join(hedef, 'hafiz-ayar.json'), eski);
  dosyalariKopyala({ hedef });
  assert.equal(fs.readFileSync(path.join(hedef, 'hafiz-ayar.json'), 'utf8'), eski, 'eksik anahtar eklenmez, dosya ezilmez');
  assert.ok(fs.existsSync(path.join(hedef, 'compact-ortak.mjs')));
});

// =========================================================== K5: günlükler
test('K5 kapı günlüğü: her karar tek satır (ts, oturum, ölçüm, neden, sonuç), içerik yok', () => {
  const dizin = path.join(KOK, 'k5-kapi');
  const yol = transkript('k5-kapi.jsonl', [kullanici('GIZLI-ICERIK-KAPI')]);
  for (const tetik of ['auto', 'manual']) assert.equal(calistir(ONCESI, { session_id: 'k5-kapi', transcript_path: yol, trigger: tetik }, [], { HAFIZ_DURUM_DIZIN: dizin }).kod, 0);
  const satirlar = jsonl(path.join(dizin, 'kapi.jsonl'));
  assert.equal(satirlar.length, 2);
  assert.deepEqual(Object.keys(satirlar[0]).sort(), ['neden', 'olcum', 'oturum', 'sonuc', 'tetik', 'ts']);
  assert.deepEqual(satirlar.map(s => [s.oturum, s.tetik, s.sonuc, s.neden]), [['k5-kapi', 'auto', 'gecti', satirlar[0].neden], ['k5-kapi', 'manual', 'gecti', 'manual']]);
  assert.ok(!fs.readFileSync(path.join(dizin, 'kapi.jsonl'), 'utf8').includes('GIZLI'));
});

test('K5 olay günlüğü ve son-mesajlar kopyası: sayılar yazılır, içerik yazılmaz; kopyalardan son 5 kalır', () => {
  const dizin = path.join(KOK, 'k5-olay');
  const env = { HAFIZ_DURUM_DIZIN: dizin };
  const yol = transkript('k5-olay.jsonl', [kullanici('GIZLI-ICERIK-OLAY'), asistan('Raporu yarın yazacağım.'), kullanici('Karar: eşik aynı kalsın.')]);
  for (let i = 0; i < 7; i++) {
    calistir(ONCESI, { session_id: 'k5-olay', transcript_path: yol, trigger: 'auto' }, [], env);
    calistir(KAYDET, { session_id: 'k5-olay', transcript_path: yol, trigger: 'auto', compact_summary: 'ÖZET-GIZLI ' + 'x'.repeat(100) }, [], env);
  }
  const olaylar = jsonl(path.join(dizin, 'olaylar.jsonl'));
  assert.equal(olaylar.length, 7);
  const o = olaylar.at(-1);
  assert.deepEqual(Object.keys(o).sort(), ['asistanKarar', 'asistanMesaj', 'dusenMesaj', 'kullaniciKarar', 'kirpikMesaj', 'kullaniciMesaj', 'onTokens', 'oturum', 'ozetKarakter', 'sureSn', 'tetik', 'tsBaslangic', 'tsBitis'].sort());
  assert.deepEqual([o.kullaniciMesaj, o.asistanMesaj, o.kirpikMesaj, o.dusenMesaj, o.asistanKarar, o.ozetKarakter, o.tetik], [2, 1, 0, 0, 1, 111, 'auto']);
  assert.ok(o.kullaniciKarar >= 1);
  assert.ok(Number.isFinite(o.sureSn) && o.sureSn >= 0 && Date.parse(o.tsBaslangic) <= Date.parse(o.tsBitis));
  const ham = fs.readFileSync(path.join(dizin, 'olaylar.jsonl'), 'utf8');
  assert.ok(!ham.includes('GIZLI') && !ham.includes('yazacağım'));
  const kopyalar = fs.readdirSync(path.join(dizin, 'k5-olay')).filter(a => /^son-mesajlar-.+\.json$/.test(a));
  assert.equal(kopyalar.length, 5);
});

test('K5 budama: 2.000 satır ve 2 MB tavanı, temizlik de budar', () => {
  const dizin = path.join(KOK, 'k5-buda');
  fs.mkdirSync(dizin, { recursive: true });
  const yol = path.join(dizin, 'olaylar.jsonl');
  fs.writeFileSync(yol, Array.from({ length: 2500 }, (_, i) => JSON.stringify({ i })).join('\n') + '\n');
  assert.equal(O.gunlukBuda(yol), true);
  const l = jsonl(yol); assert.equal(l.length, 2000); assert.equal(l[0].i, 500); assert.equal(l.at(-1).i, 2499);
  fs.writeFileSync(yol, Array.from({ length: 1500 }, (_, i) => JSON.stringify({ i, d: 'x'.repeat(2000) })).join('\n') + '\n');
  assert.equal(O.gunlukBuda(yol), true);
  assert.ok(fs.statSync(yol).size <= O.GUNLUK.bayt);
  assert.equal(jsonl(yol).at(-1).i, 1499);
  const kapi = path.join(dizin, 'kapi.jsonl');
  fs.writeFileSync(kapi, Array.from({ length: 2100 }, (_, i) => JSON.stringify({ i })).join('\n') + '\n');
  O.temizlik(dizin);
  assert.equal(jsonl(kapi).length, 2000);
});

// =========================================================== K6: aşama dosyası
test('K6 aşama: PreCompact "basladi", PostCompact "bitti" ve sonuc yazar; beklenenSn son 20 olayın ortancası, yoksa 100', () => {
  const dizin = path.join(KOK, 'k6');
  const env = { HAFIZ_DURUM_DIZIN: dizin };
  const yol = transkript('k6.jsonl', [kullanici('Merhaba.'), asistan('Önce testi yazacağım.')]);
  calistir(ONCESI, { session_id: 'k6', transcript_path: yol, trigger: 'manual' }, [], env);
  const asama = path.join(dizin, 'k6', 'asama.json');
  let a = JSON.parse(fs.readFileSync(asama, 'utf8'));
  assert.deepEqual(Object.keys(a).sort(), ['asama', 'beklenenSn', 'kalemler', 'karne', 'olay', 'onTokens', 'sonuc', 'tetik', 'ts']);
  assert.deepEqual([a.asama, a.tetik, a.beklenenSn, a.sonuc], ['basladi', 'manual', 100, null]);
  const olayKimligi = a.olay;
  assert.ok(typeof olayKimligi === 'string' && olayKimligi.length > 0);
  calistir(KAYDET, { session_id: 'k6', transcript_path: yol, trigger: 'manual', compact_summary: 'özet' }, [], env);
  a = JSON.parse(fs.readFileSync(asama, 'utf8'));
  assert.equal(a.asama, 'bitti'); assert.equal(a.tetik, 'manual'); assert.equal(a.olay, olayKimligi, 'bitti aynı olayın kimliğini taşır');
  assert.deepEqual(Object.keys(a.sonuc).sort(), ['asistanKarar', 'asistanKararlari', 'asistanMesaj', 'dusenMesaj', 'isSayisi', 'kararlar', 'kirpikMesaj', 'kullaniciKarar', 'kullaniciMesaj', 'sureSn']);
  assert.deepEqual([a.sonuc.kullaniciMesaj, a.sonuc.asistanMesaj, a.sonuc.asistanKarar], [1, 1, 1]);
  assert.ok(!fs.readdirSync(path.join(dizin, 'k6')).some(x => x.includes('.tmp')), 'atomik yazımdan artık kalmaz');
  // Ortanca: son 20 olay (en eski 5'i dışarıda kalır).
  const olay = path.join(dizin, 'olaylar.jsonl');
  fs.writeFileSync(olay, [...Array(5).fill(999), ...Array.from({ length: 20 }, (_, i) => i + 1)].map(s => JSON.stringify({ sureSn: s })).join('\n') + '\n');
  const eskiDizin = process.env.HAFIZ_DURUM_DIZIN;
  process.env.HAFIZ_DURUM_DIZIN = dizin;
  try {
    assert.equal(O.beklenenSure(), 11);
    const v = O.asamaBasladi('k6-ic', 'auto', 382000);
    assert.deepEqual([v.onTokens, v.beklenenSn, v.tetik], [382000, 11, 'auto']);
  } finally { process.env.HAFIZ_DURUM_DIZIN = eskiDizin; }
});

test('K6 güvenlik: aşama ve günlük yazılamasa da PreCompact çıkışı yalnız kapıya bağlı, PostCompact 0 ile çıkar', () => {
  const dizin = path.join(KOK, 'k6-bozuk');
  const env = { HAFIZ_DURUM_DIZIN: dizin };
  const yol = transkript('k6-bozuk.jsonl', [kullanici('Merhaba.')]);
  fs.mkdirSync(path.join(dizin, 'k6-bozuk', 'asama.json'), { recursive: true }); // dosya yerine klasör: yazım hata verir
  fs.mkdirSync(path.join(dizin, 'kapi.jsonl'), { recursive: true });
  fs.mkdirSync(path.join(dizin, 'olaylar.jsonl'), { recursive: true });
  const r = calistir(ONCESI, { session_id: 'k6-bozuk', transcript_path: yol, trigger: 'auto' }, [], env);
  assert.equal(r.kod, 0); assert.match(r.cikti, /^ÖZET TALİMATI/);
  assert.ok(fs.existsSync(path.join(dizin, 'k6-bozuk', 'son-mesajlar.json')), 'döküm yine yazılır');
  const s = calistir(KAYDET, { session_id: 'k6-bozuk', transcript_path: yol, trigger: 'auto', compact_summary: 'özet' }, [], env);
  assert.equal(s.kod, 0); assert.equal(s.cikti, '');
  assert.equal(O.asamaOku('olmayan-oturum'), null);
});
