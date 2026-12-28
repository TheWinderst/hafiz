import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as O from './compact-ortak.mjs';
import * as C from '../codex/hooks/codex-ortak.mjs';

const DIZIN = path.dirname(fileURLToPath(import.meta.url));
const MIB = 1024 * 1024;
const GORSEL = 'IMAGEBYTESMARKER'.repeat(Math.ceil(9 * MIB / 16)).slice(0, 9 * MIB);
const BELGE = 'PDFBYTESMARKER'.repeat(Math.ceil(9 * MIB / 14)).slice(0, 9 * MIB);
const BUYUK_GORSEL = 'IMAGEBYTESMARKER'.repeat(Math.ceil((32 * MIB + 64 * 1024) / 16)).slice(0, 32 * MIB + 64 * 1024);
const GIZLI = 'sk-ant-api03-' + 'FAKEfakeFAKEfakeFAKE0123';
const VERI_URI = 'data:image/png;base64,' + GORSEL;
const DOLGU_SATIRI = 'DOLGU_NOTU_0123456789abcdef\n';
const DOLGU_9M = DOLGU_SATIRI.repeat(Math.ceil((9 * MIB) / DOLGU_SATIRI.length));
const SON_DUZELTME = 'DÜZELTME: artık eski tabloyu kullanma, son sürümü koru.';

function gecici(t) {
  const dizin = fs.mkdtempSync(path.join(DIZIN, '.buyuk-'));
  t.after(() => fs.rmSync(dizin, { recursive: true, force: true }));
  return (ad, satirlar, sonYeniSatir = true) => {
    const yol = path.join(dizin, ad);
    fs.writeFileSync(yol, satirlar.join('\n') + (sonYeniSatir ? '\n' : ''));
    return yol;
  };
}

function claudeGorsel({
  sid = 'buyuk-denetim', uuid = 'u1', zaman = '2026-12-28T10:00:00.000Z',
  once = '', sonra = '', gorsel = GORSEL, ek = {}, icMetin = ''
} = {}) {
  const icerik = [];
  if (once) icerik.push({ type: 'text', text: once });
  icerik.push({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: gorsel, ...(icMetin ? { text: icMetin } : {}) } });
  if (sonra) icerik.push({ type: 'text', text: sonra });
  return {
    parentUuid: 'p0', isSidechain: false, userType: 'external', sessionId: sid, type: 'user',
    uuid, timestamp: zaman, origin: { kind: 'human' }, ...ek,
    message: { role: 'user', content: icerik }
  };
}

function claudeDuz(metin, { sid = 'buyuk-denetim', uuid = 'd1', zaman = '2026-12-28T10:00:00.000Z' } = {}) {
  return JSON.stringify({
    parentUuid: 'p0', isSidechain: false, userType: 'external', sessionId: sid, type: 'user',
    uuid, timestamp: zaman, origin: { kind: 'human' }, message: { role: 'user', content: metin }
  });
}

function boslukluClaude(row) {
  const icerik = row.message.content.map(b => b.type === 'image'
    ? `{ "type" : "image", "source" : { "type" : "base64", "media_type" : "image/png", "data" : ${JSON.stringify(b.source.data)}${b.source.text ? `, "text" : ${JSON.stringify(b.source.text)}` : ''} } }`
    : `{ "type" : "text", "text" : ${JSON.stringify(b.text)} }`).join(', ');
  return `{ "parentUuid" : "p0", "isSidechain" : false, "userType" : "external", "sessionId" : ${JSON.stringify(row.sessionId)}, "type" : "user", "uuid" : ${JSON.stringify(row.uuid)}, "timestamp" : ${JSON.stringify(row.timestamp)}, "origin" : { "kind" : "human" }, "message" : { "role" : "user", "content" : [ ${icerik} ] } }`;
}

function codexSatiri(tur, payload, zaman = '2026-12-28T10:00:00.000Z') {
  return JSON.stringify({ timestamp: zaman, type: tur, payload });
}

function kuyrukSatiri(prompt, {
  uuid = 'q1', zaman = '2026-12-28T10:00:00.000Z', isSidechain = false, isMeta = false,
  origin = { kind: 'human' }
} = {}) {
  return JSON.stringify({
    parentUuid: 'p0', isSidechain, ...(isMeta ? { isMeta: true } : {}),
    userType: 'external', sessionId: 'buyuk-denetim', type: 'attachment', uuid, timestamp: zaman,
    attachment: {
      type: 'queued_command', prompt, source_uuid: `kaynak-${uuid}`, delivery_id: 'd1',
      commandMode: 'prompt', origin, timestamp: zaman, humanTurn: true
    }
  });
}

