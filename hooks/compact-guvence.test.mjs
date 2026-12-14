// Güvence testleri: sır maskeleme (HFZ-02) ve dev satırlı döküm (HFZ-07).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DIZIN = path.dirname(fileURLToPath(import.meta.url));
const ONCESI = path.join(DIZIN, 'compact-oncesi.mjs');
const O = await import('./compact-ortak.mjs');

const KOK = fs.mkdtempSync(path.join(DIZIN, '..', '.test-guvence-'));
const DURUM = path.join(KOK, 'durum');
const PROJELER = path.join(KOK, 'projects');
fs.mkdirSync(path.join(PROJELER, 'p'), { recursive: true });
test.after(() => fs.rmSync(KOK, { recursive: true, force: true }));
const ORTAM = { ...process.env, HAFIZ_DURUM_DIZIN: DURUM, HAFIZ_PROJELER_DIZIN: PROJELER, HAFIZ_TEST: '1' };
delete ORTAM.HAFIZ_AYAR_DOSYASI;

let sayac = 0;
const kullanici = (sid, metin) => JSON.stringify({ type: 'user', sessionId: sid, message: { role: 'user', content: metin }, timestamp: new Date(Date.UTC(2026, 10, 17, 12, 0, sayac++)).toISOString(), origin: { kind: 'human' } });
function onceKos(sid, satirlar, ek = '', env = ORTAM) {
  const yol = path.join(PROJELER, 'p', `${sid}.jsonl`);
  fs.writeFileSync(yol, satirlar.join('\n') + '\n' + ek);
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [ONCESI], { input: JSON.stringify({ session_id: sid, transcript_path: yol, trigger: 'manual' }), env, encoding: 'utf8', timeout: 30000 });
  const json = path.join(DURUM, sid, 'son-mesajlar.json');
  return { kod: r.status, ms: Date.now() - t0, json, veri: fs.existsSync(json) ? JSON.parse(fs.readFileSync(json, 'utf8')) : null };
}

// Sahte değerler: gerçek anahtar değildir.
const SIRLAR = [
  ['sk-ant-api03-FAKEfakeFAKEfakeFAKE0123', 'anthropic'],
  ['sk-proj-FAKEfakeFAKEfakeFAKE0123456', 'openai'],
  ['sk-FAKEfakeFAKEfakeFAKE0123456', 'openai'],
  ['ghp_FAKEfakeFAKEfakeFAKE0123456789ab', 'github'],
  ['gho_FAKEfakeFAKEfakeFAKE0123456789ab', 'github'],
  ['github_pat_11FAKEFAKE0_fakefakefakefakefake', 'github'],
  ['xoxb-1111111111-fakefakefake', 'slack'],
  ['xoxp-1111111111-fakefakefake', 'slack'],
  ['AKIAFAKEFAKEFAKE0123', 'aws'],
  ['AIzaSyFAKEfakeFAKEfake0123456789fakefake', 'google']
];

test('maskeleme: bilinen anahtar kalıplarının sahte değerleri [gizlendi:tür] olur', () => {
  for (const [sir, tur] of SIRLAR) {
    const s = O.sirMaskele(`önce ${sir} sonra`, true);
    assert.equal(s, `önce [gizlendi:${tur}] sonra`, sir);
  }
});

