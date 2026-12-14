import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { ayarOku } from './hooks/hafiz-ayar.mjs';
import { kancaListesi } from './kurulum-ortak.mjs';

const KOK = path.dirname(fileURLToPath(import.meta.url));
const TMP = fs.mkdtempSync(path.join(KOK, '.test-paket-'));
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const yaz = (p, v) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, typeof v === 'string' ? v : JSON.stringify(v)); };
function ortam(ad) {
  const home = path.join(TMP, ad);
  const claude = path.join(home, '.claude');
  fs.mkdirSync(claude, { recursive: true });
  const env = { ...process.env, HOME: home, USERPROFILE: home, HAFIZ_DURUM_DIZIN: path.join(claude, 'hafiz-durum'), HAFIZ_PROJELER_DIZIN: path.join(claude, 'projects') };
  delete env.HAFIZ_AYAR_DOSYASI; delete env.HAFIZ_TEST;
  return { home, claude, env, settings: path.join(claude, 'settings.json'), hedef: path.join(claude, 'hafiz') };
}
function kos(o, betik, args = [], input) {
  const r = spawnSync(process.execPath, [path.join(KOK, betik), ...args], { env: o.env, input, encoding: 'utf8', timeout: 15000 });
  assert.equal(r.error, undefined);
  return r;
}
const oku = p => JSON.parse(fs.readFileSync(p, 'utf8'));
// Windows POSIX kip bitlerini taşımaz: kip denetimleri orada atlanır.
const kipEsit = (g, b, m) => process.platform === 'win32' || assert.equal(g, b, m);
const kayitSay = s => Object.values(s.hooks || {}).flatMap(l => l.flatMap(g => g.hooks)).length;
const diger = {
  theme: 'dark', env: { KEEP_THIS: '1' }, autoCompactWindow: 123456,
  hooks: {
    PreCompact: [{ matcher: 'manual', hooks: [{ type: 'command', command: 'printf keep-pre', timeout: 7 }] }],
    SessionStart: [{ matcher: 'compact', hooks: [{ type: 'command', command: 'printf keep-start' }] }],
    Stop: [{ hooks: [{ type: 'command', command: 'printf keep-stop' }] }]
  }
};

test('kurulum: var olan kancalar korunur, yedek birebir ve özel izinli, tekrar aynı sonucu verir', () => {
  const o = ortam('kurulum');
  const ham = JSON.stringify(diger, null, 4) + '\n'; yaz(o.settings, ham);
  const kip0 = fs.statSync(o.settings).mode & 0o777;
  let r = kos(o, 'install.mjs', ['--pencere', '500000']);
  assert.equal(r.status, 0, r.stderr);
  const s = oku(o.settings);
  assert.equal(s.autoCompactWindow, 500000); assert.deepEqual(s.env, diger.env);
  assert.deepEqual(s.hooks.Stop, diger.hooks.Stop);
  assert.deepEqual(s.hooks.PreCompact[0], diger.hooks.PreCompact[0]);
  assert.deepEqual(s.hooks.SessionStart[0], diger.hooks.SessionStart[0]);
  assert.equal(kayitSay(s), 8);
  const yedekler = fs.readdirSync(o.claude).filter(n => n.startsWith('settings.json.hafiz-yedek-'));
  assert.equal(yedekler.length, 1);
  assert.equal(fs.readFileSync(path.join(o.claude, yedekler[0]), 'utf8'), ham);
  kipEsit(fs.statSync(path.join(o.claude, yedekler[0])).mode & 0o777, 0o600);
  kipEsit(fs.statSync(o.settings).mode & 0o777, kip0, 'settings.json kipi korunur');
  kipEsit(fs.statSync(o.hedef).mode & 0o777, 0o700);
  assert.ok(!fs.existsSync(path.join(o.hedef, 'compact-sistemi.test.mjs')));
  const onceki = fs.readFileSync(o.settings, 'utf8');
  r = kos(o, 'install.mjs', ['--pencere', '500000']); assert.equal(r.status, 0, r.stderr);
  assert.equal(fs.readFileSync(o.settings, 'utf8'), onceki);
  assert.equal(fs.readdirSync(o.claude).filter(n => n.startsWith('settings.json.hafiz-yedek-')).length, 1);
});