test('akış: 9 MiB görsel ve düzeltme -> metin bir kez; aşırı büyük araç sonucu -> mesaj yok', t => {
  const yaz = gecici(t);
  const duzeltme = 'DÜZELTME: rapordaki tabloyu son sürümle koru.';
  const iyi = yaz('iyi.jsonl', [JSON.stringify(claudeGorsel({ sonra: duzeltme }))]);
  const sonuc = O.dokumTopla(iyi);
  assert.deepEqual(sonuc.mesajlar.map(m => m.metin), [duzeltme]);
  assert.equal(sonuc.mesajlar.filter(m => m.metin === duzeltme).length, 1);
  const basilan = JSON.stringify(sonuc);
  assert.ok(!basilan.includes('IMAGEBYTESMARKER'));
  assert.ok(!basilan.includes('data:image/png;base64'));

  const arac = yaz('arac.jsonl', [JSON.stringify({
    sessionId: 'buyuk-denetim', type: 'user', uuid: 'arac1', timestamp: '2026-12-28T10:01:00.000Z',
    origin: { kind: 'human' }, message: {
      role: 'user', content: [{
        type: 'tool_result', tool_use_id: 't1', content: [
          { type: 'text', text: 'ARAÇ_SIZINTISI' },
          { type: 'image', source: { type: 'base64', media_type: 'image/png', data: GORSEL } }
        ]
      }]
    }
  })]);
  const araçSonucu = O.dokumTopla(arac);
  assert.deepEqual(araçSonucu.mesajlar, []);
  assert.ok(!JSON.stringify(araçSonucu).includes('ARAÇ_SIZINTISI'));
});

test('Claude: 9 MiB görsel satırları sırayla kurtarır; boşluklu JSON, filtreler, kuyruk ve sırlar korunur', t => {
  const yaz = gecici(t);
  const normal = claudeDuz('İLK İYİ', { uuid: 'u0', zaman: '2026-12-28T10:00:00.000Z' });
  const sonra = JSON.stringify(claudeGorsel({ uuid: 'u1', zaman: '2026-12-28T10:01:00.000Z', sonra: `GÖRSELDEN SONRA ${GIZLI}` }));
  const once = boslukluClaude(claudeGorsel({
    uuid: 'u2', zaman: '2026-12-28T10:02:00.000Z', once: 'GÖRSELDEN ÖNCE', icMetin: 'NESTED_TEXT_MUST_NOT_PROMOTE'
  }));
  const yanlis = '{' + JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'image', source: { data: GORSEL } }] } }).slice(1);
  const zincir = JSON.stringify(claudeGorsel({ uuid: 'u3', zaman: '2026-12-28T10:03:00.000Z', sonra: 'YAN ZİNCİR', ek: { isSidechain: true } }));
  const bildirim = JSON.stringify(claudeGorsel({ uuid: 'u4', zaman: '2026-12-28T10:04:00.000Z', sonra: 'BİLDİRİM', ek: { origin: { kind: 'task-notification' } } }));
  const yanlisRol = JSON.stringify({
    ...claudeGorsel({ uuid: 'u5', zaman: '2026-12-28T10:05:00.000Z', sonra: 'SAHTE ROL' }),
    message: { role: 'assistant', content: claudeGorsel().message.content }
  });
  const arac = JSON.stringify({
    sessionId: 'buyuk-denetim', type: 'user', uuid: 'u6', timestamp: '2026-12-28T10:06:00.000Z', origin: { kind: 'human' },
    message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: [{ type: 'text', text: 'ARAÇ_SONUCU' }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: GORSEL } }] }] }
  });
  const ara = claudeDuz('ARADA İYİ', { uuid: 'u7', zaman: '2026-12-28T10:07:00.000Z' });
  const yarim = '{"type":"user","message":{"role":"user","content":"YARIM';
  const yol = yaz('claude.jsonl', [normal, sonra, once, yanlis, zincir, bildirim, yanlisRol, arac, ara, yarim], false);

  const sonuc = O.dokumTopla(yol);
  assert.deepEqual(sonuc.mesajlar.map(m => m.metin), [
    'ARADA İYİ',
    'GÖRSELDEN ÖNCE',
    'GÖRSELDEN SONRA [gizlendi:anthropic]',
    'İLK İYİ'
  ]);
  const metin = JSON.stringify(sonuc);
  assert.ok(!metin.includes('IMAGEBYTESMARKER'));
  assert.ok(!metin.includes(GIZLI));
  assert.ok(!metin.includes('NESTED_TEXT_MUST_NOT_PROMOTE'));
  for (const yasak of ['YAN ZİNCİR', 'BİLDİRİM', 'SAHTE ROL', 'ARAÇ_SONUCU']) assert.ok(!metin.includes(yasak), yasak);
});

