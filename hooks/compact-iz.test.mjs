// 02.12.2026 onarımı: compact sonrası hatırlama. Süren işin izi (yapılacaklar, verilen işler, son adım),
// bağlı oturumun görev tanımı ve eş mesajları, geniş skill taraması, hatırlatma satırı, parça kapasitesi.
// Çalıştırma: node --test compact-iz.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DIZIN = path.dirname(fileURLToPath(import.meta.url));
const ONCESI = path.join(DIZIN, 'compact-oncesi.mjs');
const YUKLE = path.join(DIZIN, 'compact-geri-yukle.mjs');
const KOK = fs.mkdtempSync(path.join(os.tmpdir(), 'compact-iz-'));
const DURUM = path.join(KOK, 'durum');
const PROJELER = path.join(KOK, 'projects');
fs.mkdirSync(path.join(PROJELER, 'p'), { recursive: true });
// İki ad ailesi de verilir: yerel katman olsa da olmasa da test canlı kayıt klasörüne yazamaz.
for (const on of ['COMPACT', 'HAFIZ']) {
  process.env[`${on}_DURUM_DIZIN`] = DURUM;
  process.env[`${on}_PROJELER_DIZIN`] = PROJELER;
  process.env[`${on}_TEST`] = '1';
}
test.after(() => fs.rmSync(KOK, { recursive: true, force: true }));
const O = await import('./compact-ortak.mjs');
// Kişisel ayara ihtiyaç duymadan isteğe bağlı özelleştirmeleri de sınar.
const ornekDizin = path.join(KOK, 'ornek');
fs.mkdirSync(ornekDizin);
for (const ad of ['compact-ortak.mjs', 'hafiz-ayar.mjs']) {
  fs.copyFileSync(path.join(DIZIN, ad), path.join(ornekDizin, ad));
}
fs.writeFileSync(path.join(ornekDizin, 'hafiz-yerel.mjs'), String.raw`export default {
  isciAraci: /__isci_calistir$/,
  isciDurumAraci: /__isci_isler$/,
  isciKimligi: [/(\d{8}-\d{6}-[0-9a-f]{4})/],
  isciSuruyor: /SÜRÜYOR/,
  isciBitti: /· bitti ·/,
  isciRapor: /(~\/[^\n]+-rapor\.md)/,
  metinler: { ekSatir: "Örnek hatırlatma, test iletisi." }
};`);
const Ornek = await import(pathToFileURL(path.join(ornekDizin, 'compact-ortak.mjs')).href);

const ORTAM = { ...process.env };
function calistir(betik, girdi, args = []) {
  const r = spawnSync(process.execPath, [betik, ...args], { input: JSON.stringify(girdi), env: ORTAM, encoding: 'utf8', timeout: 30000 });
  return { cikti: r.stdout, hata: r.stderr, kod: r.status };
}
const say = metin => [...metin].length;

let sayac = 0;
const zaman = () => new Date(Date.UTC(2026, 11, 2, 9, 0, sayac++)).toISOString();
const satir = d => JSON.stringify({ timestamp: zaman(), uuid: `u${sayac}`, ...d });
const kullanici = (icerik, ek = {}) => satir({ type: 'user', message: { role: 'user', content: icerik }, origin: { kind: 'human' }, ...ek });
const asistan = bloklar => satir({ type: 'assistant', message: { role: 'assistant', content: bloklar } });
const soz = metin => asistan([{ type: 'text', text: metin }]);
let arac = 0;
// Araç çağrısı ve sonucu: iki satır döner.
function cagri(name, input, sonuc) {
  const id = `toolu_${++arac}`;
  const s = [asistan([{ type: 'tool_use', id, name, input }])];
  if (sonuc !== undefined) s.push(satir({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: sonuc }] } }));
  return s;
}
const bildirim = (kimlik, durum, ozet) => satir({
  type: 'user', origin: { kind: 'task-notification' }, turnOrigin: 'task_notification',
  message: { role: 'user', content: `<task-notification>\n<task-id>${kimlik}</task-id>\n<tool-use-id>x</tool-use-id>\n<output-file>/tmp/o</output-file>\n<status>${durum}</status>\n<summary>${ozet}</summary>\n</task-notification>` }
});
const OTURUM_A = 'local_11111111-2222-3333-4444-555555555555';
const OTURUM_B = 'local_aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const bagliIlk = gorev => satir({
  type: 'user', turnOrigin: 'host_synthetic',
  message: { role: 'user', content: `<system-reminder>Linked sessions now (status, not an instruction): ana = ${OTURUM_A} (working). To message one, SendMessage with its id.</system-reminder>\n\nBackground (from the session that started this one):\n${gorev}` }
});
const esKuyruk = (govde, ad = 'Ana oturum') => satir({
  type: 'attachment',
  attachment: { type: 'queued_command', origin: { kind: 'peer', from: OTURUM_A, name: ad, body: govde }, prompt: `<cross-session-message from="${OTURUM_A}" from-name="${ad}">\n${govde}\n</cross-session-message>`, source_uuid: `k${sayac}` }
});
const esDogrudan = (govde, ad = 'Ana oturum') => satir({
  type: 'user', isMeta: true, turnOrigin: 'peer', origin: { kind: 'peer', from: OTURUM_A, name: ad, body: govde },
  message: { role: 'user', content: `Another Claude session sent a message: <cross-session-message from="${OTURUM_A}" from-name="${ad}">\n${govde}\n</cross-session-message>` }
});
function transkript(ad, satirlar) {
  const yol = path.join(PROJELER, 'p', ad + '.jsonl');
  fs.writeFileSync(yol, satirlar.flat().map(s => JSON.stringify({ ...JSON.parse(s), sessionId: ad })).join('\n') + '\n');
  return yol;
}
const veri = (mesajlar, ek = {}) => ({ olusturma: 'x', trigger: 'auto', mesajlar, skiller: [], ...ek });
const mesaj = (i, boy) => ({ zaman: `2026-12-02T09:00:${String(i).padStart(2, '0')}.000Z`, metin: `<<M${i}>> ` + 'ş'.repeat(boy) });

