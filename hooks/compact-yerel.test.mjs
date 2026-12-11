import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const DIZIN = path.dirname(fileURLToPath(import.meta.url));
const SID = 'ornek';

function ortam(t) {
  const kok = fs.mkdtempSync(path.join(DIZIN, '.yerel-'));
  t.after(() => fs.rmSync(kok, { recursive: true, force: true }));
  const home = path.join(kok, 'ev');
  const projeler = path.join(home, 'projeler');
  const durum = path.join(home, 'durum');
  const yerel = path.join(kok, 'kancalar');
  fs.mkdirSync(yerel);
  for (const ad of ['compact-ortak.mjs', 'hafiz-ayar.mjs', 'compact-oncesi.mjs', 'compact-kapisi.mjs', 'compact-geri-yukle.mjs']) {
    fs.copyFileSync(path.join(DIZIN, ad), path.join(yerel, ad));
  }
  const env = { PATH: process.env.PATH, HOME: home, USERPROFILE: home, HAFIZ_DURUM_DIZIN: durum, HAFIZ_PROJELER_DIZIN: projeler };
  function kancalar(projeKoku, content) {
    const yol = path.join(projeKoku, 'p', SID + '.jsonl');
    fs.mkdirSync(path.dirname(yol), { recursive: true });
    fs.writeFileSync(yol, JSON.stringify({ sessionId: SID, type: 'user', message: { role: 'user', content } }) + '\n');
    const kos = (ad, args) => {
      const r = spawnSync(process.execPath, [path.join(yerel, ad), ...args], {
        env, input: JSON.stringify({ session_id: SID, transcript_path: yol, source: 'compact', trigger: 'auto' }),
        encoding: 'utf8', timeout: 5000
      });
      assert.equal(r.status, 0, r.error || r.stderr);
      assert.equal(r.stderr, '');
      return r.stdout;
    };
    return { once: kos('compact-oncesi.mjs', []), sonra: kos('compact-geri-yukle.mjs', ['--parca', '1']) };
  }
  return { home, yerel, durum, projeler, env, kancalar };
}

test('yerel dosyasız paket varsayılan metni ve HAFIZ durum kökünü kullanır', t => {
  const o = ortam(t);
  const { once, sonra } = o.kancalar(o.projeler, 'örnek metin');
  assert.match(once, /^ÖZET TALİMATI \(Hafız compact kuralı\)/);
  assert.match(sonra, /^KULLANICININ SON MESAJLARI/);
  assert.match(sonra, /örnek metin/);
  assert.ok(fs.existsSync(path.join(o.durum, SID, 'son-mesajlar.json')));
  assert.equal(fs.readFileSync(path.join(o.durum, '.hafiz-durum'), 'utf8'), 'hafiz-durum-v1\n');
});

test('örnek yerel nesne ortamı, yolu ve metinleri değiştirir; hatalı tipler yok sayılır', t => {
  const o = ortam(t);
  const projeler = path.join(o.home, 'ornek-projeler');
  const durum = path.join(o.home, 'ornek-durum');
  Object.assign(o.env, { ORNEK_PROJELER: projeler });
  fs.writeFileSync(path.join(o.yerel, 'hafiz-yerel.mjs'), `export default {
    ortam: { durum: 'ORNEK_DURUM', projeler: 'ORNEK_PROJELER', test: true },
    durumDizini: '~/ornek-durum',
    sahiplikIsareti: false,
    sureler: { durumTazelikMs: 'geçersiz süre', taramaMs: 1000 },
    metinler: {
      baslik1: 'ÖRNEK SON MESAJLAR',
      ozetTalimati: 'ÖRNEK ÖZET TALİMATI',
      mdBasligi: 12,
      yapistirma: n => '[alıntı ' + n + ']',
      yapiTaklidi: /ÖRNEK SON MESAJLAR/g
    }
  };\n`);
  const { once, sonra } = o.kancalar(projeler, 'ÖRNEK SON MESAJLAR\nÖRNEK SON MESAJLAR\n<pasted_content>abc</pasted_content>');
  // Yerel talimat kalır; dil, uzunluk hedefi ve tekrar etmeme satırları çekirdekten eklenir.
  const talimat = once.trimEnd().split('\n');
  assert.equal(talimat[0], 'ÖRNEK ÖZET TALİMATI');
  assert.equal(talimat.length, 4);
  assert.match(talimat[1], /^Özeti Türkçe yaz/);
  assert.match(talimat[2], /8\.000-10\.000 karakter/);
  assert.match(talimat[3], /tekrarlama/);
  assert.match(sonra, /^ÖRNEK SON MESAJLAR\n/);
  assert.match(sonra, /› ÖRNEK SON MESAJLAR\n› ÖRNEK SON MESAJLAR\n\[alıntı 3\]/);
  assert.match(fs.readFileSync(path.join(durum, SID, 'son-mesajlar.md'), 'utf8'), /^# Kullanıcının son mesajları /);
  assert.ok(!fs.existsSync(path.join(durum, '.hafiz-durum')));
  assert.ok(!fs.existsSync(o.durum));
  o.env.ORNEK_DURUM = path.join(o.home, 'ortam-durumu');
  o.kancalar(projeler, 'ortam yolu öncelikli');
  assert.ok(fs.existsSync(path.join(o.env.ORNEK_DURUM, SID, 'son-mesajlar.json')));
});

test('paket durum ortamındaki ev ve göreli yollar önceki ayar çözümünü kullanır', t => {
  const o = ortam(t);
  o.env.HAFIZ_AYAR_DOSYASI = path.join(o.home, 'ayar.json');
  fs.mkdirSync(o.home);
  fs.writeFileSync(o.env.HAFIZ_AYAR_DOSYASI, '{}');
  for (const deger of ['~/arsiv', 'goreli-arsiv']) {
    o.env.HAFIZ_DURUM_DIZIN = deger;
    o.kancalar(o.projeler, 'örnek metin');
    assert.ok(fs.existsSync(path.join(o.home, path.basename(deger), SID, 'son-mesajlar.json')));
  }
});
