// Gerçek giriş biçimleriyle iki istemcide ardışık kayıt ve geri yükleme.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'compact-zincir-'));
process.env.HAFIZ_DURUM_DIZIN = kok;
process.env.HAFIZ_TEST = '1';
const O = await import('./compact-ortak.mjs');
const C = await import('../codex/hooks/codex-ortak.mjs');
test.after(() => fs.rmSync(kok, { recursive: true, force: true }));

function satir(tip, rol, metin, no) {
  const timestamp = new Date(Date.UTC(2026, 0, 1, 23, 45, no * 10)).toISOString();
  const content = [{ type: 'text', text: metin }];
  if (tip === 'claude') return JSON.stringify({ type: rol, uuid: String(no), timestamp, message: { role: rol, content } });
  if (rol === 'user') return JSON.stringify({ type: 'event_msg', timestamp, payload: { type: 'item_completed', item: { type: 'UserMessage', id: String(no), content } } });
  return JSON.stringify({ type: 'response_item', timestamp, payload: { type: 'message', role: rol, phase: 'final_answer', content: [{ type: 'output_text', text: metin }] } });
}

for (const tip of ['claude', 'codex']) {
  test(tip + ' | 20 devir, yalnız son bölüm okunuyor, eski kararlar, olay ve düzeltme ayrı', () => {
    const sid = 'oturum-' + tip;
    const yol = path.join(kok, sid + '.jsonl');
    const ilk = ['Arşivdeki NİL dosyasına asla dokunma.', 'Dosya doğrulaması için TURKUAZ yöntemini seçtim.',
      'Salı günü MERKEZ deposuna üç paket geldi.', 'İlk inceleme bitti.', 'Renk tercihim: YEŞİL olsun.', 'Planı buna göre yazacağım.'];
    for (let tur = 1; tur <= 20; tur++) {
      const mesajlar = tur === 1 ? ilk : ['Raporun bir sonraki bölümünü aç.', 'Devam ediyorum.'];
      if (tur === 3) mesajlar.push('Renk tercihim değişti: MOR olsun.', 'Son tercihi kaydettim.');
      for (let i = 0; i < 4; i++) mesajlar.push('Bölüm ' + tur + '/' + i + ' ayrı kalsın.', 'Adım ' + tur + '/' + i + ' için kontrol yapacağım.');
      fs.writeFileSync(yol, mesajlar.map((m, i) => satir(tip, i % 2 ? 'assistant' : 'user', m, 30 * tur + i)).join('\n') + '\n');
      O.durumYaz(sid, 'auto', tip === 'claude' ? O.dokumTopla(yol) : C.topla(yol));
      const v = O.durumOku(sid);
      const metin = tip === 'claude' ? [1,2,3].map(i => O.parcaMetni(i, v, sid)).join('\n') : C.geriBasimMetni(v, sid);
      const md = fs.readFileSync(O.durumDosyalari(sid).md, 'utf8');
      for (const isaret of ['NİL', 'TURKUAZ', 'MERKEZ', tur < 3 ? 'YEŞİL' : 'MOR']) {
        assert.ok(md.includes(isaret), 'arşiv ' + tur + ' ' + isaret);
        assert.ok(metin.includes(isaret), 'bağlam ' + tur + ' ' + isaret);
      }
      if (tur >= 3) assert.doesNotMatch(metin, /YEŞİL/);
      assert.ok(v.iz.kararlar.length <= 120 && v.iz.asistanKararlar.length <= 40);
      assert.doesNotMatch(JSON.stringify(v.iz.kararlar), /TURKUAZ|MERKEZ/);
      assert.doesNotMatch(JSON.stringify(v.iz.asistanKararlar), /NİL|MERKEZ/);
      if (tip === 'codex') assert.ok(Buffer.byteLength(metin) <= C.EK_BAGLAM_BAYT_GUVENLI);
    }
    assert.equal(fs.readdirSync(O.durumDosyalari(sid).dizin).filter(s => /^son-mesajlar-.*json$/.test(s)).length, 5);
  });
}

test('Düzeltme ve iptal korunur. Alıntı, kod, eş oturum ve parola taşınmaz', () => {
  const sid = 'kisit';
  const mesajlar = ['Hayır.', 'Vazgeçtim.', 'İptal.', '> ALINTI geldi.', '~~~\nKOD asla değişmesin.\n~~~',
    'Dün parola password=Example12345678 kaydedildi.'].map((metin, i) => ({ zaman: String(i), metin }));
  mesajlar.push({ es: 'başka', metin: 'YABANCI alan kesinlikle korunmalı.' });
  const a = O.durumYaz(sid, 'manual', { mesajlar, skiller: [] });
  assert.doesNotMatch(JSON.stringify(a.iz), /KOD|YABANCI|ALINTI|Example12345678/);
  assert.match(JSON.stringify(a.iz.kararlar), /Hayır/);
  assert.match(JSON.stringify(a.iz.kararlar), /Vazgeçtim/);
  assert.deepEqual(O.kararCumleleri('İptal. İptal ettim.'), ['İptal.', 'İptal ettim.']);
  assert.deepEqual(O.kararCumleleri('Renk tercihim: mavi. Renk tercihim: beyaz.'), ['Renk tercihim: beyaz.']);
  assert.doesNotMatch(fs.readFileSync(O.durumDosyalari(sid).md, 'utf8'), /Example12345678/);
});

