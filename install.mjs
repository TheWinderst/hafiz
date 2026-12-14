#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {
  yollar, secenekler, jsonOku, kurulumPlani, dosyalariKopyala, atomik, ayarYaz, ayarYedekle, DOSYALAR,
  yerelDosyaPlani, yerelDosyalariGuncelle
} from './kurulum-ortak.mjs';

// Compact kapısı (375-385 bin) için pencere 408000 olmalı: Claude Code otomatik compact'i pencere - 33000'de dener.
const ONERILEN_PENCERE = 408000;
function pencereOnerisi(ayar) {
  const simdi = ayar?.autoCompactWindow;
  if (simdi === ONERILEN_PENCERE) return;
  console.log(`Öneri: compact kapısının (375-385 bin arası) çalışması için autoCompactWindow ${ONERILEN_PENCERE} olmalı (şimdi: ${simdi ?? 'ayarlı değil'}). Ayarlamak için: node install.mjs --pencere ${ONERILEN_PENCERE}`);
}

try {
  const { kuru, pencere } = secenekler(process.argv.slice(2));
  const y = yollar();
  const eski = jsonOku(y.ayar);
  const plan = kurulumPlani(eski, y, pencere);
  if (kuru) console.log('KURU ÇALIŞMA: hiçbir dosya yazılmadı.');
  for (const uyari of plan.uyarilar) console.log(`Uyarı: ${uyari}`);
  if (plan.yerel) {
    const { dizin, olaySayisi, parcalar, beklenen } = plan.yerel;
    const dosyalar = yerelDosyaPlani(dizin);
    console.log(`Yerel zincir: ${dizin} (${olaySayisi} olay, ${parcalar.size}/${beklenen} parça).`);
    for (const { ad, durum } of dosyalar) console.log(`${ad}: ${durum}`);
    const uyarlama = fs.lstatSync(path.join(dizin, 'hafiz-yerel.mjs'), { throwIfNoEntry: false });
    console.log(`hafiz-yerel.mjs: ${uyarlama ? 'var, korunur' : 'yok, varsayılanlar kullanılır'}`);
    console.log('İkinci zincir eklenmez.');
    // Uyarlama dosyası yokken farklı bir yerel çekirdeğin üstüne yazmak o klasöre özel metin ve yolları siler.
    const riskli = !uyarlama && dosyalar.some(d => d.ad === 'compact-ortak.mjs' && d.eski && d.durum !== 'aynı');
    if (riskli) console.log('Uyarı: hafiz-yerel.mjs yok ve yerel çekirdek paketten farklı. Klasöre özel metin, yol ya da ortam adı varsa önce hafiz-yerel.mjs dosyasına taşıyın; gerçek kurulum bu durumda dosyaları güncellemez.');
    if (!kuru && riskli) throw new Error('yerel çekirdek farklı ve hafiz-yerel.mjs yok; hiçbir dosya değiştirilmedi.');
    if (!kuru) {
      const yedek = ayarYedekle(y, eski, plan.ayar);
      yerelDosyalariGuncelle(dosyalar);
      ayarYaz(y, eski, plan.ayar, yedek);
      if (yedek) console.log(`Ayar yedeği: ${yedek}`);
    }
    console.log(`Ayar değişikliği: ${eski === plan.ayar ? 'yok' : 'var'}`);
    pencereOnerisi(plan.ayar);
  } else if (kuru) {
    console.log(`Okunan ayar: ${y.ayar}`);
    console.log(`Kopyalanacak yer: ${y.hedef} (${DOSYALAR.length} dosya; mevcut Hafız ayarı korunur).`);
    console.log('Ayar değişecekse önce zaman damgalı yedeği alınacak. Diğer kancalar korunacak.');
    for (const r of plan.kancalar) console.log(`${r.olay}${r.matcher ? ` (${r.matcher})` : ''}: ${r.kanca.command}`);
    if (pencere !== undefined) console.log(`autoCompactWindow: ${pencere}`);
    console.log(`Ayar değişikliği: ${JSON.stringify(eski) === JSON.stringify(plan.ayar) ? 'yok' : 'var'}`);
    pencereOnerisi(plan.ayar);
  } else {
    // Ayara kancaları eklemeden önce çalışacak bütün dosyalar hazır olur.
    const yedek = ayarYedekle(y, eski, plan.ayar);
    dosyalariKopyala(y);
    ayarYaz(y, eski, plan.ayar, yedek);
    atomik(y.kayit, JSON.stringify({ kancalar: plan.kancalar }, null, 2) + '\n');
    console.log('Hafız hazır. Sonraki konuşma kısaltmasında devreye girer.');
    if (yedek) console.log(`Ayar yedeği: ${yedek}`);
    pencereOnerisi(plan.ayar);
  }
} catch (e) { console.error(`Kurulum yapılmadı: ${e.message}`); process.exitCode = 1; }