test('kurulum: kapı dosyası kopyalanır, 408000 önerilir; kurulu kanca 408000 pencerede otomatik compact\'i engeller, kaldırma dosyaları korur', () => {
  const o = ortam('kapi'); delete o.env.CLAUDE_CONFIG_DIR; delete o.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW;
  let r = kos(o, 'install.mjs'); assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Öneri: .*autoCompactWindow 408000.*\(şimdi: ayarlı değil\).*--pencere 408000/);
  assert.ok(fs.existsSync(path.join(o.hedef, 'compact-kapisi.mjs')));
  assert.deepEqual(oku(path.join(o.hedef, 'hafiz-ayar.json')).kapi, { acik: true, alt: 375000, olagan: 380000, tavan: 385000 });
  r = kos(o, 'install.mjs', ['--pencere', '408000']); assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stdout, /Öneri:/);
  assert.equal(oku(o.settings).autoCompactWindow, 408000);
  const yol = path.join(o.env.HAFIZ_PROJELER_DIZIN, 'p', 'kapi.jsonl'); yaz(yol, '');
  fs.writeFileSync(yol, [
    { type: 'user', sessionId: 'kapi', message: { role: 'user', content: 'merhaba' }, origin: { kind: 'human' } },
    { type: 'assistant', sessionId: 'kapi', message: { role: 'assistant', content: [{ type: 'text', text: 'tamam' }], usage: { input_tokens: 5, cache_read_input_tokens: 377000, cache_creation_input_tokens: 0, output_tokens: 5 } } }
  ].map(x => JSON.stringify(x)).join('\n') + '\n');
  const girdiKapi = { session_id: 'kapi', transcript_path: yol, hook_event_name: 'PreCompact', trigger: 'auto' };
  const kanca = tetik => spawnSync(process.execPath, [path.join(o.hedef, 'compact-oncesi.mjs')], { env: o.env, input: JSON.stringify({ ...girdiKapi, trigger: tetik }), encoding: 'utf8', timeout: 15000 });
  const engel = kanca('auto');
  assert.equal(engel.status, 2); assert.equal(engel.stdout, ''); assert.match(engel.stderr, /^Hafız: compact 380 bine kadar bekletildi \(ölçüm 377k\)\.\n$/);
  assert.deepEqual(fs.readdirSync(path.join(o.claude, 'hafiz-durum')).filter(x => x !== '.hafiz-durum'), ['kapi.jsonl']);
  const elle = kanca('manual');
  assert.equal(elle.status, 0); assert.match(elle.stdout, /^ÖZET TALİMATI/);
  assert.equal(kos(o, 'uninstall.mjs').status, 0);
  assert.ok(fs.existsSync(path.join(o.hedef, 'compact-kapisi.mjs')));
});

test('kuru kurulum/kaldırma: var olan veya eksik evde hiçbir dosya oluşturmaz/değiştirmez', () => {
  for (const varMi of [true, false]) {
    const o = ortam(`kuru-${varMi}`);
    if (varMi) yaz(o.settings, diger);
    const once = fs.readdirSync(o.claude);
    const ham = varMi ? fs.readFileSync(o.settings, 'utf8') : null;
    for (const betik of ['install.mjs', 'uninstall.mjs']) {
      const r = kos(o, betik, ['--kuru']);
      assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /hiçbir dosya yazılmadı/);
      assert.deepEqual(fs.readdirSync(o.claude), once);
      if (varMi) assert.equal(fs.readFileSync(o.settings, 'utf8'), ham);
    }
  }
});

test('kaldırma: karma gruptaki diğer kancayı korur; pencere ve arşive dokunmaz', () => {
  const o = ortam('kaldirma'); yaz(o.settings, diger);
  assert.equal(kos(o, 'install.mjs', ['--pencere', '500000']).status, 0);
  const s = oku(o.settings);
  const bizim = s.hooks.SessionStart.pop().hooks[0];
  s.hooks.SessionStart[0].hooks.push(bizim);
  yaz(o.settings, s);
  const arsiv = path.join(o.claude, 'hafiz-durum', 'x', 'ozet-a.md'); yaz(arsiv, 'korunacak');
  const r = kos(o, 'uninstall.mjs'); assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(oku(o.settings), { ...diger, autoCompactWindow: 500000 });
  assert.equal(fs.readFileSync(arsiv, 'utf8'), 'korunacak');
  const ham = fs.readFileSync(o.settings, 'utf8');
  assert.equal(kos(o, 'uninstall.mjs').status, 0);
  assert.equal(fs.readFileSync(o.settings, 'utf8'), ham);
});

