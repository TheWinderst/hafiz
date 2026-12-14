import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ayarOku } from './hooks/hafiz-ayar.mjs';

export const KAYNAK = fileURLToPath(new URL('./hooks/', import.meta.url));
export const DOSYALAR = ['compact-ortak.mjs', 'compact-oncesi.mjs', 'compact-sonrasi-kaydet.mjs', 'compact-geri-yukle.mjs', 'compact-kapisi.mjs', 'hafiz-ayar.mjs', 'hafiz-ayar.json'];
const alinti = s => "'" + s.replace(/'/g, "'\"'\"'") + "'";
export function yollar() {
  const claude = path.join(os.homedir(), '.claude');
  const hedef = path.join(claude, 'hafiz');
  return { claude, hedef, ayar: path.join(claude, 'settings.json'), kayit: path.join(hedef, 'kurulum-kaydi.json') };
}
export function secenekler(args, kaldir = false) {
  let kuru = false; let pencere;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--kuru') kuru = true;
    else if (args[i] === '--pencere' && !kaldir) {
      const s = args[++i];
      if (!/^\d+$/.test(s || '') || !Number.isSafeInteger(Number(s)) || Number(s) < 1) throw new Error('Pencere pozitif bir tam sayı olmalı.');
      pencere = Number(s);
    } else throw new Error(`Bilinmeyen seçenek: ${args[i]}`);
  }
  return { kuru, pencere };
}
export function jsonOku(yol, eksik = {}) {
  try {
    const v = JSON.parse(fs.readFileSync(yol, 'utf8'));
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('Bir nesne bekleniyor.');
    return v;
  } catch (e) { if (e.code === 'ENOENT') return eksik; throw new Error(`Ayar okunamadı: ${e.message}`); }
}
// Kalıcı node yolu (Claude ve Codex kurucuları aynı işlevi kullanır). Çalışan node'un gerçek yolu sürümlü
// bir klasördeyse (Homebrew Cellar, nvm, fnm, volta, asdf, mise) aynı ikiliye çözülen kalıcı bir yol aranır;
// bulunamazsa eski davranış (çalışan yol) korunur ve uyarı döner. HAFIZ_NODE verilirse o kullanılır.
const SURUMLU = [
  /\/Cellar\/node(?:@[^/]+)?\/[^/]+\//, /\/\.nvm\/versions\/node\/[^/]+\//, /\/fnm\/node-versions\/[^/]+\//,
  /\/\.volta\/tools\/image\/node\/[^/]+\//, /\/\.asdf\/installs\/nodejs\/[^/]+\//, /\/mise\/installs\/node\/[^/]+\//,
  /\/versions\/node\/v?\d+\.\d+\.\d+[^/]*\//, /\/v?\d+\.\d+\.\d+[^/]*\/(?:installation\/)?bin\/node$/
];
// Windows yolları ters eğik çizgi taşır: eşleştirmeler yalnız normalleştirilmiş (düz eğik çizgili) kopyada yapılır.
const duz = yol => String(yol).replace(/\\/g, '/');
const surumluMu = yol => SURUMLU.some(r => r.test(duz(yol)));
const gercekYol = yol => { try { return fs.realpathSync(yol); } catch { return null; } };
export function nodeBilgi(calisan = process.execPath, ortam = process.env, ev = os.homedir()) {
  if (ortam.HAFIZ_NODE) return { yol: ortam.HAFIZ_NODE, kalici: true, uyari: null };
  const gercek = gercekYol(calisan) || calisan;
  if (!surumluMu(calisan) && !surumluMu(gercek)) return { yol: calisan, kalici: true, uyari: null };
  const adaylar = [];
  const cellar = /^(.*)\/Cellar\/node(?:@[^/]+)?\/[^/]+\/bin\/node$/.exec(duz(gercek));
  if (cellar) adaylar.push(path.join(cellar[1], 'bin', 'node'));
  adaylar.push('/opt/homebrew/bin/node', '/usr/local/bin/node', '/home/linuxbrew/.linuxbrew/bin/node');
  for (const d of String(ortam.PATH || '').split(path.delimiter)) if (d && path.isAbsolute(d)) adaylar.push(path.join(d, 'node'));
  adaylar.push(
    path.join(ev, '.nvm', 'current', 'bin', 'node'), path.join(ev, '.fnm', 'aliases', 'default', 'bin', 'node'),
    path.join(ev, '.local', 'share', 'fnm', 'aliases', 'default', 'bin', 'node'), path.join(ev, 'Library', 'Application Support', 'fnm', 'aliases', 'default', 'bin', 'node')
  );
  for (const aday of adaylar) {
    if (surumluMu(aday)) continue;
    const g = gercekYol(aday);
    if (g && g === gercek) return { yol: aday, kalici: true, uyari: null };
  }
  // Ara katmanı (shim) olan yöneticiler: kabuk betiği ya da yönetici ikilisi olduğu için gerçek yol eşleşmez.
  const shimler = [
    [path.join(ev, '.volta', 'bin', 'node'), '/.volta/tools/'], [path.join(ev, '.asdf', 'shims', 'node'), '/.asdf/installs/'],
    [path.join(ev, '.local', 'share', 'mise', 'shims', 'node'), '/mise/installs/']
  ];
  for (const [shim, iz] of shimler) {
    if (duz(gercek).includes(iz) && fs.existsSync(shim)) return { yol: shim, kalici: true, uyari: null };
  }
  return { yol: calisan, kalici: false, uyari: `Node sürüme bağlı bir yolda (${calisan}); aynı ikiliye giden kalıcı bir yol bulunamadı. Node güncellenince kurulumu yeniden çalıştırın (ya da HAFIZ_NODE ile kalıcı yolu verin).` };
}
export const nodeYolu = (calisan, ortam, ev) => nodeBilgi(calisan, ortam, ev).yol;
export function kancaListesi(hedef, sayi) {
  const komut = ad => `${alinti(nodeYolu())} ${alinti(path.join(hedef, ad))}`;
  return [
    { olay: 'PreCompact', kanca: { type: 'command', command: komut('compact-oncesi.mjs'), timeout: 10 } },
    { olay: 'PostCompact', kanca: { type: 'command', command: komut('compact-sonrasi-kaydet.mjs'), timeout: 10 } },
    ...Array.from({ length: sayi }, (_, i) => ({ olay: 'SessionStart', matcher: 'compact', kanca: { type: 'command', command: `${komut('compact-geri-yukle.mjs')} --parca ${i + 1}`, timeout: 10 } }))
  ];
}
function listeDogrula(s) {
  if (s.hooks === undefined) return;
  if (!s.hooks || typeof s.hooks !== 'object' || Array.isArray(s.hooks)) throw new Error('Kanca ayarlarının biçimi tanınmıyor.');
  for (const ad of ['PreCompact', 'PostCompact', 'SessionStart']) {
    const l = s.hooks[ad];
    if (l === undefined) continue;
    if (!Array.isArray(l) || l.some(g => !g || typeof g !== 'object' || !Array.isArray(g.hooks))) throw new Error(`Kanca listesi tanınmıyor: ${ad}`);
  }
}
// Komutun tamamı ve olay eşleşir. Benzer adlı başka kancalara dokunulmaz.
export function bizeAit(g, k, olay, kayitlar) {
  return kayitlar.some(r => r.olay === olay && (r.matcher || '') === (g.matcher || '') && r.kanca.type === k.type && r.kanca.command === k.command);
}
export function kancalariKaldir(s, kayitlar, degismeyeniKoru = false) {
  listeDogrula(s);
  const v = structuredClone(s);
  let degisti = false;
  for (const olay of ['PreCompact', 'PostCompact', 'SessionStart']) {
    if (!v.hooks?.[olay]) continue;
    const kalan = [];
    let olayDegisti = false;
    for (const g of v.hooks[olay]) {
      const yeni = g.hooks.filter(k => !bizeAit(g, k, olay, kayitlar));
      if (yeni.length === g.hooks.length) kalan.push(g);
      else {
        olayDegisti = true;
        if (yeni.length) kalan.push({ ...g, hooks: yeni });
      }
    }
    if (degismeyeniKoru && !olayDegisti) continue;
    degisti ||= olayDegisti;
    if (kalan.length) v.hooks[olay] = kalan;
    else delete v.hooks[olay];
  }
  if (degismeyeniKoru && !degisti) return s;
  if (v.hooks && !Object.keys(v.hooks).length) delete v.hooks;
  return v;
}

