#!/usr/bin/env node
// Antigravity PreInvocation kancası: dökümde yeni bir CHECKPOINT kaydı görülürse
// sıkıştırma öncesi kullanıcı mesajlarını, kararları, açık skill'leri ve iş izini geri yükler.
// Hızlı yol yalnız Node yerleşik modüllerini kullanır (compact-ortak yüklenmez).
// Her hatada {} basar ve 0 ile çıkar (fail-open).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BURASI = path.dirname(fileURLToPath(import.meta.url));
const MAX_DELTA_BAYT = 64 * 1024 * 1024;
const GUVENLI_KIMLIK = /^[A-Za-z0-9_-]+$/;
const ISARET = Buffer.from('"CHECKPOINT"');
const PLANNER_ISARET = Buffer.from('"PLANNER_RESPONSE"');
const IN_TOK_RE = /"input_tokens"\s*:\s*"?(\d+)"?/;
const CACHE_TOK_RE = /"cache_read_tokens"\s*:\s*"?(\d+)"?/;
const VARSAYILAN_UYARI_ESIGI = 300000;
const VARSAYILAN_PENCERE = 512000;
const MIN_PENCERE = 32000;
const MAX_PENCERE = 10000000;
const CHUNK_BAYT = 16 * 1024 * 1024;
let basildi = false;

function cik(nesne) {
  if (basildi) return;
  basildi = true;
  const buf = Buffer.from(JSON.stringify(nesne) + '\n', 'utf8');
  let yazilan = 0; let deneme = 0;
  while (yazilan < buf.length && deneme < 200) {
    try { yazilan += fs.writeSync(1, buf, yazilan, buf.length - yazilan); }
    catch (e) {
      if (e.code === 'EAGAIN') { deneme++; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5); continue; }
      return;
    }
  }
}

process.on('uncaughtException', () => { cik({}); process.exit(0); });
process.on('unhandledRejection', () => { cik({}); process.exit(0); });

function stdinOku(beklemeMs = 2000) {
  return new Promise(res => {
    if (process.stdin.isTTY) return res('');
    let s = ''; let bitti = false;
    const bit = () => { if (bitti) return; bitti = true; clearTimeout(t); res(s); };
    const t = setTimeout(bit, beklemeMs);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', c => { s += c; });
    process.stdin.on('end', bit);
    process.stdin.on('error', bit);
  });
}

function hizliAyar() {
  const ayarYolu = process.env.HAFIZ_AYAR_DOSYASI || path.join(BURASI, 'hafiz-ayar.json');
  let kok = path.join(path.dirname(BURASI), 'hafiz-durum');
  let uyariEsigi = VARSAYILAN_UYARI_ESIGI;
  let pencereBoyutu = VARSAYILAN_PENCERE;
  let dil = 'tr';
  try {
    const a = JSON.parse(fs.readFileSync(ayarYolu, 'utf8'));
    if (a && typeof a === 'object' && !Array.isArray(a)) {
      if (typeof a.durumDizini === 'string' && a.durumDizini.trim()) {
        const d = a.durumDizini.trim();
        if (d === '~') kok = os.homedir();
        else if (d.startsWith('~/')) kok = path.join(os.homedir(), d.slice(2));
        else kok = path.resolve(path.dirname(ayarYolu), d);
      }
      if (typeof a.uyariEsigi === 'number' && Number.isFinite(a.uyariEsigi) && a.uyariEsigi >= 0) {
        uyariEsigi = Math.floor(a.uyariEsigi);
      }
      if (typeof a.pencereBoyutu === 'number' && Number.isFinite(a.pencereBoyutu)) {
        pencereBoyutu = Math.min(MAX_PENCERE, Math.max(MIN_PENCERE, Math.floor(a.pencereBoyutu)));
      }
      if (a.dil === 'en') dil = 'en';
    }
  } catch {}
  if (process.env.HAFIZ_DURUM_DIZIN) kok = path.resolve(process.env.HAFIZ_DURUM_DIZIN);
  return { kok, uyariEsigi, pencereBoyutu, dil };
}

function sonPlannerTokenleri(dilim) {
  let son = dilim.length;
  while (son > 0) {
    const nl = dilim.lastIndexOf(10, son - 1);
    const bas = nl >= 0 ? nl + 1 : 0;
    const satir = dilim.subarray(bas, son);
    son = nl;
    if (satir.length === 0 || satir.indexOf(PLANNER_ISARET) < 0) continue;
    const s = satir.toString('utf8');
    const inM = IN_TOK_RE.exec(s);
    const cM = CACHE_TOK_RE.exec(s);
    const tot = (inM ? Number(inM[1]) : 0) + (cM ? Number(cM[1]) : 0);
    if (tot > 0) return tot;
  }
  return 0;
}

function hizliOturumAdi(sid) {
  return String(sid || 'adsiz').replace(/[^A-Za-z0-9_.-]/g, '_').replace(/^\.+/, '_').slice(0, 100) || 'adsiz';
}

