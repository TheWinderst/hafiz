import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import * as O from './compact-ortak.mjs';

const DIZIN = path.dirname(fileURLToPath(import.meta.url));
const ONCESI = 'compact-oncesi.mjs';
const YUKLE = 'compact-geri-yukle.mjs';
const insan = (sessionId, content = 'örnek mesaj') => ({ sessionId, type: 'user', message: { role: 'user', content } });

function kur(t) {
  const kok = fs.mkdtempSync(path.join(DIZIN, '.dokum-'));
  t.after(() => fs.rmSync(kok, { recursive: true, force: true }));
  const projeler = path.join(kok, 'projeler');
  const durum = path.join(kok, 'durum');
  const env = { PATH: process.env.PATH, HOME: kok, USERPROFILE: kok, HAFIZ_DURUM_DIZIN: durum, HAFIZ_PROJELER_DIZIN: projeler };
  const dosya = (ad, satirlar, klasor = path.join(projeler, 'p')) => {
    fs.mkdirSync(klasor, { recursive: true });
    const yol = path.join(klasor, ad);
    fs.writeFileSync(yol, satirlar.map(s => JSON.stringify(s)).join('\n') + '\n');
    return yol;
  };
  const kos = (betik, girdi, args = []) => {
    const r = spawnSync(process.execPath, [path.join(DIZIN, betik), ...args], {
      env, input: JSON.stringify({ source: 'compact', trigger: 'auto', ...girdi }), encoding: 'utf8', timeout: 5000
    });
    assert.equal(r.status, 0, r.error || r.stderr);
    assert.equal(r.stderr, '');
    return r.stdout;
  };
  return {
    kok, dosya, projeler, kos,
    gunluk: () => fs.readFileSync(path.join(durum, 'hata.log'), 'utf8'),
    kayitVar: sid => fs.existsSync(path.join(durum, sid, 'son-mesajlar.json'))
  };
}

function ret(f, girdi, kod) {
  assert.match(f.kos(ONCESI, girdi), /^ÖZET TALİMATI/);
  assert.equal(f.kos(YUKLE, girdi, ['--parca', '1']), '');
  assert.equal(f.kayitVar(girdi.session_id), false);
  for (const kanca of ['compact-oncesi', 'compact-geri-yukle']) {
    assert.ok(f.gunluk().includes(`[${kanca}] reddedildi: ${kod} oturum=${girdi.session_id}\n`));
  }
}

test('diğer oturumun dökümü ön kayda yazılmaz ve içeriği geri basılmaz', t => {
  const f = kur(t);
  ret(f, { session_id: 'ana', transcript_path: f.dosya('baska.jsonl', [insan('baska')]) }, 'dokum-ad-uyusmaz');
});

test('dosya adı eşleşse de yalnız üst düzey kimlik geçerlidir', t => {
  const f = kur(t);
  const satir = { ...insan('baska'), message: { role: 'user', sessionId: 'ana', content: 'örnek' } };
  ret(f, { session_id: 'ana', transcript_path: f.dosya('ana.jsonl', [satir]) }, 'dokum-kimlik-uyusmaz');
});

test('dışarı çıkan sembolik bağ reddedilir, proje kökü içinde yer değiştiren yol kabul edilir', t => {
  const f = kur(t);
  const dis = f.dosya('ana.jsonl', [insan('ana')], path.join(f.kok, 'dis'));
  const iceride = f.dosya('ana.jsonl', [insan('ana', 'içerideki söz')], path.join(f.projeler, 'yeni'));
  const bag = path.join(f.projeler, 'eski', 'ana.jsonl');
  fs.mkdirSync(path.dirname(bag));
  fs.symlinkSync(dis, bag);
  const girdi = { session_id: 'ana', transcript_path: bag };
  ret(f, girdi, 'dokum-kok-disi');
  fs.unlinkSync(bag);
  fs.symlinkSync(iceride, bag);
  f.kos(ONCESI, girdi);
  assert.ok(f.kayitVar('ana'));
  assert.match(f.kos(YUKLE, girdi, ['--parca', '1']), /içerideki söz/);
});

test('aynı oturum, devam ve yeni çatal tanıları; ebeveyn silinirse çatal reddedilir', t => {
  const f = kur(t);
  const tanilar = [
    ['ana', [insan('ana')], 'kendi'],
    ['devam', [insan('ana'), insan('devam')], 'devam-catal'],
    ['catal', [insan('ana')], 'catal-yeni']
  ];
  const onceki = process.env.HAFIZ_PROJELER_DIZIN;
  process.env.HAFIZ_PROJELER_DIZIN = f.projeler;
  t.after(() => {
    if (onceki === undefined) delete process.env.HAFIZ_PROJELER_DIZIN;
    else process.env.HAFIZ_PROJELER_DIZIN = onceki;
  });
  for (const [sid, satirlar, tani] of tanilar) {
    const yol = f.dosya(sid + '.jsonl', satirlar);
    const girdi = { session_id: sid, transcript_path: yol };
    assert.deepEqual(O.dokumDogrula(girdi), { ok: true, yol: fs.realpathSync(yol), tani });
    f.kos(ONCESI, girdi);
    assert.ok(f.kayitVar(sid));
  }
  fs.unlinkSync(path.join(f.projeler, 'p', 'ana.jsonl'));
  const yetim = { session_id: 'yetim', transcript_path: f.dosya('yetim.jsonl', [insan('ana')]) };
  ret(f, yetim, 'dokum-kimlik-uyusmaz');
});

test('alt ajan: ana döküm doğrulamasından ayrı olarak yalnız görev döner', t => {
  const f = kur(t);
  const yabanci = f.dosya('baska.jsonl', [insan('baska', 'ana söz')]);
  f.dosya('agent-isci.jsonl', [{ ...insan('isci', 'kendi görevi'), isSidechain: true }],
    path.join(f.projeler, 'p', 'ana', 'subagents'));
  const girdi = { session_id: 'ana', transcript_path: yabanci, agent_id: 'isci' };
  assert.equal(f.kos(ONCESI, girdi), '');
  assert.equal(f.kayitVar('ana'), false);
  assert.match(f.kos(YUKLE, girdi, ['--parca', '1']), /^GÖREV TANIMIN.*\nkendi görevi\n$/);
  assert.equal(f.kos(YUKLE, girdi, ['--parca', '2']), '');
});

test('doğrulama kuyruğu son 20 kimlikli satırla sınırlıdır', t => {
  const f = kur(t);
  const yol = f.dosya('ana.jsonl', [insan('ana'), ...Array.from({ length: 20 }, () => insan('baska'))]);
  ret(f, { session_id: 'ana', transcript_path: yol }, 'dokum-kimlik-uyusmaz');
});

test('bayt tavanı ortadan başlayan satırı atlar ve eski kimliği kabul etmez', t => {
  const f = kur(t);
  const yol = f.dosya('ana.jsonl', [insan('ana'), { type: 'assistant', content: 'x'.repeat(8 * 1024 * 1024) }, insan('baska')]);
  ret(f, { session_id: 'ana', transcript_path: yol }, 'dokum-kimlik-uyusmaz');
  const kucuk = f.dosya('okuma.jsonl', ['uzun satır', 'B', 'C']);
  const satirlar = [...O.satirlarGeriye(kucuk, 4, 0, 10)].map(s => JSON.parse(s.toString()));
  assert.deepEqual(satirlar, ['C', 'B']);
});