const YEREL_DOSYALAR = ['hafiz-ayar.mjs', ...DOSYALAR.filter(ad => ad.startsWith('compact-'))];
const BETIKLER = { PreCompact: 'compact-oncesi.mjs', PostCompact: 'compact-sonrasi-kaydet.mjs', SessionStart: 'compact-geri-yukle.mjs' };

// Ayardaki basit betik çağrılarını ayrıştırır. Komutları çalıştırmaz.
function komutSozcukleri(komut) {
  if (typeof komut !== 'string') return [];
  const sozcuk = /(?:'[^']*'|"[^"]*"|\\[^\r\n]|[^\s'"\\;&|<>()])+/gy;
  const parcalar = [];
  for (let i = 0; i < komut.length;) {
    if (/\s/.test(komut[i])) { i++; continue; }
    sozcuk.lastIndex = i;
    const m = sozcuk.exec(komut);
    if (!m) return [];
    parcalar.push(m[0].replace(/'([^']*)'|"([^"]*)"|\\(.)/g, (_, tek, cift, kacis) => tek ?? cift ?? kacis));
    i = sozcuk.lastIndex;
  }
  return parcalar;
}

function compactEslesir(matcher) {
  if (matcher === undefined || matcher === '' || matcher === '*') return true;
  if (typeof matcher !== 'string') return false;
  try { return new RegExp(`^(?:${matcher})$`).test('compact'); } catch { return false; }
}

