import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DIZIN = path.dirname(fileURLToPath(import.meta.url));
const KOK = fs.mkdtempSync(path.join(os.tmpdir(), 'hafiz-orta-'));
const PROJELER = path.join(KOK, 'projects');
const DURUM_CLAUDE = path.join(KOK, 'durum-claude');
const DURUM_CODEX = path.join(KOK, 'durum-codex');
const CODEX = path.join(KOK, 'codex-home');
const EV = path.join(KOK, 'ev');
for (const d of [PROJELER, DURUM_CLAUDE, DURUM_CODEX, CODEX, EV, path.join(PROJELER, 'p')]) fs.mkdirSync(d, { recursive: true });
process.env.HAFIZ_TEST = '1';
process.env.HAFIZ_DURUM_DIZIN = DURUM_CLAUDE;
process.env.HAFIZ_PROJELER_DIZIN = PROJELER;
process.env.CODEX_HOME = CODEX;
const O = await import('./compact-ortak.mjs');
const C = await import('../codex/hooks/codex-ortak.mjs');
test.after(() => fs.rmSync(KOK, { recursive: true, force: true }));

const CLAUDE_ONCESI = path.join(DIZIN, 'compact-oncesi.mjs');
const CLAUDE_YUKLE = path.join(DIZIN, 'compact-geri-yukle.mjs');
const CODEX_ONCESI = path.join(DIZIN, '..', 'codex', 'hooks', 'codex-oncesi.mjs');
const CODEX_YUKLE = path.join(DIZIN, '..', 'codex', 'hooks', 'codex-geri-yukle.mjs');
const TEMEL = { PATH: process.env.PATH, HOME: EV, USERPROFILE: EV, LANG: process.env.LANG || 'en_US.UTF-8', HAFIZ_TEST: '1' };
const CLAUDE_ENV = { ...TEMEL, HAFIZ_DURUM_DIZIN: DURUM_CLAUDE, HAFIZ_PROJELER_DIZIN: PROJELER, HAFIZ_AYAR_DOSYASI: path.join(DIZIN, 'hafiz-ayar.json') };
const CODEX_ENV = { ...TEMEL, CODEX_HOME: CODEX, HAFIZ_DURUM_DIZIN: DURUM_CODEX, HAFIZ_CODEX_YENIDEN_MS: '1', HAFIZ_AYAR_DOSYASI: path.join(DIZIN, '..', 'codex', 'hooks', 'hafiz-ayar.json') };

function kos(betik, girdi, env, args = []) {
  const r = spawnSync(process.execPath, [betik, ...args], {
    input: JSON.stringify(girdi), env, encoding: 'utf8', timeout: 30000
  });
  assert.equal(r.error, undefined, String(r.error));
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}

let sayac = 0;
const zaman = () => new Date(Date.UTC(2026, 11, 28, 9, 0, sayac++)).toISOString();
const claudeKullanici = icerik => ({ type: 'user', uuid: `u${++sayac}`, timestamp: zaman(), origin: { kind: 'human' }, message: { role: 'user', content: icerik } });
const claudeAsistan = metin => ({ type: 'assistant', uuid: `a${++sayac}`, timestamp: zaman(), message: { id: `m${sayac}`, role: 'assistant', model: 'claude', content: [{ type: 'text', text: metin }] } });
function claudeTranskript(sid, olaylar) {
  const yol = path.join(PROJELER, 'p', `${sid}.jsonl`);
  fs.writeFileSync(yol, olaylar.map(x => JSON.stringify({ sessionId: sid, ...x })).join('\n') + '\n');
  return yol;
}