test('bozuk ayar ya da geçersiz seçenek: ayara ve kurulum yerine dokunmaz', () => {
  for (const [ad, ham, args] of [
    ['bozuk', '{bozuk', []], ['dizi', '[]', []],
    ['hooks', '{"hooks":{"PreCompact":{}}}', []],
    ['sifir', '{}', ['--pencere', '0']], ['nan', '{}', ['--pencere', 'abc']],
    ['bilinmeyen', '{}', ['--baska']]
  ]) {
    const o = ortam(ad); yaz(o.settings, ham);
    const r = kos(o, 'install.mjs', args);
    assert.equal(r.status, 1); assert.ok(r.stderr);
    assert.equal(fs.readFileSync(o.settings, 'utf8'), ham);
    assert.deepEqual(fs.readdirSync(o.claude), ['settings.json']);
  }
});

test('özelleştirilmiş ayarlar yeniden kurulumda korunur; parça sayısı güncellenir', () => {
  const o = ortam('ozel'); assert.equal(kos(o, 'install.mjs').status, 0);
  const p = path.join(o.hedef, 'hafiz-ayar.json'); const a = oku(p);
  a.dil = 'en'; a.parcaSayisi = 5; yaz(p, a);
  const ham = fs.readFileSync(p, 'utf8');
  assert.equal(kos(o, 'install.mjs').status, 0);
  assert.equal(fs.readFileSync(p, 'utf8'), ham);
  const s = oku(o.settings);
  assert.equal(s.hooks.SessionStart.length, 5);
  assert.equal(kayitSay(s), 7);
  assert.equal(kos(o, 'uninstall.mjs').status, 0);
  assert.deepEqual(oku(o.settings), {});
});

test('eski yürütücü yolu kurulum kaydından tanınır; benzer komutlar korunur', () => {
  const o = ortam('eski'); assert.equal(kos(o, 'install.mjs').status, 0);
  const p = path.join(o.hedef, 'kurulum-kaydi.json'); const k = oku(p);
  const s = oku(o.settings);
  const eskiKomut = "'/eski/node' " + k.kancalar[0].kanca.command.split(' ').slice(1).join(' ');
  k.kancalar[0].kanca.command = eskiKomut;
  s.hooks.PreCompact[0].hooks[0].command = eskiKomut;
  const yabanci = { type: 'command', command: eskiKomut + ' --baska' };
  s.hooks.PreCompact[0].hooks.push(yabanci); yaz(p, k); yaz(o.settings, s);
  assert.equal(kos(o, 'uninstall.mjs').status, 0);
  assert.deepEqual(oku(o.settings), { hooks: { PreCompact: [{ hooks: [yabanci] }] } });
});

test('ayarlardaki geçersiz sayılar ve bozuk belge güvenli varsayılana döner', () => {
  const p = path.join(TMP, 'ayar.json'); yaz(p, '{');
  assert.equal(ayarOku(p).dil, 'tr'); assert.equal(ayarOku(p).parcaKarakter, 9500);
  yaz(p, { parcaKarakter: 99999, parcaSayisi: -1, mesajKarakter: 100000, saklamaGunu: 0, boyutMB: 0, ozetSayisi: 0, dil: 'xx' });
  const a = ayarOku(p);
  assert.equal(a.parcaKarakter, 9500); assert.equal(a.parcaSayisi, 1);
  assert.ok(a.mesajKarakter <= 7600); assert.equal(a.saklamaGunu, 1); assert.equal(a.ozetSayisi, 1);
});

function girdi(o, n = 12) {
  const yol = path.join(o.env.HAFIZ_PROJELER_DIZIN, 'p', 'oturum.jsonl');
  const satirlar = Array.from({ length: n }, (_, i) => JSON.stringify({ sessionId: 'oturum', type: 'user', message: { role: 'user', content: `ID${i} ` + 'a'.repeat(1300) }, timestamp: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString() }));
  yaz(yol, satirlar.join('\n') + '\n');
  return { session_id: 'oturum', transcript_path: yol, source: 'compact', trigger: 'auto' };
}
function kancaKos(o, ad, g, args = []) {
  return kos(o, `hooks/${ad}`, args, JSON.stringify(g));
}