test('Son kayıttan sonraki kullanıcı düzeltmesini eski durum gizleyemez', () => {
  const sid = 'duzeltme'; const yol = path.join(kok, sid + '.jsonl');
  fs.writeFileSync(yol, satir('codex','user','Renk tercihim: LACİVERT olsun.', 1) + '\n');
  O.durumYaz(sid, 'auto', C.topla(yol));
  fs.writeFileSync(yol, satir('codex','user','Renk tercihim: BEYAZ olsun.', 2) + '\n');
  const g = C.durumHazirla({session_id: sid}, yol);
  assert.match(g.mesajlar[0].metin, /BEYAZ/);
  assert.doesNotMatch(JSON.stringify(g.iz), /LACİVERT/);
});

test('Aynı UTC günü kısa, gece yarısı ve farklı saat dilimi tam kalır', () => {
  const t = '2026-03-10T12:09:00.025Z';
  assert.equal(O.kisaZaman(t, t), '12:09:00.025Z');
  assert.equal(O.kisaZaman(t, '2026-03-11T00:00:00.025Z'), t);
  assert.equal(O.kisaZaman(t, '2026-03-10T14:00:00+02:00'), t);
});

test('Codex | aynı oturumda tam içerik iki kayıtta da varsa yalnız eksik mesaj geri gelir', () => {
  const sid = 'esleme'; const yol = path.join(kok, sid + '.jsonl');
  const metin = 'Arşiv için LİMON kararını koru.';
  fs.writeFileSync(yol, [satir('codex','user',metin, 1),satir('codex','user','Hâlâ eksik olan KİRAZ mesajı.', 2),
    satir('codex','assistant','Son kontrol için ELMA aracını seçtim.', 3)].join('\n') + '\n');
  const kayit = O.durumYaz(sid, 'auto', C.topla(yol));
  const olay = {type:'compacted', timestamp: new Date().toISOString(), payload:{
    replacement_history: [{type:'message',role:'user',content:[{type:'input_text',text:metin+'\n'}]}],
    retained_context: {incomplete:false, user_messages_incomplete:false, message_retention:{thread_id:sid},
      user_messages:[{text:metin,complete:true}]}
  }};
  fs.appendFileSync(yol, JSON.stringify(olay)+'\n');
  const v = C.durumHazirla({session_id:sid},yol);
  assert.equal(v.zaten, 1);
  const metin2 = C.geriBasimMetni(v,sid);
  assert.doesNotMatch(metin2,/LİMON/);
  assert.match(metin2,/KİRAZ/);
  assert.match(metin2,/ELMA/);
  assert.equal(O.durumOku(sid).mesajlar.length, 2);
  for (const degistir of [
    p => {p.replacement_history[0].role = 'assistant';},
    p => {p.replacement_history[0].content[0].text = 'Alıntı ' + metin;},
    p => {p.retained_context.user_messages[0].complete = false;},
    p => {p.retained_context.message_retention.thread_id = 'yanlis';},
    p => {p.retained_context.user_messages_incomplete = true;},
    p => {p.retained_context.user_messages.push(p.retained_context.user_messages[0]);},
    p => {delete p.replacement_history;}
  ]) {
    const kopya = structuredClone(olay);
    degistir(kopya.payload);
    assert.equal(C.korunanMesajlariAyikla(kayit, sid, kopya),kayit);
  }
  assert.equal(C.korunanMesajlariAyikla(kayit, sid, {...olay,timestamp:'2001-01-01'}), kayit);
});

test('Yalnız asistanın önceki sözü kalsa da atlanmaz', () => {
  const v = { mesajlar: [], skiller: [], zaten: 2, iz: {soz: [{ metin: 'Yarın teslim edeceğim.' }]} };
  assert.match(C.geriBasimMetni(v,'tek'),/Yarın teslim edeceğim/);
});

test('Dar yerde gün başlığı atılırsa eski saat yeni güne bağlanmaz', () => {
  const kararlar = [
    { zaman: '2026-03-16T00:01:00Z', metin: 'Güncel ayar kalacak.' },
    { zaman: '2026-03-15T20:01:00Z', metin: 'Eski ayrıntı ' + 'a'.repeat(250) },
    { zaman: '2026-03-15T17:01:00Z', metin: 'Şuraya asla dokunma.' }
  ];
  const metin = O.izMetni({ kararlar }, 370);
  assert.doesNotMatch(metin, /Eski ayrıntı/);
  assert.match(metin, /2026-03-15T17:01:00Z/);
});