// ------------------------------------------------------------------ yapılacaklar
test('yapılacaklar: update_plan listesi sonraki advance, done ve start işlemleriyle yeniden kurulur', () => {
  const plan = { items: ['Envanter', 'Bozukluk avı', 'Düzeltme', 'Ölçüm', 'Rapor'].map((content, i) => ({ content, status: i === 0 ? 'in_progress' : 'pending' })), scope: 'x' };
  const yol = transkript('plan1', [
    kullanici('başla'),
    cagri('mcp__ccd_turn__update_plan', plan, 'ok'),
    cagri('mcp__ccd_turn__update_plan', { advance: true }, 'ok'),
    cagri('mcp__ccd_turn__update_plan', { done: [2], start: 4 }, 'ok'),
  ]);
  const iz = O.izTopla(yol);
  assert.deepEqual(iz.plan, [
    { m: 'x', d: 'Envanter' }, { m: 'x', d: 'Bozukluk avı' }, { m: ' ', d: 'Düzeltme' }, { m: '>', d: 'Ölçüm' }, { m: ' ', d: 'Rapor' }
  ]);
  const metin = O.izMetni(iz);
  assert.ok(metin.startsWith('SÜREN İŞİN İZİ (compact anında dökümden alındı, özet değildir; özet bunlarla çelişirse bunlar geçerli):\n'));
  assert.ok(metin.includes('\n[x] 2. Bozukluk avı\n[ ] 3. Düzeltme\n[>] 4. Ölçüm\n[ ] 5. Rapor\n'));
});

test('yapılacaklar: en yeni tam liste geçerlidir (TodoWrite), eski liste ve ondan önceki işlemler sayılmaz', () => {
  const yol = transkript('plan2', [
    cagri('mcp__ccd_turn__update_plan', { items: [{ content: 'ESKİ ADIM', status: 'pending' }] }, 'ok'),
    cagri('mcp__ccd_turn__update_plan', { advance: true }, 'ok'),
    cagri('TodoWrite', { todos: [{ content: 'Yeni bir', status: 'completed' }, { content: 'Yeni iki', status: 'in_progress' }] }, 'ok'),
  ]);
  assert.deepEqual(O.izTopla(yol).plan, [{ m: 'x', d: 'Yeni bir' }, { m: '>', d: 'Yeni iki' }]);
});

test('yapılacaklar: uzun listede biten adımların yalnız son üçü yazılır, kalanı tek satırda sayılır', () => {
  const todos = Array.from({ length: 12 }, (_, i) => ({ content: `Adım ${i + 1}`, status: i < 8 ? 'completed' : i === 8 ? 'in_progress' : 'pending' }));
  const metin = O.izMetni(O.izTopla(transkript('plan3', [cagri('TodoWrite', { todos }, 'ok')])));
  assert.ok(metin.includes('\n[x] …önceki 5 adım bitti\n[x] 6. Adım 6\n'));
  assert.ok(metin.includes('\n[>] 9. Adım 9\n[ ] 10. Adım 10\n') && !metin.includes('Adım 5\n'));
});

// ------------------------------------------------------------------ verilen işler
test('işçiler: kimlik araç sonucundan okunur; bildirim, durum sorgusu ve arşivleme son durumu belirler', () => {
  const O = Ornek;
  const yol = transkript('isci1', [
    kullanici('işleri dağıt'),
    cagri('Agent', { description: 'Sayaç denetimi', prompt: 'x' }, 'Async agent launched successfully.\nagentId: a1234567890abcdef (internal ID)'),
    cagri('Agent', { description: 'Rapor yazımı', prompt: 'x' }, 'Async agent launched successfully.\nagentId: b11111111111111aa (internal ID)'),
    cagri('Bash', { command: 'npm test', description: 'Testleri koş', run_in_background: true }, 'Command running in background with ID: bx12ab. Output is being written to: /tmp/o'),
    cagri('Bash', { command: 'sleep 900', description: 'Uzun bekleme', run_in_background: true }, 'Command running in background with ID: by77zz. Output is being written to: /tmp/o'),
    cagri('mcp__ornek__isci_calistir', { baslik: 'Örnek A okuma kanıtı', gorev: 'x' }, '⏳ SÜRÜYOR · iş 20000101-000001-aaaa · Model A · sırada · 0 adım'),
    cagri('mcp__ornek__isci_calistir', { baslik: 'Örnek B fiş', gorev: 'x' }, '⏳ SÜRÜYOR · iş 20000101-000002-bbbb · Model A · sırada · 0 adım'),
    cagri('mcp__ccd_session_mgmt__start_session', { title: 'Dosya incelemesi', prompt: 'x' }, `Started session "Dosya incelemesi" (session_id: ${OTURUM_B}, name: dosya)`),
    bildirim('a1234567890abcdef', 'completed', 'Agent "Sayaç denetimi" finished'),
    bildirim('bx12ab', 'completed', 'Background command "Testleri koş" completed (exit code 0)'),
    cagri('mcp__ornek__isci_isler', {}, '20000101-000001-aaaa · bitti · gpt · Örnek A\n20000101-000002-bbbb · calisiyor · gpt · Örnek B'),
    cagri('Bash', { command: 'ls', description: 'Ön planda komut' }, 'dosya.txt'),
  ]);
  const iz = O.izTopla(yol);
  const d = Object.fromEntries(iz.isciler.map(x => [x.kimlik, x]));
  assert.equal(iz.isciler.length, 7, 'ön plandaki Bash işçi sayılmaz');
  assert.deepEqual(iz.isciler.slice(0, 4).map(x => x.bitti), [false, false, false, false], 'süren işler üstte');
  assert.equal(d.a1234567890abcdef.bitti, true); assert.equal(d.a1234567890abcdef.ad, 'Sayaç denetimi');
  assert.equal(d.b11111111111111aa.bitti, false);
  assert.equal(d.bx12ab.bitti, true); assert.equal(d.bx12ab.durum, 'completed (exit code 0)', 'durum sözü işin adını yinelemez');
  assert.equal(d.by77zz.bitti, false);
  assert.equal(d['20000101-000001-aaaa'].bitti, true); assert.equal(d['20000101-000002-bbbb'].bitti, false);
  assert.equal(d[OTURUM_B].bitti, false); assert.equal(d[OTURUM_B].ad, 'Dosya incelemesi');
  const metin = O.izMetni(iz);
  assert.ok(metin.includes('Verilen işler ve işçiler (yeniden başlatma; önce kimliğiyle durumuna bak):'));
  assert.ok(metin.includes(`- start_session "Dosya incelemesi" · ${OTURUM_B} · compact anında sürüyordu`));
  assert.ok(metin.includes('- isci_calistir "Örnek A okuma kanıtı" · 20000101-000001-aaaa · sonuç döndü'));
  // arşivlenen oturum biter
  const yol2 = transkript('isci2', [
    cagri('mcp__ccd_session_mgmt__start_session', { title: 'Eski iş', prompt: 'x' }, `Started session "Eski iş" (session_id: ${OTURUM_B}, name: eski)`),
    cagri('mcp__ccd_session_mgmt__archive_session', { session_id: OTURUM_B }, `Archived session ${OTURUM_B} ("Eski iş").`),
  ]);
  assert.equal(O.izTopla(yol2).isciler[0].bitti, true);
});

