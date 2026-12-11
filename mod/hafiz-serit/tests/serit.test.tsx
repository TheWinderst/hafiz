import { expect, mock, test } from 'claude-code/testing'

const MESAJ = { role: 'user' as const, text: 'özet', toolUses: [] }
const KISALT = { trigger: 'manual' as const, messages: [MESAJ] }
const PROPS = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns: 100, scroll: { offset: 0, bodyRows: 20 }, view: {} } as const

type Ayar = {
  /** asama.json içeriği; undefined ise dosya yok */
  dosya?: () => object | undefined
  /** true ise compact hata verir */
  hata?: boolean
  /** true ise compact { skip } döner */
  atla?: boolean
  baslangic?: number
}

function hazirla(on: any, ayar: Ayar = {}) {
  const saat = mock.clock(on, ayar.baslangic === undefined ? undefined : { now: ayar.baslangic })
  const yazimlar: { key: string; value: unknown }[] = []
  let bitir: () => void = () => {}
  let patla: () => void = () => {}
  const sonuc = { messages: [MESAJ] }
  // Durumu deneme motoru kendi tutar; burada yalnız yazımları sayıyoruz.
  on('state.set', (_: any, e: any, next: any) => {
    yazimlar.push({ key: e.key, value: e.value })
    return next(e)
  })
  on('env.get', () => ({ value: '/home/deneme' }))
  on('session.id', () => ({ value: 'sinama' }))
  on('fs.read', () => {
    const d = ayar.dosya?.()
    // Dosya yoksa okuma boş metin döner; ayrıştırma bozulur, mod 100 sn varsayar.
    return { value: d === undefined ? '' : JSON.stringify(d) }
  })
  on('session.compact', () => new Promise((cozul, reddet) => {
    bitir = () => (ayar.atla ? cozul({ skip: 'deneme' }) : cozul(sonuc))
    patla = () => reddet(new Error('compact patladı'))
  }))
  on('ui.render', ($: any, e: any) => $.ui.resolve(e).Text({ children: 'Diğer çizim' }))
  return { saat, yazimlar, sonuc, bitir: () => bitir(), patla: () => patla() }
}

// Her çizimde yeniden bağlar: o anki durumu okur, metinleri döndürür.
async function bak($: any, yuzey = 'terminal') {
  const ui = await $.ui.mount({ plugin: 'hafiz-serit', component: 'AbovePrompt', surface: yuzey, props: PROPS })
  // Text'in anahtarı olmaz: kelimesiyle bulunur. Boş sağ metin çizilmeyebilir, o zaman '' sayılır.
  const metinler = (await ui.findAll({ type: 'Text' })) as any[]
  const sol = metinler.find((m) => /^(Hafız topluyor|Toplandı|Toplanamadı)/.test(String(m.text)))
  const sag = metinler.find((m) => m !== sol && m.text !== '● ' && m.text !== 'Diğer çizim')
  const diger = await ui.find({ type: 'Text', text: 'Diğer çizim' })
  await ui.unmount()
  return { sol: sol?.text as string | undefined, renk: sol?.props.color as string | undefined, sag: sol ? (String(sag?.text ?? '')) : undefined, diger: !!diger }
}

const BITTI_TS = Date.parse('2026-12-11T10:00:00Z')
// Bu sıkıştırma bitiş anından 98 sn önce başlamış sayılır; kayıt tam bu sıkıştırmanın.
const T0 = BITTI_TS - 98_000
const BITTI = { asama: 'bitti', ts: '2026-12-11T10:00:00Z', beklenenSn: 100, sonuc: { sureSn: 98, kullaniciMesaj: 8, asistanMesaj: 12, kullaniciKarar: 4, asistanKarar: 6 } }

for (const yuzey of ['terminal', 'desktop', 'mobile', 'vscode']) {
  test(`(a) ${yuzey}: compact başlayınca şerit metni ve süre biçimi`, async ($, on) => {
    const h = hazirla(on)
    const p = $.session.compact(KISALT as any)
    await h.saat.settle()
    let r = await bak($, yuzey)
    expect(r.sol).toBe('Hafız topluyor')
    expect(r.sag).toBe('0:00 / ~1:40')
    expect(r.renk).toBe('warning')
    expect(r.diger).toBe(true)
    await h.saat.advance(42_000)
    r = await bak($, yuzey)
    expect(r.sag).toBe('0:42 / ~1:40')
    h.bitir()
    await p
  })
}

test('(a) precompute ve alt ajan sıkıştırmasında şerit yok', async ($, on) => {
  const h = hazirla(on)
  const p1 = $.session.compact({ ...KISALT, trigger: 'precompute' } as any)
  await h.saat.advance(3000)
  expect((await bak($)).sol).toBeUndefined()
  h.bitir()
  await p1
  const p2 = $.session.compact({ ...KISALT, agentId: 'a1' } as any)
  await h.saat.advance(3000)
  expect((await bak($)).sol).toBeUndefined()
  h.bitir()
  await p2
})

