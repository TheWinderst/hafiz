#!/usr/bin/env node
// PreCompact kancasi: compact BASLAMADAN once kullanicinin son mesajlarini birebir, suren isin izini
// (yapilacaklar, verilen isler, son adim) dokumden okuyup saklar ve ozet talimatini basar (stdout compact ozet talimatina eklenir).
// Tek engelleme yolu compact kapisidir (compact-kapisi.mjs): otomatik compact hedef araligin disindaysa stderr'e tek satir
// neden yazip 2 ile cikar (Claude Code o denemeyi atlar, sonraki istekte yeniden dener); bu durumda yalniz kapi.jsonl'e
// tek satir (sayilar) yazilir.
// Elle compact ve her hata durumunda talimati basip 0 ile cikar: kapi fail-open'dir.
import * as O from './compact-ortak.mjs';
import { kapiKarari, kapiMesaji } from './compact-kapisi.mjs';

let basildi = false; let ekTalimat = '';
function cikti() { if (basildi) return; basildi = true; O.bas([O.metinler.ozetTalimati, ekTalimat].filter(Boolean).join('\n\n')); }
process.on('uncaughtException', e => { O.logla('compact-oncesi', O.yazi(`yakalanmayan: ${e?.message}`, `uncaught: ${e?.message}`)); cikti(); process.exit(0); });

try {
  const g = JSON.parse((await O.stdinOku()) || '{}');
  // Alt ajan (isci) compact'i: transcript_path/session_id ANA oturumunkidir. Ana oturum durumuna
  // yazilmaz, temizlik calismaz. Talimat metni kullanicinin son mesajlarina, skill ve hafiza karti
  // satirlarina (ana oturuma ozgu) atif yaptigi icin isciye basilmaz; isci varsayilan ozete doner.
  if (O.altAjanKimligi(g)) { basildi = true; process.exit(0); }
  const sid = g?.session_id;
  const kapi = kapiKarari({ trigger: g?.trigger, transkriptYolu: g?.transcript_path });
  // Günlük ve aşama yazımı çıkış kodunu etkilemez: hatası günlüğe düşer, karar yalnız kapınındır.
  try { O.kapiGunlugu(sid, g?.trigger, kapi); } catch (e) { O.logla('compact-oncesi', e?.message || e); }
  if (kapi.engelle) {
    basildi = true;
    process.stderr.write(kapiMesaji(kapi) + '\n', () => process.exit(2));
    await new Promise(() => {}); // yazma bitince yukaridaki cikis calisir
  }
  const d = O.dokumDogrula(g);
  if (!d.ok) {
    O.reddiGunluge('compact-oncesi', d.kod, sid);
    cikti();
    process.exit(0);
  }
  const olay = O.olayAnahtari(d.yol);
  let asama;
  try { asama = O.asamaBasladi(sid, g?.trigger, kapi.olcum, olay?.kimlik); } catch (e) { O.logla('compact-oncesi', e?.message || e); }
  const sonuc = O.dokumTopla(d.yol);
  const kayit = O.durumYaz(sid, g.trigger, sonuc, olay);
  if (asama) {
    try { O.asamaKalemleri(sid, asama.olay, kayit); } catch (e) { O.logla('compact-oncesi', e?.message || e); }
  }
  ekTalimat = O.ozetGeriBildirimi(sid);
  O.temizlik(O.durumKok(), { haric: O.oturumAdi(sid) });
} catch (e) {
  O.logla('compact-oncesi', e?.message || e);
}
cikti();
process.exit(0);