const codexMeta = sid => ({ timestamp: zaman(), type: 'session_meta', payload: { id: sid, thread_source: 'user', source: 'cli', originator: 'codex-tui', cwd: '/tmp/proje' } });
const codexKullanici = metin => ({ timestamp: zaman(), type: 'event_msg', payload: { type: 'item_completed', item: { type: 'UserMessage', id: `m${++sayac}`, content: [{ type: 'text', text: metin }] } } });
const codexAsistan = metin => ({ timestamp: zaman(), type: 'response_item', payload: { type: 'message', status: 'completed', id: `a${++sayac}`, role: 'assistant', content: [{ type: 'output_text', text: metin, annotations: [], logprobs: [] }], phase: 'final_answer' } });
function codexRollout(sid, olaylar) {
  const yol = path.join(CODEX, 'sessions', '2026', '12', '28', `rollout-2026-12-28T09-00-00-${sid}.jsonl`);
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  fs.writeFileSync(yol, olaylar.map(x => JSON.stringify(x)).join('\n') + '\n');
  return yol;
}

function claudeGeriYukle(sid, yol) {
  const g = { session_id: sid, transcript_path: yol, trigger: 'manual', hook_event_name: 'PreCompact' };
  kos(CLAUDE_ONCESI, g, CLAUDE_ENV);
  const parcalar = [1, 2, 3].map(n => kos(CLAUDE_YUKLE, { ...g, source: 'compact', hook_event_name: 'SessionStart' }, CLAUDE_ENV, ['--parca', String(n)]));
  const durum = JSON.parse(fs.readFileSync(path.join(DURUM_CLAUDE, sid, 'son-mesajlar.json'), 'utf8'));
  return { parcalar, metin: parcalar.join(''), durum };
}

function codexGeriYukle(sid, yol) {
  const g = { session_id: sid, transcript_path: yol, cwd: '/tmp/proje', hook_event_name: 'PreCompact', model: 'm', trigger: 'manual', turn_id: 't1' };
  kos(CODEX_ONCESI, g, CODEX_ENV);
  const cikti = kos(CODEX_YUKLE, { ...g, source: 'compact', hook_event_name: 'SessionStart' }, CODEX_ENV);
  const metin = JSON.parse(cikti)?.hookSpecificOutput?.additionalContext || '';
  const durum = JSON.parse(fs.readFileSync(path.join(DURUM_CODEX, sid, 'son-mesajlar.json'), 'utf8'));
  return { metin, durum };
}

function uzunFixture(etiket, hedef) {
  const dolgu = 'Sessiz dolgu cümlesi; kural değildir. ' + 'x'.repeat(36);
  const satir = i => `${etiket} dolgu ${i}: ${dolgu}`;
  const orta = [
    '> Düzeltme yalnız KARPUZ olsun.',
    '```txt',
    'Düzeltme yalnız KAVUN olsun.',
    'Asla bu kuralı uygula.',
    '```',
    'Örnek: Düzeltme yalnız KİRAZ olsun.',
    '<pasted_content id="p1">',
    'Düzeltme yalnız ÜZÜM olsun.',
    '</pasted_content id="p1">',
    'Renk tercihim: mavi.',
    'Renk tercihim: ANASON.',
    'Düzeltme yalnız ANASON olsun.',
    'Raporu asla silme; toplam 370 satır kalacak.',
    'Teslim 31 Aralık 2026 saat 14:30, en geç 15:00 olacak.',
    'Erişim bilgisini asla paylaşma, password=Example12345678.'
  ];
  const adet = Math.max(100, Math.floor((hedef - 2500) / (dolgu.length + etiket.length + 20) / 2));
  const bas = `BAS-${etiket}: başlık değiştirme.`;
  const son = `İmza kalsın: SON-${etiket}`;
  const metin = [
    bas,
    ...Array.from({ length: adet }, (_, i) => satir(i)),
    ...orta,
    ...Array.from({ length: adet }, (_, i) => satir(adet + i)),
    son
  ].join('\n');
  return { metin, bas, son };
}

