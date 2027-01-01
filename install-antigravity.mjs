#!/usr/bin/env node
import { yollar, secenekler, jsonOku, kayitOku, kurulumPlani, dosyalariKopyala, yedekliYaz, kayitYaz, DOSYALAR, KANCA_ANAHTARI } from './antigravity/kurulum-antigravity.mjs';

try {
  const { kuru } = secenekler(process.argv.slice(2));
  const y = yollar();
  const hooksEski = jsonOku(y.hooks);
  const onceki = kayitOku(y);
  const plan = kurulumPlani(y, hooksEski, onceki);
  for (const u of plan.uyarilar) console.log(`Uyarı: ${u}`);
  if (kuru) {
    console.log('KURU ÇALIŞMA: hiçbir dosya yazılmadı.');
    console.log(`Hedef klasör: ${y.hedef} (${DOSYALAR.length} dosya; mevcut Hafız ayarı korunur).`);
    console.log(`Kanca dosyası: ${y.hooks} ("${KANCA_ANAHTARI}" → PreInvocation)`);
    console.log(`Komut: ${plan.komut}`);
    console.log(`hooks.json değişikliği: ${plan.hooksDegisti ? 'var' : 'yok'}.`);
    console.log('Değişen dosyaların önce zaman damgalı yedeği alınacak. Diğer kancalar korunacak.');
  } else {
    dosyalariKopyala(y);
    const yedek = plan.hooksDegisti ? yedekliYaz(y.hooks, JSON.stringify(plan.hooksYeni, null, 2) + '\n') : null;
    kayitYaz(y, plan, onceki);
    console.log('Hafız (Antigravity) hazır. Sonraki CHECKPOINT sonrası devreye girer.');
    console.log(`Kanca dosyası: ${y.hooks}`);
    console.log(`Kurulu dosyalar: ${y.hedef}`);
    if (yedek) console.log(`Yedek: ${yedek}`);
  }
} catch (e) {
  console.error(`Kurulum yapılmadı: ${e.message}`);
  process.exitCode = 1;
}