test('Codex: 9 MiB görselleri user_message, item_completed UserMessage ve response_item user kayıtlarında kurtarır', t => {
  const yaz = gecici(t);
  const eski = codexSatiri('event_msg', {
    type: 'user_message', message: 'ESKİ GÖRSELLİ', images: [VERI_URI], local_images: ['/ornek/gorsel.png']
  }, '2026-12-28T10:00:00.000Z');
  const yedek = codexSatiri('response_item', {
    type: 'message', role: 'user', content: [{ type: 'input_text', text: 'YEDEK OLMAMALI' }]
  }, '2026-12-28T10:01:00.000Z');
  const yeni = codexSatiri('event_msg', {
    type: 'user_message', message: 'YENİ DÜZ METİN', images: [], local_images: []
  }, '2026-12-28T10:02:00.000Z');
  const birincil = C.topla(yaz('user-message.jsonl', [eski, yedek, yeni]));
  assert.deepEqual(birincil.mesajlar.map(m => m.metin), ['YENİ DÜZ METİN', 'ESKİ GÖRSELLİ\n[2 görsel/ek]']);

  const maddeEski = codexSatiri('event_msg', {
    type: 'item_completed', item: {
      type: 'UserMessage', id: 'm1', content: [
        { type: 'text', text: 'ÖNCE' },
        { type: 'input_image', image_url: VERI_URI },
        { type: 'text', text: 'SONRA' }
      ]
    }
  }, '2026-12-28T10:03:00.000Z');
  const maddeYeni = codexSatiri('event_msg', {
    type: 'item_completed', item: { type: 'UserMessage', id: 'm2', content: [{ type: 'text', text: 'YENİ MADDE' }] }
  }, '2026-12-28T10:04:00.000Z');
  const maddeler = C.topla(yaz('item.jsonl', [maddeEski, maddeYeni]));
  assert.deepEqual(maddeler.mesajlar.map(m => m.metin), ['YENİ MADDE', 'ÖNCE\nSONRA\n[1 görsel/ek]']);

  const yedekEski = codexSatiri('response_item', {
    type: 'message', role: 'user', content: [{ type: 'input_text', text: 'ESKİ YEDEK' }]
  }, '2026-12-28T10:05:00.000Z');
  const bosluklu = `{ "timestamp" : "2026-12-28T10:06:00.000Z", "type" : "response_item", "payload" : { "type" : "message", "role" : "user", "content" : [ { "type" : "input_image", "image_url" : ${JSON.stringify(VERI_URI)} }, { "type" : "input_text", "text" : "GÖRSELDEN SONRA" } ] } }`;
  const arac = codexSatiri('response_item', {
    type: 'function_call_output', call_id: 'c1', output: 'ARAÇ_SIZINTISI UserMessage input_image ' + VERI_URI
  }, '2026-12-28T10:07:00.000Z');
  const yedekler = C.topla(yaz('response.jsonl', [yedekEski, bosluklu, arac]));
  assert.deepEqual(yedekler.mesajlar.map(m => m.metin), ['GÖRSELDEN SONRA\n[1 görsel/ek]', 'ESKİ YEDEK']);
  const metin = JSON.stringify(yedekler);
  assert.ok(!metin.includes('IMAGEBYTESMARKER'));
  assert.ok(!metin.includes('ARAÇ_SIZINTISI'));
});

test('satır içi ekler: Claude document ve Codex input_file kurtarılır, ikili veri yer tutucuya iner', t => {
  const yaz = gecici(t);
  const claudeYol = yaz('claude-pdf.jsonl', [JSON.stringify({
    sessionId: 'buyuk-denetim', type: 'user', uuid: 'pdf1', timestamp: '2026-12-28T10:08:00.000Z',
    origin: { kind: 'human' }, message: {
      role: 'user', content: [
        { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: BELGE } },
        { type: 'text', text: 'PDF DÜZELTME tabloyu koru' }
      ]
    }
  })]);
  const claudeHam = [...O.satirlarGeriye(claudeYol)].map(s => JSON.parse(s.toString('utf8')));
  assert.equal(claudeHam.length, 1);
  assert.deepEqual(claudeHam[0].message.content.map(b => b.type), ['document', 'text']);
  assert.ok(claudeHam[0].message.content[0].source.data.length <= 64);
  assert.ok(!JSON.stringify(claudeHam[0]).includes('PDFBYTESMARKER'));
  const claudeSonuc = O.dokumTopla(claudeYol).mesajlar.map(m => m.metin);
  assert.deepEqual(claudeSonuc, ['PDF DÜZELTME tabloyu koru']);
  assert.equal(claudeSonuc.filter(x => x === 'PDF DÜZELTME tabloyu koru').length, 1);

  const yedekYol = yaz('codex-response-file.jsonl', [codexSatiri('response_item', {
    type: 'message', role: 'user', content: [
      { type: 'input_file', file_data: BELGE, filename: 'rapor.pdf' },
      { type: 'input_text', text: 'DOSYA DÜZELTME raporu koru' }
    ]
  }, '2026-12-28T10:09:00.000Z')]);
  const yedekHam = [...O.satirlarGeriye(yedekYol)].map(s => JSON.parse(s.toString('utf8')));
  assert.equal(yedekHam.length, 1);
  assert.ok(yedekHam[0].payload.content[0].file_data.length <= 64);
  assert.ok(!JSON.stringify(yedekHam).includes('PDFBYTESMARKER'));
  assert.deepEqual(C.topla(yedekYol).mesajlar.map(m => m.metin), [
    'DOSYA DÜZELTME raporu koru\n[1 görsel/ek]'
  ]);

  const maddeYol = yaz('codex-item-file.jsonl', [codexSatiri('event_msg', {
    type: 'item_completed', item: {
      type: 'UserMessage', id: 'dosya1', content: [
        { type: 'input_file', file_data: BELGE, filename: 'rapor.pdf' },
        { type: 'text', text: 'MADDE DÜZELTME raporu koru' }
      ]
    }
  }, '2026-12-28T10:10:00.000Z')]);
  const maddeHam = [...O.satirlarGeriye(maddeYol)].map(s => JSON.parse(s.toString('utf8')));
  assert.equal(maddeHam.length, 1);
  assert.ok(maddeHam[0].payload.item.content[0].file_data.length <= 64);
  assert.ok(!JSON.stringify(maddeHam).includes('PDFBYTESMARKER'));
  assert.deepEqual(C.topla(maddeYol).mesajlar.map(m => m.metin), [
    'MADDE DÜZELTME raporu koru\n[1 görsel/ek]'
  ]);
});

