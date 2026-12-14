// Compact kapisi: Claude Code otomatik compact'i (trigger "auto") 375 bin ile 385 bin token arasinda
// gerceklessin diye PreCompact kancasinda karar verir. Ayri kanca DEGILDIR: kancalar paralel kosar, bu yuzden
// kapi compact-oncesi.mjs icinde, dokum yazilmadan ONCE uygulanir (engellenen denemede hicbir sey yazilmaz).
//   - Kullanicinin elle baslattigi compact ("manual") hic engellenmez.
//   - Olcum t < olagan (380 bin): engellenir. olagan <= t < tavan (385 bin): is suruyorsa engellenir, surmuyorsa gecer.
//     t >= tavan: her zaman gecer.
//   - Kapi yalniz etkin pencerede calisir (pencere - 33 bin >= alt). Pencere bilinmiyorsa ya da dusukse gecer.
//   - Her hata ve olculemeyen durum GECER (fail-open): kapi compact'i hicbir zaman kalici olarak tikamaz.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AYAR, yazi, satirlarGeriye } from './compact-ortak.mjs';

// Claude Code otomatik compact esigi = autoCompactWindow - bu pay (olculdu: 370000 -> 337 bin).
export const KISALTMA_PAYI = 33000;
const OKUMA_BAYT = 24 * 1024 * 1024;
const OKUMA_MS = 2500;

const pozitifTam = n => typeof n === 'number' && Number.isSafeInteger(n) && n > 0;
const sayiYap = v => pozitifTam(v) ? v : typeof v === 'string' && /^\s*\d+\s*$/.test(v) && pozitifTam(Number(v)) ? Number(v) : null;
const kk = n => `${Math.round(n / 1000)}k`;

export function claudeAyarDizini(ortam = process.env) {
  const d = typeof ortam.CLAUDE_CONFIG_DIR === 'string' ? ortam.CLAUDE_CONFIG_DIR.trim() : '';
  return d ? path.resolve(d) : path.join(os.homedir(), '.claude');
}

// Etkin pencere: ortamdaki CLAUDE_CODE_AUTO_COMPACT_WINDOW ayari ezer; yoksa settings.json'daki autoCompactWindow.
// Bulunamazsa null.
export function etkinPencere(ortam = process.env) {
  const e = sayiYap(ortam.CLAUDE_CODE_AUTO_COMPACT_WINDOW);
  if (e) return e;
  try {
    const v = JSON.parse(fs.readFileSync(path.join(claudeAyarDizini(ortam), 'settings.json'), 'utf8'));
    return sayiYap(v?.autoCompactWindow);
  } catch { return null; }
}

// Bir mesaj iceriginin yaklasik karakter uzunlugu (metin, arac cagrisi girdisi, arac sonucu, dusunce).
function icerikUzunlugu(c) {
  if (typeof c === 'string') return c.length;
  if (!Array.isArray(c)) return 0;
  let n = 0;
  for (const b of c) {
    if (typeof b === 'string') n += b.length;
    else if (!b || typeof b !== 'object') continue;
    else if (b.type === 'text') n += typeof b.text === 'string' ? b.text.length : 0;
    else if (b.type === 'tool_result') n += icerikUzunlugu(b.content);
    else if (b.type === 'tool_use') n += (typeof b.name === 'string' ? b.name.length : 0) + JSON.stringify(b.input ?? '').length;
    else if (b.type === 'thinking') n += typeof b.thinking === 'string' ? b.thinking.length : 0;
  }
  return n;
}

const bloklar = d => Array.isArray(d?.message?.content) ? d.message.content : [];

function kullanimToplami(d) {
  const u = d?.message?.usage;
  if (!u || typeof u !== 'object' || d.message?.model === '<synthetic>' || d.isApiErrorMessage) return 0;
  let t = 0;
  for (const a of ['input_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens', 'output_tokens']) {
    const v = u[a];
    if (v === undefined || v === null) continue;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return 0;
    t += v;
  }
  return t;
}