function zincirKayitlari(ayar) {
  const kayitlar = [];
  for (const [olay, betik] of Object.entries(BETIKLER)) {
    for (const g of ayar.hooks?.[olay] ?? []) {
      if (olay === 'SessionStart' && !compactEslesir(g.matcher)) continue;
      for (const kanca of g.hooks) {
        if (!(kanca?.type === 'command' || kanca?.type === undefined)) continue;
        const komut = komutSozcukleri(kanca?.command);
        const i = komut.findIndex((p, ix) => ix < 2 && path.basename(p) === betik);
        if (i < 0) continue;
        const yol = komut[i].startsWith('~/') ? path.join(os.homedir(), komut[i].slice(2)) : komut[i];
        if (!path.isAbsolute(yol)) continue;
        const argumanlar = komut.slice(i + 1);
        const parca = /^--parca(?:=(\d+))?$/.exec(argumanlar[0]);
        const n = Number(parca?.[1] ?? argumanlar[1]);
        if (olay === 'SessionStart' && (!parca || !Number.isSafeInteger(n) || n < 1 || argumanlar.length !== (parca[1] ? 1 : 2))) continue;
        if (olay !== 'SessionStart' && argumanlar.length) continue;
        kayitlar.push({ olay, matcher: g.matcher, kanca, yol, parca: olay === 'SessionStart' ? n : null });
      }
    }
  }
  return kayitlar;
}

function gercekDizin(dizin) {
  try { return fs.realpathSync(dizin); } catch { return path.resolve(dizin); }
}
function hedefIcinde(dizin, hedef) {
  return dizin === hedef || dizin.startsWith(hedef + path.sep);
}
function okunurDosya(yol) {
  try { fs.accessSync(yol, fs.constants.R_OK); return fs.statSync(yol).isFile(); } catch { return false; }
}

