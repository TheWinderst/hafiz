// İkinci göz düzeltmeleri (U4b): garantili mesajların hepsi basılır, ham tavan, message.id birleşimi, canlı yolda
// maskeleme, günlük kilidi, aşama ve günlüğün ayrı hata sınırları, korunan kuyruk eşleşmesi, kırpma tavanı,
// günlük alanları, yerel talimata çekirdek satırları. node --test hooks/compact-u4b.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DIZIN = path.dirname(fileURLToPath(import.meta.url));
const ONCESI = path.join(DIZIN, 'compact-oncesi.mjs');
const KAYDET = path.join(DIZIN, 'compact-sonrasi-kaydet.mjs');
const YUKLE = path.join(DIZIN, 'compact-geri-yukle.mjs');

const KOK = fs.mkdtempSync(path.join(DIZIN, '..', '.test-u4b-'));
const DURUM = path.join(KOK, 'durum');
const PROJELER = path.join(KOK, 'projects');
fs.mkdirSync(path.join(PROJELER, 'p'), { recursive: true });
process.env.HAFIZ_DURUM_DIZIN = DURUM;
process.env.HAFIZ_PROJELER_DIZIN = PROJELER;
process.env.HAFIZ_TEST = '1';
delete process.env.HAFIZ_AYAR_DOSYASI;
const O = await import('./compact-ortak.mjs');
test.after(() => fs.rmSync(KOK, { recursive: true, force: true }));

const ORTAM = { ...process.env };
function calistir(betik, girdi, args = [], env = {}, nodeArgs = []) {
  const r = spawnSync(process.execPath, [...nodeArgs, betik, ...args], { input: JSON.stringify(girdi), env: { ...ORTAM, ...env }, encoding: 'utf8', timeout: 30000 });
  return { cikti: r.stdout, hata: r.stderr, kod: r.status };
}

let sayac = 0;
const zaman = () => new Date(Date.UTC(2026, 11, 11, 10, 0, sayac++)).toISOString();
const kullanici = metin => JSON.stringify({ type: 'user', message: { role: 'user', content: metin }, timestamp: zaman(), uuid: `k${sayac}`, origin: { kind: 'human' } });
const asistan = (metin, id = `m${sayac}`) => JSON.stringify({ type: 'assistant', uuid: `a${sayac}`, message: { id, role: 'assistant', model: 'claude', content: [{ type: 'text', text: metin }] }, timestamp: zaman() });
const arac = (id = `m${sayac}`) => JSON.stringify({ type: 'assistant', uuid: `t${sayac}`, message: { id, role: 'assistant', content: [{ type: 'tool_use', id: `c${sayac}`, name: 'Bash', input: { command: 'ls' } }] }, timestamp: zaman() });
const aracSonucu = () => JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'c', content: 'çıktı' }] }, timestamp: zaman(), uuid: `r${sayac}` });
function transkript(ad, satirlar) {
  const yol = path.join(PROJELER, 'p', ad);
  const sessionId = path.basename(ad, '.jsonl');
  fs.writeFileSync(yol, satirlar.map(s => JSON.stringify({ ...JSON.parse(s), sessionId })).join('\n') + '\n');
  return yol;
}
const ekle = (yol, satirlar) => {
  const sessionId = path.basename(yol, '.jsonl');
  fs.appendFileSync(yol, satirlar.map(s => JSON.stringify({ ...JSON.parse(s), sessionId })).join('\n') + '\n');
};
const parcalar = (sid, yol, env = {}) => [1, 2, 3].map(n => calistir(YUKLE, { session_id: sid, transcript_path: yol, source: 'compact' }, ['--parca', String(n)], env));
const jsonl = yol => fs.readFileSync(yol, 'utf8').trim().split('\n').map(x => JSON.parse(x));