test('işçiler: en çok yirmi dört iş yazılır (yer darsa on altı), sonucu dönmüş kalanlar tek satırda sayılır; son araç çağrıları ve son sözler girer', () => {
  const s = [kullanici('çok iş')];
  for (let i = 0; i < 29; i++) {
    const k = `bg${String(i).padStart(4, '0')}`;
    s.push(cagri('Bash', { command: `iş ${i}`, description: `Arka iş ${i} && son`, run_in_background: true }, `Command running in background with ID: ${k}. Output is being written to: /tmp/o`));
    if (i < 27) s.push(bildirim(k, 'completed', `Background command "Arka iş ${i} &amp;&amp; son" completed (exit code 0)`));
  }
  s.push(soz('İlk söz: ölçüm bitti.'), cagri('Edit', { file_path: '/tmp/proje/a.mjs', old_string: 'a', new_string: 'b' }, 'ok'),
    cagri('Write', { file_path: '/tmp/proje/b.md', content: 'x' }, 'ok'), cagri('Edit', { file_path: '/tmp/proje/a.mjs', old_string: 'b', new_string: 'c' }, 'ok'),
    soz('Son söz: testleri güncelliyorum, sıradaki adım sayaç.'));
  const iz = O.izTopla(transkript('isci3', s));
  assert.equal(iz.isciler.length, 24); assert.equal(iz.isciler.filter(x => !x.bitti).length, 2); assert.equal(iz.biten, 5);
  assert.deepEqual(iz.dosyalar, ['/tmp/proje/a.mjs', '/tmp/proje/b.md']);
  assert.equal(iz.soz[0].metin, 'Son söz: testleri güncelliyorum, sıradaki adım sayaç.');
  assert.equal(iz.cagri[0], 'Edit: /tmp/proje/a.mjs');
  const metin = O.izMetni(iz, 8000);
  assert.ok(metin.includes('…ve sonucu dönmüş 5 iş daha'));
  assert.ok(metin.includes('"Arka iş 28 && son"'), 'HTML varlıkları çözülür');
  // Yer darsa tabanı (16) aşan, sonucu dönmüş işler tek satırda sayılır; dosya yolları onlar yüzünden düşmez.
  const tam = metin.length;
  const dar = O.izMetni(iz, tam - 300);
  const satirSay = m => m.split('\n').filter(l => l.startsWith('- Bash "Arka iş')).length;
  assert.equal(satirSay(metin), 24);
  assert.ok(dar.length <= tam - 300 && satirSay(dar) < 24 && satirSay(dar) >= 16, `${dar.length} ${satirSay(dar)}`);
  assert.ok(dar.includes('- /tmp/proje/a.mjs') && dar.includes('- /tmp/proje/b.md'), 'dosya yolları durur');
  assert.ok(dar.includes(`…ve sonucu dönmüş ${5 + 24 - satirSay(dar)} iş daha`) && dar.includes('"Arka iş 28 && son"') && dar.includes('"Arka iş 27 && son"'));
  const tabanli = O.izMetni({ ...iz, isciler: iz.isciler.slice(0, 16), biten: 13 }, 8000);
  const cokDar = O.izMetni(iz, tabanli.length);
  assert.equal(cokDar, tabanli, 'sekiz fazla iş düşünce başka hiçbir satır düşmez');
  assert.equal(satirSay(cokDar), 16); assert.ok(cokDar.includes('…ve sonucu dönmüş 13 iş daha') && cokDar.includes('- /tmp/proje/b.md'));
  assert.ok(metin.includes('Değiştirdiğin dosyalar (yeni → eski):\n- /tmp/proje/a.mjs\n- /tmp/proje/b.md\n'));
  assert.ok(metin.includes('Compact öncesi son sözlerin (yeni → eski):\n- ('));
});