test('paylaşılan okuyucu: küçük geçerli JSON, zarf/kimlik, özgün ofset, 256 KiB metin tavanı ve bayt penceresi', t => {
  const yaz = gecici(t);
  const ilk = claudeDuz('İLK', { uuid: 'u-ilk', zaman: '2026-12-28T10:00:00.000Z' });
  const hedef = JSON.stringify(claudeGorsel({
    uuid: 'u-hedef', zaman: '2026-12-28T10:01:00.000Z', once: 'ÖNCE_KISA', sonra: 'SONRA_KISA',
    icMetin: 'NESTED_TEXT_MUST_NOT_PROMOTE', ek: { custom: 'korunacak' }
  }));
  const sinirli = JSON.stringify(claudeGorsel({
    uuid: 'u-sinirli', zaman: '2026-12-28T10:02:00.000Z', sonra: 'K'.repeat(300 * 1024)
  }));
  const son = claudeDuz('SON', { uuid: 'u-son', zaman: '2026-12-28T10:03:00.000Z' });
  const satirlar = [ilk, hedef, sinirli, son];
  const yol = yaz('okuyucu.jsonl', satirlar);
  const boy = fs.statSync(yol).size;
  const ofsetIlk = 0;
  const ofsetHedef = Buffer.byteLength(ilk + '\n');
  const ofsetSinirli = ofsetHedef + Buffer.byteLength(hedef + '\n');
  const ofsetSon = ofsetSinirli + Buffer.byteLength(sinirli + '\n');

  const gercekRead = fs.readSync;
  let okunanBayt = 0;
  fs.readSync = (...args) => { const n = gercekRead(...args); okunanBayt += n; return n; };
  const iz = {}; const alinan = [];
  try {
    for (const satir of O.satirlarGeriye(yol, 256 * 1024, 0, Infinity, iz)) {
      alinan.push({ tampon: satir, ofset: iz.ofset, boy: iz.boy });
    }
  } finally { fs.readSync = gercekRead; }

  assert.equal(alinan.length, 4);
  assert.deepEqual(alinan.map(x => x.ofset), [ofsetSon, ofsetSinirli, ofsetHedef, ofsetIlk]);
  assert.ok(alinan.every(x => x.boy === boy));
  assert.ok(okunanBayt <= boy + Buffer.byteLength(hedef) + Buffer.byteLength(sinirli) + MIB, `okunan ${okunanBayt}`);
  for (const { tampon } of alinan) assert.doesNotThrow(() => JSON.parse(tampon.toString('utf8')));

  const hedefVeri = JSON.parse(alinan[2].tampon.toString('utf8'));
  assert.equal(hedefVeri.sessionId, 'buyuk-denetim');
  assert.equal(hedefVeri.uuid, 'u-hedef');
  assert.equal(hedefVeri.parentUuid, 'p0');
  assert.equal(hedefVeri.timestamp, '2026-12-28T10:01:00.000Z');
  assert.deepEqual(hedefVeri.origin, { kind: 'human' });
  assert.equal(hedefVeri.message.role, 'user');
  assert.equal(hedefVeri.custom, 'korunacak');
  assert.deepEqual(hedefVeri.message.content.map(b => b.type), ['text', 'image', 'text']);
  assert.equal(hedefVeri.message.content[1].source.media_type, 'image/png');
  assert.ok(hedefVeri.message.content[1].source.data.length <= 64);
  assert.ok(!JSON.stringify(hedefVeri).includes('IMAGEBYTESMARKER'));
  assert.ok(alinan[2].tampon.length <= 300 * 1024);

  const sinirliVeri = JSON.parse(alinan[1].tampon.toString('utf8'));
  const sinirliMetin = sinirliVeri.message.content.find(b => b.type === 'text').text;
  assert.ok(Buffer.byteLength(sinirliMetin, 'utf8') <= 256 * 1024);
  assert.ok(alinan[1].tampon.length <= 300 * 1024);

  const pencere = boy - ofsetHedef - 100;
  const kismi = [...O.satirlarGeriye(yol, 256 * 1024, 0, pencere)].map(s => JSON.parse(s.toString('utf8')));
  assert.deepEqual(kismi.map(x => x.uuid), ['u-son', 'u-sinirli']);

  const dokum = O.dokumTopla(yol);
  assert.ok(!JSON.stringify(dokum).includes('NESTED_TEXT_MUST_NOT_PROMOTE'));
});