function izDosyasi(kok, sid) {
  return path.join(kok, hizliOturumAdi(sid), 'ag-iz.json');
}

function hizliIzOku(yol) {
  try {
    const v = JSON.parse(fs.readFileSync(yol, 'utf8'));
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      return {
        boyut: Number.isFinite(v.boyut) && v.boyut >= 0 ? Math.floor(v.boyut) : 0,
        sonStep: Number.isFinite(v.sonStep) ? Math.floor(v.sonStep) : -1,
        uyariVerildi: Boolean(v.uyariVerildi)
      };
    }
  } catch {}
  return { boyut: 0, sonStep: -1, uyariVerildi: false };
}

function hizliIzYaz(kok, yol, veri) {
  const dir = path.dirname(yol);
  const yeniKok = !fs.existsSync(kok);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (yeniKok) {
    try { fs.writeFileSync(path.join(kok, '.hafiz-durum'), 'hafiz-durum-v1\n', { mode: 0o600, flag: 'wx' }); } catch {}
  }
  try { fs.chmodSync(kok, 0o700); } catch {}
  try { fs.chmodSync(dir, 0o700); } catch {}
  const tmp = path.join(dir, `.ag-iz.${process.pid}.${Date.now()}.tmp`);
  try {
    fs.writeFileSync(tmp, JSON.stringify({
      boyut: veri.boyut,
      sonStep: veri.sonStep,
      uyariVerildi: Boolean(veri.uyariVerildi),
      guncelleme: new Date().toISOString()
    }), { mode: 0o600 });
    fs.renameSync(tmp, yol);
  } finally { try { fs.unlinkSync(tmp); } catch {} }
}

function deltaOku(yol, oncekiBoyut) {
  const lst = fs.lstatSync(yol);
  if (lst.isSymbolicLink() || !lst.isFile() || lst.size <= 0 || lst.size === oncekiBoyut) return null;
  const kuculdu = lst.size < oncekiBoyut;
  let start = kuculdu ? 0 : oncekiBoyut;
  const toplam = lst.size - start;
  const fd = fs.openSync(yol, 'r');
  try {
    // 64 MB uzeri sicramada ortadaki checkpoint'i sessizce atlama: 16 MB parcalar halinde tara.
    if (toplam > MAX_DELTA_BAYT) {
      let pos = start;
      let checkpointGoruldu = false;
      let sonDilim = null;
      let sonNewPos = start;
      let parcaBuf = Buffer.allocUnsafe(CHUNK_BAYT);
      let artik = Buffer.alloc(0);
      while (pos < lst.size) {
        const iste = Math.min(CHUNK_BAYT, lst.size - pos);
        let okunan = 0;
        while (okunan < iste) {
          const r = fs.readSync(fd, parcaBuf, okunan, iste - okunan, pos + okunan);
          if (r <= 0) break;
          okunan += r;
        }
        if (okunan <= 0) break;
        const birlesik = artik.length ? Buffer.concat([artik, parcaBuf.subarray(0, okunan)]) : parcaBuf.subarray(0, okunan);
        const sonNl = birlesik.lastIndexOf(10);
        if (sonNl >= 0) {
          const tam = birlesik.subarray(0, sonNl + 1);
          if (tam.indexOf(ISARET) >= 0) checkpointGoruldu = true;
          sonDilim = tam;
          sonNewPos = pos + okunan - (birlesik.length - (sonNl + 1));
          artik = Buffer.from(birlesik.subarray(sonNl + 1));
        } else {
          artik = Buffer.from(birlesik);
        }
        pos += okunan;
      }
      if (!sonDilim) return null;
      return { dilim: sonDilim, newPos: sonNewPos, kuculdu, checkpointGoruldu };
    }
    const buf = Buffer.allocUnsafe(toplam);
    let okunan = 0;
    while (okunan < toplam) {
      const r = fs.readSync(fd, buf, okunan, toplam - okunan, start + okunan);
      if (r <= 0) break;
      okunan += r;
    }
    const veri = buf.subarray(0, okunan);
    const sonNl = veri.lastIndexOf(10);
    if (sonNl < 0) return null;
    const dilim = veri.subarray(0, sonNl + 1);
    return { dilim, newPos: start + sonNl + 1, kuculdu, checkpointGoruldu: dilim.indexOf(ISARET) >= 0 };
  } finally { try { fs.closeSync(fd); } catch {} }
}