// =========================================================== 1: garantili son 20 mesajın hepsi basılır
test('U4b-1 20 adet 5.000 karakterlik kullanıcı mesajı: 20\'si de basılır (tam ya da KIRPIK işaretli), düşen 0; sayılar basılanla aynı', () => {
  const dizin = path.join(KOK, 'b1');
  const env = { HAFIZ_DURUM_DIZIN: dizin };
  const boy = 5000;
  const govde = i => `<<M${String(i).padStart(2, '0')}>> ` + 'ğ'.repeat(boy - 8);
  const yol = transkript('b1.jsonl', Array.from({ length: 20 }, (_, i) => kullanici(govde(i))));
  assert.equal(calistir(ONCESI, { session_id: 'b1', transcript_path: yol, trigger: 'auto' }, [], env).kod, 0);
  const c = parcalar('b1', yol, env);
  for (const p of c) { assert.equal(p.kod, 0); assert.ok(p.cikti.length <= O.SINIR.cikti, `parça ${p.cikti.length}`); }
  const metin = c.map(p => p.cikti).join('');
  const bloklar = [...metin.matchAll(/── ([^\n]*) ──\n<<M(\d\d)>> (ğ*)/g)].map(m => ({ baslik: m[1], id: Number(m[2]), govde: m[3].length }));
  assert.deepEqual(bloklar.map(b => b.id).sort((a, b) => a - b), Array.from({ length: 20 }, (_, i) => i), 'her mesaj bir kez basılır');
  let kirpik = 0;
  for (const b of bloklar) {
    const k = /KIRPIK: özgün (\d+) karakter/.exec(b.baslik);
    if (k) { kirpik++; assert.equal(Number(k[1]), boy); assert.ok(b.govde < boy - 8); } else assert.equal(b.govde, boy - 8);
  }
  assert.ok(kirpik > 0, 'üç parçaya 100.000 karakter sığmaz, kırpma beklenir');
  assert.match(metin, new RegExp(`Son 20 mesajın hepsi aşağıda: ${20 - kirpik} tam, ${kirpik} kırpık`));
  assert.ok(!/sığmadı ve basılmadı/.test(metin), 'düşen satırı yok');
  // aşama dosyası ve olay günlüğü gerçek basılanı yazar
  assert.equal(calistir(KAYDET, { session_id: 'b1', transcript_path: yol, trigger: 'auto', compact_summary: 'özet' }, [], env).kod, 0);
  const a = JSON.parse(fs.readFileSync(path.join(dizin, 'b1', 'asama.json'), 'utf8'));
  const o = jsonl(path.join(dizin, 'olaylar.jsonl')).at(-1);
  for (const s of [a.sonuc, o]) assert.deepEqual([s.kullaniciMesaj, s.asistanMesaj, s.kirpikMesaj, s.dusenMesaj], [20, 0, kirpik, 0]);
});

// =========================================================== 2: asistanHam gerçek üst sınır
test('U4b-2 asistan ham metni tavanı aşmaz: ilk blok dahil, her eklemede baş ve son korunur', () => {
  const tavan = 4000;
  let ham = O.hamBirlestir('S'.repeat(5000) + 'SON', '', tavan);
  assert.ok(ham.length <= tavan); assert.ok(ham.endsWith('SON'));
  for (let i = 0; i < 50; i++) {
    ham = O.hamBirlestir(`BAS${i}-` + 'x'.repeat(700) + '\n\n', ham, tavan);
    assert.ok(ham.length <= tavan, `adım ${i}: ${ham.length}`);
    assert.ok(ham.startsWith(`BAS${i}-`)); assert.ok(ham.endsWith('SON'));
    assert.equal(ham.split(O.metinler.kirpildi).length - 1, 1, 'tek kırpma işareti');
  }
  assert.equal(O.hamBirlestir('ab', 'cd', tavan), 'abcd', 'tavan altında olduğu gibi birleşir');
  // Uçtan uca: aynı message.id'li 200 blok (yaklaşık 400.000 karakter) tek mesaj, baş ve son korunur, özgün boy doğru.
  const satirlar = [kullanici('Başla.')];
  for (let i = 0; i < 200; i++) satirlar.push(asistan((i === 0 ? 'ILKBLOK ' : `blok${i} `) + 'y'.repeat(2000) + (i === 199 ? ' SONBLOK' : ''), 'tek-mesaj'), arac('tek-mesaj'));
  const yol = transkript('b2.jsonl', satirlar);
  const { mesajlar } = O.topla(yol);
  const as = mesajlar.filter(m => m.rol === 'asistan');
  assert.equal(as.length, 1);
  assert.ok(as[0].metin.startsWith('ILKBLOK') && as[0].metin.endsWith('SONBLOK'));
  assert.ok(as[0].metin.length <= O.AYAR.asistanMesajKarakter);
  assert.ok(as[0].uzunluk > O.SINIR.asistanHam, 'özgün uzunluk kaybolmaz');
});