test('32 MiB üstü görsel satırı güvenli ve sınırlı atlanır; süre dolunca okuma durur', t => {
  const yaz = gecici(t);
  const once = claudeDuz('ÖNCEKİ', { uuid: 'u-once', zaman: '2026-12-28T10:00:00.000Z' });
  const normalGorsel = JSON.stringify(claudeGorsel({ uuid: 'u-normal', zaman: '2026-12-28T10:00:30.000Z', sonra: 'KURTARILAN' }));
  const cok = JSON.stringify(claudeGorsel({ uuid: 'u-cok', zaman: '2026-12-28T10:01:00.000Z', sonra: 'OTUZ_IKI_USTU', gorsel: BUYUK_GORSEL }));
  const sonra = claudeDuz('SONRAKİ', { uuid: 'u-sonra', zaman: '2026-12-28T10:02:00.000Z' });
  const yol = yaz('cok-buyuk.jsonl', [once, normalGorsel, cok, sonra]);
  const boy = fs.statSync(yol).size;

  const gercekRead = fs.readSync;
  let okunan = 0;
  fs.readSync = (...args) => { const n = gercekRead(...args); okunan += n; return n; };
  let enBuyukParse = 0;
  const gercekParse = JSON.parse;
  JSON.parse = (s, ...rest) => {
    enBuyukParse = Math.max(enBuyukParse, Buffer.byteLength(String(s), 'utf8'));
    return gercekParse(s, ...rest);
  };
  const alinan = [];
  try {
    for (const satir of O.satirlarGeriye(yol, 256 * 1024)) alinan.push(JSON.parse(satir.toString('utf8')));
  } finally {
    fs.readSync = gercekRead;
    JSON.parse = gercekParse;
  }

  assert.deepEqual(alinan.map(x => x.uuid), ['u-sonra', 'u-normal', 'u-once']);
  assert.ok(okunan <= boy + Buffer.byteLength(normalGorsel) + MIB, `okunan ${okunan}, dosya ${boy}`);
  assert.ok(enBuyukParse <= Buffer.byteLength(normalGorsel) && enBuyukParse < 12 * MIB, `parse ${enBuyukParse}`);

  const suresiDolmus = [...O.satirlarGeriye(yol, 256 * 1024, Date.now() - 1)];
  assert.equal(suresiDolmus.length, 0);

  let toplaParse = 0;
  JSON.parse = (s, ...rest) => {
    toplaParse = Math.max(toplaParse, Buffer.byteLength(String(s), 'utf8'));
    return gercekParse(s, ...rest);
  };
  let toplam;
  try { toplam = O.dokumTopla(yol); } finally { JSON.parse = gercekParse; }
  assert.deepEqual(toplam.mesajlar.map(m => m.metin), ['SONRAKİ', 'KURTARILAN', 'ÖNCEKİ']);
  assert.ok(toplaParse <= Buffer.byteLength(normalGorsel) && toplaParse < 12 * MIB, `büyük satır JSON.parse edildi: ${toplaParse}`);
  assert.ok(!JSON.stringify(toplam).includes('IMAGEBYTESMARKER'));
});

test('queued_command: 9 MiB görselli insan kuyruğu kurtarılır; sidechain, meta, insan dışı ve araç sonuçları elenir', t => {
  const yaz = gecici(t);
  const duzeltme = 'KUYRUK DÜZELTME: eski tabloyu kullanma, son sürümü koru.';
  const gorsel = { type: 'image', source: { type: 'base64', media_type: 'image/png', data: GORSEL } };
  const insan = kuyrukSatiri([gorsel, { type: 'text', text: duzeltme }], { uuid: 'q-insan', zaman: '2026-12-28T10:10:00.000Z' });
  const yanZincir = kuyrukSatiri([gorsel, { type: 'text', text: 'YAN ZİNCİR KUYRUK' }], { uuid: 'q-yan', zaman: '2026-12-28T10:11:00.000Z', isSidechain: true });
  const meta = kuyrukSatiri([gorsel, { type: 'text', text: 'META KUYRUK' }], { uuid: 'q-meta', zaman: '2026-12-28T10:12:00.000Z', isMeta: true });
  const yabanci = kuyrukSatiri([gorsel, { type: 'text', text: 'YABANCI KUYRUK' }], { uuid: 'q-yabanci', zaman: '2026-12-28T10:13:00.000Z', origin: { kind: 'task-notification' } });
  const arac = kuyrukSatiri([
    { type: 'tool_result', tool_use_id: 't1', content: 'ARAC_SIZINTISI' },
    gorsel,
    { type: 'text', text: 'ARAÇ KUYRUK' }
  ], { uuid: 'q-arac', zaman: '2026-12-28T10:14:00.000Z' });
  const yol = yaz('queued.jsonl', [insan, yanZincir, meta, yabanci, arac]);

  const ham = [...O.satirlarGeriye(yol)].map(s => JSON.parse(s.toString('utf8')));
  assert.equal(ham.length, 1);
  assert.equal(ham[0].uuid, 'q-insan');
  assert.equal(ham[0].type, 'attachment');
  assert.equal(ham[0].attachment.type, 'queued_command');
  assert.equal(ham[0].attachment.source_uuid, 'kaynak-q-insan');
  assert.deepEqual(ham[0].attachment.origin, { kind: 'human' });
  assert.deepEqual(ham[0].attachment.prompt.map(b => b.type), ['image', 'text']);
  assert.ok(ham[0].attachment.prompt[0].source.data.length <= 64);
  assert.equal(ham[0].attachment.prompt[1].text, duzeltme);
  assert.ok(!JSON.stringify(ham[0]).includes('IMAGEBYTESMARKER'));

  const dokum = O.dokumTopla(yol);
  assert.deepEqual(dokum.mesajlar.map(m => m.metin), [duzeltme]);
  const tum = JSON.stringify(dokum);
  assert.ok(!tum.includes('IMAGEBYTESMARKER'));
  for (const yasak of ['YAN ZİNCİR', 'META KUYRUK', 'YABANCI KUYRUK', 'ARAÇ KUYRUK', 'ARAC_SIZINTISI']) assert.ok(!tum.includes(yasak), yasak);

  const kucukYol = yaz('queued-kucuk.jsonl', [
    kuyrukSatiri([{ type: 'text', text: 'KÜÇÜK İNSAN' }], { uuid: 'kq1', zaman: '2026-12-28T10:20:00.000Z' }),
    kuyrukSatiri([{ type: 'text', text: 'KÜÇÜK META' }], { uuid: 'kq2', zaman: '2026-12-28T10:21:00.000Z', isMeta: true }),
    kuyrukSatiri([{ type: 'text', text: 'KÜÇÜK YAN' }], { uuid: 'kq3', zaman: '2026-12-28T10:22:00.000Z', isSidechain: true }),
    kuyrukSatiri([{ type: 'text', text: 'KÜÇÜK YABANCI' }], { uuid: 'kq4', zaman: '2026-12-28T10:23:00.000Z', origin: { kind: 'task-notification' } }),
    kuyrukSatiri([{ type: 'tool_result', tool_use_id: 't2', content: 'KÜÇÜK ARAÇ' }, { type: 'text', text: 'KÜÇÜK ARAÇ KUYRUK' }], { uuid: 'kq5', zaman: '2026-12-28T10:24:00.000Z' })
  ]);
  assert.deepEqual(O.topla(kucukYol).mesajlar.map(m => m.metin), ['KÜÇÜK İNSAN']);
});

