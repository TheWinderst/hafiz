import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DIZIN = path.dirname(fileURLToPath(import.meta.url));
const KOK = fs.mkdtempSync(path.join(DIZIN, '.parca-'));
process.env.HAFIZ_DURUM_DIZIN = path.join(KOK, 'durum');
process.env.HAFIZ_TEST = '1';
const O = await import(pathToFileURL(path.join(DIZIN, 'compact-ortak.mjs')).href);
test.after(() => fs.rmSync(KOK, { recursive: true, force: true }));

const SID = 'parca-test';
const mesajlar = (adet, uzunluk) => Array.from({ length: adet }, (_, i) => ({
  zaman: `2026-11-30T00:${String(i % 60).padStart(2, '0')}:00.000Z`,
  metin: `<<ID${String(i).padStart(3, '0')}>> ` + 'ş'.repeat(typeof uzunluk === 'function' ? uzunluk(i) : uzunluk)
}));
const parcalar = (veri) => [1, 2, 3].map(n => O.parcaMetni(n, veri, SID));
const idler = (metin) => [...metin.matchAll(/<<ID(\d{3})>>/g)].map(m => Number(m[1]));
const mdKur = () => { fs.mkdirSync(path.join(KOK, 'durum', SID), { recursive: true }); fs.writeFileSync(O.durumDosyalari(SID).md, 'x'); };

test('sigmayan en eski mesajlar butun duser ve tek satirla bildirilir', () => {
  mdKur();
  const veri = { mesajlar: mesajlar(60, i => (i % 4 === 0 ? 3900 : 900)), skiller: ['ornek-beceri'] };
  const c = parcalar(veri);
  const basilan = c.flatMap(idler);
  for (const p of c) assert.ok(p.length <= O.SINIR.cikti - 1, `uzunluk ${p.length}`);
  // yeniden eskiye kesintisiz on ek; hic ortusme yok
  assert.deepEqual(basilan, Array.from({ length: basilan.length }, (_, i) => i));
  // basilan her mesaj tam (ortadan kesilmedi)
  for (const p of c) for (const m of p.matchAll(/<<ID(\d{3})>> (ş+)/g)) assert.equal(m[2].length, Number(m[1]) % 4 === 0 ? 3900 : 900);
  const satir = c[2].trim().split('\n').pop();
  const m = /^\[…(\d+) eski mesaj üç parçaya sığmadı ve basılmadı \(en eskiler; yeniler yukarıda tam\); tam liste: (.+)\]$/.exec(satir);
  assert.ok(m, 'dusen satiri yok: ' + satir.slice(0, 120));
  assert.equal(Number(m[1]) + basilan.length, veri.mesajlar.length);
  assert.equal(m[2], O.durumDosyalari(SID).md);
  assert.equal(c.join('').split('sığmadı ve basılmadı').length - 1, 1, 'satir tek olmali');
});

