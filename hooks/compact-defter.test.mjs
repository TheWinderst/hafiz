import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as O from './compact-ortak.mjs';

const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'hafiz-defter-'));
const durum = path.join(kok, 'durum');
const projeler = path.join(kok, 'projects');
const gunluk = path.join(durum, 'olaylar.jsonl');
process.env.HAFIZ_DURUM_DIZIN = durum;
test.after(() => fs.rmSync(kok, { recursive: true, force: true }));

test('Defter kalemleri gerçek kayıt yazımından sonra işaretlenir, özet bitişi bekler', () => {
  const sid = 'kalemler';
  const ilk = O.asamaBasladi(sid, 'manual', 80000, 'ilk-olay');
  assert.deepEqual(ilk.kalemler, { kullaniciKarar: false, asistanKarar: false, sonMesaj: false, isler: false, ozet: false });
  assert.deepEqual(ilk.karne, { gecen: null, ortanca10: null, son10: [] });
  const kayit = O.durumYaz(sid, 'manual', {
    mesajlar: [{ metin: 'Bir mesaj' }], skiller: [], iz: {
      kararlar: [{ metin: 'Bu karar  aynı kalsın.' }],
      isciler: [{ kimlik: 'isci1', bitti: false }, { kimlik: 'isci2', bitti: true }]
    }
  });
  O.asamaKalemleri(sid, 'baska-olay', kayit);
  assert.deepEqual(O.asamaOku(sid), ilk);
  O.asamaKalemleri(sid, ilk.olay, kayit);
  const ilerleme = O.asamaOku(sid);
  assert.equal(ilerleme.asama, 'basladi');
  assert.deepEqual(ilerleme.kalemler, { kullaniciKarar: 1, asistanKarar: 0, sonMesaj: 1, isler: 1, ozet: false });
  const son = O.asamaBitti(sid, 'manual', 'kısa özet', new Date(Date.parse(ilk.ts) + 62000));
  assert.deepEqual(son.kalemler, { ...ilerleme.kalemler, ozet: true });
  assert.equal(son.sonuc.sureSn, 62);
  assert.deepEqual(son.sonuc.kararlar, ['Bu karar  aynı kalsın.']);
  assert.equal(son.sonuc.isSayisi, 1);
  assert.equal(son.olay, ilk.olay);
});

test('PreCompact ve PostCompact kaydedilmiş kararları sırayla ve yalnız oturum aşamasında gösterir', () => {
  const sid = 'sinirlar';
  const yol = path.join(projeler, 'deneme', `${sid}.jsonl`);
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  const kullanici = i => `Karar: ${i} numaralı örnek aynı kalsın!`;
  const asistan = i => `Bu tur ${i} numaralı örnek için ${'ayrıntılı '.repeat(24)} raporu yazacağım.`;
  const satirlar = Array.from({ length: 14 }, (_, i) => {
    const ortak = { sessionId: sid, timestamp: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString() };
    return [
      { ...ortak, type: 'user', uuid: `k${i}`, message: { role: 'user', content: kullanici(i) } },
      { ...ortak, type: 'assistant', uuid: `a${i}`, message: { role: 'assistant', id: `m${i}`, content: [{ type: 'text', text: asistan(i) }] } }
    ];
  }).flat();
  fs.writeFileSync(yol, satirlar.map(s => JSON.stringify(s)).join('\n') + '\n');
  const girdi = { session_id: sid, transcript_path: yol, trigger: 'manual', compact_summary: 'günlüğe girmeyen özet' };
  for (const betik of ['compact-oncesi.mjs', 'compact-sonrasi-kaydet.mjs']) {
    const dosya = fileURLToPath(new URL(betik, import.meta.url));
    const r = spawnSync(process.execPath, [dosya], {
      input: JSON.stringify(girdi), encoding: 'utf8', timeout: 10000,
      env: { ...process.env, HAFIZ_PROJELER_DIZIN: projeler, HAFIZ_TEST: '1' }
    });
    assert.equal(r.status, 0, r.stderr);
    if (betik === 'compact-oncesi.mjs') {
      const { mesajlar } = O.durumOku(sid);
      assert.ok(mesajlar.length >= 20);
      assert.deepEqual(O.asamaOku(sid).kalemler, { kullaniciKarar: 14, asistanKarar: 14, sonMesaj: mesajlar.length, isler: 0, ozet: false });
    }
  }
  const { sonuc } = O.asamaOku(sid);
  assert.deepEqual(sonuc.kararlar, Array.from({ length: 12 }, (_, i) => kullanici(13 - i)));
  assert.deepEqual(sonuc.asistanKararlari, Array.from({ length: 12 }, (_, i) => asistan(13 - i).slice(0, 200)));
  const satir = fs.readFileSync(gunluk, 'utf8').trimEnd().split('\n').at(-1);
  assert.doesNotMatch(satir, /örnek|ayrıntılı|günlüğe girmeyen|"kararlar"|"asistanKararlari"|"isSayisi"/);
});

test('Süre karnesi son 10 geçerli süreyi kayıt sırasıyla alır ve önceki süreleri dondurur', () => {
  const sureler = [12, 4, 17, 7, 5, 6, 2, 8, 11, 3.5, 14];
  const satirlar = [...sureler, -2, null, '23'].map(sureSn => JSON.stringify({ sureSn }));
  fs.writeFileSync(gunluk, [...satirlar, '{yarım satır'].join('\n') + '\n');
  const bas = O.asamaBasladi('karne', 'auto', 90000);
  assert.equal(bas.beklenenSn, 7);
  assert.deepEqual(bas.karne, { gecen: 14, ortanca10: 6.5, son10: sureler.slice(1) });
  O.gunlukEkle('olaylar.jsonl', { sureSn: 1000 });
  const son = O.asamaBitti('karne', 'auto', 'özet', new Date(Date.parse(bas.ts) + 7500));
  assert.deepEqual(son.karne, bas.karne);
  assert.equal(son.sonuc.sureSn, 7.5);
});

test('Eski aşama dosyası yeni alanları taşımadan bitirilebilir', () => {
  const sid = 'eski-kayit';
  const ts = '2026-01-01T10:00:00Z';
  fs.writeFileSync(gunluk, JSON.stringify({ sureSn: 61.9 }) + '\n');
  O.atomikYaz(O.asamaYolu(sid), JSON.stringify({ asama: 'basladi', olay: 'eski-olay', ts, tetik: 'manual', onTokens: 70000, beklenenSn: 80, sonuc: null }));
  const v = O.asamaBitti(sid, undefined, 'özet', new Date(Date.parse(ts) + 60000));
  assert.deepEqual([v.olay, v.tetik, v.onTokens, v.beklenenSn, v.sonuc.sureSn], ['eski-olay', 'manual', 70000, 80, 60]);
  assert.deepEqual(v.karne, { gecen: 61.9, ortanca10: 61.9, son10: [61.9] });
  assert.deepEqual(v.sonuc.kararlar, []);
  assert.deepEqual(v.sonuc.asistanKararlari, []);
});