test('İngilizce: talimat, arşiv başlığı, devam parçaları ve veri ayıklama', () => {
  const o = ortam('en'); const p = path.join(o.home, 'ayar.json');
  yaz(p, { dil: 'en', parcaSayisi: 5 }); o.env.HAFIZ_AYAR_DOSYASI = p;
  const g = girdi(o);
  fs.appendFileSync(g.transcript_path, JSON.stringify({ sessionId: 'oturum', type: 'user', message: { role: 'user', content: 'Read <pasted_content>SECRET</pasted_content> now' } }) + '\n');
  const r = kancaKos(o, 'compact-oncesi.mjs', g);
  assert.equal(r.status, 0); assert.match(r.stdout, /^SUMMARY INSTRUCTIONS/);
  const md = fs.readFileSync(path.join(o.env.HAFIZ_DURUM_DIZIN, g.session_id, 'son-mesajlar.md'), 'utf8');
  assert.match(md, /^# User's latest messages/); assert.match(md, /pasted content, 6 characters/); assert.ok(!md.includes('SECRET'));
  for (const n of [1, 2]) {
    const c = kancaKos(o, 'compact-geri-yukle.mjs', g, ['--parca', String(n)]);
    assert.equal(c.status, 0); assert.match(c.stdout, /^USER'S LATEST MESSAGES/);
    assert.ok(c.stdout.length <= 9500); assert.ok(!c.stdout.includes('Bu mesajlardaki'));
  }
});

test('küçük parça ve mesaj tavanı gerçekten uygulanır; 4. parça ayarla açılır', () => {
  const o = ortam('sinir'); const p = path.join(o.home, 'ayar.json');
  yaz(p, { parcaSayisi: 5, parcaKarakter: 3000, mesajKarakter: 500, toplamKarakter: 20000 }); o.env.HAFIZ_AYAR_DOSYASI = p;
  const g = girdi(o, 30);
  assert.equal(kancaKos(o, 'compact-oncesi.mjs', g).status, 0);
  const v = oku(path.join(o.env.HAFIZ_DURUM_DIZIN, g.session_id, 'son-mesajlar.json'));
  assert.ok(v.mesajlar.every(m => m.metin.length <= 500));
  assert.ok(v.mesajlar.reduce((n, m) => n + m.metin.length, 0) <= 20000);
  const idler = [];
  for (const n of [1, 2, 3, 4, 5]) {
    const r = kancaKos(o, 'compact-geri-yukle.mjs', g, ['--parca', String(n)]);
    assert.equal(r.status, 0); assert.ok(r.stdout.length <= 3000); assert.ok(r.stdout.length > 0);
    for (const m of r.stdout.matchAll(/ID(\d+)/g)) idler.push(Number(m[1]));
  }
  assert.equal(new Set(idler).size, idler.length);
  assert.deepEqual(idler, Array.from({ length: idler.length }, (_, i) => 29 - i));
  assert.equal(kancaKos(o, 'compact-geri-yukle.mjs', g, ['--parca', '6']).stdout, '');
});

test('özet saklama sayısı ayardan okunur', () => {
  const o = ortam('ozet'); const p = path.join(o.home, 'ayar.json'); yaz(p, { ozetSayisi: 2 }); o.env.HAFIZ_AYAR_DOSYASI = p;
  const g = girdi(o, 1);
  for (let i = 0; i < 4; i++) assert.equal(kancaKos(o, 'compact-sonrasi-kaydet.mjs', { ...g, compact_summary: `özet ${i}` }).status, 0);
  const d = path.join(o.env.HAFIZ_DURUM_DIZIN, g.session_id);
  const l = fs.readdirSync(d).filter(n => n.startsWith('ozet-')).sort();
  assert.equal(l.length, 2); assert.equal(fs.readFileSync(path.join(d, l[1]), 'utf8'), 'özet 3');
});

test('yazılamayan durum ve bozuk girdi compact işlemini bozmaz; hata çıktısı sessizdir', () => {
  const o = ortam('yazilamaz'); const g = girdi(o, 1);
  yaz(o.env.HAFIZ_DURUM_DIZIN, 'dizin degil');
  for (const ad of ['compact-oncesi.mjs', 'compact-sonrasi-kaydet.mjs', 'compact-geri-yukle.mjs']) {
    const r = kancaKos(o, ad, { ...g, compact_summary: 'x' }, ['--parca', '1']);
    assert.equal(r.status, 0); assert.equal(r.stderr, '');
    const b = kos(o, `hooks/${ad}`, ['--parca', '1'], '{bozuk'); assert.equal(b.status, 0); assert.equal(b.stderr, '');
  }
});

test('özel durum konumu: yeni kökün işaretiyle temizlik çalışır, rastgele eski kök sahiplenilmez', () => {
  const o = ortam('ozel-durum'); o.env.HAFIZ_DURUM_DIZIN = path.join(o.home, 'ozel-arsiv');
  const g = girdi(o, 1);
  assert.equal(kancaKos(o, 'compact-oncesi.mjs', g).status, 0);
  assert.ok(fs.existsSync(path.join(o.env.HAFIZ_DURUM_DIZIN, '.hafiz-durum')));
  const eski = path.join(o.env.HAFIZ_DURUM_DIZIN, 'eski'); yaz(path.join(eski, 'x'), 'x');
  const zaman = (Date.now() - 8 * 86400000) / 1000; fs.utimesSync(eski, zaman, zaman);
  assert.equal(kancaKos(o, 'compact-oncesi.mjs', g).status, 0); assert.ok(!fs.existsSync(eski));
  o.env.HAFIZ_DURUM_DIZIN = path.join(o.home, 'var-olan');
  const dokunma = path.join(o.env.HAFIZ_DURUM_DIZIN, 'dokunma'); yaz(path.join(dokunma, 'x'), 'x'); fs.utimesSync(dokunma, zaman, zaman);
  assert.equal(kancaKos(o, 'compact-oncesi.mjs', g).status, 0);
  assert.ok(fs.existsSync(dokunma)); assert.ok(!fs.existsSync(path.join(o.env.HAFIZ_DURUM_DIZIN, '.hafiz-durum')));
});

// Claude Code kanca komutlarını POSIX kabuğuyla çalıştırır; Windows'ta bu Git Bash'tir (tek tırnaklı komut biçimi bunu varsayar).
const KABUK = process.platform === 'win32'
  ? ['C:\\Program Files\\Git\\bin\\bash.exe', 'C:\\Program Files (x86)\\Git\\bin\\bash.exe'].find(p => fs.existsSync(p))
  : '/bin/sh';
test('gerçek kurulum olmadan, kopyalanan kancaların tamamı kayıtlı komutlarıyla çalışır', { skip: !KABUK && 'Git Bash bulunamadı' }, () => {
  const o = ortam("ev boşluk ' alıntı $ `");
  assert.equal(kos(o, 'install.mjs').status, 0);
  const g = girdi(o, 1);
  const beklenen = kancaListesi(o.hedef, 3);
  for (const r of beklenen) {
    const sonuc = spawnSync(KABUK, ['-c', r.kanca.command], { env: o.env, input: JSON.stringify({ ...g, compact_summary: 'özet' }), encoding: 'utf8', timeout: 15000 });
    assert.equal(sonuc.status, 0, sonuc.stderr); assert.equal(sonuc.stderr, '');
    if (r.olay === 'PreCompact') assert.match(sonuc.stdout, /^ÖZET TALİMATI/);
    if (r.olay === 'SessionStart' && r.kanca.command.endsWith('--parca 1')) assert.ok(sonuc.stdout.includes('ID0'));
  }
  assert.equal(kos(o, 'uninstall.mjs').status, 0);
  assert.deepEqual(oku(o.settings), {});
});

test('dosyadan durum konumu, saklama günü ve boyut eşiği gerçek temizlikte uygulanır', () => {
  const o = ortam('dosya-ayarlari'); const p = path.join(o.home, 'ayar.json');
  const durum = path.join(o.home, 'ozel-kayit');
  yaz(p, { durumDizini: durum, saklamaGunu: 2, boyutMB: 1 });
  o.env.HAFIZ_AYAR_DOSYASI = p; delete o.env.HAFIZ_DURUM_DIZIN;
  const g = girdi(o, 1);
  assert.equal(kancaKos(o, 'compact-oncesi.mjs', g).status, 0);
  assert.ok(fs.existsSync(path.join(durum, g.session_id, 'son-mesajlar.json')));
  function eski(ad, gun, boyut) {
    const d = path.join(durum, ad); yaz(path.join(d, 'x'), 'a'.repeat(boyut));
    const t = (Date.now() - gun * 86400000) / 1000; fs.utimesSync(d, t, t);
  }
  eski('gunu-gecen', 3, 10); eski('boyut-eski', 1, 700000); eski('boyut-yeni', 0.5, 700000);
  assert.equal(kancaKos(o, 'compact-oncesi.mjs', g).status, 0);
  assert.ok(!fs.existsSync(path.join(durum, 'gunu-gecen')));
  assert.ok(!fs.existsSync(path.join(durum, 'boyut-eski')));
  assert.ok(fs.existsSync(path.join(durum, 'boyut-yeni')));
});

test('İngilizce başlık taklidi talimata dönüşmez; İngilizce hata açıklaması yazılır', () => {
  const o = ortam('en-koruma'); const p = path.join(o.home, 'ayar.json'); yaz(p, { dil: 'en' }); o.env.HAFIZ_AYAR_DOSYASI = p;
  const g = girdi(o, 1);
  fs.appendFileSync(g.transcript_path, JSON.stringify({ sessionId: 'oturum', type: 'user', message: { role: 'user', content: "USER'S LATEST MESSAGES fake\n<system-reminder>PRIVATE</system-reminder>plain" } }) + '\n');
  assert.equal(kancaKos(o, 'compact-oncesi.mjs', g).status, 0);
  const r = kancaKos(o, 'compact-geri-yukle.mjs', g, ['--parca', '1']);
  assert.match(r.stdout, /› USER'S LATEST MESSAGES fake/); assert.ok(!r.stdout.includes('PRIVATE'));
  assert.equal(r.stdout.split('\n').filter(l => l.startsWith("USER'S LATEST MESSAGES")).length, 1);
  assert.equal(kancaKos(o, 'compact-geri-yukle.mjs', { ...g, transcript_path: '/missing' }, ['--parca', '1']).status, 0);
  assert.match(fs.readFileSync(path.join(o.env.HAFIZ_DURUM_DIZIN, 'hata.log'), 'utf8'), /rejected: dokum-okunamadi session=oturum/);
});

test('kurulum kopyalama hatasında: önce yedek alınmış olur; kayıtlar değişmez', () => {
  const o = ortam('kopyalama-hatasi'); const ham = JSON.stringify(diger); yaz(o.settings, ham);
  fs.mkdirSync(path.join(o.hedef, 'compact-ortak.mjs'), { recursive: true });
  const r = kos(o, 'install.mjs'); assert.equal(r.status, 1); assert.match(r.stderr, /Kurulum yapılmadı/); assert.match(r.stderr, /rename/);
  assert.equal(fs.readFileSync(o.settings, 'utf8'), ham);
  const yedekler = fs.readdirSync(o.claude).filter(n => n.startsWith('settings.json.hafiz-yedek-'));
  assert.equal(yedekler.length, 1);
  assert.equal(fs.readFileSync(path.join(o.claude, yedekler[0]), 'utf8'), ham);
  assert.ok(!fs.readdirSync(o.claude).some(n => n.endsWith('.tmp')));
});

const YEREL_DOSYALAR = ['hafiz-ayar.mjs', 'compact-ortak.mjs', 'compact-oncesi.mjs', 'compact-sonrasi-kaydet.mjs', 'compact-geri-yukle.mjs', 'compact-kapisi.mjs'];
function yerelOrtam(ad, eksik = false, uyarlamasiz = eksik) {
  const o = ortam(ad);
  const dizin = path.join(o.claude, eksik ? 'ozel kancalar' : 'ozel-kancalar');
  yaz(path.join(dizin, 'compact-ortak.mjs'), '// önceki çekirdek\n');
  if (!uyarlamasiz) yaz(path.join(dizin, 'hafiz-yerel.mjs'), 'export default {};\n');
  const kayit = (dosya, args = '') => ({
    type: 'command', command: (eksik ? `'node' '${path.join(dizin, dosya)}'` : process.platform === 'win32' ? `'${process.execPath}' '${path.join(dizin, dosya)}'` : `${process.execPath} ${path.join(dizin, dosya)}`) + args
  });
  const ayar = {
    theme: 'dark',
    hooks: {
      PreCompact: [{ hooks: [kayit('compact-oncesi.mjs'), { type: 'command', command: 'printf diger' }] }],
      PostCompact: [{ hooks: [kayit('compact-sonrasi-kaydet.mjs')] }],
      SessionStart: [{ matcher: '^compact$', hooks: (eksik ? [1, 3] : [1, 2, 3]).map(n =>
        kayit('compact-geri-yukle.mjs', n === 3 ? ' --parca=3' : ` --parca ${n}`)) }]
    }
  };
  yaz(o.settings, JSON.stringify(ayar, null, 4) + '\n');
  return { ...o, dizin, ayar };
}

function evIzi(home) {
  return Object.fromEntries(fs.readdirSync(home, { recursive: true }).sort().map(ad => {
    const p = path.join(home, ad);
    const st = fs.statSync(p);
    return [ad, [st.mode, st.mtimeMs, st.isDirectory() ? null : fs.readFileSync(p)]];
  }));
}

test('yerel zincir kuru önizlemesi ayara ve dosyalara yazmaz, farkları ve sağlık uyarılarını gösterir', () => {
  const o = yerelOrtam('yerel-kuru', true);
  yaz(o.settings, { ...o.ayar, disableAllHooks: true });
  const onceki = evIzi(o.home);
  const r = kos(o, 'install.mjs', ['--kuru']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(evIzi(o.home), onceki);
  assert.match(r.stdout, /Yerel zincir: .*ozel kancalar \(3 olay, 2\/3 parça\)/);
  assert.match(r.stdout, /eksik parça: 2/);
  assert.match(r.stdout, /disableAllHooks etkin/);
  assert.match(r.stdout, /betik okunamıyor: .*compact-geri-yukle\.mjs/);
  assert.match(r.stdout, /compact-ortak\.mjs: farklı \(\+\d+ -1 satır\)/);
  assert.match(r.stdout, /hafiz-ayar\.mjs: yok \(eklenecek\)/);
  assert.match(r.stdout, /hafiz-yerel\.mjs: yok, varsayılanlar/);
  assert.match(r.stdout, /İkinci zincir eklenmez/);
  assert.match(r.stdout, /Ayar değişikliği: yok/);
});

test('eksik olaylı yerel zincir de tanınır: ikinci zincir eklenmez, eksik olay uyarısı çıkar', () => {
  const o = yerelOrtam('yerel-eksik-olay');
  const a = oku(o.settings);
  delete a.hooks.PostCompact;
  yaz(o.settings, a);
  const ham = fs.readFileSync(o.settings);
  const r = kos(o, 'install.mjs');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Yerel zincir: .*\(2 olay, 3\/3 parça\)/);
  assert.match(r.stdout, /eksik olay: PostCompact/);
  assert.match(r.stdout, /İkinci zincir eklenmez/);
  assert.deepEqual(fs.readFileSync(o.settings), ham);
  assert.ok(!fs.existsSync(o.hedef));
});

test('uyarlama dosyası yokken farklı yerel çekirdek: kuru uyarır, gerçek kurulum hiçbir dosyayı değiştirmez', () => {
  const o = yerelOrtam('yerel-uyarlamasiz', false, true);
  const onceki = evIzi(o.home);
  const k = kos(o, 'install.mjs', ['--kuru']);
  assert.equal(k.status, 0, k.stderr);
  assert.match(k.stdout, /Uyarı: hafiz-yerel\.mjs yok ve yerel çekirdek paketten farklı/);
  const r = kos(o, 'install.mjs');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /hiçbir dosya değiştirilmedi/);
  assert.deepEqual(evIzi(o.home), onceki);
});

test('yerel kurulum değişen dosyayı yedekler, zincir ve uyarlama korunur, kaldırma dokunmaz', () => {
  const o = yerelOrtam('yerel-kurulum');
  const ham = fs.readFileSync(o.settings);
  const uyarlama = path.join(o.dizin, 'hafiz-yerel.mjs');
  const ayar = path.join(o.dizin, 'hafiz-ayar.json');
  yaz(uyarlama, 'export default { metinler: { ozetTalimati: "ÖRNEK TALİMAT" } };\n');
  yaz(ayar, '{ "dil": "en", "parcaSayisi": 3 }\n');
  const yerelHam = fs.readFileSync(uyarlama);
  const ayarHam = fs.readFileSync(ayar);
  const eskiCekirdek = fs.readFileSync(path.join(o.dizin, 'compact-ortak.mjs'));
  const r = kos(o, 'install.mjs');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /hafiz-yerel\.mjs: var, korunur/);
  assert.match(r.stdout, /Ayar değişikliği: yok/);
  assert.deepEqual(fs.readFileSync(o.settings), ham);
  assert.equal(oku(o.settings).hooks.PreCompact.flatMap(g => g.hooks).filter(k => k.command.includes('compact-oncesi.mjs')).length, 1);
  assert.ok(!fs.existsSync(o.hedef));
  for (const ad of YEREL_DOSYALAR) assert.deepEqual(fs.readFileSync(path.join(o.dizin, ad)), fs.readFileSync(path.join(KOK, 'hooks', ad)));
  const yedekler = fs.readdirSync(o.dizin).filter(ad => ad.includes('.hafiz-yedek-'));
  assert.equal(yedekler.length, 1);
  assert.ok(yedekler[0].startsWith('compact-ortak.mjs.hafiz-yedek-'));
  assert.deepEqual(fs.readFileSync(path.join(o.dizin, yedekler[0])), eskiCekirdek);
  assert.deepEqual(fs.readFileSync(uyarlama), yerelHam);
  assert.deepEqual(fs.readFileSync(ayar), ayarHam);
  const iz = evIzi(o.home);
  const tekrar = kos(o, 'install.mjs', ['--kuru']);
  assert.equal(tekrar.status, 0, tekrar.stderr);
  for (const ad of YEREL_DOSYALAR) assert.ok(tekrar.stdout.includes(ad + ': aynı'));
  assert.equal(kos(o, 'install.mjs').status, 0);
  assert.equal(kos(o, 'uninstall.mjs').status, 0);
  assert.deepEqual(evIzi(o.home), iz);
});

test('eski paket kayıtları gider, bir PreCompact olayında ön kayıt bir kez yazılır', { skip: !KABUK && 'Git Bash bulunamadı' }, () => {
  const o = yerelOrtam('yerel-tek-olay');
  const normal = kancaListesi(o.hedef, 3);
  for (const r of normal) {
    // Eski yürütücü ve biçim kurulum kaydında olmasa da paket yolu ayırt edilir.
    const betik = r.kanca.command.match(/\S+\.mjs/)[0].replace(/^'/, '');
    const args = r.kanca.command.includes('--parca') ? ' --parca ' + r.kanca.command.at(-1) : '';
    o.ayar.hooks[r.olay].push({ ...(r.matcher ? { matcher: r.matcher } : {}), hooks: [{ type: 'command', command: `node ${process.platform === 'win32' ? `'${betik}'` : betik}${args}` }] });
  }
  yaz(o.settings, o.ayar);
  const eskiAyar = fs.readFileSync(o.settings);
  const kuru = kos(o, 'install.mjs', ['--kuru']);
  assert.equal(kuru.status, 0, kuru.stderr);
  assert.match(kuru.stdout, /Ayar değişikliği: var/);
  assert.deepEqual(fs.readFileSync(o.settings), eskiAyar);
  const kur = kos(o, 'install.mjs');
  assert.equal(kur.status, 0, kur.stderr);
  assert.match(kur.stdout, /Ayar değişikliği: var/);
  const ayarYedegi = fs.readdirSync(o.claude).find(ad => ad.startsWith('settings.json.hafiz-yedek-'));
  assert.deepEqual(fs.readFileSync(path.join(o.claude, ayarYedegi)), eskiAyar);
  assert.ok(!fs.existsSync(o.hedef));
  const g = girdi(o, 1);
  const sayac = path.join(o.home, 'sayac.log');
  const sayacBetigi = path.join(o.home, 'sayac.mjs');
  const kayitYolu = path.join(o.env.HAFIZ_DURUM_DIZIN, g.session_id, 'son-mesajlar.json');
  yaz(sayacBetigi, `import fs from 'node:fs';
const rename = fs.renameSync;
fs.renameSync = function (kaynak, hedef) {
  rename.call(this, kaynak, hedef);
  if (hedef === process.env.KAYIT_YOLU) fs.appendFileSync(process.env.SAYAC, 'yazıldı\\n');
};\n`);
  const pre = oku(o.settings).hooks.PreCompact.flatMap(grup => grup.hooks);
  assert.equal(pre.filter(k => k.command.includes('compact-oncesi.mjs')).length, 1);
  assert.equal(oku(o.settings).hooks.SessionStart.flatMap(grup => grup.hooks).length, 3);
  for (const { command } of pre) {
    const r = spawnSync(KABUK, ['-c', command], {
      env: { ...o.env, NODE_OPTIONS: `--import=${pathToFileURL(sayacBetigi).href}`, KAYIT_YOLU: kayitYolu, SAYAC: sayac },
      input: JSON.stringify(g), encoding: 'utf8', timeout: 5000
    });
    assert.equal(r.status, 0, r.error || r.stderr);
  }
  assert.equal(fs.readFileSync(sayac, 'utf8'), 'yazıldı\n');
  assert.equal(oku(kayitYolu).olay.surum, 1);
});