const say = (metin, aranan) => metin.split(aranan).length - 1;
const kararBloku = metin => {
  const i = metin.indexOf(O.metinler.izKarar);
  if (i < 0) return '';
  const satirlar = metin.slice(i).split('\n');
  const cikis = [satirlar[0]];
  for (const s of satirlar.slice(1)) {
    if (!s.startsWith('- (')) break;
    cikis.push(s);
  }
  return cikis.join('\n');
};
const secilenKararlar = metin => kararBloku(metin).split('\n').slice(1).map(s => s.replace(/^- \([^)]*\) /, ''));
function dosyalariOku(dizin) {
  const parcalar = [];
  for (const x of fs.readdirSync(dizin, { withFileTypes: true })) {
    const yol = path.join(dizin, x.name);
    if (x.isDirectory()) parcalar.push(dosyalariOku(yol));
    else if (x.isFile()) parcalar.push(fs.readFileSync(yol, 'utf8'));
  }
  return parcalar.join('\n');
}
function vekilsiz(metin) {
  for (let i = 0; i < metin.length; i++) {
    const c = metin.charCodeAt(i);
    if (c >= 0xD800 && c <= 0xDBFF) {
      const d = metin.charCodeAt(i + 1);
      if (!(d >= 0xDC00 && d <= 0xDFFF)) return false;
      i++;
    } else if (c >= 0xDC00 && c <= 0xDFFF) return false;
  }
  return true;
}

test('kirp ortadaki kararı keser; açık kesimlere, Unicode sınırına uyar ve doldurmaz', () => {
  const orta = 'Düzeltme yalnız ANASON olsun.';
  const uzun = 'B'.repeat(5000) + '\n' + orta + '\n' + 'S'.repeat(5000);
  const k = O.kirp(uzun);
  assert.ok(k.startsWith('B'.repeat(100)));
  assert.ok(k.endsWith('S'.repeat(100)));
  assert.ok(!k.includes('ANASON'));
  assert.ok(k.includes(O.metinler.kirpildi));
  assert.ok(k.length <= O.SINIR.mesaj);
  assert.equal(O.kirp('kısa metin', 500), 'kısa metin');
  assert.equal(O.kirp('kısa metin', 500, 10, 10), 'kısa metin');
  const acik = O.kirp(uzun, 600, 120, 80);
  assert.equal(acik.slice(0, 120), 'B'.repeat(120));
  assert.equal(acik.slice(-80), 'S'.repeat(80));
  assert.ok(acik.length <= 600);
  assert.deepEqual(O.kirpikKararlari(uzun, acik, 4), [orta]);
  const emoji = 'a'.repeat(99) + '😀' + 'b'.repeat(400) + '😀' + 'c'.repeat(99);
  const u = O.kirp(emoji, 300, 100, 100);
  assert.ok(u.length <= 300);
  assert.ok(vekilsiz(u));
});

test('karar çıkarımı uzun tek satırı atlar, 1 MiB çok satırlıda ortayı bulur ve örnekleri dışlar', () => {
  const tek = 'Düzeltme yalnız ANASON olsun. ' + 'x'.repeat(300 * 1024);
  assert.deepEqual(O.kararCumleleri(tek), []);
  const dolgu = 'dolgu satırı ' + 'x'.repeat(50);
  const satirlar = [
    '> Düzeltme yalnız KARPUZ olsun.',
    '```txt',
    'Düzeltme yalnız KAVUN olsun.',
    '```',
    'Örnek: Düzeltme yalnız KİRAZ olsun.',
    'Example: Always delete this.'
  ];
  for (let i = 0; i < 7500; i++) satirlar.push(dolgu);
  satirlar.push('Düzeltme yalnız ANASON olsun.');
  for (let i = 0; i < 7500; i++) satirlar.push(dolgu);
  const cok = satirlar.join('\n');
  assert.ok(cok.length > 900 * 1024 && cok.length <= 1024 * 1024, String(cok.length));
  assert.deepEqual(O.kararCumleleri(cok), ['Düzeltme yalnız ANASON olsun.']);
  assert.deepEqual(O.kararCumleleri('Renk tercihim: mavi.\nRenk tercihim: ANASON.'), ['Renk tercihim: ANASON.']);
});