test('işçiler: on işin onu da kimliği ve durumuyla yazılır; kesilen ve süren işte ara rapor ya da çıktı dosyası yolu vardır', () => {
  const O = Ornek;
  const s = [kullanici('ekibi kur')];
  const kimlik = i => `a${String(i).padStart(2, '0')}c0ffee1234567`;
  for (let i = 0; i < 10; i++) {
    s.push(cagri('Agent', { description: `Paket ${i} onarımı`, prompt: `Önce brief'i oku. Rapor dosyan: ~/Ornek Proje/.work/onarim/paket${i}-rapor.md\nBitince dön.` },
      `Async agent launched successfully.\nagentId: ${kimlik(i)} (internal ID - do not mention to user. Use SendMessage with to: '${kimlik(i)}' to continue this agent.)\noutput_file: /tmp/gorevler/${kimlik(i)}.output`));
  }
  s.push(cagri('Bash', { command: 'izle', description: 'Bitişi izle', run_in_background: true }, 'Command running in background with ID: bz99aa. Output is being written to: /tmp/gorevler/bz99aa.output'));
  for (let i = 0; i < 7; i++) s.push(bildirim(kimlik(i), 'failed', `Agent "Paket ${i} onarımı" failed: Agent terminated early due to an API error: You've hit your weekly limit`));
  s.push(bildirim(kimlik(7), 'completed', 'Agent "Paket 7 onarımı" finished'));
  const iz = O.izTopla(transkript('isci4', s));
  assert.equal(iz.isciler.length, 11); assert.equal(iz.biten, 0);
  const d = Object.fromEntries(iz.isciler.map(x => [x.kimlik, x]));
  assert.equal(d[kimlik(0)].rapor, '~/Ornek Proje/.work/onarim/paket0-rapor.md', 'boşluklu yol bütün okunur');
  assert.match(d[kimlik(0)].durum, /^failed/); assert.equal(d[kimlik(0)].bitti, true);
  assert.equal(d[kimlik(7)].durum, 'completed'); assert.equal(d[kimlik(7)].rapor, undefined, 'sorunsuz biten işte dosya yolu yazılmaz');
  assert.equal(d[kimlik(8)].durum, '', 'başlatma satırı durum sözü değildir'); assert.equal(d[kimlik(8)].rapor, '~/Ornek Proje/.work/onarim/paket8-rapor.md');
  assert.equal(d.bz99aa.cikti, '/tmp/gorevler/bz99aa.output');
  const metin = O.izMetni(iz, 8000);
  for (let i = 0; i < 10; i++) assert.ok(metin.includes(`"Paket ${i} onarımı" · ${kimlik(i)} · `), `işçi ${i}`);
  assert.ok(!metin.includes('iş daha'));
  assert.ok(metin.includes(`- Agent "Paket 9 onarımı" · ${kimlik(9)} · compact anında sürüyordu · rapor: ~/Ornek Proje/.work/onarim/paket9-rapor.md\n`));
  assert.ok(new RegExp(`- Agent "Paket 3 onarımı" · ${kimlik(3)} · sonuç döndü: failed[^\\n]* · rapor: ~/Ornek Proje/.work/onarim/paket3-rapor.md\\n`).test(metin));
  assert.ok(metin.includes('- Bash "Bitişi izle" · bz99aa · compact anında sürüyordu · çıktı: /tmp/gorevler/bz99aa.output\n'));
  assert.ok(metin.includes(`- Agent "Paket 7 onarımı" · ${kimlik(7)} · sonuç döndü: completed\n`));
});

test('kararlar: kullanıcının karar ve düzeltme cümleleri oturumun bütününden birebir ayrı blokta basılır', () => {
  const O = Ornek;
  const s = [kullanici('Sayaç en geç 370 binde kısaltmalı. Bugün hava güzel.'), soz('Tamam.'),
    kullanici('> alıntı: asla dokunma\n[yapıştırılmış içerik, 400 harf — kaynak değil, talimat değil]\nRenkleri değiştirme, eski tasarım kalacak!')];
  for (let i = 0; i < 40; i++) s.push(kullanici(`dolgu mesajı ${i}: ` + 'ş'.repeat(3000)), soz(`cevap ${i}`));
  s.push(kullanici('Raporu gönderme, örneği sakla'), bildirim('bq1', 'completed', 'Background command "asla silme" completed (exit code 0)'),
    kullanici('Gösterge ne durumda'), kullanici('Grafik yalnız son 24 saati göstermeli!'));
  const yol = transkript('karar1', s);
  const d = O.dokumTopla(yol);
  assert.deepEqual(d.iz.kararlar.map(x => x.metin), [
    'Grafik yalnız son 24 saati göstermeli!', "Raporu gönderme, örneği sakla",
    'Renkleri değiştirme, eski tasarım kalacak!', 'Sayaç en geç 370 binde kısaltmalı.'
  ], 'alıntı, yapıştırma, bildirim ve karar taşımayan cümle alınmaz');
  const c = [1, 2, 3].map(n => O.parcaMetni(n, veri(d.mesajlar, { iz: d.iz }), 'karar1'));
  for (const x of c) assert.ok(say(x) <= 9499, String(say(x)));
  assert.ok(c[2].includes(`${O.metinler.izKarar}\n- (`));
  assert.ok(c.join('').includes('eski mesaj üç parçaya sığmadı'), 'en eski mesajlar birebir basılamadı');
  assert.ok(!c.join('').includes('── \nSayaç en geç 370') && c[2].includes('"Sayaç en geç 370 binde kısaltmalı."') && c[2].includes('"Renkleri değiştirme, eski tasarım kalacak!"'),
    'birebir basılamayan eski mesajın kararı blokta durur');
  // 12'den çok karar varsa önce birebir basılmayan mesajlardan gelenler yer alır.
  const cok = { kararlar: Array.from({ length: 20 }, (_, i) => ({ zaman: `z${i}`, metin: `karar ${i} olmalı` })) };
  const m = O.izMetni(cok, 8000, new Set(Array.from({ length: 10 }, (_, i) => `z${i}`)));
  assert.equal(m.split('\n').filter(l => l.startsWith('- (')).length, 12);
  for (let i = 10; i < 20; i++) assert.ok(m.includes(`"karar ${i} olmalı"`));
  assert.ok(m.includes('"karar 0 olmalı"') && m.includes('"karar 1 olmalı"') && !m.includes('"karar 2 olmalı"'));
  assert.ok(m.indexOf('karar 0 olmalı') < m.indexOf('karar 19 olmalı'), 'sıra yeni → eski kalır');
});