function yerelZincir(ayar, hedef) {
  const kok = gercekDizin(hedef);
  const adaylar = new Map();
  const paketKayitlari = [];
  for (const kayit of zincirKayitlari(ayar)) {
    const dizin = path.dirname(kayit.yol);
    const gercek = gercekDizin(dizin);
    if (hedefIcinde(path.resolve(dizin), hedef) || hedefIcinde(gercek, kok)) {
      if (path.resolve(dizin) === hedef || gercek === kok) paketKayitlari.push(kayit);
      continue;
    }
    if (!fs.existsSync(path.join(gercek, 'compact-ortak.mjs'))) continue;
    if (!adaylar.has(gercek)) adaylar.set(gercek, []);
    adaylar.get(gercek).push(kayit);
  }
  // Kayıt öncesi ya da geri yükleme kancası olan her yerel klasör zincir sayılır: eksik olay varsa
  // ikinci bir tam zincir eklenmez, eksik uyarı olarak gösterilir.
  const zincirler = [...adaylar].filter(([, kayitlar]) => kayitlar.some(k => k.olay === 'PreCompact' || k.olay === 'SessionStart'));
  if (zincirler.length > 1) throw new Error(`Birden fazla yerel zincir bulundu: ${zincirler.map(([d]) => d).join(', ')}`);
  if (!zincirler.length) return null;
  const [dizin, kayitlar] = zincirler[0];
  const parcalar = new Set(kayitlar.filter(k => k.parca !== null).map(k => k.parca));
  const beklenen = ayarOku(path.join(dizin, 'hafiz-ayar.json')).parcaSayisi;
  const eksik = Array.from({ length: beklenen }, (_, i) => i + 1).filter(n => !parcalar.has(n));
  const olaylar = new Set(kayitlar.map(k => k.olay));
  const uyarilar = Object.keys(BETIKLER).filter(o => !olaylar.has(o)).map(o => `eksik olay: ${o} (${BETIKLER[o]})`);
  if (eksik.length) uyarilar.push(`eksik parça: ${eksik.join(', ')}`);
  for (const yol of new Set(kayitlar.map(k => k.yol))) {
    if (!okunurDosya(yol)) uyarilar.push(`betik okunamıyor: ${yol}`);
  }
  return { dizin, olaySayisi: olaylar.size, parcalar, beklenen, uyarilar, paketKayitlari };
}

export function kurulumPlani(s, y, pencere) {
  listeDogrula(s);
  const ayarYolu = fs.existsSync(path.join(y.hedef, 'hafiz-ayar.json')) ? path.join(y.hedef, 'hafiz-ayar.json') : path.join(KAYNAK, 'hafiz-ayar.json');
  const istenen = kancaListesi(y.hedef, ayarOku(ayarYolu).parcaSayisi);
  const onceki = jsonOku(y.kayit).kancalar;
  if (onceki !== undefined && !Array.isArray(onceki)) throw new Error('Kurulum kaydı tanınmıyor.');
  // Eski yürütücü yolu / parça sayısı da kayıttan tanınır.
  const paketKayitlari = [...(onceki || []), ...kancaListesi(y.hedef, 20)];
  const uyarilar = s.disableAllHooks === true ? ['disableAllHooks etkin: tüm kancalar kapalı'] : [];
  const yerel = yerelZincir(s, y.hedef);
  if (yerel) {
    const ayar = kancalariKaldir(s, [...paketKayitlari, ...yerel.paketKayitlari], true);
    return { ayar, yerel, uyarilar: [...uyarilar, ...yerel.uyarilar] };
  }
  const nodeUyari = nodeBilgi().uyari;
  if (nodeUyari) uyarilar.push(nodeUyari);
  const v = kancalariKaldir(s, paketKayitlari);
  v.hooks ||= {};
  for (const r of istenen) {
    v.hooks[r.olay] ||= [];
    v.hooks[r.olay].push({ ...(r.matcher ? { matcher: r.matcher } : {}), hooks: [r.kanca] });
  }
  if (pencere !== undefined) v.autoCompactWindow = pencere;
  return { ayar: v, kancalar: istenen, uyarilar };
}
// Sembolik bağ ise hedef dosyaya yazılır (bağ gerçek dosyayla değiştirilmez); mevcut dosyanın kipi korunur.
export function yazilacakYol(yol) {
  try { if (fs.lstatSync(yol).isSymbolicLink()) return fs.realpathSync(yol); } catch {}
  return yol;
}
export function atomik(yol, metin, kip = 0o600) {
  const tmp = `${yol}.${process.pid}.${crypto.randomUUID()}.tmp`;
  try {
    fs.writeFileSync(tmp, metin, { mode: kip, flag: 'wx' });
    if (kip !== 0o600) fs.chmodSync(tmp, kip);
    fs.renameSync(tmp, yol);
  }
  finally { try { fs.unlinkSync(tmp); } catch {} }
}
export const YEDEK_TAVAN = 5;
// Aynı dosyanın kurulum yedeklerinden yalnız en yeni YEDEK_TAVAN tanesi kalır (ad zaman damgalıdır).
export function eskiYedekleriSil(yol, tavan = YEDEK_TAVAN) {
  const dizin = path.dirname(yol);
  // Yalnız aracın ürettiği tam ad biçimi aday sayılır (<dosya>.hafiz-yedek-<ISO zaman>-<uuid>); elle konan dosyaya dokunulmaz.
  const kalip = new RegExp(`^${path.basename(yol).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.hafiz-yedek-\\d{4}-\\d{2}-\\d{2}T\\d{2}-\\d{2}-\\d{2}-\\d{3}Z-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`);
  let adlar = [];
  try { adlar = fs.readdirSync(dizin).filter(a => kalip.test(a)); } catch { return; }
  adlar.sort();
  for (const a of adlar.slice(0, Math.max(0, adlar.length - tavan))) { try { fs.unlinkSync(path.join(dizin, a)); } catch {} }
}
function yedekle(yol) {
  const yedek = `${yol}.hafiz-yedek-${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomUUID()}`;
  fs.copyFileSync(yol, yedek, fs.constants.COPYFILE_EXCL);
  fs.chmodSync(yedek, 0o600);
  eskiYedekleriSil(yol);
  return yedek;
}
export function ayarYedekle(y, onceki, sonraki) {
  if (JSON.stringify(onceki) === JSON.stringify(sonraki) || !fs.existsSync(y.ayar)) return null;
  return yedekle(y.ayar);
}
export function ayarYaz(y, onceki, sonraki, hazirYedek) {
  if (JSON.stringify(onceki) === JSON.stringify(sonraki)) return null;
  const yedek = hazirYedek === undefined ? ayarYedekle(y, onceki, sonraki) : hazirYedek;
  const hedef = yazilacakYol(y.ayar);
  let kip = 0o600; try { kip = fs.statSync(hedef).mode & 0o777; } catch {}
  atomik(hedef, JSON.stringify(sonraki, null, 2) + '\n', kip);
  return yedek;
}

