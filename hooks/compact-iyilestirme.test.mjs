import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const KOK = fs.mkdtempSync(path.join(os.tmpdir(), 'hafiz-iyilestirme-'));
const DURUM = path.join(KOK, 'durum');
const PROJELER = path.join(KOK, 'projects');
fs.mkdirSync(path.join(PROJELER, 'p'), { recursive: true });
process.env.HAFIZ_DURUM_DIZIN = DURUM;
process.env.HAFIZ_PROJELER_DIZIN = PROJELER;
process.env.HAFIZ_TEST = '1';
delete process.env.HAFIZ_AYAR_DOSYASI;
const O = await import('./compact-ortak.mjs');
test.after(() => fs.rmSync(KOK, { recursive: true, force: true }));

test('sirMaskele hızlı ön süzgeç: tüm sır türleri maskelenir, temiz metin bozulmaz', () => {
  assert.equal(O.sirMaskele('Bugün hava çok güzel ve kod temiz çalışıyor.'), 'Bugün hava çok güzel ve kod temiz çalışıyor.');
  assert.match(O.sirMaskele('sk-ant-api03-1234567890abcdefghij'), /\[gizlendi:anthropic\]/);
  assert.match(O.sirMaskele('sk-1234567890abcdefghij'), /\[gizlendi:openai\]/);
  assert.match(O.sirMaskele('ghp_1234567890abcdefghij'), /\[gizlendi:github\]/);
  assert.match(O.sirMaskele('AIzaSyA1234567890abcdefg'), /\[gizlendi:google\]/);
  assert.match(O.sirMaskele('hf_1234567890abcdefghij'), /\[gizlendi:huggingface\]/);
  assert.match(O.sirMaskele('Bearer abcdefghijklmnopqrstuv'), /\[gizlendi:bearer\]/);
  assert.match(O.sirMaskele('AKIAIOSFODNN7EXAMPLE'), /\[gizlendi:aws\]/);
  assert.match(O.sirMaskele('parola: Gizli123!'), /\[gizlendi:parola\]/);
  assert.match(O.sirMaskele('{"token": "xyz987"}'), /\[gizlendi:token\]/);
  assert.match(O.sirMaskele('-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----'), /\[gizlendi:ozel-anahtar\]/);
});

test('turnOrigin sdk insan talimatı korunur; task_notification ve system reddedilir', () => {
  const baz = (text, turnOrigin) => ({
    type: 'user',
    message: { role: 'user', content: text },
    timestamp: '2027-01-01T10:00:00Z',
    turnOrigin
  });
  assert.equal(O.kullaniciMesaji(baz('SDK ilk talimatı.', 'sdk')), 'SDK ilk talimatı.');
  assert.equal(O.kullaniciMesaji(baz('İnsan mesajı.', 'human')), 'İnsan mesajı.');
  assert.equal(O.kullaniciMesaji(baz('Bildirim.', 'task_notification')), null);
  assert.equal(O.kullaniciMesaji(baz('Sistem mesajı.', 'system')), null);
});

test('ilkMesaj çapası 5 ardışık sıkıştırmada korunur ve görünürken yinelenmez', () => {
  const sid = 'anchor-chain-test';
  const ilk = { zaman: '2027-01-01T09:00:00Z', metin: 'ANA HEDEF: Çok dilli belge motorunu kur ve dışarıya asla gönderme.' };
  // İlk sıkıştırmada ilk mesaj listede zaten var -> önsözde yinelenmez.
  const v1 = O.durumYaz(sid, 'auto', { mesajlar: [ilk], skiller: [] });
  assert.equal(v1.ilkMesaj.metin, ilk.metin);
  assert.doesNotMatch(O.parcaMetni(1, v1, sid), /Oturumun ilk hedefi/);

  // 5 sıkıştırma boyunca yeni mesajlar eklenir -> ilkMesaj artık listede değil, önsözde çapa olarak çıkar.
  let son = v1;
  for (let tur = 1; tur <= 5; tur++) {
    const yeniMesajlar = Array.from({ length: 8 }, (_, i) => ({
      zaman: `2027-01-01T1${tur}:0${i}:00Z`,
      metin: `Tur ${tur} mesaj ${i} devam ediyoruz.`
    }));
    son = O.durumYaz(sid, 'auto', { mesajlar: yeniMesajlar, skiller: [] });
    assert.equal(son.ilkMesaj.metin, ilk.metin);
  }
  const p1 = O.parcaMetni(1, son, sid);
  assert.match(p1, /Oturumun ilk hedefi/);
  assert.match(p1, /ANA HEDEF: Çok dilli belge motorunu kur/);
});

test('kararBirlestir O(N) önek kovası 1500+ kayıtta kesik kopyayı düşürür ve hızlı çalışır', () => {
  const on = 'Bu çok önemli bir karar cümlesidir ve kullanıcı özellikle bütün ayrıntıların korunmasını istedi. ';
  const uzun = on.repeat(5) + 'SON KISIM TAM METİN.';
  const kesik = uzun.slice(0, 319) + '…';
  const liste = [
    { zaman: '2027-01-01T10:00:00Z', metin: kesik },
    { zaman: '2027-01-01T10:01:00Z', metin: uzun }
  ];
  for (let i = 0; i < 1500; i++) {
    liste.push({ zaman: `2027-01-01T11:00:${String(i % 60).padStart(2, '0')}Z`, metin: `Benzersiz karar kaydı numara ${i} mutlaka korunsun.` });
  }
  const t0 = performance.now();
  const sonuc = O.kararBirlestir(liste, [], 2000);
  const ms = performance.now() - t0;
  assert.ok(sonuc.some(x => x.metin === uzun), 'tam metin kalmalı');
  assert.ok(!sonuc.some(x => x.metin === kesik), 'kesik kopya düşmeli');
  assert.equal(sonuc.length, 1501);
  assert.ok(ms < 1000, `yavaş: ${ms.toFixed(1)}ms`);
});

test('gunlukEkle histerezis ile her satırda yeniden yazmaz; esik aşılınca 2000 satıra budar', () => {
  const dizin = path.join(KOK, 'histerezis');
  fs.mkdirSync(dizin, { recursive: true });
  const yol = path.join(dizin, 'kapi.jsonl');
  fs.writeFileSync(yol, Array.from({ length: 2050 }, (_, i) => JSON.stringify({ i, n: 'test-satiri' })).join('\n') + '\n');
  const eski = process.env.HAFIZ_DURUM_DIZIN;
  process.env.HAFIZ_DURUM_DIZIN = dizin;
  try {
    // 2051 <= 2200 eşiği -> yeniden yazmadan ekler.
    assert.equal(O.gunlukEkle('kapi.jsonl', { i: 2050, n: 'test-satiri' }), true);
    assert.equal(fs.readFileSync(yol, 'utf8').trim().split('\n').length, 2051);
    // 2200 üstüne çıkınca 2000'e budar.
    fs.writeFileSync(yol, Array.from({ length: 2210 }, (_, i) => JSON.stringify({ i, n: 'test-satiri' })).join('\n') + '\n');
    assert.equal(O.gunlukEkle('kapi.jsonl', { i: 2210, n: 'test-satiri' }), true);
    assert.equal(fs.readFileSync(yol, 'utf8').trim().split('\n').length, 2000);
  } finally { process.env.HAFIZ_DURUM_DIZIN = eski; }
});
