#!/usr/bin/env node
// PreCompact kancasi: compact BASLAMADAN once kullanicinin son mesajlarini birebir, suren isin izini
// (yapilacaklar, verilen isler, son adim) dokumden okuyup saklar ve ozet talimatini basar (stdout compact ozet talimatina eklenir). Compact'i ASLA engellemez:
// her hatada talimati basip 0 ile cikar.
import * as O from './compact-ortak.mjs';

let basildi = false;
function cikti() { if (basildi) return; basildi = true; O.bas(O.metinler.ozetTalimati); }
process.on('uncaughtException', e => { O.logla('compact-oncesi', O.yazi(`yakalanmayan: ${e?.message}`, `uncaught: ${e?.message}`)); cikti(); process.exit(0); });

try {
  const g = JSON.parse((await O.stdinOku()) || '{}');
  // Alt ajan (isci) compact'i: transcript_path/session_id ANA oturumunkidir. Ana oturum durumuna
  // yazilmaz, temizlik calismaz. Talimat metni kullanicinin son mesajlarina, skill ve hafiza karti
  // satirlarina (ana oturuma ozgu) atif yaptigi icin isciye basilmaz; isci varsayilan ozete doner.
  if (O.altAjanKimligi(g)) { basildi = true; process.exit(0); }
  const sid = g?.session_id;
  const d = O.dokumDogrula(g);
  if (!d.ok) {
    O.reddiGunluge('compact-oncesi', d.kod, sid);
    cikti();
    process.exit(0);
  }
  const olay = O.olayAnahtari(d.yol);
  const sonuc = O.dokumTopla(d.yol);
  O.durumYaz(sid, g.trigger, sonuc, olay);
  O.temizlik(O.durumKok(), { haric: O.oturumAdi(sid) });
} catch (e) {
  O.logla('compact-oncesi', e?.message || e);
}
cikti();
process.exit(0);