test('maskeleme: Bearer belirteci, PEM özel anahtar bloğu ve anahtar=değer biçimleri', () => {
  assert.equal(O.sirMaskele('Authorization: Bearer eyJFAKE.fake0123456789.fakefakefake', true), 'Authorization: Bearer [gizlendi:bearer]');
  const pem = 'x\n-----BEGIN PRIVATE KEY-----\nFAKEFAKE\nFAKEFAKE\n-----END PRIVATE KEY-----\ny';
  assert.equal(O.sirMaskele(pem, true), 'x\n[gizlendi:ozel-anahtar]\ny');
  assert.equal(O.sirMaskele('-----BEGIN OPENSSH PRIVATE KEY-----\nFAKEFAKE (kırpıldı)', true), '[gizlendi:ozel-anahtar]');
  const cift = [
    ['password=fakefake1', 'password=[gizlendi:parola]'], ['PASSWORD: fakefake1', 'PASSWORD: [gizlendi:parola]'],
    ['parola: fakefake1', 'parola: [gizlendi:parola]'], ['sifre = fakefake1', 'sifre = [gizlendi:parola]'],
    ['şifre: "fakefake1"', 'şifre: [gizlendi:parola]'], ['Şifre=fakefake1', 'Şifre=[gizlendi:parola]'],
    ['secret: fakefake1', 'secret: [gizlendi:gizli]'], ['token=fakefake1', 'token=[gizlendi:token]'],
    ['api_key=fakefake1', 'api_key=[gizlendi:anahtar]'], ['apikey: fakefake1', 'apikey: [gizlendi:anahtar]'],
    ['MY_API_KEY=fakefake1', 'MY_API_KEY=[gizlendi:anahtar]'], ['{"token": "fakefake1"}', '{"token": [gizlendi:token]}']
  ];
  for (const [girdi, beklenen] of cift) assert.equal(O.sirMaskele(girdi, true), beklenen, girdi);
});

test('maskeleme: normal metin, adres, yol, git özeti, token sözcüğü ve UUID değişmez', () => {
  const degismez = [
    'Bugün toplantıdan sonra raporu yazıp gönderelim, yarın da gözden geçiririz.',
    'Bak şuna: https://example.com/docs/guide?sayfa=2#baslik',
    '/Users/ornek/proje/src/dosya.mjs satır 40',
    'a94a8fe5ccb19ba61c4c0873d391e987982fbbd3',
    'commit a94a8fe5ccb19ba61c4c0873d391e987982fbbd3 geri alındı',
    '400 bin token oldu, bağlam doldu',
    'Token sayısı yüksek; parola kuralları ayrı bir konu.',
    '123e4567-e89b-12d3-a456-426614174000',
    'max_tokens: 4096', 'if (token === beklenen) return',
    'task-force-ve-disk-bolumleri-uzun-adlar', 'Bearer şemasını açıkla', 'Bearer token nedir'
  ];
  for (const m of degismez) assert.equal(O.sirMaskele(m, true), m, m);
});

test('maskeleme: anahtar=değer kuralı düz cümleyi bozmaz (yalnız sır gibi görünen değer gizlenir)', () => {
  const ayni = [
    'toplam token: 7250 milyon harcanmış', 'token: şunu azaltalım artık', 'en çok token=harcayan oturum hangisi',
    'şifre: bilmiyorum ki sen bul', 'secret: değil bu açık bilgi', 'kullanılan token : fazla',
    'max_tokens: 4096 yap', 'tokens: 2000', 'token: yok', 'api key: yok bende sen bak', 'parola: karpuz',
    'bearer token nedir açıkla', 'şifre: "iki kelime 123"',
    'uuid 123e4567-e89b-12d3-a456-426614174000 için dosya /Users/ornek/proje/a.mjs',
    'commit: 5a250a5b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f'
  ];
  for (const m of ayni) assert.equal(O.sirMaskele(m, true), m, m);
});

test('maskeleme: Türkçe ekli anahtar adları ve sır gibi değerler gizlenir', () => {
  const gizli = [
    ['wifi şifresi: Kedi1234!', 'wifi şifresi: [gizlendi:parola]'],
    ['password = hunter2', 'password = [gizlendi:parola]'],
    ['{"token": "abc123def456"}', '{"token": [gizlendi:token]}'],
    ['ANTHROPIC_API_KEY=sk-ant-abcdefghijklmnopqrstuvwxyz0123', 'ANTHROPIC_API_KEY=[gizlendi:anthropic]'],
    ['parolam: Karpuz99', 'parolam: [gizlendi:parola]'],
    ['API_KEY=AbCdEfGhIjKlMnOpQrStUvWx', 'API_KEY=[gizlendi:anahtar]'],
    ['şifrem: Ab12cd34', 'şifrem: [gizlendi:parola]'], ['sifremiz = Kedi1234', 'sifremiz = [gizlendi:parola]']
  ];
  for (const [girdi, beklenen] of gizli) assert.equal(O.sirMaskele(girdi, true), beklenen, girdi);
});