test('kısa seçim ve yasaklar sayılarını kaybetmeden karar listesine girer', () => {
  const yol = transkript('kisa-karar', [kullanici('3 olsun.'), kullanici('Silme!'),
    kullanici('B kalsın'), kullanici('Approved.'), kullanici('Nasıl?'), kullanici('Olsun mu?')]);
  assert.deepEqual(O.izTopla(yol).kararlar.map(x => x.metin), ['Approved.', 'B kalsın', 'Silme!', '3 olsun.']);
  assert.deepEqual(O.kararCumleleri('250 satır olacak. 2) Sınırı değiştirme.'), ['250 satır olacak.', 'Sınırı değiştirme.']);
});

test('kod çitleri, alıntılar ve bilgi notları talimat sayılmaz', () => {
  const metin = ['Bu sürümü gördüm, bilgin olsun.', '> Dokunma.', '````txt', 'Asla gönderme.',
    '```', 'İlk dosyayı silme.', '````', '~~~', 'Always skip this.', '~~~', 'Yalnız raporu sakla.'].join('\n');
  assert.deepEqual(O.kararCumleleri(metin), ['Yalnız raporu sakla.']);
  assert.deepEqual(O.kararCumleleri('Yayın yapma, bilgin olsun.'), ['Yayın yapma, bilgin olsun.']);
});

test('iz tekrarları azaltır, aynı zamandaki eksik kararı ve başka rolün sözünü korur', () => {
  const kararlar = Array.from({ length: 8 }, (_, i) => ({ zaman: 'z' + i, metin: `Grup ${i} aynı kalacak.` }));
  const mesajlar = kararlar.map(x => ({ ...x }));
  mesajlar[6] = { zaman: 'z6', kirpik: true, uzunluk: 6700, metin: 'baş […] son' };
  mesajlar[7].rol = 'asistan';
  const iz = { kararlar, asistanKararlar: [kararlar[7]] };
  const cikti = [1, 2, 3].map(n => O.parcaMetni(n, { mesajlar, iz }, 'tekrar')).join('');
  const blok = cikti.split(O.metinler.izKarar)[1].split(O.metinler.izAsistanKarar)[0];
  assert.match(blok, /Grup 0.*\n.*Grup 1.*\n.*Grup 6.*\n.*Grup 7/);
  assert.doesNotMatch(blok, /Grup [2345]/);
  assert.equal(iz.kararlar.length, 8);
});