// Dokumu sondan okur (sidechain satirlari atlanir). Doner: { olcum, isSuruyor } ; olcum okunamazsa null.
//   olcum = son ana zincir assistant satirinin usage toplami + o satirdan sonraki icerigin (uzunluk / 4) tahmini.
//   isSuruyor = son anlamli ana zincir satiri tool_result'lu user ya da tool_use'lu assistant mi.
export function dokumOlc(yol) {
  let ek = 0; let isSuruyor = false; let isBulundu = false;
  for (const satir of satirlarGeriye(yol, 1024 * 1024, Date.now() + OKUMA_MS, OKUMA_BAYT)) {
    let d;
    try { d = JSON.parse(satir.toString('utf8')); } catch { continue; }
    if (!d || typeof d !== 'object' || d.isSidechain === true) continue;
    if (d.type !== 'user' && d.type !== 'assistant') continue; // system, attachment, summary, queue-operation...
    if (!d.message || typeof d.message !== 'object') continue;
    if (!isBulundu && !d.isMeta && !d.isCompactSummary) {
      isBulundu = true;
      const b = bloklar(d);
      isSuruyor = d.type === 'user' ? b.some(x => x && x.type === 'tool_result') : b.some(x => x && x.type === 'tool_use');
    }
    if (d.type === 'assistant') {
      const u = kullanimToplami(d);
      if (u > 0) return { olcum: u + Math.ceil(ek / 4), isSuruyor };
      if (d.message.model === '<synthetic>' || d.isApiErrorMessage) continue;
    }
    ek += icerikUzunlugu(d.message.content);
  }
  return { olcum: null, isSuruyor };
}

// Karar: { engelle, neden, olcum, isSuruyor }. neden: engellemede 'olagan-alti' ya da 'is-suruyor'; gecmede gerekce kodu.
export function kapiKarari({ trigger, transkriptYolu, ayar = AYAR, pencere, ortam = process.env } = {}) {
  const gec = (neden, olcum = null, isSuruyor = false) => ({ engelle: false, neden, olcum, isSuruyor });
  try {
    const k = ayar?.kapi;
    if (!k || k.acik === false) return gec('kapi-kapali');
    if (trigger !== 'auto') return gec(trigger === 'manual' ? 'manual' : 'trigger-bilinmiyor');
    const p = pencere === undefined ? etkinPencere(ortam) : sayiYap(pencere);
    if (!p) return gec('pencere-yok');
    if (p - KISALTMA_PAYI < k.alt) return gec('pencere-dusuk');
    if (typeof transkriptYolu !== 'string' || !transkriptYolu) return gec('olcum-yok');
    const { olcum, isSuruyor } = dokumOlc(transkriptYolu);
    if (!olcum) return gec('olcum-yok');
    if (olcum >= k.tavan) return gec('tavan-ustu', olcum, isSuruyor);
    if (olcum < k.olagan) return { engelle: true, neden: 'olagan-alti', olcum, isSuruyor };
    if (isSuruyor) return { engelle: true, neden: 'is-suruyor', olcum, isSuruyor };
    return gec('is-yok', olcum, isSuruyor);
  } catch { return gec('hata'); }
}

// Engellemede stderr'e yazilacak tek satir.
export function kapiMesaji(karar, ayar = AYAR) {
  const k = ayar.kapi;
  const bin = n => Math.round(n / 1000);
  if (karar.neden === 'is-suruyor') {
    return yazi(
      `Hafız: iş sürüyor, compact ${bin(k.tavan)} bine kadar bekletildi (ölçüm ${kk(karar.olcum)}).`,
      `Hafiz: work in progress, compact held until ${bin(k.tavan)}k (measured ${kk(karar.olcum)}).`
    );
  }
  return yazi(
    `Hafız: compact ${bin(k.olagan)} bine kadar bekletildi (ölçüm ${kk(karar.olcum)}).`,
    `Hafiz: compact held until ${bin(k.olagan)}k (measured ${kk(karar.olcum)}).`
  );
}
