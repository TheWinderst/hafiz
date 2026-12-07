// Kurulum güvence testleri: kalıcı node yolu (HFZ-01), sembolik bağ ve kip koruma (HFZ-08), yedek tavanı (HFZ-09).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import * as ortak from './kurulum-ortak.mjs';
import * as codex from './codex/kurulum-codex.mjs';

const KOK = path.dirname(fileURLToPath(import.meta.url));
const TMP = fs.mkdtempSync(path.join(KOK, '.test-kurulum-'));
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const dosya = (p, icerik = '#!fake node\n') => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, icerik); return p; };
const baglan = (hedef, bag) => { fs.mkdirSync(path.dirname(bag), { recursive: true }); fs.symlinkSync(hedef, bag); return bag; };
// Windows POSIX kip bitlerini taşımaz: kip denetimleri orada atlanır.
const kipEsit = (g, b, m) => process.platform === 'win32' || assert.equal(g, b, m);
const alan = ad => { const d = path.join(TMP, ad); fs.mkdirSync(d, { recursive: true }); return d; };

test('node yolu: Claude ve Codex kurucuları aynı işlevi kullanır', () => {
  assert.equal(codex.nodeBilgi, ortak.nodeBilgi);
  assert.equal(codex.nodeYolu, ortak.nodeYolu);
});

test('node yolu: Homebrew Cellar sürümlü yolu yerine aynı ikiliye giden bin yolu seçilir', () => {
  const d = alan('cellar');
  const gercek = dosya(path.join(d, 'opt/homebrew/Cellar/node/25.1.0/bin/node'));
  const kalici = baglan(path.join('..', 'Cellar/node/25.1.0/bin/node'), path.join(d, 'opt/homebrew/bin/node'));
  const b = ortak.nodeBilgi(gercek, { PATH: '/yok' }, path.join(d, 'ev'));
  assert.equal(b.yol, kalici); assert.equal(b.kalici, true); assert.equal(b.uyari, null);
  // sürümlü formül (node@22) de aynı sonucu verir
  const g2 = dosya(path.join(d, 'opt/homebrew/Cellar/node@22/22.4.1/bin/node'));
  fs.rmSync(kalici); baglan(path.join('..', 'Cellar/node@22/22.4.1/bin/node'), kalici);
  assert.equal(ortak.nodeYolu(g2, { PATH: '/yok' }, path.join(d, 'ev')), kalici);
});

test('node yolu: nvm sürüm klasöründe kalıcı yol yoksa eski yol ve açık uyarı; nvm current bağı varsa o seçilir', () => {
  const d = alan('nvm'); const ev = path.join(d, 'ev');
  const gercek = dosya(path.join(ev, '.nvm/versions/node/v22.3.0/bin/node'));
  const surumlu = path.dirname(gercek);
  const b = ortak.nodeBilgi(gercek, { PATH: surumlu }, ev);
  assert.equal(b.yol, gercek); assert.equal(b.kalici, false);
  assert.match(b.uyari, /Node güncellenince kurulumu yeniden çalıştırın/);
  const current = baglan(path.join(ev, '.nvm/versions/node/v22.3.0'), path.join(ev, '.nvm/current'));
  const c = ortak.nodeBilgi(gercek, { PATH: surumlu }, ev);
  assert.equal(c.yol, path.join(current, 'bin/node')); assert.equal(c.uyari, null);
});

test('node yolu: volta sürüm klasöründe ~/.volta/bin/node, fnm ve asdf için varsayılan yol seçilir', () => {
  const d = alan('volta'); const ev = path.join(d, 'ev');
  const gercek = dosya(path.join(ev, '.volta/tools/image/node/22.3.0/bin/node'));
  assert.equal(ortak.nodeYolu(gercek, { PATH: '' }, ev), gercek, 'shim yokken eski yol');
  assert.ok(ortak.nodeBilgi(gercek, { PATH: '' }, ev).uyari);
  const shim = dosya(path.join(ev, '.volta/bin/node'));
  const b = ortak.nodeBilgi(gercek, { PATH: '' }, ev);
  assert.equal(b.yol, shim); assert.equal(b.uyari, null);
  const e = alan('fnm'); const ev2 = path.join(e, 'ev');
  const g2 = dosya(path.join(ev2, '.local/share/fnm/node-versions/v22.3.0/installation/bin/node'));
  baglan(path.join(ev2, '.local/share/fnm/node-versions/v22.3.0/installation'), path.join(ev2, '.local/share/fnm/aliases/default'));
  assert.equal(ortak.nodeYolu(g2, { PATH: '' }, ev2), path.join(ev2, '.local/share/fnm/aliases/default/bin/node'));
  const f = alan('asdf'); const ev3 = path.join(f, 'ev');
  const g3 = dosya(path.join(ev3, '.asdf/installs/nodejs/22.3.0/bin/node'));
  const shim3 = dosya(path.join(ev3, '.asdf/shims/node'));
  assert.equal(ortak.nodeYolu(g3, { PATH: '' }, ev3), shim3);
});

