#!/usr/bin/env node
import { yollar, secenekler, jsonOku, kayitOku, kaldirmaPlani, yedekliYaz, KANCA_ANAHTARI } from './antigravity/kurulum-antigravity.mjs';

try {
  const { kuru } = secenekler(process.argv.slice(2));
  const y = yollar();
  const hooksEski = jsonOku(y.hooks);
  const plan = kaldirmaPlani(y, hooksEski, kayitOku(y));
  if (kuru) {
    console.log('KURU ÇALIŞMA: hiçbir dosya yazılmadı.');
    console.log(`Yalnız Hafız ("${KANCA_ANAHTARI}") kaydı kaldırılacak: ${y.hooks}`);
    console.log(`Durum: ${plan.kaldirildi ? 'kaldırılacak' : 'bizim değil ya da yok, dokunulmaz'}.`);
  } else {
    const yedek = plan.hooksDegisti ? yedekliYaz(y.hooks, JSON.stringify(plan.hooksYeni, null, 2) + '\n') : null;
    console.log(plan.kaldirildi
      ? `Hafız (Antigravity) kancası kaldırıldı. Diğer kancalar korundu.`
      : `Kaldırılacak Hafız (Antigravity) kancası bulunamadı.`);
    if (yedek) console.log(`Yedek: ${yedek}`);
  }
  console.log(`Program dosyaları, ayar, özet arşivi ve yedekler silinmedi. Tam silmek için: rm -r ${y.hedef} ${y.durum}`);
} catch (e) {
  console.error(`Kaldırma yapılmadı: ${e.message}`);
  process.exitCode = 1;
}