// =========================================================== 3: message.id birleşimi ve sıra
test('U4b-3 aynı message.id\'li bloklar araya araç satırı girse de tek mesaj olur; sıra gerçek konuşma sırasıdır', () => {
  const yol = transkript('b3.jsonl', [
    kullanici('Birinci soru.'),
    asistan('Önce bakıyorum.', 'X'), arac('X'), aracSonucu(),
    asistan('Sonra düzelttim.', 'X'), arac('X'), aracSonucu(),
    asistan('Ayrı yanıt.', 'Y'),
    kullanici('İkinci soru.')
  ]);
  const { mesajlar } = O.topla(yol);
  assert.deepEqual(mesajlar.map(m => m.metin), ['İkinci soru.', 'Ayrı yanıt.', 'Önce bakıyorum.\n\nSonra düzelttim.', 'Birinci soru.']);
  assert.equal(mesajlar[2].u.length, 2, 'iki satırın kimliği de mesajda');
});

// =========================================================== 4: canlı yolda maskeleme
test('U4b-4 ön kayıt yokken canlı dökümden çıkan asistan kararı ve mesajı maskeli basılır', () => {
  const sahte = 'sk-ant-api03-' + 'Q'.repeat(40);
  const cumle = `Anahtarı ${sahte} olarak ayarlayacağım.`;
  assert.ok(O.asistanKararCumleleri(cumle).length === 1, 'cümle karar sayılır');
  const yol = transkript('b4.jsonl', [kullanici('Anahtarı kur.'), asistan(cumle), kullanici('Tamam.')]);
  const env = { HAFIZ_DURUM_DIZIN: path.join(KOK, 'b4') };
  const c = parcalar('b4', yol, env).map(p => p.cikti).join('');
  assert.ok(!fs.existsSync(path.join(KOK, 'b4', 'b4')), 'ön kayıt yok: canlı yol');
  assert.ok(!c.includes(sahte), 'anahtar açık basılmaz');
  assert.ok(c.split('[gizlendi:anthropic]').length - 1 >= 2, 'hem mesajda hem karar listesinde maskeli');
});

// =========================================================== 5: günlük kilidi
test('U4b-5 günlük kilidi: kilit varken ekleme yapılır ve budama atlanır; bayat kilit silinir', () => {
  const dizin = path.join(KOK, 'b5');
  fs.mkdirSync(dizin, { recursive: true });
  const yol = path.join(dizin, 'olaylar.jsonl');
  const kilit = `${yol}.kilit`;
  fs.writeFileSync(yol, Array.from({ length: 2500 }, (_, i) => JSON.stringify({ i })).join('\n') + '\n');
  fs.writeFileSync(kilit, '');
  const eski = process.env.HAFIZ_DURUM_DIZIN;
  process.env.HAFIZ_DURUM_DIZIN = dizin;
  try {
    assert.equal(O.gunlukBuda(yol), false, 'kilit tutulurken budama yapılmaz');
    assert.equal(O.gunlukEkle('olaylar.jsonl', { i: 'yeni' }), true);
    let l = jsonl(yol);
    assert.equal(l.length, 2501); assert.equal(l.at(-1).i, 'yeni');
    assert.ok(fs.existsSync(kilit), 'başkasının kilidine dokunulmaz');
    const once = new Date(Date.now() - O.GUNLUK.kilitBayat - 5000);
    fs.utimesSync(kilit, once, once);
    assert.equal(O.gunlukEkle('olaylar.jsonl', { i: 'son' }), true);
    l = jsonl(yol);
    assert.equal(l.length, 2000); assert.equal(l.at(-1).i, 'son');
    assert.ok(!fs.existsSync(kilit), 'bayat kilit temizlendi, yenisi bırakılmadı');
  } finally { process.env.HAFIZ_DURUM_DIZIN = eski; }
});

test('U4b-5 eşzamanlı ekleme ve budama: 8 süreç x 50 satır, tavanda bile hiçbir yeni satır kaybolmaz', async () => {
  const dizin = path.join(KOK, 'b5-es');
  fs.mkdirSync(dizin, { recursive: true });
  const yol = path.join(dizin, 'olaylar.jsonl');
  fs.writeFileSync(yol, Array.from({ length: 1999 }, (_, i) => JSON.stringify({ eski: i })).join('\n') + '\n');
  const betik = path.join(KOK, 'b5-ekle.mjs');
  fs.writeFileSync(betik, `const O = await import(${JSON.stringify(pathToFileURL(path.join(DIZIN, 'compact-ortak.mjs')).href)});
for (let i = 0; i < 50; i++) if (!O.gunlukEkle('olaylar.jsonl', { c: process.argv[2], i })) process.exit(1);\n`);
  const kodlar = await Promise.all(Array.from({ length: 8 }, (_, c) => new Promise(coz => {
    const p = spawn(process.execPath, [betik, String(c)], { env: { ...ORTAM, HAFIZ_DURUM_DIZIN: dizin }, stdio: 'ignore' });
    p.on('exit', coz);
  })));
  assert.deepEqual(kodlar, Array(8).fill(0));
  const l = jsonl(yol); // bozuk ya da yarım satır olsa JSON.parse düşer
  const yeni = l.filter(x => 'c' in x);
  assert.equal(yeni.length, 400, 'eklenen 400 satırın hepsi duruyor');
  assert.equal(new Set(yeni.map(x => `${x.c}-${x.i}`)).size, 400);
  assert.ok(!fs.existsSync(`${yol}.kilit`));
});