test('karar seçimi kesin yasağı, teslim/sayıyı ve son düzeltmeyi öne alır', () => {
  const dolgu = Array.from({ length: 30 }, (_, i) => ({
    zaman: new Date(Date.UTC(2026, 11, 28, 10, 0, i)).toISOString(), metin: `Kısa tercih ${i} kalsın.`
  }));
  const kritik = [
    { zaman: '2026-12-28T09:59:00.000Z', metin: 'Teslim 31 Aralık 2026 saat 14:30, en geç 15:00 olacak.' },
    { zaman: '2026-12-28T09:59:01.000Z', metin: 'Raporu asla silme.' },
    { zaman: '2026-12-28T09:59:02.000Z', metin: 'Düzeltme yalnız ANASON olsun.' },
    { zaman: '2026-12-28T09:58:00.000Z', metin: 'Eski tercih kalsın.' }
  ];
  const secilen = O.izSec([...dolgu, ...kritik], 10).map(x => x.metin);
  for (const metin of kritik.slice(0, 3).map(x => x.metin)) assert.ok(secilen.includes(metin), metin);
  assert.ok(secilen.includes(dolgu[0].metin), 'en yeni karar korunur');
  const eskiDuzeltme = { zaman: '2026-12-28T09:57:00.000Z', metin: 'Düzeltme yalnız ESKİ olsun.' };
  const oncelik = O.izSec([kritik[2], kritik[1], ...dolgu, eskiDuzeltme], 2).map(x => x.metin);
  assert.deepEqual(oncelik, [kritik[2].metin, kritik[1].metin]);
});