// ---- tur 3: yapılandırılmış atama, bilinen önekler, doğal dil biçimi
test('maskeleme (A): yapılandırılmış atamada değer karakter bileşimine bakılmadan gizlenir', () => {
  const gizli = [
    ['password=abcdef', 'password=[gizlendi:parola]'],
    ['PASSWORD="abc def"', 'PASSWORD=[gizlendi:parola]'],
    ['"api_key": "abcdefghijkl"', '"api_key": [gizlendi:anahtar]'],
    ['export TOKEN=abcdefgh', 'export TOKEN=[gizlendi:token]'],
    ["secret='iki kelime'", 'secret=[gizlendi:gizli]'],
    ['{"password": "x y z"}', '{"password": [gizlendi:parola]}']
  ];
  for (const [girdi, beklenen] of gizli) assert.equal(O.sirMaskele(girdi, true), beklenen, girdi);
  for (const m of ['max_tokens=4096', 'token_count=7250', 'tokens: 7250', 'password=', 'password= ', 'en çok token=harcayan oturum hangisi'])
    assert.equal(O.sirMaskele(m, true), m, m);
});

test('maskeleme (B): bilinen önekler ardından 16+ karakter gelince bileşime bakılmadan gizlenir', () => {
  const gizli = [
    ['sk-abcdefghijklmnopqrstuvwxyz', '[gizlendi:openai]'], ['sk-ant-abcdefghijklmnopqrstuvwxyz', '[gizlendi:anthropic]'],
    ['ghp_abcdefghijklmnopqrstuvwxyz', '[gizlendi:github]'], ['gho_abcdefghijklmnopqrstuvwxyz', '[gizlendi:github]'],
    ['github_pat_abcdefghijklmnopqrstuvwxyz', '[gizlendi:github]'], ['xoxb-abcdefghijklmnopqrstuvwxyz', '[gizlendi:slack]'],
    ['xoxp-abcdefghijklmnopqrstuvwxyz', '[gizlendi:slack]'], ['AKIAABCDEFGHIJKLMNOP', '[gizlendi:aws]'],
    ['AIzaabcdefghijklmnopqrstuvwxyz', '[gizlendi:google]'], ['glpat-abcdefghijklmnopqrst', '[gizlendi:gitlab]'],
    ['hf_abcdefghijklmnopqrstuvwxyz', '[gizlendi:huggingface]'], ['Bearer abcdefghijklmnopqrstuvwxyz', 'Bearer [gizlendi:bearer]']
  ];
  for (const [girdi, beklenen] of gizli) assert.equal(O.sirMaskele(`anahtar ${girdi} bitti`, true), `anahtar ${beklenen} bitti`, girdi);
  for (const m of ['sk-kisa', 'hf_kisa', 'Bearer kısa', 'disk-bolumleri-uzun-adlar-listesi', 'task-force-ve-disk-bolumleri'])
    assert.equal(O.sirMaskele(m, true), m, m);
});

