// Hafız'ın Google Antigravity kurulumu: ~/.gemini/config/hooks.json düzenlenir, kanca dosyaları kopyalanır.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { nodeBilgi, nodeYolu, yazilacakYol, eskiYedekleriSil } from '../kurulum-ortak.mjs';

export { nodeBilgi, nodeYolu };

const KAYNAK_AG = fileURLToPath(new URL('./hooks/', import.meta.url));
const KAYNAK_ORTAK = fileURLToPath(new URL('../hooks/', import.meta.url));
export const DOSYALAR = [
  { kaynak: KAYNAK_ORTAK, ad: 'compact-ortak.mjs' },
  { kaynak: KAYNAK_ORTAK, ad: 'hafiz-ayar.mjs' },
  { kaynak: KAYNAK_AG, ad: 'antigravity-ortak.mjs' },
  { kaynak: KAYNAK_AG, ad: 'antigravity-geri-yukle.mjs' },
  { kaynak: KAYNAK_AG, ad: 'hafiz-ayar.json' }
];
export const KANCA_ANAHTARI = 'hafiz';
const alinti = s => "'" + s.replace(/'/g, "'\"'\"'") + "'";

export function yollar() {
  const gemini = path.resolve(process.env.ANTIGRAVITY_HOME || path.join(os.homedir(), '.gemini'));
  const configDir = path.resolve(process.env.ANTIGRAVITY_CONFIG_DIR || path.join(gemini, 'config'));
  const hedef = path.join(gemini, 'hafiz');
  return {
    gemini,
    configDir,
    hedef,
    durum: path.join(gemini, 'hafiz-durum'),
    hooks: path.join(configDir, 'hooks.json'),
    kayit: path.join(hedef, 'kurulum-kaydi.json')
  };
}

export function secenekler(args) {
  let kuru = false;
  for (const a of args) {
    if (a === '--kuru') kuru = true;
    else throw new Error(`Bilinmeyen seçenek: ${a}`);
  }
  return { kuru };
}

export function jsonOku(yol, eksik = {}) {
  try {
    const v = JSON.parse(fs.readFileSync(yol, 'utf8'));
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('Bir nesne bekleniyor.');
    return v;
  } catch (e) {
    if (e.code === 'ENOENT') return eksik;
    throw new Error(`Okunamadı (${path.basename(yol)}): ${e.message}`);
  }
}

export function kayitOku(y) {
  const k = jsonOku(y.kayit);
  if (k.komutlar !== undefined && !Array.isArray(k.komutlar)) throw new Error('Kurulum kaydı tanınmıyor.');
  return k;
}

export function kancaGirdisi(hedef) {
  const komut = `${alinti(nodeYolu())} ${alinti(path.join(hedef, 'antigravity-geri-yukle.mjs'))}`;
  return {
    komut,
    nesne: {
      PreInvocation: [
        {
          type: 'command',
          command: komut,
          timeout: 10
        }
      ]
    }
  };
}

function bizimGirdiMi(girdi, bilinenKomutlar) {
  if (!girdi || typeof girdi !== 'object' || Array.isArray(girdi)) return false;
  const liste = girdi.PreInvocation;
  if (!Array.isArray(liste) || liste.length !== 1) return false;
  const h = liste[0];
  if (!h || typeof h !== 'object') return false;
  return bilinenKomutlar.includes(h.command);
}