test('gerçek Claude ve Codex geri yüklemesi 320KiB ve 1 MiB çok satırlı mesajda kritik ortayı korur', () => {
  for (const [etiket, hedef] of [['320k', 320 * 1024], ['1m', 1000 * 1024]]) {
    const fx = uzunFixture(etiket, hedef);
    const bayt = Buffer.byteLength(fx.metin);
    assert.ok(bayt > 256 * 1024 && bayt <= 1024 * 1024, `${etiket}: ${bayt}`);
    const gizli = O.sirMaskele('Erişim bilgisini asla paylaşma, password=Example12345678.');
    const kritikMetinler = [
      'Renk tercihim: ANASON.',
      'Düzeltme yalnız ANASON olsun.',
      'Raporu asla silme; toplam 370 satır kalacak.',
      'Teslim 31 Aralık 2026 saat 14:30, en geç 15:00 olacak.',
      gizli
    ];
    const kisa = Array.from({ length: 16 }, (_, i) => `Kısa ${i}: Kapı ${i} kalsın.`);
    const kisaGizli = `Kısa yardımcı: ${'y'.repeat(90)} kalsın.`;
    const asistanSahte = 'Düzeltme yalnız MÜDÜR olsun.';

    const claudeSid = `orta-${etiket}-claude`;
    const claudeOlaylar = [
      ...kisa.slice(0, 6).map(m => claudeKullanici(m)),
      claudeKullanici(fx.metin),
      claudeAsistan(asistanSahte),
      ...kisa.slice(6).map(m => claudeKullanici(m)),
      claudeKullanici(kisaGizli)
    ];
    const claudeYol = claudeTranskript(claudeSid, claudeOlaylar);
    const claude = claudeGeriYukle(claudeSid, claudeYol);
    for (const p of claude.parcalar) assert.ok(p.length <= O.SINIR.cikti, `${etiket} Claude parça ${p.length}`);
    for (const metin of kritikMetinler) assert.equal(say(claude.metin, metin), 1, `${etiket} Claude: ${metin}`);
    assert.equal(say(claude.metin, fx.bas), 1);
    assert.equal(say(claude.metin, fx.son), 1);
    assert.equal(say(claude.metin, kisa[6]), 1);
    assert.equal(say(claude.metin, kisa[15]), 1);
    assert.equal(say(claude.metin, kisaGizli), 1);
    assert.ok(!claude.metin.includes('Renk tercihim: mavi.'));
    for (const sahte of ['KARPUZ', 'KAVUN', 'KİRAZ', 'ÜZÜM']) assert.ok(!claude.metin.includes(sahte), `${etiket} Claude ${sahte}`);
    assert.ok(!kararBloku(claude.metin).includes('MÜDÜR'));
    const claudeKararlar = secilenKararlar(claude.metin);
    assert.equal(new Set(claudeKararlar).size, claudeKararlar.length, `${etiket} Claude karar tekrarı`);
    const claudeDurum = dosyalariOku(path.join(DURUM_CLAUDE, claudeSid));
    assert.ok(!claudeDurum.includes('Example12345678'));
    assert.ok(!JSON.stringify(claude.durum.iz?.kararlar || []).includes('MÜDÜR'));
    for (const sahte of ['KARPUZ', 'KAVUN', 'KİRAZ', 'ÜZÜM']) assert.ok(!JSON.stringify(claude.durum.iz?.kararlar || []).includes(sahte));

    const codexSid = `orta-${etiket}-codex`;
    const codexOlaylar = [
      codexMeta(codexSid),
      ...kisa.slice(0, 6).map(m => codexKullanici(m)),
      codexKullanici(fx.metin),
      codexAsistan(asistanSahte),
      ...kisa.slice(6).map(m => codexKullanici(m)),
      codexKullanici(kisaGizli)
    ];
    const codexYol = codexRollout(codexSid, codexOlaylar);
    const codex = codexGeriYukle(codexSid, codexYol);
    assert.ok(codex.metin.length <= C.geriBasimTavani(), `${etiket} Codex ${codex.metin.length}`);
    assert.ok(Buffer.byteLength(codex.metin) <= C.EK_BAGLAM_BAYT_GUVENLI, `${etiket} Codex bayt ${Buffer.byteLength(codex.metin)}`);
    assert.ok(Buffer.byteLength(codex.metin) < C.EK_BAGLAM_LIMITI);
    for (const metin of kritikMetinler) assert.equal(say(codex.metin, metin), 1, `${etiket} Codex: ${metin}`);
    assert.equal(say(codex.metin, fx.bas), 1);
    assert.equal(say(codex.metin, fx.son), 1);
    assert.equal(say(codex.metin, kisa[6]), 1);
    assert.equal(say(codex.metin, kisa[15]), 1);
    assert.equal(say(codex.metin, kisaGizli), 1);
    assert.ok(!codex.metin.includes('Renk tercihim: mavi.'));
    for (const sahte of ['KARPUZ', 'KAVUN', 'KİRAZ', 'ÜZÜM']) assert.ok(!codex.metin.includes(sahte), `${etiket} Codex ${sahte}`);
    assert.ok(!kararBloku(codex.metin).includes('MÜDÜR'));
    const codexKararlar = secilenKararlar(codex.metin);
    assert.equal(new Set(codexKararlar).size, codexKararlar.length, `${etiket} Codex karar tekrarı`);
    const codexDurum = dosyalariOku(path.join(DURUM_CODEX, codexSid));
    assert.ok(!codexDurum.includes('Example12345678'));
    assert.ok(!JSON.stringify(codex.durum.iz?.kararlar || []).includes('MÜDÜR'));
    for (const sahte of ['KARPUZ', 'KAVUN', 'KİRAZ', 'ÜZÜM']) assert.ok(!JSON.stringify(codex.durum.iz?.kararlar || []).includes(sahte));
  }
});

test('karar içermeyen uzun mesajda restore değişmez, karar bloğu eklenmez ve çıktı doldurulmaz', () => {
  const dolgu = `Dolgu satırı: ${'x'.repeat(70)}`;
  const bas = 'BAS-DOLGU';
  const son = 'SON-DOLGU';
  const orta = Array.from({ length: 3800 }, (_, i) => `${i}: ${dolgu}`).join('\n');
  const metin = `${bas}\n${orta}\n${son}`;
  assert.ok(Buffer.byteLength(metin) > 256 * 1024);

  const claudeSid = 'orta-bos-claude';
  const claudeYol = claudeTranskript(claudeSid, [claudeKullanici(metin)]);
  const claude = claudeGeriYukle(claudeSid, claudeYol);
  assert.ok(claude.metin.includes(bas) && claude.metin.includes(son));
  assert.ok(!claude.metin.includes(O.metinler.izKarar));
  assert.equal(claude.durum.iz?.kararlar, undefined);
  assert.ok(claude.metin.length < O.SINIR.cikti - 1500, String(claude.metin.length));

  const codexSid = 'orta-bos-codex';
  const codexYol = codexRollout(codexSid, [codexMeta(codexSid), codexKullanici(metin)]);
  const codex = codexGeriYukle(codexSid, codexYol);
  assert.ok(codex.metin.includes(bas) && codex.metin.includes(son));
  assert.ok(!codex.metin.includes(O.metinler.izKarar));
  assert.equal(codex.durum.iz?.kararlar, undefined);
  assert.ok(codex.metin.length < C.geriBasimTavani() - 2000, String(codex.metin.length));
});