test('büyük düz metin: 9 MiB insan çok satırlı yazı ve son düzeltme baş/son kırpılarak kurtarılır', t => {
  const yaz = gecici(t);
  const metin = DOLGU_9M + SON_DUZELTME;
  const once = claudeDuz('ÖNCEKİ NORMAL', { uuid: 'ml-once', zaman: '2026-12-28T11:00:00.000Z' });
  const buyuk = claudeDuz(metin, { uuid: 'ml-buyuk', zaman: '2026-12-28T11:01:00.000Z' });
  const sonra = claudeDuz('SONRAKİ NORMAL', { uuid: 'ml-sonra', zaman: '2026-12-28T11:02:00.000Z' });
  const yol = yaz('multiline.jsonl', [once, buyuk, sonra]);
  const boy = fs.statSync(yol).size;
  const ofsetBuyuk = Buffer.byteLength(once + '\n');
  const ofsetSonra = ofsetBuyuk + Buffer.byteLength(buyuk + '\n');

  const iz = {}; const hamlar = [];
  for (const s of O.satirlarGeriye(yol, 256 * 1024, 0, Infinity, iz)) hamlar.push({ s, ofset: iz.ofset, boy: iz.boy });
  assert.deepEqual(hamlar.map(x => JSON.parse(x.s.toString('utf8')).uuid), ['ml-sonra', 'ml-buyuk', 'ml-once']);
  assert.deepEqual(hamlar.map(x => x.ofset), [ofsetSonra, ofsetBuyuk, 0]);
  assert.ok(hamlar.every(x => x.boy === boy));

  const buyukVeri = JSON.parse(hamlar[1].s.toString('utf8'));
  assert.equal(buyukVeri.sessionId, 'buyuk-denetim');
  assert.deepEqual(buyukVeri.origin, { kind: 'human' });
  assert.equal(buyukVeri.message.role, 'user');
  assert.equal(typeof buyukVeri.message.content, 'string');
  const hamMetin = buyukVeri.message.content;
  assert.ok(Buffer.byteLength(hamMetin, 'utf8') <= 256 * 1024);
  assert.ok(Buffer.byteLength(hamMetin, 'utf8') < Buffer.byteLength(metin, 'utf8'));
  assert.ok(hamlar[1].s.length <= 512 * 1024);
  assert.ok(hamMetin.startsWith(DOLGU_SATIRI.slice(0, 20)));
  assert.ok(hamMetin.includes(O.metinler.kirpildi.trim()));
  assert.ok(hamMetin.endsWith(SON_DUZELTME));
  assert.equal(hamMetin.split(SON_DUZELTME).length - 1, 1);

  const dokum = O.dokumTopla(yol);
  assert.equal(dokum.mesajlar.length, 3);
  assert.deepEqual([dokum.mesajlar[0].metin, dokum.mesajlar[2].metin], ['SONRAKİ NORMAL', 'ÖNCEKİ NORMAL']);
  const m = dokum.mesajlar[1];
  assert.equal(m.kirpik, true);
  assert.ok(m.metin.startsWith(DOLGU_SATIRI.slice(0, 20)));
  assert.ok(m.metin.includes(O.metinler.kirpildi.trim()));
  assert.ok(m.metin.endsWith(SON_DUZELTME));
  assert.equal(m.metin.split(SON_DUZELTME).length - 1, 1);
  assert.ok(m.metin.length <= O.SINIR.mesaj);

  const codexYol = yaz('multiline-codex.jsonl', [codexSatiri('event_msg', {
    type: 'item_completed',
    item: { type: 'UserMessage', id: 'ml-codex', content: [{ type: 'text', text: metin }] }
  }, '2026-12-28T11:03:00.000Z')]);
  const codexMesaj = C.topla(codexYol).mesajlar[0];
  assert.ok(codexMesaj.metin.startsWith(DOLGU_SATIRI.slice(0, 20)));
  assert.ok(codexMesaj.metin.includes(O.metinler.kirpildi.trim()));
  assert.ok(codexMesaj.metin.endsWith(SON_DUZELTME));
  assert.equal(codexMesaj.metin.split(SON_DUZELTME).length - 1, 1);
  assert.ok(codexMesaj.metin.length <= C.SINIR.mesaj);
});

