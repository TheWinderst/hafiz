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

// Basılan her blok: tam (özgün uzunlukta) ya da başlığında KIRPIK ve özgün uzunluğu yazılı.
const bloklar = metin => [...metin.matchAll(/── ([^\n]*) ──\n<<ID(\d{3})>> (ş*)/g)].map(m => ({ baslik: m[1], id: Number(m[2]), bas: m[3].length }));
const tamYaDaIsaretli = (c, boy) => {
  for (const b of c.flatMap(bloklar)) {
    const k = /KIRPIK: özgün (\d+) karakter/.exec(b.baslik);
    if (k) { assert.equal(Number(k[1]), 10 + boy(b.id)); assert.ok(b.bas < boy(b.id)); } else assert.equal(b.bas, boy(b.id), `ID${b.id} ortadan kesildi`);
  }
};

test('garantili son 20 sığmasa da hiçbiri düşmez; sığmayan eskiler bütün düşer ve tek satırla bildirilir', () => {
  mdKur();
  const boy = i => (i % 4 === 0 ? 3900 : 900);
  const veri = { mesajlar: mesajlar(60, boy), skiller: ['ornek-beceri'] };
  const c = parcalar(veri);
  const basilan = c.flatMap(idler);
  for (const p of c) assert.ok(p.length <= O.SINIR.cikti - 1, `uzunluk ${p.length}`);
  // yeniden eskiye kesintisiz on ek; hic ortusme yok; garantili 20'nin hepsi var
  assert.deepEqual(basilan, Array.from({ length: basilan.length }, (_, i) => i));
  assert.ok(basilan.length >= 20);
  tamYaDaIsaretli(c, boy);
  const kirpik = c.join('').split('KIRPIK: özgün').length - 1;
  assert.match(c[0], new RegExp(`Son 20 mesajın hepsi aşağıda: ${20 - kirpik} tam, ${kirpik} kırpık`));
  const satir = c[2].trim().split('\n').pop();
  const m = /^\[…(\d+) eski mesaj üç parçaya sığmadı ve basılmadı \(en eskiler; yeniler yukarıda\); tam liste: (.+)\]$/.exec(satir);
  assert.ok(m, 'dusen satiri yok: ' + satir.slice(0, 120));
  assert.equal(Number(m[1]) + basilan.length, veri.mesajlar.length);
  assert.equal(m[2], O.durumDosyalari(SID).md);
  assert.equal(c.join('').split('sığmadı ve basılmadı').length - 1, 1, 'satir tek olmali');
});

test('son parca neredeyse dolu: garantisiz eskiler bütün düşer, garantililer kırpılıp işaretlenir', () => {
  mdKur();
  const veri = { mesajlar: mesajlar(30, 2280), skiller: [] };
  const c = parcalar(veri);
  for (const p of c) assert.ok(p.length <= O.SINIR.cikti - 1);
  const basilan = c.flatMap(idler);
  assert.deepEqual(basilan, Array.from({ length: 20 }, (_, i) => i));
  tamYaDaIsaretli(c, () => 2280);
  const sayi = Number(/\[…(\d+) eski mesaj/.exec(c[2])[1]);
  assert.equal(sayi + basilan.length, 30);
  assert.deepEqual(O.basimSayilari(veri, SID), { kullaniciMesaj: 20, asistanMesaj: 0, kirpikMesaj: c.join('').split('KIRPIK: özgün').length - 1, dusenMesaj: 10 });
});

test('asiri uzun zaman alani 64 karaktere kısalır; garantili mesaj düşmez, tavan aşılmaz', () => {
  const m = mesajlar(40, 3900); m.forEach(x => { x.zaman = 'z'.repeat(5600); });
  const c = parcalar({ mesajlar: m, skiller: [] });
  for (const p of c) assert.ok(p.length <= O.SINIR.cikti - 1);
  assert.ok(!c.join('').includes('z'.repeat(65)));
  assert.deepEqual(c.flatMap(idler), Array.from({ length: 20 }, (_, i) => i));
  tamYaDaIsaretli(c, () => 3900);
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
  assert.match(p3, /\[…\d+ eski mesaj üç parçaya sığmadı ve basılmadı \(en eskiler; yeniler yukarıda\)\]$/);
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