test('node yolu: düz /usr/bin/node tarzı yol olduğu gibi kalır, uyarı yok; HAFIZ_NODE her şeyin önündedir', () => {
  const d = alan('duz');
  const usr = dosya(path.join(d, 'usr/bin/node'));
  const b = ortak.nodeBilgi(usr, { PATH: path.dirname(usr) }, path.join(d, 'ev'));
  assert.deepEqual(b, { yol: usr, kalici: true, uyari: null });
  const nvm = dosya(path.join(d, 'ev/.nvm/versions/node/v22.3.0/bin/node'));
  assert.equal(ortak.nodeBilgi(nvm, { HAFIZ_NODE: '/kalici/node' }, path.join(d, 'ev')).yol, '/kalici/node');
});

function kos(betik, env, args = []) {
  const r = spawnSync(process.execPath, [path.join(KOK, betik), ...args], { env: { ...process.env, ...env }, encoding: 'utf8', timeout: 20000 });
  assert.equal(r.error, undefined);
  return r;
}
const yedekler = (dizin, ad) => fs.readdirSync(dizin).filter(a => a.startsWith(`${ad}.hafiz-yedek-`));

test('kurulum: HAFIZ_NODE verilirse Claude ve Codex kancalarının komutuna o yazılır', () => {
  const d = alan('hn'); const home = path.join(d, 'home'); const ch = path.join(d, 'codex');
  fs.mkdirSync(home, { recursive: true }); fs.mkdirSync(ch, { recursive: true });
  const env = { HOME: home, USERPROFILE: home, CODEX_HOME: ch, HAFIZ_NODE: '/kalici/yol/node' };
  assert.equal(kos('install.mjs', env).status, 0);
  assert.equal(kos('install-codex.mjs', env).status, 0);
  const s = JSON.parse(fs.readFileSync(path.join(home, '.claude/settings.json'), 'utf8'));
  assert.ok(s.hooks.PreCompact[0].hooks[0].command.startsWith("'/kalici/yol/node' "));
  const h = JSON.parse(fs.readFileSync(path.join(ch, 'hooks.json'), 'utf8'));
  assert.ok(h.hooks.PreCompact[0].hooks[0].command.startsWith("'/kalici/yol/node' "));
});

test('kurulum: sembolik bağ olan settings.json gerçek dosyayla değişmez, hedefe yazılır ve kip korunur', () => {
  const d = alan('bag'); const home = path.join(d, 'home');
  const hedef = dosya(path.join(d, 'dotfiles/settings.json'), JSON.stringify({ model: 'x' }) + '\n');
  fs.chmodSync(hedef, 0o644);
  const bag = baglan(hedef, path.join(home, '.claude/settings.json'));
  const r = kos('install.mjs', { HOME: home, USERPROFILE: home }, ['--pencere', '300000']);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(fs.lstatSync(bag).isSymbolicLink(), 'bağ yerinde kalmalı');
  const s = JSON.parse(fs.readFileSync(hedef, 'utf8'));
  assert.equal(s.model, 'x'); assert.equal(s.autoCompactWindow, 300000); assert.ok(s.hooks.PreCompact);
  kipEsit(fs.statSync(hedef).mode & 0o777, 0o644, 'kip korunmalı');
  assert.equal(yedekler(path.join(home, '.claude'), 'settings.json').length, 1);
});

test('kurulum: gerçek settings.json kipi korunur', () => {
  const d = alan('kip'); const home = path.join(d, 'home');
  const yol = dosya(path.join(home, '.claude/settings.json'), '{}\n'); fs.chmodSync(yol, 0o640);
  assert.equal(kos('install.mjs', { HOME: home, USERPROFILE: home }).status, 0);
  kipEsit(fs.statSync(yol).mode & 0o777, 0o640);
});