test('büyük düz metin: yapıştırma, hatırlatma, kod, sır ve dev tek satır reddedilir', t => {
  const yaz = gecici(t);
  const once = claudeDuz('ÖNCEKİ NORMAL', { uuid: 'neg-once', zaman: '2026-12-28T11:10:00.000Z' });
  const sonra = claudeDuz('SONRAKİ NORMAL', { uuid: 'neg-sonra', zaman: '2026-12-28T11:20:00.000Z' });
  const satirlar = [
    once,
    claudeDuz(`<pasted_content id="p1">\n${DOLGU_9M}${SON_DUZELTME}`, { uuid: 'neg-paste', zaman: '2026-12-28T11:11:00.000Z' }),
    claudeDuz(`<system-reminder>\n${DOLGU_9M}${SON_DUZELTME}`, { uuid: 'neg-reminder', zaman: '2026-12-28T11:12:00.000Z' }),
    claudeDuz('```js\n' + DOLGU_9M + SON_DUZELTME, { uuid: 'neg-code', zaman: '2026-12-28T11:13:00.000Z' }),
    claudeDuz(DOLGU_9M + GIZLI + '\n' + SON_DUZELTME, { uuid: 'neg-secret', zaman: '2026-12-28T11:14:00.000Z' }),
    claudeDuz('X'.repeat(9 * MIB) + '\n' + SON_DUZELTME, { uuid: 'neg-unbroken', zaman: '2026-12-28T11:15:00.000Z' }),
    claudeDuz('Y'.repeat(9 * MIB), { uuid: 'neg-plain', zaman: '2026-12-28T11:16:00.000Z' }),
    sonra
  ];
  const sonuc = O.topla(yaz('multiline-neg.jsonl', satirlar));
  assert.deepEqual(sonuc.mesajlar.map(m => m.metin), ['SONRAKİ NORMAL', 'ÖNCEKİ NORMAL']);
  const tum = JSON.stringify(sonuc);
  assert.ok(!tum.includes(SON_DUZELTME));
  assert.ok(!tum.includes(GIZLI));
  assert.ok(!tum.includes('DOLGU_NOTU_0123456789abcdef'.repeat(3)));
});

test('9 MiB görsel: uzun metin bloğu 256 KiB bütçesini tüketse de sonraki kısa düzeltme korunur', t => {
  const yaz = gecici(t);
  const duzeltme = 'DÜZELTME: eski tabloyu kullanma, son sürümü koru.';
  const uzun = 'log satiri 0123456789\n'.repeat(15000);
  const claudeYol = yaz('butce-claude.jsonl', [JSON.stringify({
    sessionId: 'buyuk-denetim', type: 'user', uuid: 'b-claude', timestamp: '2026-12-28T12:00:00.000Z',
    origin: { kind: 'human' }, message: {
      role: 'user', content: [
        { type: 'text', text: uzun },
        { type: 'image', source: { type: 'base64', media_type: 'image/png', data: GORSEL } },
        { type: 'text', text: duzeltme }
      ]
    }
  })]);
  const satirlar = [...O.satirlarGeriye(claudeYol)].map(s => JSON.parse(s.toString('utf8')));
  assert.equal(satirlar.length, 1);
  const icerik = satirlar[0].message.content;
  assert.equal(icerik[1].source.data.length <= 64, true);
  const metinBayt = icerik.filter(b => b.type === 'text').reduce((a, b) => a + Buffer.byteLength(b.text, 'utf8'), 0);
  assert.ok(metinBayt <= 256 * 1024, `metin ${metinBayt}`);
  assert.equal(icerik[2].text, duzeltme);
  assert.ok(!JSON.stringify(satirlar).includes('IMAGEBYTESMARKER'));

  const dokum = O.dokumTopla(claudeYol);
  assert.equal(dokum.mesajlar.length, 1);
  const m = dokum.mesajlar[0];
  assert.equal(m.kirpik, true);
  assert.ok(m.metin.endsWith(duzeltme));
  assert.equal(m.metin.split(duzeltme).length - 1, 1);
  assert.ok(m.metin.includes(O.metinler.kirpildi.trim()));
  assert.ok(m.metin.length <= O.SINIR.mesaj);
  assert.ok(m.uzunluk >= uzun.length + duzeltme.length, `uzunluk ${m.uzunluk}`);
  assert.ok(!JSON.stringify(dokum).includes('IMAGEBYTESMARKER'));

  const kuyrukYol = yaz('butce-kuyruk.jsonl', [kuyrukSatiri([
    { type: 'text', text: uzun },
    { type: 'image', source: { type: 'base64', media_type: 'image/png', data: GORSEL } },
    { type: 'text', text: duzeltme }
  ], { uuid: 'b-kuyruk', zaman: '2026-12-28T12:01:00.000Z' })]);
  const kuyruk = O.topla(kuyrukYol).mesajlar[0];
  assert.ok(kuyruk.metin.endsWith(duzeltme));
  assert.equal(kuyruk.metin.split(duzeltme).length - 1, 1);
  assert.ok(!JSON.stringify(kuyruk).includes('IMAGEBYTESMARKER'));

  const codexYol = yaz('butce-codex.jsonl', [codexSatiri('response_item', {
    type: 'message', role: 'user', content: [
      { type: 'input_text', text: uzun },
      { type: 'input_image', image_url: VERI_URI },
      { type: 'input_text', text: duzeltme }
    ]
  }, '2026-12-28T12:02:00.000Z')]);
  const codex = C.topla(codexYol).mesajlar[0];
  assert.ok(codex.metin.includes(duzeltme));
  assert.equal(codex.metin.split(duzeltme).length - 1, 1);
  assert.ok(!JSON.stringify(codex).includes('IMAGEBYTESMARKER'));
});