export function dosyalariKopyala(y) {
  fs.mkdirSync(y.hedef, { recursive: true, mode: 0o700 });
  fs.chmodSync(y.hedef, 0o700);
  for (const ad of DOSYALAR) {
    const hedef = path.join(y.hedef, ad);
    if (ad === 'hafiz-ayar.json' && fs.existsSync(hedef)) continue;
    atomik(hedef, fs.readFileSync(path.join(KAYNAK, ad)));
  }
}

function satirFarki(eski, yeni) {
  const satirlar = veri => veri.toString('utf8').match(/[^\n]*\n|[^\n]+$/g) || [];
  const a = satirlar(eski);
  const b = satirlar(yeni);
  // En uzun ortak alt dizi, eklenen ve silinen gerçek satır sayısını verir.
  const ortak = new Uint32Array(b.length + 1);
  for (const satir of a) {
    let capraz = 0;
    for (let j = 1; j <= b.length; j++) {
      const ust = ortak[j];
      ortak[j] = satir === b[j - 1] ? capraz + 1 : Math.max(ust, ortak[j - 1]);
      capraz = ust;
    }
  }
  return `farklı (+${b.length - ortak[b.length]} -${a.length - ortak[b.length]} satır)`;
}

export function yerelDosyaPlani(dizin) {
  return YEREL_DOSYALAR.map(ad => {
    const yol = path.join(dizin, ad);
    const yeni = fs.readFileSync(path.join(KAYNAK, ad));
    try {
      const stat = fs.lstatSync(yol, { throwIfNoEntry: false });
      if (!stat) return { ad, yol, yeni, durum: 'yok (eklenecek)' };
      if (!stat.isFile()) throw new Error('normal dosya bekleniyor');
      const eski = fs.readFileSync(yol);
      return { ad, yol, yeni, eski, kip: stat.mode & 0o777, durum: eski.equals(yeni) ? 'aynı' : satirFarki(eski, yeni) };
    } catch (hata) { return { ad, yol, hata, durum: 'okunamadı' }; }
  });
}

export function yerelDosyalariGuncelle(dosyalar) {
  for (const { yol, hata } of dosyalar) if (hata) throw new Error(`${yol}: ${hata.message}`);
  const degisenler = dosyalar.filter(({ eski, yeni }) => !eski?.equals(yeni));
  for (const { yol, eski } of degisenler) if (eski) yedekle(yol);
  for (const { yol, yeni, kip } of degisenler) atomik(yol, yeni, kip);
}