// =========================================================== 6: aşama ve günlük ayrı hata sınırları
test('U4b-6 özet yazılamasa da "bitti" yazılır; aşama yazılamasa günlük, günlük yazılamasa aşama yazılır; olay kimliği taşınır', () => {
  const kur = ad => {
    const dizin = path.join(KOK, ad);
    const env = { HAFIZ_DURUM_DIZIN: dizin };
    const yol = transkript(`${ad}.jsonl`, [kullanici('Merhaba.'), asistan('Önce testi yazacağım.')]);
    assert.equal(calistir(ONCESI, { session_id: ad, transcript_path: yol, trigger: 'auto' }, [], env).kod, 0);
    const asama = path.join(dizin, ad, 'asama.json');
    const olay = JSON.parse(fs.readFileSync(asama, 'utf8')).olay;
    return { dizin, env, yol, asama, olay, girdi: { session_id: ad, transcript_path: yol, trigger: 'auto', compact_summary: 'özet metni' } };
  };
  // a) özet dosyası yazılamaz (rename özet adlarında hata verir)
  const a = kur('b6-ozet');
  const bozucu = path.join(KOK, 'b6-bozucu.mjs');
  fs.writeFileSync(bozucu, `import fs from 'node:fs';
const asil = fs.renameSync;
fs.renameSync = (k, h) => { if (/ozet-[^/]*\\.md$/.test(String(h))) throw new Error('yazılamadı'); return asil(k, h); };\n`);
  const r = calistir(KAYDET, a.girdi, [], a.env, ['--import', pathToFileURL(bozucu).href]);
  assert.equal(r.kod, 0); assert.equal(r.cikti, '');
  assert.ok(!fs.readdirSync(path.join(a.dizin, 'b6-ozet')).some(x => /^ozet-.*\.md$/.test(x)), 'özet gerçekten yazılamadı');
  const va = JSON.parse(fs.readFileSync(a.asama, 'utf8'));
  assert.equal(va.asama, 'bitti'); assert.equal(va.olay, a.olay);
  assert.equal(jsonl(path.join(a.dizin, 'olaylar.jsonl')).length, 1);
  // b) aşama dosyası yazılamaz: günlük yine yazılır
  const b = kur('b6-asama');
  fs.rmSync(b.asama); fs.mkdirSync(b.asama);
  assert.equal(calistir(KAYDET, b.girdi, [], b.env).kod, 0);
  const ob = jsonl(path.join(b.dizin, 'olaylar.jsonl'));
  assert.equal(ob.length, 1); assert.equal(ob[0].ozetKarakter, 'özet metni'.length);
  // c) günlük yazılamaz: aşama yine "bitti"
  const c = kur('b6-gunluk');
  fs.mkdirSync(path.join(c.dizin, 'olaylar.jsonl'));
  assert.equal(calistir(KAYDET, c.girdi, [], c.env).kod, 0);
  const vc = JSON.parse(fs.readFileSync(c.asama, 'utf8'));
  assert.equal(vc.asama, 'bitti'); assert.equal(vc.olay, c.olay);
});

