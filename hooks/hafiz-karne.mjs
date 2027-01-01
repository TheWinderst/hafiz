#!/usr/bin/env node
// Çoklu uygulama Hafız karnesi: Claude, Codex ve Antigravity olay günlüklerini özetler.
// Kullanım: node hafiz-karne.mjs [--uygulama claude|codex|antigravity|hepsi] [--dizin <yol>]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function sure(saniye) {
  if (!Number.isFinite(saniye) || saniye < 0) return '—';
  const s = Math.round(saniye);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const adet = n => Number.isFinite(n) ? n : '—';

function argumanlar(argv) {
  let uygulama = 'hepsi';
  let dizin = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--uygulama' && argv[i + 1]) uygulama = argv[++i].toLowerCase();
    else if (argv[i] === '--dizin' && argv[i + 1]) dizin = path.resolve(argv[++i]);
  }
  return { uygulama, dizin };
}

function kaynaklar({ uygulama, dizin }) {
  if (dizin) return [{ ad: 'ozel', dizin }];
  const ev = os.homedir();
  const claudeCompact = path.join(ev, '.claude', 'compact-durum');
  const claudeHafiz = path.join(ev, '.claude', 'hafiz-durum');
  const claudeDizin = fs.existsSync(path.join(claudeCompact, 'olaylar.jsonl')) ? claudeCompact : claudeHafiz;
  const hepsi = [
    { ad: 'claude', dizin: claudeDizin },
    { ad: 'codex', dizin: path.join(ev, '.codex', 'hafiz-durum') },
    { ad: 'antigravity', dizin: path.join(ev, '.gemini', 'hafiz-durum') }
  ];
  return uygulama === 'hepsi' ? hepsi : hepsi.filter(x => x.ad === uygulama);
}

function olaylariOku(dizin) {
  const yol = path.join(dizin, 'olaylar.jsonl');
  if (!fs.existsSync(yol)) return [];
  try {
    return fs.readFileSync(yol, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map(s => { try { return JSON.parse(s); } catch { return null; } })
      .filter(x => x && typeof x === 'object' && !Array.isArray(x));
  } catch { return []; }
}

const sec = argumanlar(process.argv.slice(2));
const liste = kaynaklar(sec);
let bulundu = false;

for (const k of liste) {
  const olaylar = olaylariOku(k.dizin);
  if (!olaylar.length) {
    console.log(`[${k.ad}] kayıt yok (${k.dizin})`);
    continue;
  }
  bulundu = true;
  const sureler = olaylar.map(o => o.sureSn).filter(Number.isFinite);
  const ozetler = olaylar.map(o => o.ozetKarakter).filter(Number.isFinite);
  const ust18 = ozetler.filter(x => x > 18000).length;
  const dusen = olaylar.filter(o => Number.isFinite(o.dusenMesaj) && o.dusenMesaj > 0).length;
  const ortSure = sureler.length ? `${(sureler.reduce((a, b) => a + b, 0) / sureler.length).toFixed(1)}s` : '—';
  const maxSure = sureler.length ? `${Math.max(...sureler).toFixed(1)}s` : '—';
  const ortOzet = ozetler.length ? Math.round(ozetler.reduce((a, b) => a + b, 0) / ozetler.length) : '—';
  const maxOzet = ozetler.length ? Math.max(...ozetler) : '—';
  console.log(`\n=== ${k.ad.toUpperCase()} (${k.dizin}) ===`);
  console.log(`Toplam: ${olaylar.length} · Ort/Maks süre: ${ortSure}/${maxSure} · Ort/Maks özet: ${ortOzet}/${maxOzet} · >18K özet: ${ust18} · Mesaj düşen: ${dusen}`);
  console.table(olaylar.slice(-10).map(o => ({
    Tarih: typeof o.tsBitis === 'string' && Number.isFinite(Date.parse(o.tsBitis)) ? o.tsBitis : '—',
    Süre: sure(o.sureSn),
    Tetik: o.tetik === 'auto' ? 'otomatik' : o.tetik === 'manual' ? 'elle' : o.tetik === 'checkpoint' ? 'checkpoint' : '—',
    önTokens: adet(o.onTokens),
    Özet: adet(o.ozetKarakter),
    Kırpık: adet(o.kirpikMesaj),
    Düşen: adet(o.dusenMesaj)
  })));
}

if (!bulundu && sec.dizin) process.exitCode = 0;