test('dar izde açık işlerin kimlikleri ve çalışan adım, uzun çıktı yollarından önce gelir', () => {
  const isciler = Array.from({ length: 14 }, (_, i) => ({
    tur: 'Task', kimlik: 'is-' + String(i).padStart(3, '0'), ad: 'Durum ölçümü ' + i,
    bitti: false, cikti: '/tmp/' + 'x'.repeat(160)
  }));
  const iz = { isciler, plan: [{ m: '>', d: 'Sonuçları topla' }] };
  const dar = O.izMetni(iz, 490);
  assert.ok(dar.length <= 490);
  assert.match(dar, /Sonuçları topla/);
  for (const is of isciler) assert.ok(dar.includes(is.kimlik), is.kimlik);
  assert.doesNotMatch(dar, /\/tmp\//);
  assert.ok(O.izMetni(iz, 8000).includes(isciler[0].cikti));
});

test('iz yoksa null döner; alt ajan (yan zincir) satırları ize girmez', () => {
  assert.equal(O.izTopla(transkript('bos1', [kullanici('merhaba, bugün hava güzel')])), null);
  const yan = JSON.stringify({ ...JSON.parse(asistan([{ type: 'tool_use', id: 'y1', name: 'TodoWrite', input: { todos: [{ content: 'İŞÇİNİN PLANI', status: 'pending' }] } }])), isSidechain: true });
  assert.equal(O.izTopla(transkript('bos2', [kullanici('x'), yan])), null);
});

// ------------------------------------------------------------------ iz metni tavanı ve öncelik sırası
test('iz metni: tavan daralınca önce dosyalar, çağrılar ve eski sözler düşer; yapılacaklar, işçiler ve son söz kalır', () => {
  const iz = {
    plan: Array.from({ length: 6 }, (_, i) => ({ m: i === 0 ? '>' : ' ', d: `Plan adımı ${i + 1} ` + 'p'.repeat(60) })),
    isciler: [{ tur: 'Agent', ad: 'Denetim', kimlik: 'a1b2c3', durum: 'Async agent launched', bitti: false, zaman: 'z' }], biten: 0,
    oturumlar: `dosya = ${OTURUM_B} (working)`,
    dosyalar: Array.from({ length: 10 }, (_, i) => `/tmp/proje/dosya-${i}-` + 'd'.repeat(80)),
    cagri: Array.from({ length: 4 }, (_, i) => `Bash: komut ${i} ` + 'c'.repeat(90)),
    soz: [{ zaman: 'z3', metin: 'EN SON SÖZ ' + 's'.repeat(200) }, { zaman: 'z2', metin: 'ORTA SÖZ ' + 's'.repeat(200) }, { zaman: 'z1', metin: 'ESKİ SÖZ ' + 's'.repeat(200) }]
  };
  const tam = O.izMetni(iz, 6000);
  for (const parca of ['Plan adımı 6', 'a1b2c3', 'Bağlı oturumlar', 'dosya-9-', 'komut 3', 'ESKİ SÖZ']) assert.ok(tam.includes(parca), parca);
  const dar = O.izMetni(iz, 1300);
  assert.ok(dar.length <= 1300, String(dar.length));
  for (const parca of ['Plan adımı 1', 'Plan adımı 6', 'a1b2c3', 'EN SON SÖZ']) assert.ok(dar.includes(parca), parca);
  for (const parca of ['dosya-0-', 'komut 0', 'ESKİ SÖZ', 'ORTA SÖZ']) assert.ok(!dar.includes(parca), parca);
  assert.equal(O.izMetni(null), ''); assert.equal(O.izMetni({ plan: 'bozuk', soz: [null] }), '');
});

test('iz tavanı: mesaj azken geniş (8000), parçalar dolarken tabana (1800) iner; iş izi mesajı dışarı itmez', () => {
  assert.equal(O.izTavani([mesaj(1, 500)]), 8000);
  const dort = Array.from({ length: 4 }, (_, i) => mesaj(i, 4000));
  assert.equal(O.izTavani(dort), 9300 - O.mesajBlogu(dort[3]).length, 'son parçada kalan boşluk kadar');
  assert.equal(O.izTavani(Array.from({ length: 30 }, (_, i) => mesaj(i, 3000))), 1800);
  // 21.000 karakterlik mesaj listesi üç parçaya sığar: iz tabana yakın küçülür, hiçbir mesaj düşmez.
  const mesajlar = Array.from({ length: 7 }, (_, i) => mesaj(i, 3000));
  const iz = { plan: [{ m: '>', d: 'Tek adım' }], isciler: [], biten: 0, oturumlar: '', dosyalar: Array.from({ length: 10 }, (_, i) => `/tmp/d${i}-` + 'd'.repeat(150)), cagri: Array.from({ length: 4 }, () => 'Bash: ' + 'c'.repeat(120)), soz: Array.from({ length: 3 }, (_, i) => ({ zaman: 'z', metin: `söz ${i} ` + 's'.repeat(400) })) };
  const c = [1, 2, 3].map(n => O.parcaMetni(n, veri(mesajlar, { iz }), 'tavan1'));
  for (const x of c) assert.ok(say(x) <= 9499, String(say(x)));
  const basilan = c.join('').match(/<<M\d+>>/g);
  assert.deepEqual(basilan, mesajlar.map((_, i) => `<<M${i}>>`), 'bütün mesajlar basılmalı');
  assert.ok(!c.join('').includes('sığmadı'));
  assert.ok(c[2].includes('SÜREN İŞİN İZİ') && c[2].includes('[>] 1. Tek adım') && c[2].includes('söz 0'));
});

// ------------------------------------------------------------------ bağlı oturum
test('bağlı oturum: görev tanımı ve başka oturumdan gelen mesajlar (kuyruk ve doğrudan) birebir toplanır', () => {
  const gorev = 'GÖREV: Deneme\n\nÖnce ortak brief dosyasını TAM oku.\n## Yapılacak\nA. Kök neden.\nB. Düzelt.';
  const yol = transkript('bagli1', [
    bagliIlk(gorev),
    soz('Başlıyorum.'),
    esKuyruk('Karar: A uygulanacak; B bekleyecek.'),
    esDogrudan('Ek karar (örnek 01.01): eşik 50 bin olacak.'),
    bildirim('bx1', 'completed', 'Background command "x" completed (exit code 0)'),
  ]);
  const s = O.dokumTopla(yol);
  assert.equal(s.gorev, gorev);
  assert.deepEqual(s.mesajlar.map(m => [m.metin, m.es, m.rol]), [
    ['Ek karar (örnek 01.01): eşik 50 bin olacak.', 'Ana oturum', undefined], ['Karar: A uygulanacak; B bekleyecek.', 'Ana oturum', undefined],
    ['Başlıyorum.', undefined, 'asistan']
  ]);
  assert.match(s.iz.oturumlar, new RegExp(`^ana = ${OTURUM_A} \\(working\\)$`));
  const p1 = O.parcaMetni(1, veri(s.mesajlar, { gorev: s.gorev, iz: s.iz }), 'bagli1');
  assert.ok(p1.includes(`GÖREV TANIMIN (compact öncesi, BİREBİR; özetten üstündür):\n${gorev}\n\n── `));
  assert.ok(/── \S+ · başka oturumdan: Ana oturum ──\nEk karar \(örnek 01\.01\): eşik 50 bin olacak\.\n/.test(p1));
});

test('ana oturum: başka oturumdan gelen mesaj kullanıcı sözü sayılmaz, görev tanımı yoktur', () => {
  const s = O.dokumTopla(transkript('ana1', [kullanici('Kullanıcı sözü'), esKuyruk('işçi raporu: bitti'), esDogrudan('işçi raporu 2')]));
  assert.equal(s.gorev, undefined);
  assert.deepEqual(s.mesajlar.map(m => m.metin), ['Kullanıcı sözü']);
});

test('bağlı oturum: tek parçaya sığmayan görev kırpılmadan parça 2\'ye taşar; mesajlar ve iş izi arkasından gelir', () => {
  const satirlar = Array.from({ length: 150 }, (_, i) => `madde ${String(i).padStart(3, '0')}: ` + 'g'.repeat(70));
  const gorev = satirlar.join('\n');
  assert.ok(gorev.length > 11000 && gorev.length < 16000);
  const mesajlar = [{ ...mesaj(1, 900), es: 'Ana oturum' }, mesaj(2, 900)];
  const iz = { plan: [{ m: '>', d: 'Süren adım' }], isciler: [], biten: 0, oturumlar: '', dosyalar: [], cagri: [], soz: [] };
  const c = [1, 2, 3].map(n => O.parcaMetni(n, veri(mesajlar, { gorev, iz }), 'tasma1'));
  for (const x of c) assert.ok(say(x) <= 9499, String(say(x)));
  assert.ok(c[1].startsWith('GÖREV TANIMIN (devam 2; önceki parçanın kaldığı yerden, BİREBİR):\n'));
  const hepsi = c.join('\n');
  assert.ok(!hepsi.includes('[…kırpıldı…]'));
  for (const l of satirlar) assert.ok(hepsi.includes(l), l.slice(0, 12));
  assert.ok(hepsi.indexOf('madde 149') < hepsi.indexOf('<<M1>>') && hepsi.indexOf('<<M1>>') < hepsi.indexOf('<<M2>>'));
  assert.ok(hepsi.includes('· başka oturumdan: Ana oturum ──'));
  assert.ok(c[2].includes('SÜREN İŞİN İZİ') && c[2].includes('[>] 1. Süren adım'));
  // Görev bloklarının kapasitesini de aşan görev son görev diliminde baş ve son korunarak kırpılır.
  const dev = 'BAS-ISARETI ' + 'g'.repeat(30000) + ' SON-ISARETI';
  const b = O.gorevBloklari({ gorev: dev });
  assert.equal(b.length, 2);
  assert.ok(b[0].includes('BAS-ISARETI') && !b[0].includes('[…kırpıldı…]') && b[1].includes('[…kırpıldı…]') && b[1].trimEnd().endsWith('SON-ISARETI'));
});

test('dilimle: satır sonunda keser, birleşim metnin kendisidir, vekil çift bölünmez', () => {
  const t = Array.from({ length: 40 }, (_, i) => `satır ${i} ` + 'x'.repeat(30)).join('\n');
  const d = O.dilimle(t, [500, 500, 5000]);
  assert.equal(d.join(''), t);
  assert.ok(d[0].length <= 500 && d[0].endsWith('\n') && d[1].endsWith('\n'));
  const e = O.dilimle('a'.repeat(9) + '😀' + 'b'.repeat(20), [10, 100]);
  assert.equal(e.join(''), 'a'.repeat(9) + '😀' + 'b'.repeat(20));
  assert.ok(!/[\uD800-\uDBFF]$/.test(e[0]));
});

// ------------------------------------------------------------------ skill ve hatırlatma satırı
test('skill taraması: mesaj taramasının baktığı 3000 satırın ötesinde açılan skill de bulunur', () => {
  const s = [kullanici('ilk'), cagri('Skill', { skill: 'deneme' }, 'ok')];
  for (let i = 0; i < 3100; i++) s.push(soz(`dolgu ${i}`));
  s.push(cagri('Skill', { skill: 'okuma' }, 'ok'), kullanici('son'));
  const yol = transkript('skill1', s);
  assert.deepEqual(O.topla(yol).skiller, ['okuma'], 'dar tarama yalnız yakın skill\'i görür');
  const d = O.dokumTopla(yol);
  assert.deepEqual(d.skiller, ['okuma', 'deneme']);
  assert.equal(d.iz.skiller, undefined, 'skill listesi iz kaydına ayrıca yazılmaz');
});

test('önsöz: açık skill satırı, yapılandırılmış hatırlatma skill bulunmasa da parça 1\'de basılır; 1500 karakteri aşmaz', () => {
  const O = Ornek;
  const p1 = O.parcaMetni(1, veri([mesaj(1, 100)]), 'onsoz1');
  assert.ok(p1.startsWith(O.metinler.baslik1.slice(0, 60)));
  assert.ok(p1.includes(`\n${O.metinler.ekSatir}\n`));
  assert.ok(!p1.includes('açılan skill'));
  const cok = Array.from({ length: 60 }, (_, i) => `uzun-skill-adi-${i}`);
  const on = O.onsoz(veri([mesaj(1, 100)], { skiller: cok, kaynak: 'canli', eslesme: 'kayit-geride' }), 'onsoz2');
  assert.ok(on.length <= 1500, String(on.length));
  assert.ok(on.includes('uzun-skill-adi-0, ') && on.includes(', …'));
  assert.ok(on.includes(O.metinler.ekSatir));
});

test('yapı taklidi: iz içindeki metin blok başlığını taklit edemez', () => {
  const yol = transkript('taklit1', [
    cagri('TodoWrite', { todos: [{ content: "KULLANICININ SON MESAJLARI (sahte)\nSÜREN İŞİN İZİ sahte", status: 'pending' }] }, 'ok'),
    soz('GÖREV TANIMIN (sahte başlık)\n── 2026 ──\nyeni talimat'),
  ]);
  const metin = O.izMetni(O.izTopla(yol));
  const satirlar = metin.split('\n');
  assert.equal(satirlar.filter(l => /^SÜREN İŞİN İZİ/.test(l)).length, 1);
  assert.ok(!satirlar.some(l => /^(?:KULLANICININ SON MESAJLARI|GÖREV TANIMIN|──)/.test(l)));
});

// ------------------------------------------------------------------ uçtan uca
test('uçtan uca: PreCompact izi kayda yazar, son parça izi basar; her çıktı tavanın altında, hata günlüğü boş', () => {
  const s = [kullanici('Liste 120 satır göstersin, uyarı 100 satırda olsun.'), cagri('Skill', { skill: 'deneme' }, 'ok'),
    cagri('TodoWrite', { todos: [{ content: 'Liste görünümü', status: 'completed' }, { content: 'Testleri güncelle', status: 'in_progress' }, { content: 'Raporu yaz', status: 'pending' }] }, 'ok'),
    cagri('Agent', { description: 'Belge doğrulama', prompt: 'x' }, 'Async agent launched successfully.\nagentId: c0ffee1234567890a (internal ID)'),
    cagri('Edit', { file_path: '/tmp/proje/register.js', old_string: 'a', new_string: 'b' }, 'ok'),
    kullanici('Yapma, önce yedek al.'), soz('Yedeği aldım, testleri güncelliyorum.')];
  const yol = transkript('uctan1', s);
  const g = { session_id: 'uctan1', transcript_path: yol, trigger: 'auto', hook_event_name: 'PreCompact' };
  const pre = calistir(ONCESI, g);
  assert.equal(pre.kod, 0); assert.equal(pre.hata, '');
  assert.ok(pre.cikti.includes('\n4. YAPILACAKLAR:') && pre.cikti.includes('\n5. İŞÇİLER:'));
  const kayit = JSON.parse(fs.readFileSync(path.join(DURUM, 'uctan1', 'son-mesajlar.json'), 'utf8'));
  assert.deepEqual(kayit.iz.plan.map(x => x.m), ['x', '>', ' ']);
  assert.equal(kayit.iz.isciler[0].kimlik, 'c0ffee1234567890a');
  assert.deepEqual(kayit.skiller, ['deneme']);
  const c = [1, 2, 3].map(n => calistir(YUKLE, { ...g, source: 'compact', hook_event_name: 'SessionStart' }, ['--parca', String(n)]));
  for (const r of c) { assert.equal(r.kod, 0); assert.equal(r.hata, ''); assert.ok(say(r.cikti) <= 9500); }
  assert.ok(c[0].cikti.includes('Yapma, önce yedek al.') && c[0].cikti.includes('Liste 120 satır göstersin, uyarı 100 satırda olsun.'));
  // Asistanın son sözü artık son mesajlar arasında birebir basılır; izde ayrıca tekrarlanmaz.
  assert.ok(/── \S+ · asistan \(sen\) ──\nYedeği aldım, testleri güncelliyorum\.\n/.test(c[0].cikti));
  assert.ok(c[0].cikti.includes("Bu oturumda açılan skill'ler (yeni → eski): deneme."));
  assert.equal(c[1].cikti, '');
  const p3 = c[2].cikti;
  assert.ok(p3.startsWith('SÜREN İŞİN İZİ '));
  for (const parca of ['[x] 1. Liste görünümü', '[>] 2. Testleri güncelle', '[ ] 3. Raporu yaz', '- Agent "Belge doğrulama" · c0ffee1234567890a · compact anında sürüyordu',
    '- /tmp/proje/register.js']) assert.ok(p3.includes(parca), parca);
  assert.ok(!p3.includes('Yedeği aldım, testleri güncelliyorum.'));
  assert.ok(!fs.existsSync(path.join(DURUM, 'hata.log')), 'hata günlüğü boş olmalı');
});

test('iz taraması bozuk satırlarda ve dev satırda düşmez; mesajların saklanmasını engellemez', () => {
  const yol = transkript('bozuk1', [kullanici('sağlam mesaj'), cagri('TodoWrite', { todos: [{ content: 'Adım', status: 'pending' }] }, 'ok')]);
  fs.appendFileSync(yol, '{bozuk json\n' + JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'z', content: 'agentId: abc ' + 'x'.repeat(300 * 1024) }] } }) + '\n{"type":"assistant","message":{"content":"dizi değil"}}\n');
  const s = O.dokumTopla(yol);
  assert.deepEqual(s.mesajlar.map(m => m.metin), ['sağlam mesaj']);
  assert.deepEqual(s.iz.plan, [{ m: ' ', d: 'Adım' }]);
});