// =========================================================== 7: korunan kuyruk yalnız kesin eşleşmede
test('U4b-7 sınır bu olayla eşleşmiyorsa korunan kimliklere dayanarak mesaj atlanmaz; eşleşiyorsa atlanır', () => {
  const env = { HAFIZ_DURUM_DIZIN: DURUM };
  const sinir = uuidler => JSON.stringify({ type: 'system', subtype: 'compact_boundary', uuid: `s${sayac}`, timestamp: new Date().toISOString(), compactMetadata: { trigger: 'auto', preservedMessages: { uuids: uuidler } } });
  // Eşleşen: PreCompact kaydı, ardından bu olayın sınırı (son mesajlar korunan kuyrukta).
  const yol1 = transkript('b7-esles.jsonl', [kullanici('KORUNAN-BIR'), asistan('KORUNAN-IKI yanıtı.'), kullanici('KORUNAN-UC')]);
  const u1 = jsonl(yol1).map(d => d.uuid);
  calistir(ONCESI, { session_id: 'b7-esles', transcript_path: yol1, trigger: 'auto' }, [], env);
  ekle(yol1, [sinir(u1)]);
  const k1 = O.korunanUuidler(yol1, O.durumOku('b7-esles'));
  assert.ok(k1 instanceof Set && k1.size === 3);
  const c1 = parcalar('b7-esles', yol1, env).map(p => p.cikti).join('');
  assert.ok(!c1.includes('KORUNAN-BIR'), 'eşleşen olayda korunan mesaj tekrar basılmaz');
  // Eşleşmeyen: sınır taze (10 dakika içinde) ama kayıttan sonra yeni bir kullanıcı mesajı var.
  const yol2 = transkript('b7-eslesmez.jsonl', [kullanici('ESKI-BIR'), asistan('ESKI-IKI yanıtı.'), kullanici('ESKI-UC')]);
  const u2 = jsonl(yol2).map(d => d.uuid);
  calistir(ONCESI, { session_id: 'b7-eslesmez', transcript_path: yol2, trigger: 'auto' }, [], env);
  ekle(yol2, [kullanici('YENI-DORT'), sinir(u2)]);
  assert.equal(O.korunanUuidler(yol2, O.durumOku('b7-eslesmez')), null);
  const c2 = parcalar('b7-eslesmez', yol2, env).map(p => p.cikti).join('');
  for (const s of ['ESKI-BIR', 'ESKI-IKI', 'ESKI-UC', 'YENI-DORT']) assert.ok(c2.includes(s), `${s} basılmalı`);
  assert.ok(!/korunan kuyruğunda/.test(c2));
});

// =========================================================== 8: asistan kırpma tavanı
test('U4b-8 asistanKirp işaret dahil tavanı aşmaz (uzun özgün boy, vekil çiftli metin, küçük tavan)', () => {
  for (const tavan of [O.AYAR.asistanMesajKarakter, 600, 300, 40]) {
    for (const boy of [tavan + 1, tavan * 2, 5000, 30000]) {
      for (const metin of ['a'.repeat(boy), '😀'.repeat(Math.ceil(boy / 2))]) {
        for (const uzunluk of [metin.length, 300000, 99999999]) {
          const s = O.asistanKirp(metin, tavan, uzunluk);
          assert.ok(s.length <= tavan, `tavan ${tavan}, boy ${boy}, uzunluk ${uzunluk}: ${s.length}`);
          assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s), 'yarım vekil çift yok');
        }
      }
    }
  }
  assert.equal(O.asistanKirp('kısa', 1200), 'kısa');
});

// =========================================================== 9: günlük alanları
test('U4b-9 günlüklerde yalnız zaman, oturum, tetik, karar/neden kodu ve sayılar bulunur', () => {
  const dizin = path.join(KOK, 'b9');
  const env = { HAFIZ_DURUM_DIZIN: dizin };
  const yol = transkript('b9.jsonl', [kullanici('İÇERİK-SIZMAMALI parola: Gizli123!x'), asistan('Raporu yarın yazacağım.')]);
  calistir(ONCESI, { session_id: 'b9', transcript_path: yol, trigger: 'manual' }, [], env);
  calistir(KAYDET, { session_id: 'b9', transcript_path: yol, trigger: 'manual', compact_summary: 'ÖZET-SIZMAMALI' }, [], env);
  const zamanAlani = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
  const kod = /^[a-z0-9-]+$/;
  const izin = {
    'kapi.jsonl': { ts: zamanAlani, oturum: kod, tetik: /^(auto|manual)$/, olcum: 'sayi', neden: kod, sonuc: /^(gecti|engelledi)$/ },
    'olaylar.jsonl': { tsBaslangic: zamanAlani, tsBitis: zamanAlani, oturum: kod, tetik: /^(auto|manual)$/, sureSn: 'sayi', onTokens: 'sayi',
      ozetKarakter: 'sayi', kullaniciMesaj: 'sayi', asistanMesaj: 'sayi', kirpikMesaj: 'sayi', dusenMesaj: 'sayi', kullaniciKarar: 'sayi', asistanKarar: 'sayi' }
  };
  for (const [ad, alanlar] of Object.entries(izin)) {
    const ham = fs.readFileSync(path.join(dizin, ad), 'utf8');
    assert.ok(!/SIZMAMALI|Gizli123|yazacağım/.test(ham), `${ad} içerik taşımaz`);
    for (const k of jsonl(path.join(dizin, ad))) {
      assert.deepEqual(Object.keys(k).sort(), Object.keys(alanlar).sort(), ad);
      for (const [alan, v] of Object.entries(k)) {
        if (v === null) continue;
        if (alanlar[alan] === 'sayi') assert.ok(Number.isFinite(v), `${ad}.${alan}`);
        else assert.match(String(v), alanlar[alan], `${ad}.${alan}`);
      }
    }
  }
});