test('(b) asama.json yokken beklenen süre 100, varken dosyadaki değer', async ($, on) => {
  const yok = hazirla(on)
  const p = $.session.compact(KISALT as any)
  await yok.saat.settle()
  expect((await bak($)).sag).toBe('0:00 / ~1:40')
  yok.bitir()
  await p
})

test('(b) dosyada beklenenSn varsa o kullanılır', async ($, on) => {
  const h = hazirla(on, { dosya: () => ({ asama: 'basladi', beklenenSn: 150 }) })
  const p = $.session.compact(KISALT as any)
  await h.saat.settle()
  expect((await bak($)).sag).toBe('0:00 / ~2:30')
  h.bitir()
  await p
})

test('(b) dosyada beklenenSn bozuksa ya da alan yoksa 100', async ($, on) => {
  const h = hazirla(on, { dosya: () => ({ asama: 'basladi', beklenenSn: 'çok' }) })
  const p = $.session.compact(KISALT as any)
  await h.saat.settle()
  expect((await bak($)).sag).toBe('0:00 / ~1:40')
  h.bitir()
  await p
})

test('(b) beklenen süre aşılınca "biraz uzun sürdü", şerit kaybolmaz', async ($, on) => {
  const h = hazirla(on)
  const p = $.session.compact(KISALT as any)
  await h.saat.advance(101_000)
  const r = await bak($)
  expect(r.sol).toBe('Hafız topluyor')
  expect(r.sag).toBe('1:41 / biraz uzun sürdü')
  expect(r.sag).not.toContain('~')
  h.bitir()
  await p
})

test('(c) bitince "Toplandı" ve süre; sonuç yoksa özet yok', async ($, on) => {
  const h = hazirla(on)
  const p = $.session.compact(KISALT as any)
  await h.saat.advance(98_000)
  h.bitir()
  expect(await p).toEqual(h.sonuc)
  await h.saat.settle()
  const r = await bak($)
  expect(r.sol).toBe('Toplandı · 1:38')
  expect(r.renk).toBe('success')
  expect(r.sag).toBe('')
})

test('(c) dosya bittiyse sayılar yazılır', async ($, on) => {
  const h = hazirla(on, { dosya: () => BITTI, baslangic: T0 })
  const p = $.session.compact(KISALT as any)
  await h.saat.advance(98_000)
  h.bitir()
  await p
  await h.saat.advance(1000)
  const r = await bak($)
  expect(r.sol).toBe('Toplandı · 1:38')
  expect(r.sag).toBe('20 mesaj, 4 kararın, 6 kararım yerinde')
})

test('(c) kısaltılan uzun mesaj varsa şeritte söylenir', async ($, on) => {
  const kayit = { ...BITTI, sonuc: { ...BITTI.sonuc, kirpikMesaj: 2 } }
  const h = hazirla(on, { dosya: () => kayit, baslangic: T0 })
  const p = $.session.compact(KISALT as any)
  await h.saat.advance(98_000)
  h.bitir()
  await p
  await h.saat.advance(1000)
  expect((await bak($)).sag).toBe('20 mesaj, 4 kararın, 6 kararım yerinde, 2 uzun mesaj kısaltıldı')
})

test('(c) dosya birkaç saniye sonra yazılırsa o da yakalanır', async ($, on) => {
  let yazildi = false
  const h = hazirla(on, { dosya: () => (yazildi ? BITTI : undefined) })
  const p = $.session.compact(KISALT as any)
  await h.saat.advance(98_000)
  h.bitir()
  await p
  await h.saat.advance(2000)
  expect((await bak($)).sag).toBe('')
  yazildi = true
  await h.saat.advance(3000)
  expect((await bak($)).sag).toBe('20 mesaj, 4 kararın, 6 kararım yerinde')
})

test('(c) alan eksikse o parça yazılmaz, sayı uydurulmaz', async ($, on) => {
  const h = hazirla(on, { dosya: () => ({ asama: 'bitti', sonuc: { kullaniciKarar: 4 } }) })
  const p = $.session.compact(KISALT as any)
  await h.saat.advance(5000)
  h.bitir()
  await p
  await h.saat.advance(1000)
  const r = await bak($)
  expect(r.sag).toBe('4 kararın')
  expect(r.sag).not.toContain('mesaj')
  expect(r.sag).not.toContain('yerinde')
})

test('(c) eski tarihli "bitti" kaydı varken şerit sayıları yazmıyor', async ($, on) => {
  // Kayıt bu sıkıştırmanın başlangıcından bir saat eski: önceki sıkıştırmanın.
  const h = hazirla(on, { dosya: () => BITTI, baslangic: BITTI_TS + 3_600_000 })
  const p = $.session.compact(KISALT as any)
  await h.saat.advance(30_000)
  h.bitir()
  await p
  await h.saat.advance(2000)
  const r = await bak($)
  expect(r.sol).toBe('Toplandı · 0:30')
  expect(r.sag).toBe('')
})