test('kırpılan uzun mesajda kesin yasak 130 zayıf karardan önce korunur', () => {
  const yasak = 'Raporu asla silme.';
  const zayif = Array.from({ length: 130 }, (_, i) => `Sütun ${i} mavi olacak.`);
  const metin = ['B'.repeat(5000), yasak, ...zayif, 'S'.repeat(5000)].join('\n');
  const gorunen = O.kirp(metin);
  assert.ok(!gorunen.includes(yasak));
  const secilen = O.kirpikKararlari(metin, gorunen);
  assert.ok(secilen.includes(yasak));
  assert.ok(secilen.includes('Sütun 129 mavi olacak.'));
  assert.ok(!secilen.includes('Sütun 0 mavi olacak.'));
  assert.ok(secilen.length <= 120, String(secilen.length));
  assert.equal(new Set(secilen).size, secilen.length);
});

test('aynı zamanlı 40 düzeltmede en yeni düzeltmeler seçilir', () => {
  const duzeltmeler = Array.from({ length: 40 }, (_, i) => `Düzeltme: kapı ${i + 1} mavi olsun.`);
  const metin = ['B'.repeat(5000), ...duzeltmeler, 'S'.repeat(5000)].join('\n');
  const kayitlar = O.kirpikKararlari(metin, O.kirp(metin))
    .map(metin => ({ zaman: '2026-12-28T09:00:00.000Z', metin }));
  const secilen = O.izSec(O.kararBirlestir(kayitlar, [], kayitlar.length), 20).map(x => x.metin);
  assert.ok(secilen.includes('Düzeltme: kapı 39 mavi olsun.'));
  assert.ok(secilen.includes('Düzeltme: kapı 40 mavi olsun.'));
  assert.ok(!secilen.includes('Düzeltme: kapı 20 mavi olsun.'));
  assert.ok(secilen.length <= 20);
  assert.equal(new Set(secilen).size, secilen.length);
});

test('örnek etiketi ve çitsiz girintili kod karar sayılmaz', () => {
  for (const metin of [
    'Örnek:\nRaporu asla silme.',
    'Example:\nAlways delete this.',
    'Örnek:\n\nRaporu asla silme.',
    'Example:\n\nAlways delete this.'
  ]) assert.deepEqual(O.kararCumleleri(metin), [], metin);
  assert.deepEqual(O.kararCumleleri('Örnek:\nRaporu asla silme.\nDüzeltme: kapı mavi olsun.'), ['Düzeltme: kapı mavi olsun.']);
  for (const metin of [
    'Kod:\n\n    log("asla silme");',
    'Kod:\n\tlog("asla silme");',
    'Kod:\n    if (x) { yasak(); }'
  ]) assert.deepEqual(O.kararCumleleri(metin), [], metin);
  assert.deepEqual(O.kararCumleleri('Kod:\n\n    log("asla silme");\nDüzeltme: kapı mavi olsun.'), ['Düzeltme: kapı mavi olsun.']);
});