test('maskeleme (C): doğal dil biçiminde değer yalnız sır gibiyse ve yan cümleyi bitiriyorsa gizlenir', () => {
  const ayni = [
    'Şifre: Kapitel1 kelimesini çalışalım', 'password: October2026 is the example',
    'toplam token: 7250 milyon harcanmış', 'token: şunu azaltalım', 'şifre: bilmiyorum', 'secret: değil',
    'parola: karpuz', 'token: yok', 'password: correct horse battery staple'
  ];
  for (const m of ayni) assert.equal(O.sirMaskele(m, true), m, m);
  const gizli = [
    ['wifi şifresi: Kedi1234!', 'wifi şifresi: [gizlendi:parola]'], ['şifre: Kedi1234', 'şifre: [gizlendi:parola]'],
    ['parola: Kedi1234.', 'parola: [gizlendi:parola].'], ['şifre: Kedi1234, bunu sakla', 'şifre: [gizlendi:parola], bunu sakla'],
    ['password = hunter2\nbaşka satır', 'password = [gizlendi:parola]\nbaşka satır'],
    // en az 20 karakterlik rastgele dizgi ardından sözcük gelse de gizlenir
    ['token: AbCdEfGhIjKlMnOpQrStUv bunu kullan', 'token: [gizlendi:token] bunu kullan']
  ];
  for (const [girdi, beklenen] of gizli) assert.equal(O.sirMaskele(girdi, true), beklenen, girdi);
});

test('maskeleme (H1): kaçışlı tırnaklı değer sonuna kadar gizlenir, yapı bozulmaz', () => {
  const g = [
    ['{"password": "ab\\"secret"}', '{"password": [gizlendi:parola]}'],
    ['{"password": "a\\\\"}', '{"password": [gizlendi:parola]}'],
    ["{'token': 'x\\'yzSECRET1'}", "{'token': [gizlendi:token]}"],
    ['{"password": "ab\\"secret", "kullanici": "ali"}', '{"password": [gizlendi:parola], "kullanici": "ali"}']
  ];
  for (const [girdi, beklenen] of g) assert.equal(O.sirMaskele(girdi, true), beklenen, girdi);
  assert.ok(!O.sirMaskele('{"password": "ab\\"secret"}', true).includes('secret'));
});

test('maskeleme (H2): iç içe JSON (ters eğik çizgili tırnaklar) gizlenir', () => {
  const g = [
    ['{\\"password\\": \\"hunter2secret\\"}', '{\\"password\\": [gizlendi:parola]}'],
    ['{\\\\"password\\\\": \\\\"hunter2secret\\\\"}', '{\\\\"password\\\\": [gizlendi:parola]}'],
    ['{\\\\\\"password\\\\\\": \\\\\\"hunter2secret\\\\\\", \\\\\\"ad\\\\\\": \\\\\\"ali\\\\\\"}', '{\\\\\\"password\\\\\\": [gizlendi:parola], \\\\\\"ad\\\\\\": \\\\\\"ali\\\\\\"}'],
    ['{\\"api_key\\":\\"abcdefghijkl\\"}', '{\\"api_key\\":[gizlendi:anahtar]}']
  ];
  for (const [girdi, beklenen] of g) assert.equal(O.sirMaskele(girdi, true), beklenen, girdi);
});