let A = null;
let sidForLog = '';
try {
  const raw = await stdinOku();
  const g = JSON.parse(raw || '{}');
  const sid = g?.conversationId;
  const tp = g?.transcriptPath;
  if (typeof sid !== 'string' || !GUVENLI_KIMLIK.test(sid) || typeof tp !== 'string' || !tp || !path.isAbsolute(tp)) {
    cik({});
    process.exit(0);
  }
  sidForLog = sid;
  // Alt ajanlarda sessiz çık, sıfır disk erişimi.
  if (typeof g.rootConversationId === 'string' && g.rootConversationId.trim() && g.rootConversationId !== sid) {
    cik({});
    process.exit(0);
  }
  if (!path.dirname(tp).endsWith(path.join(sid, '.system_generated', 'logs'))) {
    cik({});
    process.exit(0);
  }
  const { kok, uyariEsigi, pencereBoyutu, dil } = hizliAyar();
  const izYol = izDosyasi(kok, sid);
  const cursor = hizliIzOku(izYol);
  let delta = null;
  try { delta = deltaOku(tp, cursor.boyut); } catch { cik({}); process.exit(0); }
  if (!delta) {
    cik({});
    process.exit(0);
  }
  const etkinSonStep = delta.kuculdu ? -1 : cursor.sonStep;
  const etkinUyari = delta.kuculdu ? false : cursor.uyariVerildi;
  if (!delta.checkpointGoruldu) {
    let uyariMesaji = '';
    let uyariVerildi = etkinUyari;
    if (uyariEsigi > 0 && !uyariVerildi && delta.dilim.indexOf(PLANNER_ISARET) >= 0) {
      const tot = sonPlannerTokenleri(delta.dilim);
      if (tot >= uyariEsigi) {
        uyariVerildi = true;
        const k = Math.round(tot / 1000);
        const pk = Math.round(pencereBoyutu / 1000);
        const pct = Math.min(99, Math.round((tot / pencereBoyutu) * 100));
        uyariMesaji = dil === 'en'
          ? `**Hafız:** Context reached ~${k}K tokens (~${pct}% of ${pk}K). Consider running \`/compact\` at a convenient breakpoint to keep quality high and quota low; your decisions, skills and active tasks will be restored automatically.`
          : `**Hafız:** Bağlam ~${k}K tokene ulaştı (${pk}K pencerenin %${pct} kadarı). Kaliteyi ve kotayı korumak için uygun bir ara noktada \`/compact\` çalıştırabilirsin; kararların, becerilerin ve açık işlerin otomatik geri yüklenir.`;
      }
    }
    try { hizliIzYaz(kok, izYol, { boyut: delta.newPos, sonStep: etkinSonStep, uyariVerildi }); } catch {}
    if (uyariMesaji) {
      cik({ injectSteps: [{ systemMessage: { systemMessage: '', metadata: { user_markdown: uyariMesaji } } }] });
    } else {
      cik({});
    }
    process.exit(0);
  }

  // Yavaş yol: delta içinde "CHECKPOINT" görüldü.
  A = await import('./antigravity-ortak.mjs');
  const k = A.antigravityOturumu(g);
  if (!k.ok) {
    if (!k.sessiz) A.logla('antigravity-geri-yukle', A.yazi(`reddedildi: ${k.neden}`, `rejected: ${k.neden}`));
    cik({});
    process.exit(0);
  }
  const cp = A.sonCheckpointBul(k.transcriptYol);
  if (!cp || !Number.isFinite(cp.step) || (!delta.kuculdu && cp.step <= etkinSonStep)) {
    try { A.izYaz(sid, { boyut: delta.newPos, sonStep: etkinSonStep, uyariVerildi: etkinUyari }); } catch {}
    cik({});
    process.exit(0);
  }
  // Geçmiş checkpoint (çatal/eski sohbet): tekrar enjekte etme, sadece imleci ilerlet.
  if (cp.sonrasiPlanner > 0) {
    try { A.izYaz(sid, { boyut: delta.newPos, sonStep: cp.step, uyariVerildi: false }); } catch {}
    cik({});
    process.exit(0);
  }

  // Taze sıkıştırma: çift enjeksiyonu önlemek için önce imleci kaydet (uyarı sayacını sıfırla).
  A.izYaz(sid, { boyut: delta.newPos, sonStep: cp.step, uyariVerildi: false });

  const toplanan = A.topla(k.tamYol, { maxStep: cp.step });
  let ozetMetin = cp.icerik;
  if (cp.kirpikOzet && k.tamYol !== k.transcriptYol) {
    ozetMetin = A.tamCheckpointOzeti(k.tamYol, cp.step, cp.icerik);
  }
  if (typeof ozetMetin === 'string' && ozetMetin.trim()) {
    try { A.ozetKaydet(sid, ozetMetin); } catch (e) { A.logla('antigravity-ozet', e?.message || e); }
  }
  const veri = A.durumYaz(sid, 'checkpoint', toplanan);
  const ayik = A.korunanIstekleriAyikla(veri, ozetMetin);
  const metin = A.geriBasimMetni(ayik, sid);
  A.olayKaydet(sid, { ...cp, icerik: ozetMetin }, ayik, metin.length);
  try { A.temizlik(A.durumKok(), { haric: A.oturumAdi(sid) }); } catch {}
  if (metin) {
    cik({ injectSteps: [{ systemMessage: { systemMessage: metin } }] });
  } else {
    cik({});
  }
} catch (e) {
  try { A?.logla('antigravity-geri-yukle', `${sidForLog || '?'} ${e?.message || e}`); } catch {}
  cik({});
}
process.exit(0);