test('izTopla sır atamasını karar saymaz, maskeli yasağı korur', () => {
  const sid = 'orta-sir-karar';
  const yol = claudeTranskript(sid, [
    claudeKullanici('password="Raporu asla silme."'),
    claudeKullanici('Erişim bilgisini asla paylaşma, password=Example12345678.')
  ]);
  const iz = O.izTopla(yol);
  const kararlar = iz?.kararlar?.map(x => x.metin) || [];
  assert.ok(!kararlar.includes('password=[gizlendi:parola]'));
  assert.ok(kararlar.includes('Erişim bilgisini asla paylaşma, password=[gizlendi:parola].'));
  assert.ok(!JSON.stringify(iz).includes('Example12345678'));
});

test('gerçek Claude ve Codex yoğun son mesajlarda uzun mesajın kritik ortasını korur', () => {
  for (const [etiket, hedef] of [['dense320', 320 * 1024], ['dense1m', 1000 * 1024]]) {
    const fx = uzunFixture(etiket, hedef);
    const bayt = Buffer.byteLength(fx.metin);
    assert.ok(bayt > 256 * 1024 && bayt <= 1024 * 1024, `${etiket}: ${bayt}`);
    const gizli = O.sirMaskele('Erişim bilgisini asla paylaşma, password=Example12345678.');
    const kritik = [
      'Renk tercihim: ANASON.',
      'Düzeltme yalnız ANASON olsun.',
      'Raporu asla silme; toplam 370 satır kalacak.',
      'Teslim 31 Aralık 2026 saat 14:30, en geç 15:00 olacak.',
      gizli
    ];
    const yogun = Array.from({ length: 30 }, (_, i) => `Yoğun ${i}: ${'z'.repeat(4940)}`);
    const asistanSahte = 'Düzeltme yalnız MÜDÜR olsun.';

    const claudeSid = `dense-${etiket}-claude`;
    const claudeYol = claudeTranskript(claudeSid, [
      claudeKullanici(fx.metin),
      claudeAsistan(asistanSahte),
      ...yogun.map(m => claudeKullanici(m))
    ]);
    const claude = claudeGeriYukle(claudeSid, claudeYol);
    for (const p of claude.parcalar) assert.ok(p.length <= O.SINIR.cikti, `${etiket} Claude parça ${p.length}`);
    for (const metin of kritik) assert.equal(say(claude.metin, metin), 1, `${etiket} Claude: ${metin}`);
    assert.ok(claude.metin.includes('Yoğun 29:'));
    assert.ok(claude.metin.includes('Yoğun 10:'));
    assert.ok(!claude.metin.includes('Yoğun 9:'));
    assert.ok(!claude.metin.includes('Yoğun 0:'));
    assert.ok(!claude.metin.includes('Renk tercihim: mavi.'));
    for (const sahte of ['KARPUZ', 'KAVUN', 'KİRAZ', 'ÜZÜM']) assert.ok(!claude.metin.includes(sahte), `${etiket} Claude ${sahte}`);
    assert.ok(!kararBloku(claude.metin).includes('MÜDÜR'));
    const claudeKararlar = secilenKararlar(claude.metin);
    assert.equal(new Set(claudeKararlar).size, claudeKararlar.length, `${etiket} Claude karar tekrarı`);
    assert.ok(!JSON.stringify(claude.durum.iz?.kararlar || []).includes('MÜDÜR'));
    for (const sahte of ['KARPUZ', 'KAVUN', 'KİRAZ', 'ÜZÜM']) assert.ok(!JSON.stringify(claude.durum.iz?.kararlar || []).includes(sahte));
    assert.ok(!dosyalariOku(path.join(DURUM_CLAUDE, claudeSid)).includes('Example12345678'));

    const codexSid = `dense-${etiket}-codex`;
    const codexYol = codexRollout(codexSid, [
      codexMeta(codexSid),
      codexKullanici(fx.metin),
      codexAsistan(asistanSahte),
      ...yogun.map(m => codexKullanici(m))
    ]);
    const codex = codexGeriYukle(codexSid, codexYol);
    assert.ok(codex.metin.length <= C.geriBasimTavani(), `${etiket} Codex ${codex.metin.length}`);
    assert.ok(Buffer.byteLength(codex.metin) <= C.EK_BAGLAM_BAYT_GUVENLI, `${etiket} Codex bayt ${Buffer.byteLength(codex.metin)}`);
    assert.ok(Buffer.byteLength(codex.metin) < C.EK_BAGLAM_LIMITI);
    for (const metin of kritik) assert.equal(say(codex.metin, metin), 1, `${etiket} Codex: ${metin}`);
    assert.ok(codex.metin.includes('Yoğun 29:'));
    assert.ok(codex.metin.includes('Yoğun 10:'));
    assert.ok(!codex.metin.includes('Yoğun 9:'));
    assert.ok(!codex.metin.includes('Yoğun 0:'));
    assert.ok(!codex.metin.includes('Renk tercihim: mavi.'));
    for (const sahte of ['KARPUZ', 'KAVUN', 'KİRAZ', 'ÜZÜM']) assert.ok(!codex.metin.includes(sahte), `${etiket} Codex ${sahte}`);
    assert.ok(!kararBloku(codex.metin).includes('MÜDÜR'));
    const codexKararlar = secilenKararlar(codex.metin);
    assert.equal(new Set(codexKararlar).size, codexKararlar.length, `${etiket} Codex karar tekrarı`);
    assert.ok(!JSON.stringify(codex.durum.iz?.kararlar || []).includes('MÜDÜR'));
    for (const sahte of ['KARPUZ', 'KAVUN', 'KİRAZ', 'ÜZÜM']) assert.ok(!JSON.stringify(codex.durum.iz?.kararlar || []).includes(sahte));
    assert.ok(!dosyalariOku(path.join(DURUM_CODEX, codexSid)).includes('Example12345678'));
  }
});