test('maskeleme (H3): 8192 karaktere kadar tırnaklı değer gizlenir; kötü niyetli 1 MB girdide 60 ms altı', () => {
  // Tek başına ölçüm: Mac 15-20 ms, Windows PC 20-35 ms; paralel testlerde Windows'ta 60 ms'yi aşabildi. Amaç üstel takılmayı yakalamaktır.
  const SINIR = process.platform === 'win32' ? 150 : 60;
  for (const n of [301, 2000, 8192]) {
    const g = O.sirMaskele(`password="${'y'.repeat(n)}" sonra`, true);
    assert.equal(g, 'password=[gizlendi:parola] sonra', `${n} karakter`);
  }
  assert.equal(O.sirMaskele(`secret='${'Ab1'.repeat(700)}'`, true), 'secret=[gizlendi:gizli]');
  const kotu = {
    'açık tırnaklar': 'password="'.repeat(100000), 'ters eğik çizgiler': 'password="' + '\\'.repeat(1 << 20),
    'kapanmayan': 'password="' + 'a'.repeat(1 << 20), 'kaçışlı kapanmayan': 'password=\\"' + 'a'.repeat(1 << 20),
    'artan kaçış': Array.from({ length: 1400 }, (_, i) => 'password=' + '\\'.repeat(i + 1) + '"').join('')
  };
  for (const [ad, g] of Object.entries(kotu)) {
    // Duvar saati yerine işlemci süresi ölçülür ve en iyi üç denemeye bakılır: testler paralel koşarken (özellikle
    // az çekirdekli Windows makinelerinde) zamanlayıcı beklemesi sınırı yapay olarak aşıyordu; üstel takılma yine yakalanır.
    let ms = Infinity;
    for (let k = 0; k < 3 && ms > 60; k++) {
      const c0 = process.cpuUsage();
      O.sirMaskele(g, true);
      const c = process.cpuUsage(c0);
      ms = Math.min(ms, (c.user + c.system) / 1000);
    }
    assert.ok(ms <= SINIR, `${ad}: ${ms.toFixed(0)} ms`);
  }
});

test('maskeleme (H4): ek anahtar adları gizlenir (değer sır gibiyse)', () => {
  const g = [
    ['db_pass=abc123', 'db_pass=[gizlendi:parola]'], ['passwd: Kedi1234', 'passwd: [gizlendi:parola]'],
    ['pwd=Kedi1234!', 'pwd=[gizlendi:parola]!'], ['DB_PASSWORD=abc123XYZ', 'DB_PASSWORD=[gizlendi:parola]'],
    ['client_secret = "abcdEFGH1234"', 'client_secret = [gizlendi:gizli]'], ['access_token=abc123def456', 'access_token=[gizlendi:token]'],
    ['refresh_token: Abc123def456', 'refresh_token: [gizlendi:token]'], ['auth_token=Zy9Xw8Vu7T', 'auth_token=[gizlendi:token]'],
    ['private_key=Ab12Cd34Ef56', 'private_key=[gizlendi:ozel-anahtar]'], ['apikey=Ab12Cd34', 'apikey=[gizlendi:anahtar]'],
    ['api-key=Ab12Cd34', 'api-key=[gizlendi:anahtar]']
  ];
  for (const [girdi, beklenen] of g) assert.equal(O.sirMaskele(girdi, true), beklenen, girdi);
});

test('maskeleme (H5): kısa ya da küçük harfli çıplak değerler ve pass içeren sözcükler aynen kalır', () => {
  const ayni = [
    'password = required', 'password = abc', 'password=abc next', 'passwords = 5 adet', 'bypass = true', 'compass=north',
    'pass=Kedi1234', 'pwd=/home/ali', 'db_pass=yok', 'max_pass = 5', 'private_key = yok'
  ];
  for (const m of ayni) assert.equal(O.sirMaskele(m, true), m, m);
});

test('maskeleme (G): 1 MB tek satırlık girdide en çok 200 ms', () => {
  const girdiler = {
    'kelime': 'merhaba dünya '.repeat(75000), 'sk-': 'sk-'.repeat(350000), 'anahtar': 'password'.repeat(130000),
    'etiket': 'token: '.repeat(150000), 'tek-sozcuk': 'a'.repeat(1 << 20), 'PEM': '-----BEGIN PRIVATE KEY-----\n'.repeat(35000),
    'Bearer': 'Bearer '.repeat(150000), 'esit': 'api_key='.repeat(120000)
  };
  for (const [ad, g] of Object.entries(girdiler)) {
    const t0 = process.hrtime.bigint();
    O.sirMaskele(g, true);
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    assert.ok(ms <= 200, `${ad}: ${ms.toFixed(0)} ms`);
  }
});