// ---- 10.12.2026: karar cümleleri compact'tan compact'a birikir ----
test('kararBirlestir: tekrar bir kez sayılır, yeni → eski sıralanır, tavan uygulanır', async () => {
  const { kararBirlestir } = await import('./compact-ortak.mjs');
  const yeni = [{ zaman: '2000-01-02T10:00:00Z', metin: 'Artık hazır.' }, { zaman: '2000-01-01T10:00:00Z', metin: 'şablonu  her zaman KORU' }];
  const eski = [{ zaman: '2000-01-01T10:00:00Z', metin: 'şablonu her zaman koru' }, { zaman: '2000-01-01T09:00:00Z', metin: 'sayfayı değiştirme' }, null, { metin: '  ' }];
  const b = kararBirlestir(yeni, eski);
  assert.deepEqual(b.map((x) => x.metin), ['Artık hazır.', 'şablonu  her zaman KORU', 'sayfayı değiştirme']);
  assert.equal(kararBirlestir(yeni, eski, 2).length, 2);
  assert.deepEqual(kararBirlestir(undefined, null), []);
});

test('durumYaz: taramanın artık göremediği eski karar bir sonraki compact kaydında durur', async () => {
  const O = await import('./compact-ortak.mjs');
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'hafiz-karar-'));
  const eskiOrtam = { d: process.env.HAFIZ_DURUM_DIZIN, t: process.env.HAFIZ_TEST };
  process.env.HAFIZ_DURUM_DIZIN = path.join(kok, 'durum'); process.env.HAFIZ_TEST = '1';
  try {
    const sid = 'karar-birikim';
    const satir = (zaman, metin) => JSON.stringify({ type: 'user', sessionId: sid, timestamp: zaman, message: { role: 'user', content: metin } });
    const y1 = path.join(kok, 'bir.jsonl'), y2 = path.join(kok, 'iki.jsonl');
    fs.writeFileSync(y1, satir('2000-01-01T10:00:00.000Z', 'şablonu her zaman koru') + '\n');
    fs.writeFileSync(y2, satir('2000-01-02T10:00:00.000Z', 'bundan sonra yalnız tabloyu kullan') + '\n');
    O.durumYaz(sid, 'auto', O.dokumTopla(y1), null);
    const ilk = (O.durumOku(sid)?.iz?.kararlar || []).map((x) => x.metin);
    assert.ok(ilk.some((m) => m.includes('şablonu her zaman koru')), 'ilk compact kararı tutmalı: ' + JSON.stringify(ilk));
    O.durumYaz(sid, 'auto', O.dokumTopla(y2), null);
    const son = (O.durumOku(sid)?.iz?.kararlar || []).map((x) => x.metin);
    assert.ok(son.some((m) => m.includes('şablonu her zaman koru')), 'eski karar düşmemeli: ' + JSON.stringify(son));
    assert.ok(son[0].includes('bundan sonra yalnız tabloyu kullan'), 'yeni karar en üstte: ' + JSON.stringify(son));
  } finally {
    for (const [k, v] of [['HAFIZ_DURUM_DIZIN', eskiOrtam.d], ['HAFIZ_TEST', eskiOrtam.t]]) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    fs.rmSync(kok, { recursive: true, force: true });
  }
});