test('kurulum: yedeklerden yalnız son 5 kalır (Claude), en yeniler korunur', () => {
  const d = alan('yedek'); const home = path.join(d, 'home'); const cl = path.join(home, '.claude');
  dosya(path.join(cl, 'settings.json'), '{}\n');
  for (let i = 1; i <= 8; i++) assert.equal(kos('install.mjs', { HOME: home, USERPROFILE: home }, ['--pencere', String(100000 + i)]).status, 0);
  const l = yedekler(cl, 'settings.json').sort();
  assert.equal(l.length, 5);
  // en eski yedek ({} içerikli ilk yedek) silinmiş, en yenisi 7. pencereli ayarı içerir
  assert.ok(!l.some(a => fs.readFileSync(path.join(cl, a), 'utf8') === '{}\n'));
  assert.equal(JSON.parse(fs.readFileSync(path.join(cl, l.at(-1)), 'utf8')).autoCompactWindow, 100007);
});

test('kurulum: yedek temizliği yalnız aracın ürettiği tam ad biçimindeki dosyaları siler (F)', () => {
  const d = alan('yedek-el'); const home = path.join(d, 'home'); const cl = path.join(home, '.claude');
  dosya(path.join(cl, 'settings.json'), '{}\n');
  const elle = ['settings.json.hafiz-yedek-0000-aile-notu', 'settings.json.hafiz-yedek-aile-notu', 'settings.json.hafiz-yedek-2026-12-07T10-00-00-000Z-notum'];
  for (const a of elle) dosya(path.join(cl, a), 'elle konan\n');
  for (let i = 1; i <= 8; i++) assert.equal(kos('install.mjs', { HOME: home, USERPROFILE: home }, ['--pencere', String(100000 + i)]).status, 0);
  for (const a of elle) assert.ok(fs.existsSync(path.join(cl, a)), `${a} silinmemeli`);
  const uretilen = fs.readdirSync(cl).filter(a => /^settings\.json\.hafiz-yedek-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[0-9a-f-]{36}$/.test(a));
  assert.equal(uretilen.length, 5);
});

test('kurulum (Codex): sembolik bağ olan hooks.json hedefe yazılır, kip korunur; yedek tavanı 5', () => {
  const d = alan('cbag'); const ch = path.join(d, 'codex'); fs.mkdirSync(ch, { recursive: true });
  const hedef = dosya(path.join(d, 'dotfiles/hooks.json'), JSON.stringify({ hooks: {} }) + '\n'); fs.chmodSync(hedef, 0o644);
  const bag = baglan(hedef, path.join(ch, 'hooks.json'));
  const r = kos('install-codex.mjs', { HOME: path.join(d, 'home'), USERPROFILE: path.join(d, 'home'), CODEX_HOME: ch });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(fs.lstatSync(bag).isSymbolicLink());
  assert.ok(JSON.parse(fs.readFileSync(hedef, 'utf8')).hooks.PreCompact);
  kipEsit(fs.statSync(hedef).mode & 0o777, 0o644);
  // yedek tavanı: yedekler işlevi dış kullanımda da en yeni 5'i bırakır
  for (let i = 0; i < 8; i++) { codex.yedekle(path.join(ch, 'config.toml').replace('config.toml', 'hooks.json')); }
  assert.equal(yedekler(ch, 'hooks.json').length, 5);
});

test('kurulum çıktısı: sürüme bağlı node yolunda kalıcı yol yoksa her iki kurucu da açık uyarı basar', () => {
  const d = alan('uyari'); const home = path.join(d, 'home'); const ch = path.join(d, 'codex');
  fs.mkdirSync(ch, { recursive: true });
  const sahte = dosya(path.join(d, 'ev/.nvm/versions/node/v22.3.0/bin/node'));
  const onyukle = dosya(path.join(d, 'onyukle.mjs'), `process.execPath = ${JSON.stringify(sahte)};\n`);
  for (const betik of ['install.mjs', 'install-codex.mjs']) {
    const r = spawnSync(process.execPath, ['--import', pathToFileURL(onyukle).href, path.join(KOK, betik), '--kuru'], { env: { ...process.env, HOME: home, USERPROFILE: home, CODEX_HOME: ch, PATH: '/yok' }, encoding: 'utf8', timeout: 20000 });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Uyarı: .*Node güncellenince kurulumu yeniden çalıştırın/, betik);
  }
});