test('dökümde pencere genişlerken toplam okuma en çok tavan kadardır (E)', t => {
  const sid = 'okuma-butce';
  const yol = path.join(PROJELER, 'p', sid + '.jsonl');
  const satir = JSON.stringify({ type: 'system', note: 'x'.repeat(2000) });
  fs.writeFileSync(yol, Array.from({ length: 1500 }, () => satir).join('\n') + '\n'); // ~3 MB, hiç sessionId yok
  const onceki = process.env.HAFIZ_PROJELER_DIZIN; process.env.HAFIZ_PROJELER_DIZIN = PROJELER;
  const gercekOku = fs.readSync; let toplam = 0;
  fs.readSync = (...a) => { const n = gercekOku(...a); toplam += n; return n; };
  t.after(() => { fs.readSync = gercekOku; if (onceki === undefined) delete process.env.HAFIZ_PROJELER_DIZIN; else process.env.HAFIZ_PROJELER_DIZIN = onceki; });
  const TAVAN = 1024 * 1024;
  const r = O.dokumDogrula({ session_id: sid, transcript_path: yol }, TAVAN);
  fs.readSync = gercekOku;
  assert.equal(r.ok, false); assert.equal(r.kod, 'dokum-kimlik-yok');
  assert.ok(toplam <= TAVAN + 256 * 1024, `okunan ${toplam} bayt, tavan ${TAVAN} (+ilk satır incelemesi)`);
});

test('maskeleme kapalıyken metin aynen kalır', () => {
  for (const [sir] of SIRLAR) assert.equal(O.sirMaskele(sir, false), sir);
  assert.equal(O.sirMaskele('password=fakefake1', false), 'password=fakefake1');
});

test('maskeleme: durum dosyalarına (json ve md) maskelenmiş mesaj yazılır, ayar dosyasından kapatılır', () => {
  const satirlar = ['sk-ant-api03-FAKEfakeFAKEfakeFAKE0123', 'password=fakefake1 ve sonrası'].map((m, i) => kullanici('maske1', `mesaj ${i}: ${m}`));
  const a = onceKos('maske1', satirlar);
  assert.equal(a.kod, 0);
  const json = fs.readFileSync(a.json, 'utf8'); const md = fs.readFileSync(path.join(path.dirname(a.json), 'son-mesajlar.md'), 'utf8');
  for (const t of [json, md]) {
    assert.ok(!t.includes('FAKEfakeFAKEfakeFAKE0123') && !t.includes('fakefake1'), 'sır kalmamalı');
    assert.ok(t.includes('[gizlendi:anthropic]') && t.includes('[gizlendi:parola]'));
  }
  const ayar = path.join(KOK, 'kapali.json');
  fs.writeFileSync(ayar, JSON.stringify({ sirMaskeleme: false }));
  const b = onceKos('maske2', satirlar.map(s => s.replace('"maske1"', '"maske2"')), '', { ...ORTAM, HAFIZ_AYAR_DOSYASI: ayar });
  assert.ok(fs.readFileSync(b.json, 'utf8').includes('fakefake1'), 'ayar kapalıyken olduğu gibi saklanır');
});

test('dev satır: dökümün sonu 9 MB tek satırsa önceki kullanıcı mesajları yine saklanır (2 sn altı)', () => {
  const satirlar = Array.from({ length: 30 }, (_, i) => kullanici('dev1', `önceki mesaj ${i}`));
  const dev = JSON.stringify({ type: 'assistant', sessionId: 'dev1', message: { role: 'assistant', content: 'x'.repeat(9 * 1024 * 1024) } });
  const r = onceKos('dev1', satirlar, dev + '\n');
  assert.equal(r.kod, 0);
  assert.ok(r.veri, 'durum dosyası yazılmalı');
  const metinler = r.veri.mesajlar.map(m => m.metin);
  assert.ok(metinler.includes('önceki mesaj 29') && metinler.includes('önceki mesaj 0'), metinler.join('|'));
  assert.ok(r.ms < 2000, `süre ${r.ms} ms`);
});
