import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AYAR_YOLU = fileURLToPath(new URL('./hafiz-ayar.json', import.meta.url));
const VARSAYILAN = {
  durumDizini: '~/.claude/hafiz-durum', saklamaGunu: 7, boyutMB: 50,
  toplamKarakter: 80000, mesajKarakter: 5600, parcaSayisi: 3,
  parcaKarakter: 9500, ozetSayisi: 5, dil: 'tr', sirMaskeleme: true,
  sonMesajAdedi: 20, asistanMesajKarakter: 1200, asistanKararTavani: 40, ozetDili: 'tr',
  kapi: { acik: true, alt: 375000, olagan: 380000, tavan: 385000 }
};
const sayi = (n, fallback, min, max) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, Math.floor(n))) : fallback;

const pozitifTam = n => typeof n === 'number' && Number.isSafeInteger(n) && n > 0;
// Compact kapısı: sayılar pozitif tam sayı ve alt <= olagan <= tavan olmalı; değilse üçü birden varsayılana döner.
// Yalnız `acik: false` kapıyı kapatır.
function kapiAyari(v) {
  const k = { ...VARSAYILAN.kapi };
  if (!v || typeof v !== 'object' || Array.isArray(v)) return k;
  k.acik = v.acik !== false;
  const aday = { alt: v.alt ?? k.alt, olagan: v.olagan ?? k.olagan, tavan: v.tavan ?? k.tavan };
  if (pozitifTam(aday.alt) && pozitifTam(aday.olagan) && pozitifTam(aday.tavan) && aday.alt <= aday.olagan && aday.olagan <= aday.tavan) Object.assign(k, aday);
  return k;
}

export function ayarOku(yol = process.env.HAFIZ_AYAR_DOSYASI || AYAR_YOLU) {
  let v = {};
  try { const a = JSON.parse(fs.readFileSync(yol, 'utf8')); if (a && typeof a === 'object' && !Array.isArray(a)) v = a; } catch {}
  const a = { ...VARSAYILAN };
  a.parcaKarakter = sayi(v.parcaKarakter, a.parcaKarakter, 2000, 9500);
  a.parcaSayisi = sayi(v.parcaSayisi, a.parcaSayisi, 1, 20);
  a.saklamaGunu = sayi(v.saklamaGunu, a.saklamaGunu, 1, 365);
  a.boyutMB = sayi(v.boyutMB, a.boyutMB, 1, 1024);
  a.toplamKarakter = sayi(v.toplamKarakter, a.toplamKarakter, 1, 1000000);
  const ilkPay = Math.min(1500, Math.floor(a.parcaKarakter / 3));
  // Son parçanın sonunda süren işin izi durur; tek mesaj o parçaya da sığmalı.
  a.izKarakter = Math.min(3600, Math.floor((a.parcaKarakter - 200) * 0.4));
  const mesajMax = Math.max(100, Math.min(a.parcaKarakter - 200 - ilkPay - 200,
    a.parcaKarakter - 200 - a.izKarakter - 100 - (a.parcaSayisi === 1 ? ilkPay : 0)));
  a.mesajKarakter = Math.min(sayi(v.mesajKarakter, a.mesajKarakter, 100, mesajMax), a.toplamKarakter);
  a.ozetSayisi = sayi(v.ozetSayisi, a.ozetSayisi, 1, 100);
  a.dil = v.dil === 'en' ? 'en' : 'tr';
  // Son mesaj garantisi: kullanıcı ve asistan metin mesajları birlikte sayılır; asistan mesajı tavana kırpılır.
  a.sonMesajAdedi = sayi(v.sonMesajAdedi, a.sonMesajAdedi, 0, 100);
  a.asistanMesajKarakter = sayi(v.asistanMesajKarakter, a.asistanMesajKarakter, 300, 5600);
  a.asistanKararTavani = sayi(v.asistanKararTavani, a.asistanKararTavani, 0, 200);
  a.ozetDili = v.ozetDili === 'en' || v.ozetDili === 'tr' ? v.ozetDili : a.dil;
  a.sirMaskeleme = v.sirMaskeleme !== false; // bilinen sır kalıpları saklanmadan önce maskelenir; yalnız false kapatır
  a.kapi = kapiAyari(v.kapi);
  if (typeof v.durumDizini === 'string' && v.durumDizini.trim()) a.durumDizini = v.durumDizini;
  a.ayarDizini = path.dirname(path.resolve(yol));
  return a;
}
export const AYAR = ayarOku();
export const yazi = (tr, en) => AYAR.dil === 'en' ? en : tr;
export function durumDizini() {
  const d = process.env.HAFIZ_DURUM_DIZIN || AYAR.durumDizini;
  if (d === '~') return os.homedir();
  if (d.startsWith('~/')) return path.join(os.homedir(), d.slice(2));
  return path.resolve(AYAR.ayarDizini, d);
}