// =========================================================== 10: yerel özet talimatına çekirdek satırları
test('U4b-10 yerel ozetTalimati verilse de dil, uzunluk hedefi ve tekrarlama satırı eklenir; metinde olan iki kez yazılmaz', () => {
  const talimat = metin => {
    const d = fs.mkdtempSync(path.join(KOK, 'b10-'));
    for (const ad of ['compact-ortak.mjs', 'hafiz-ayar.mjs']) fs.copyFileSync(path.join(DIZIN, ad), path.join(d, ad));
    fs.writeFileSync(path.join(d, 'hafiz-yerel.mjs'), `export default { metinler: { ozetTalimati: ${JSON.stringify(metin)} } };\n`);
    const r = spawnSync(process.execPath, ['--input-type=module', '-e',
      `const O = await import(${JSON.stringify(pathToFileURL(path.join(d, 'compact-ortak.mjs')).href)}); process.stdout.write(O.metinler.ozetTalimati);`],
    { env: { ...ORTAM, HOME: KOK, USERPROFILE: KOK }, encoding: 'utf8', timeout: 10000 });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  const say = (s, r) => s.split('\n').filter(l => r.test(l)).length;
  const yalin = talimat('YEREL TALİMAT\nKısa yaz.');
  assert.ok(yalin.startsWith('YEREL TALİMAT\nKısa yaz.\n'));
  assert.equal(say(yalin, /^Özeti Türkçe yaz/), 1);
  assert.equal(say(yalin, /8\.000-10\.000/), 1);
  assert.equal(say(yalin, /tekrarlama/), 1);
  const dolu = talimat('YEREL\nÖzeti Türkçe yaz, başlıklar aynı.\nGeri basılan mesajları tekrarlama.\n');
  assert.equal(say(dolu, /Özeti Türkçe yaz/), 1, 'dil satırı ikinci kez eklenmez');
  assert.equal(say(dolu, /tekrarlama/), 1, 'tekrarlama kuralı ikinci kez eklenmez');
  assert.equal(say(dolu, /8\.000-10\.000/), 1, 'eksik olan hedef eklenir');
});

// =========================================================== E: kancaların hata dayanıklılığı
test('U4b-E aşama ve günlük yolları yazılamazken PreCompact ve SessionStart çıkış kodu ve çıktısı aynı kalır', () => {
  const satirlar = [kullanici('Merhaba, raporu hazırla.'), asistan('Önce ölçümü yapacağım.'), kullanici('Karar: eşik aynı kalsın.')];
  const kos = (ad, bozuk) => {
    const dizin = path.join(KOK, `e-${ad}`);
    const env = { HAFIZ_DURUM_DIZIN: dizin };
    const sid = `e-${ad}`;
    const yol = transkript(`${sid}.jsonl`, satirlar);
    if (bozuk) {
      fs.mkdirSync(path.join(dizin, sid, 'asama.json'), { recursive: true });
      for (const g of ['kapi.jsonl', 'olaylar.jsonl']) fs.mkdirSync(path.join(dizin, g), { recursive: true });
    }
    const once = calistir(ONCESI, { session_id: sid, transcript_path: yol, trigger: 'auto' }, [], env);
    const sonra = parcalar(sid, yol, env);
    const norm = s => s.split(dizin).join('<DURUM>').split(yol).join('<DOKUM>').split(sid).join('<SID>');
    return { once: [once.kod, norm(once.cikti)], sonra: sonra.map(p => [p.kod, norm(p.cikti)]) };
  };
  const saglam = kos('saglam', false);
  const bozuk = kos('bozuk', true);
  assert.equal(saglam.once[0], 0);
  assert.match(saglam.once[1], /^ÖZET TALİMATI/);
  assert.ok(saglam.sonra[0][1].includes('Merhaba, raporu hazırla.'));
  assert.deepEqual(bozuk, saglam);
});
