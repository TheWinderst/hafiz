#!/usr/bin/env node
import { compactOlaylari } from './compact-ortak.mjs';

function sure(saniye) {
  if (!Number.isFinite(saniye) || saniye < 0) return '—';
  const s = Math.round(saniye);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const adet = n => Number.isFinite(n) ? n : '—';
const olaylar = compactOlaylari().slice(-20);
if (!olaylar.length) {
  console.log('kayıt yok');
} else {
  console.table(olaylar.map(o => ({
    Tarih: typeof o.tsBitis === 'string' && Number.isFinite(Date.parse(o.tsBitis)) ? o.tsBitis : '—',
    Süre: sure(o.sureSn),
    Tetik: o.tetik === 'auto' ? 'otomatik' : o.tetik === 'manual' ? 'elle' : '—',
    önTokens: adet(o.onTokens),
    Kırpık: adet(o.kirpikMesaj),
    Düşen: adet(o.dusenMesaj)
  })));
}