test('9 MiB görsel + 256 KiB üstü yapıştırma: altındaki kullanıcı düzeltmesi korunur', t => {
  const yaz = gecici(t);
  const duzeltme = 'DÜZELTME: eski tabloyu kullanma.';
  const yapistirma = '<pasted_content id="a">\n' + 'log satiri 0123456789\n'.repeat(15000) +
    '</pasted_content id="a">\n' + duzeltme;
  const yol = yaz('buyuk-yapistirma.jsonl', [JSON.stringify({
    sessionId: 'buyuk-denetim', type: 'user', uuid: 'yp1', timestamp: '2026-12-28T12:10:00.000Z',
    origin: { kind: 'human' }, message: {
      role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/png', data: GORSEL } },
        { type: 'text', text: yapistirma }
      ]
    }
  })]);
  const satirlar = [...O.satirlarGeriye(yol)].map(s => JSON.parse(s.toString('utf8')));
  assert.equal(satirlar.length, 1);
  const blok = satirlar[0].message.content.find(b => b.type === 'text');
  assert.ok(Buffer.byteLength(blok.text, 'utf8') <= 256 * 1024);
  assert.ok(blok.text.endsWith(duzeltme));
  assert.ok(blok.text.includes('</pasted_content id="a">'));
  const dokum = O.dokumTopla(yol);
  assert.equal(dokum.mesajlar.length, 1);
  const metin = dokum.mesajlar[0].metin;
  assert.ok(metin.endsWith(duzeltme));
  assert.equal(metin.split(duzeltme).length - 1, 1);
  assert.ok(metin.includes('yapıştırılmış içerik'));
  assert.ok(!metin.includes('log satiri'));
  assert.ok(!JSON.stringify(dokum).includes('IMAGEBYTESMARKER'));
});

test('büyük düz metin: baş/son kırpılan mesaj özgün uzunluğu bildirir', t => {
  const yaz = gecici(t);
  const duzeltme = 'DÜZELTME: artık eski tabloyu kullanma.';
  const metin = 'dolgu satiri abc\n'.repeat(600000) + duzeltme;
  const yol = yaz('buyuk-uzunluk.jsonl', [JSON.stringify({
    sessionId: 'buyuk-denetim', type: 'user', uuid: 'uz1', timestamp: '2026-12-28T12:20:00.000Z',
    origin: { kind: 'human' }, message: { role: 'user', content: metin }
  })]);
  const m = O.topla(yol).mesajlar[0];
  assert.ok(m);
  assert.equal(m.kirpik, true);
  assert.ok(m.uzunluk >= metin.length * 0.99, `uzunluk ${m.uzunluk} / ${metin.length}`);
  assert.ok(m.uzunluk <= metin.length * 1.01, `uzunluk ${m.uzunluk} / ${metin.length}`);
  assert.ok(O.mesajBlogu(m).includes(String(m.uzunluk)));
  assert.ok(m.metin.includes(O.metinler.kirpildi.trim()));
  assert.ok(m.metin.endsWith(duzeltme));
  assert.ok(m.metin.length <= O.SINIR.mesaj);
});

test('JSON kaçışlarıyla büyüyen satırda son düzeltme korunur', t => {
  const yaz = gecici(t);
  const metin = 'a "b" c\n'.repeat(800000) + SON_DUZELTME;
  const yol = yaz('escape.jsonl', [claudeDuz(metin)]);
  assert.ok(fs.statSync(yol).size > 8 * MIB && Buffer.byteLength(metin) < 8 * MIB);
  assert.ok(O.topla(yol).mesajlar[0]?.metin.endsWith(SON_DUZELTME));
});

test('görsel yanındaki sır kırpma çizgisinden önce maskelenir', t => {
  const yaz = gecici(t);
  const once = 'a'.repeat(170000) + ' "password": "MaskTestOnly123" ' + 'b'.repeat(170000);
  const yol = yaz('mask.jsonl', [JSON.stringify(claudeGorsel({once,sonra:SON_DUZELTME}))]);
  const satir = [...O.satirlarGeriye(yol)][0];
  assert.ok(satir && !satir.includes('MaskTest') && satir.includes(SON_DUZELTME));
});
