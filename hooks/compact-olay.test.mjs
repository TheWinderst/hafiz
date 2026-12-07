import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import * as O from './compact-ortak.mjs';

const DIZIN = path.dirname(fileURLToPath(import.meta.url));
const SID = 'olay-ornek';
const kullanici = (content, ek) => ({ type: 'user', message: { role: 'user', content }, ...ek });
const sinir = { type: 'system', subtype: 'compact_boundary' };

function kur(t, dil) {
  const kok = fs.mkdtempSync(path.join(DIZIN, '.olay-'));
  t.after(() => fs.rmSync(kok, { recursive: true, force: true }));
  const home = path.join(kok, 'ev');
  const projeler = path.join(home, 'projeler');
  const durum = path.join(home, 'durum');
  const yol = path.join(projeler, 'p', SID + '.jsonl');
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  const env = { PATH: process.env.PATH, HOME: home, USERPROFILE: home, HAFIZ_DURUM_DIZIN: durum, HAFIZ_PROJELER_DIZIN: projeler };
  if (dil) {
    env.HAFIZ_AYAR_DOSYASI = path.join(home, 'ayar.json');
    fs.writeFileSync(env.HAFIZ_AYAR_DOSYASI, JSON.stringify({ dil }));
  }
  const g = { session_id: SID, transcript_path: yol, trigger: 'auto', source: 'compact' };
  let sira = 0;
  const ekle = (...satirlar) => fs.appendFileSync(yol, satirlar.map(d => JSON.stringify({
    sessionId: SID, uuid: 'u' + sira++, ...d
  })).join('\n') + '\n');
  const kos = (betik, args) => {
    const r = spawnSync(process.execPath, [path.join(DIZIN, betik), ...args], {
      env, input: JSON.stringify(g), encoding: 'utf8', timeout: 5000
    });
    assert.equal(r.status, 0, r.error || r.stderr);
    assert.equal(r.stderr, '');
    return r.stdout;
  };
  return {
    ekle, yol, durum,
    oncesi: () => kos('compact-oncesi.mjs', []),
    geri: (n = 1) => kos('compact-geri-yukle.mjs', ['--parca', String(n)]),
    kayit: () => JSON.parse(fs.readFileSync(path.join(durum, SID, 'son-mesajlar.json'), 'utf8'))
  };
}

test('ön kayıt döküm konumunu taşır, sınır henüz gelmediyse de olay tutar', t => {
  const f = kur(t);
  f.ekle(kullanici('ilk söz'));
  assert.match(f.oncesi(), /^ÖZET TALİMATI/);
  const k = f.kayit();
  assert.equal(k.olay?.surum, 1);
  assert.equal(k.olay.dokum, fs.realpathSync(f.yol));
  assert.equal(k.olay.boyut, fs.statSync(f.yol).size);
  assert.equal(k.olay.sonUuid, 'u0');
  assert.match(k.olay.kimlik, /^[a-f0-9]{16}$/);
  assert.deepEqual(O.olayEslestir(k, f.yol), { esles: true, neden: 'sinir-bekliyor' });
  assert.match(f.geri(), /ilk söz/);
  assert.doesNotMatch(f.geri(), /^Kaynak:/m);
});

test('iki ayrı ön kayıt kendi son sözünü ve farklı olay kimliklerini taşır', t => {
  const f = kur(t);
  f.ekle(kullanici('birinci olay'));
  f.oncesi();
  const ilk = f.kayit();
  assert.match(f.geri(), /birinci olay/);
  f.ekle(sinir, kullanici('ikinci olay'));
  f.oncesi();
  f.ekle(sinir);
  const ikinci = f.kayit();
  assert.notEqual(ilk.olay?.kimlik, ikinci.olay?.kimlik);
  assert.match(f.geri(), /ikinci olay/);
  assert.doesNotMatch(f.geri(), /^Kaynak:/m);
});

test('ikinci ön kayıt yoksa yeni söz ve yalnız ilk parçada tek kaynak satırı gelir', t => {
  const f = kur(t);
  f.ekle(kullanici('ilk mesaj'));
  f.oncesi();
  f.ekle(sinir, ...Array.from({ length: 10 }, (_, i) => kullanici(`sonradan ${i} ` + 'z'.repeat(1400))), sinir);
  const ilk = f.geri();
  assert.match(ilk, /sonradan 9/);
  assert.equal((ilk.match(/^Kaynak: compact anında/mg) || []).length, 1);
  const ikinci = f.geri(2);
  assert.match(ikinci, /sonradan/);
  assert.doesNotMatch(ikinci, /^Kaynak:/m);
});

test('elle compact komutu ve özet yeni insan mesajı sayılmaz', t => {
  const f = kur(t);
  f.ekle(kullanici('ilk mesaj'));
  f.oncesi();
  f.ekle(sinir, kullanici('özet', { isCompactSummary: true }), kullanici('<command-name>/compact</command-name>'));
  const cikti = f.geri();
  assert.match(cikti, /ilk mesaj/);
  assert.doesNotMatch(cikti, /Kaynak:|\/compact|özet\n/);
});

test('kısalan döküm ret geçerli olsa da eldeki ön kaydın eski olduğunu söyler', t => {
  const f = kur(t);
  f.ekle(kullanici('önceki mesaj ' + 'x'.repeat(500)));
  f.oncesi();
  fs.truncateSync(f.yol, 0);
  f.ekle(sinir);
  const cikti = f.geri();
  assert.match(cikti, /önceki mesaj/);
  assert.match(cikti, /^Kaynak: ön kayıt bu olayla eşleşmedi.*dokum-kisaldi/m);
});

test('İngilizcede iki kaynak metni de İngilizce gösterilir', t => {
  const f = kur(t, 'en');
  f.ekle(kullanici('initial ' + 'x'.repeat(500)));
  f.oncesi();
  f.ekle(kullanici('later'));
  assert.match(f.geri(), /^Source: read live from the transcript/m);
  fs.truncateSync(f.yol, 0);
  f.ekle(sinir);
  assert.match(f.geri(), /^Source: the snapshot did not match/m);
});

test('eski biçim ön kayıt tazelik kuralını kullanmaya devam eder', t => {
  const f = kur(t);
  f.ekle(kullanici('güncel döküm'));
  f.oncesi();
  const k = f.kayit();
  delete k.olay;
  k.mesajlar[0].metin = 'eski biçimde önceden saklanan mesaj';
  const kayitYolu = path.join(f.durum, SID, 'son-mesajlar.json');
  fs.writeFileSync(kayitYolu, JSON.stringify(k));
  assert.match(f.geri(), /eski biçimde önceden saklanan mesaj/);
  k.olusturma = new Date(Date.now() - 31 * 60000).toISOString();
  fs.writeFileSync(kayitYolu, JSON.stringify(k));
  assert.match(f.geri(), /güncel döküm/);
});