test('(c) olay alanı varsa ts yerine o bakılır: eskiyse sayı yok, güncelse sayı var', async ($, on) => {
  const eskiOlay = { ...BITTI, ts: new Date(T0 + 50_000).toISOString(), olay: new Date(T0 - 600_000).toISOString() }
  const eski = hazirla(on, { dosya: () => eskiOlay, baslangic: T0 })
  const p1 = $.session.compact(KISALT as any)
  await eski.saat.advance(98_000)
  eski.bitir()
  await p1
  await eski.saat.advance(2000)
  expect((await bak($)).sag).toBe('')
})

test('(c) olay güncelse ts eski olsa da sayılar yazılır', async ($, on) => {
  const yeniOlay = { ...BITTI, ts: new Date(T0 - 600_000).toISOString(), olay: new Date(T0 + 1000).toISOString() }
  const h = hazirla(on, { dosya: () => yeniOlay, baslangic: T0 })
  const p = $.session.compact(KISALT as any)
  await h.saat.advance(98_000)
  h.bitir()
  await p
  await h.saat.advance(2000)
  expect((await bak($)).sag).toBe('20 mesaj, 4 kararın, 6 kararım yerinde')
})

test('(b) 15 dakikadan eski "basladi" kaydının beklenenSn değeri yine kullanılır, süre kendi saatinden', async ($, on) => {
  const eskiBasladi = { asama: 'basladi', ts: new Date(T0 - 20 * 60_000).toISOString(), beklenenSn: 150 }
  const h = hazirla(on, { dosya: () => eskiBasladi, baslangic: T0 })
  const p = $.session.compact(KISALT as any)
  await h.saat.advance(7000)
  expect((await bak($)).sag).toBe('0:07 / ~2:30')
  h.bitir()
  await p
})

test('(d) hata verince "Toplanamadı" ve hata aynen çıkar', async ($, on) => {
  const h = hazirla(on)
  const p = $.session.compact(KISALT as any)
  await h.saat.advance(5000)
  h.patla()
  let hata: any
  try { await p } catch (x) { hata = x }
  expect(hata).toBeTruthy()
  // Motor, hata veren sahte uygulamayı atlayıp kendi hatasını döner; hatanın dışarı çıktığını doğrularız.
  expect(String(hata.message)).toContain('session.compact')
  await h.saat.settle()
  const r = await bak($)
  expect(r.sol).toBe('Toplanamadı')
  expect(r.renk).toBe('error')
  await h.saat.advance(9000)
  expect((await bak($)).sol).toBe('Toplanamadı')
  await h.saat.advance(2000)
  expect((await bak($)).sol).toBeUndefined()
})

test('(d) atlanınca "Toplanamadı", sonuç aynen döner', async ($, on) => {
  const h = hazirla(on, { atla: true })
  const p = $.session.compact(KISALT as any)
  await h.saat.advance(2000)
  h.bitir()
  expect(await p).toEqual({ skip: 'deneme' })
  await h.saat.settle()
  expect((await bak($)).sol).toBe('Toplanamadı')
  await h.saat.advance(11_000)
  expect((await bak($)).sol).toBeUndefined()
})

test('(e) bitişten sonra 20 sn tutar, sonra şerit kapanır ve zamanlayıcı kalmaz', async ($, on) => {
  const h = hazirla(on)
  const p = $.session.compact(KISALT as any)
  await h.saat.advance(10_000)
  h.bitir()
  await p
  await h.saat.advance(19_000)
  expect((await bak($)).sol).toBe('Toplandı · 0:10')
  await h.saat.advance(2000)
  expect((await bak($)).sol).toBeUndefined()
  const yazim = h.yazimlar.length
  await h.saat.advance(30_000)
  expect(h.yazimlar.length).toBe(yazim)
})

test('(e) hata sonrası da zamanlayıcı durur', async ($, on) => {
  const h = hazirla(on)
  const p = $.session.compact(KISALT as any)
  await h.saat.advance(3000)
  h.patla()
  await p.catch(() => {})
  await h.saat.advance(12_000)
  const yazim = h.yazimlar.length
  await h.saat.advance(30_000)
  expect(h.yazimlar.length).toBe(yazim)
  expect((await bak($)).sol).toBeUndefined()
})

test('(e) sürerken süre durmadan akar, bitince sayaç donar', async ($, on) => {
  const h = hazirla(on)
  const p = $.session.compact(KISALT as any)
  await h.saat.advance(7000)
  expect((await bak($)).sag).toBe('0:07 / ~1:40')
  h.bitir()
  await p
  await h.saat.advance(5000)
  expect((await bak($)).sol).toBe('Toplandı · 0:07')
})

test('(f) compact yokken şerit çizilmez, diğer çizim durur', async ($, on) => {
  hazirla(on)
  const r = await bak($)
  expect(r.sol).toBeUndefined()
  expect(r.sag).toBeUndefined()
  expect(r.diger).toBe(true)
})