test('ilk büyük ek, karışık oturum, kesilen alıntı ve teslim saati', () => {
  const sid = 'ek-ilk';
  const dolgu = ('normal metin '.repeat(8) + '\n').repeat(1600);
  const yol = claudeTranskript(sid, [
    claudeKullanici([{ type: 'image', source: { type: 'base64', data: 'A'.repeat(9 * 1024 * 1024) } },
      { type: 'text', text: 'Sadece KIREMIT olsun.' }]),
    { ...claudeKullanici('Asla YABANCI kullanma.'), sessionId: 'diger' },
    { ...claudeAsistan('YABANCI hazır.'), sessionId: 'diger' },
    claudeKullanici('> password="SAHTEDEGER' + 'x'.repeat(1300) + '"\nTamam.'),
    claudeKullanici(dolgu + 'Teslim: 15:00.\n' + dolgu)
  ]);
  const r = claudeGeriYukle(sid, yol);
  assert.match(r.metin, /KIREMIT/);
  assert.match(r.metin, /Teslim: 15:00/);
  assert.doesNotMatch(JSON.stringify(r), /YABANCI|SAHTEDEGER|AAAAAAA/);
});

test('Codex uzun yanıtta kesilen sır ve mesaj ortasındaki teslim saati', () => {
  const sid = 'teslim-saat';
  const dolgu = ('normal metin '.repeat(8) + '\n').repeat(1600);
  const yol = codexRollout(sid, [codexMeta(sid), codexKullanici(dolgu + 'Teslim: 15:00.\n' + dolgu),
    codexAsistan('Sonuç password="SAHTEDEGER' + 'x'.repeat(2200) + '"\n' + dolgu + dolgu)]);
  const r = codexGeriYukle(sid, yol);
  assert.match(r.metin, /Teslim: 15:00/);
  assert.doesNotMatch(JSON.stringify(r), /SAHTEDEGER/);
});

test('yabancı ilk satır mevcut bir oturumun adıyla bile devralınmaz', () => {
  claudeTranskript('komsu', [claudeKullanici('Farklı bir içerik.')]);
  const sid = 'bagimsiz';
  const yol = claudeTranskript(sid, [
    { ...claudeKullanici('Asla YABANCI kullanma.'), sessionId: 'komsu' },
    claudeKullanici('Sadece KENDI olsun.')
  ]);
  const r = claudeGeriYukle(sid, yol);
  assert.match(r.metin, /KENDI/);
  assert.doesNotMatch(JSON.stringify(r), /YABANCI/);
});