export function kurulumPlani(y, hooksEski, kayit = {}) {
  if (!hooksEski || typeof hooksEski !== 'object' || Array.isArray(hooksEski)) {
    throw new Error('hooks.json bir JSON nesnesi olmalı.');
  }
  const { komut, nesne } = kancaGirdisi(y.hedef);
  const bilinen = [...new Set([...(Array.isArray(kayit.komutlar) ? kayit.komutlar : []), komut])];
  const hooksYeni = structuredClone(hooksEski);
  if (Object.prototype.hasOwnProperty.call(hooksYeni, KANCA_ANAHTARI) && !bizimGirdiMi(hooksYeni[KANCA_ANAHTARI], bilinen)) {
    throw new Error(`hooks.json içinde başka bir "${KANCA_ANAHTARI}" kaydı var; üzerine yazılmadı.`);
  }
  hooksYeni[KANCA_ANAHTARI] = nesne;
  const nodeUyari = nodeBilgi().uyari;
  return {
    komut,
    nesne,
    hooksYeni,
    hooksDegisti: JSON.stringify(hooksEski) !== JSON.stringify(hooksYeni),
    uyarilar: nodeUyari ? [nodeUyari] : []
  };
}

export function kaldirmaPlani(y, hooksEski, kayit = {}) {
  if (!hooksEski || typeof hooksEski !== 'object' || Array.isArray(hooksEski)) {
    throw new Error('hooks.json bir JSON nesnesi olmalı.');
  }
  const { komut } = kancaGirdisi(y.hedef);
  const bilinen = [...new Set([...(Array.isArray(kayit.komutlar) ? kayit.komutlar : []), komut])];
  const hooksYeni = structuredClone(hooksEski);
  let kaldirildi = false;
  if (Object.prototype.hasOwnProperty.call(hooksYeni, KANCA_ANAHTARI) && bizimGirdiMi(hooksYeni[KANCA_ANAHTARI], bilinen)) {
    delete hooksYeni[KANCA_ANAHTARI];
    kaldirildi = true;
  }
  return {
    hooksYeni,
    kaldirildi,
    hooksDegisti: JSON.stringify(hooksEski) !== JSON.stringify(hooksYeni)
  };
}

// ---------------------------------------------------------------- dosya işleri
export function atomik(yol, veri, mod = 0o600) {
  fs.mkdirSync(path.dirname(yol), { recursive: true, mode: 0o700 });
  const tmp = `${yol}.${process.pid}.${crypto.randomUUID()}.tmp`;
  try {
    fs.writeFileSync(tmp, veri, { mode: mod, flag: 'wx' });
    if (mod !== 0o600) fs.chmodSync(tmp, mod);
    fs.renameSync(tmp, yol);
  } finally {
    try { fs.unlinkSync(tmp); } catch {}
  }
}

export function yedekle(yol) {
  if (!fs.existsSync(yol)) return null;
  const yedek = `${yol}.hafiz-yedek-${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomUUID()}`;
  fs.copyFileSync(yol, yedek, fs.constants.COPYFILE_EXCL);
  fs.chmodSync(yedek, 0o600);
  eskiYedekleriSil(yol);
  return yedek;
}

export function yedekliYaz(yol, metin) {
  const yedek = yedekle(yol);
  const hedef = yazilacakYol(yol);
  let mod = 0o600;
  try { mod = fs.statSync(hedef).mode & 0o777; } catch {}
  atomik(hedef, metin, mod);
  return yedek;
}

export function dosyalariKopyala(y) {
  fs.mkdirSync(y.hedef, { recursive: true, mode: 0o700 });
  fs.chmodSync(y.hedef, 0o700);
  for (const d of DOSYALAR) {
    const hedef = path.join(y.hedef, d.ad);
    if (d.ad === 'hafiz-ayar.json' && fs.existsSync(hedef)) continue;
    atomik(hedef, fs.readFileSync(path.join(d.kaynak, d.ad)), 0o600);
  }
}

export function kayitYaz(y, plan, onceki = {}) {
  const komutlar = [...new Set([...(Array.isArray(onceki.komutlar) ? onceki.komutlar : []), plan.komut])];
  const kayit = {
    surum: 1,
    kurulum: onceki.kurulum || new Date().toISOString(),
    hooksYolu: y.hooks,
    anahtar: KANCA_ANAHTARI,
    komutlar
  };
  atomik(y.kayit, JSON.stringify(kayit, null, 2) + '\n', 0o600);
}