test('son parca neredeyse dolu: satir sigsin diye o parcanin en eskisi de butun duser', () => {
  mdKur();
  // her blok 2323 karakter: parca 3 penceresi 4 blokla 9292 olur; baslik + satir eklenince 9499 kesin asilir
  const veri = { mesajlar: mesajlar(30, 2280), skiller: [] };
  const pen = O.pencereler(veri.mesajlar);
  assert.ok(pen.length > 3);
  const baslik3 = O.parcaMetni(2, veri, SID).split('\n')[0].replace('devam 2', 'devam 3').length + 1;
  const ham = baslik3 + pen[2].reduce((t, x) => t + O.mesajBlogu(x).length, 0) +
    O.dusenSatiri(99, SID).length;
  assert.ok(ham > O.SINIR.cikti - 1, `on kosul: ham ${ham} sinirin altinda`);
  const c = parcalar(veri);
  assert.ok(c[2].length <= O.SINIR.cikti - 1);
  assert.ok(idler(c[2]).length < pen[2].length, 'en eski mesaj dusmedi');
  assert.deepEqual(idler(c[2]), pen[2].slice(0, idler(c[2]).length).map(m => Number(m.metin.slice(4, 7))), 'dusen en eski olmali');
  const sayi = Number(/\[…(\d+) eski mesaj/.exec(c[2])[1]);
  assert.equal(sayi + c.flatMap(idler).length, 30);
  for (const p of c) for (const m of p.matchAll(/<<ID\d{3}>> (ş+)/g)) assert.equal(m[1].length, 2280);
});

test('asiri uzun zaman alani: son mesaj da butun duser, metin ortadan kesilmez', () => {
  const m = mesajlar(40, 3900); m.forEach(x => { x.zaman = 'z'.repeat(5600); });
  const c = parcalar({ mesajlar: m, skiller: [] });
  assert.ok(c[2].length <= O.SINIR.cikti - 1);
  for (const p of c) for (const x of p.matchAll(/<<ID\d{3}>> (ş*)/g)) assert.equal(x[1].length, 3900);
  assert.match(c[2], /eski mesaj üç parçaya sığmadı/);
});

test('sigan listede satir yok', () => {
  const veri = { mesajlar: mesajlar(12, 1500), skiller: [] };
  const c = parcalar(veri);
  assert.ok(!c.join('').includes('sığmadı'));
  assert.ok(c[1].startsWith("KULLANICININ SON MESAJLARI (devam 2)"));
  assert.equal(c.flatMap(idler).length, 12);
});

test('tam liste dosyasi yoksa satir yol yazmaz', () => {
  const sid = 'mdsiz';
  const veri = { mesajlar: mesajlar(60, 1200), skiller: [] };
  const p3 = O.parcaMetni(3, veri, sid);
  assert.match(p3, /\[…\d+ eski mesaj üç parçaya sığmadı ve basılmadı \(en eskiler; yeniler yukarıda tam\)\]$/);
});


test('tek parçalı ayar: ilk parça hem başlığı hem de düşenlerin sayısını taşır', async () => {
  const d = path.join(KOK, 'tek'); fs.mkdirSync(d);
  for (const ad of ['compact-ortak.mjs', 'hafiz-ayar.mjs']) fs.copyFileSync(path.join(DIZIN, ad), path.join(d, ad));
  fs.writeFileSync(path.join(d, 'hafiz-ayar.json'), JSON.stringify({ parcaSayisi: 1 }));
  const bir = await import(pathToFileURL(path.join(d, 'compact-ortak.mjs')).href);
  const veri = { mesajlar: mesajlar(30, 2200), skiller: [] };
  const cikti = bir.parcaMetni(1, veri, 'tek');
  assert.match(cikti, /^KULLANICININ SON MESAJLARI/);
  const satir = cikti.match(/\[…(\d+) eski mesaj bir parçaya sığmadı/);
  assert.ok(satir);
  assert.equal(Number(satir[1]) + idler(cikti).length, 30);
  assert.ok(cikti.length <= bir.SINIR.cikti - 1);
});

test('son parça ayarı uygulanır; İngilizce düşüş satırı yalnız son parçada çıkar', async () => {
  const d = path.join(KOK, 'bes'); fs.mkdirSync(d);
  for (const ad of ['compact-ortak.mjs', 'hafiz-ayar.mjs']) fs.copyFileSync(path.join(DIZIN, ad), path.join(d, ad));
  fs.writeFileSync(path.join(d, 'hafiz-ayar.json'), JSON.stringify({ parcaSayisi: 5, dil: 'en' }));
  const bes = await import(pathToFileURL(path.join(d, 'compact-ortak.mjs')).href);
  const veri = { mesajlar: mesajlar(30, 3500), skiller: [] };
  const ciktilar = [1, 2, 3, 4, 5].map(n => bes.parcaMetni(n, veri, 'bes'));
  for (const cikti of ciktilar.slice(0, -1)) assert.doesNotMatch(cikti, /did not fit/);
  const satir = ciktilar[4].match(/\[…(\d+) older messages did not fit in 5 parts/);
  assert.ok(satir);
  assert.equal(Number(satir[1]) + ciktilar.flatMap(idler).length, 30);
});
