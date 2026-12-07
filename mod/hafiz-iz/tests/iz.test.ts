import { expect, mock, test } from 'claude-code/testing'

const COMPOSE = { model: 'm', promptModel: 'm', surfaces: [], tools: [], outputStyle: null, traits: [] } as const
const MESAJ = { role: 'user' as const, text: 'özet', toolUses: [] }
const KISALT = { trigger: 'manual' as const, messages: [MESAJ] }

// Motorun yerini tutan alt kancalar: istem, araç ve compact olduğu gibi geçer.
// Test `$.state` okuyamaz; izin güncel değeri, alt kancanın gördüğü son state.set'ten okunur.
function hazirla(on: any, aracReddet = false, etiket?: unknown) {
  mock.clock(on)
  const yazimlar: any[] = []
  let guncel: any
  on('state.set', (_: any, e: any, next: any) => {
    yazimlar.push({ key: e.key, lasts: e.lasts })
    guncel = e.value
    return next(e)
  })
  on('env.get', (_: any, e: any) => ({ value: e.name === 'HAFIZ_KULLANICI_ETIKETI' ? etiket : undefined }))
  on('prompt.submit', (_: any, e: any) => ({ text: e.text }))
  on('tool.call', () => (aracReddet ? { deny: 'yasak' } : { result: {} }))
  on('session.compact', () => ({ messages: [MESAJ] }))
  on('prompt.compose', () => ({ sections: [{ id: 'taban', text: 'taban metin', scope: 'shared' }] }))
  return { yazimlar, iz: () => guncel }
}

const yaz = ($: any, text: string) => $.prompt.submit({ text })
const plan = ($: any, girdi: Record<string, unknown>) => $.tool.call({ tool: 'mcp__ccd_turn__update_plan', ...girdi })
const durumlar = (v: any) => v.plan.map((m: any) => m.status)

test('prompt.submit ekler, metni değiştirmez ve 12 mesajda keser', async ($, on) => {
  const { iz } = hazirla(on)
  for (let i = 1; i <= 14; i++) expect((await yaz($, `mesaj ${i}`)).text).toBe(`mesaj ${i}`)
  const v = iz()
  expect(v.mesajlar.length).toBe(12)
  expect(v.mesajlar[0].metin).toBe('mesaj 3')
  expect(v.mesajlar[11].metin).toBe('mesaj 14')
  expect(typeof v.mesajlar[0].zaman).toBe('number')
})

test('boş ve / ile başlayan metin atlanır, uzun metin 1500 karaktere kırpılır', async ($, on) => {
  const { iz } = hazirla(on)
  for (const t of ['', '   ', '/compact', '/review şunu']) expect((await yaz($, t)).text).toBe(t)
  expect(iz()).toBeUndefined()
  await yaz($, 'a'.repeat(2000))
  expect(iz().mesajlar[0].metin.length).toBe(1500)
})

test('alt ajanın istemi ve bilinen sır kalıpları iz\'e girmez', async ($, on) => {
  const { iz } = hazirla(on)
  await $.prompt.submit({ text: 'alt ajan', agentId: 'a1' } as any)
  expect(iz()).toBeUndefined()
  await yaz($, 'şu anahtar sk-abcdefghijklmnopqrstuv1234 ve password: hunter2 kalsın')
  const metin = iz().mesajlar[0].metin
  expect(metin).not.toContain('sk-abcdefghijkl')
  expect(metin).not.toContain('hunter2')
  expect(metin).toContain('[gizli]')
})

test('update_plan: items listeyi yerine koyar', async ($, on) => {
  const { iz } = hazirla(on)
  await plan($, { items: [{ content: 'bir', status: 'in_progress' }, { content: 'iki', status: 'pending' }, { content: 'üç', status: 'pending' }] })
  expect(iz().plan).toEqual([
    { content: 'bir', status: 'in_progress' }, { content: 'iki', status: 'pending' }, { content: 'üç', status: 'pending' },
  ])
  await plan($, { items: [{ content: 'yeni', status: 'pending' }] })
  expect(iz().plan).toEqual([{ content: 'yeni', status: 'pending' }])
})

test('update_plan: advance, done ve start', async ($, on) => {
  const { iz } = hazirla(on)
  await plan($, { items: [{ content: 'a', status: 'in_progress' }, { content: 'b', status: 'pending' }, { content: 'c', status: 'pending' }, { content: 'd', status: 'pending' }] })
  await plan($, { advance: true })
  expect(durumlar(iz())).toEqual(['completed', 'in_progress', 'pending', 'pending'])
  await plan($, { done: [2, 3] })
  expect(durumlar(iz())).toEqual(['completed', 'completed', 'completed', 'pending'])
  await plan($, { start: 4 })
  expect(durumlar(iz())).toEqual(['completed', 'completed', 'completed', 'in_progress'])
  await plan($, { advance: true })
  expect(durumlar(iz())).toEqual(['completed', 'completed', 'completed', 'completed'])
  await plan($, { done: [9, 0] }) // aralık dışı numara bir şeyi bozmaz
  expect(durumlar(iz())).toEqual(['completed', 'completed', 'completed', 'completed'])
})

test('TodoWrite listesi plan olur; araç sonucu aynen döner; alt ajanın çağrısı sayılmaz', async ($, on) => {
  const { iz } = hazirla(on)
  const sonuc = await $.tool.call({ tool: 'TodoWrite', todos: [
    { content: 'x', status: 'completed', activeForm: 'x yapılıyor' }, { content: 'y', status: 'pending', activeForm: 'y yapılıyor' },
  ] })
  expect(sonuc.result).toEqual({})
  expect(iz().plan).toEqual([{ content: 'x', status: 'completed' }, { content: 'y', status: 'pending' }])
  await $.tool.call({ tool: 'TodoWrite', todos: [{ content: 'z', status: 'pending', activeForm: 'z' }], agentId: 'a1' })
  expect(iz().plan.length).toBe(2)
})

test('Agent ve start_session işi eklenir, son 10 kalır', async ($, on) => {
  const { iz } = hazirla(on)
  await $.tool.call({ tool: 'Agent', description: 'kod tara', prompt: 'ayrıntı', subagent_type: 'Explore' })
  await $.tool.call({ tool: 'mcp__ccd_session__start_session', title: 'yan oturum', prompt: 'x' })
  const v = iz()
  expect(v.isler.map((i: any) => [i.ad, i.arac])).toEqual([['kod tara', 'Agent'], ['yan oturum', 'oturum']])
  for (let i = 1; i <= 12; i++) await $.tool.call({ tool: 'Agent', description: `iş ${i}`, prompt: 'p' })
  const son = iz().isler
  expect(son.length).toBe(10)
  expect(son[0].ad).toBe('iş 3')
  expect(son[9].ad).toBe('iş 12')
})

test('reddedilen araç çağrısı izi değiştirmez, sonuç aynen döner', async ($, on) => {
  const { iz } = hazirla(on, true)
  const sonuc = await $.tool.call({ tool: 'Agent', description: 'reddedilen', prompt: 'p' })
  expect(JSON.stringify(sonuc)).toContain('yasak')
  expect(iz()).toBeUndefined()
})

test('prompt.compose compact öncesi bölüm eklemez, sonrası en sona session bölümü ekler', async ($, on) => {
  const { iz } = hazirla(on)
  await yaz($, 'ilk mesaj')
  await plan($, { items: [{ content: 'bitti', status: 'completed' }, { content: 'sürüyor', status: 'in_progress' }, { content: 'bekliyor', status: 'pending' }] })
  await $.tool.call({ tool: 'Agent', description: 'tarama işi', prompt: 'p' })

  const once = await $.prompt.compose(COMPOSE)
  expect(once.sections.map((s: any) => s.id)).toEqual(['taban'])

  await $.session.compact(KISALT)
  expect(iz().compactSayisi).toBe(1)
  const sonra = await $.prompt.compose(COMPOSE)
  expect(sonra.sections.length).toBe(2)
  const son = sonra.sections.at(-1)!
  expect(son.scope).toBe('session')
  expect(son.text).toContain('SÜREN İŞİN İZİ (hafiz-iz modu; konuşmaya bağlı, geri sarma ve fork ile doğru kalır)')
  expect(son.text).toContain('[x] bitti')
  expect(son.text).toContain('[>] sürüyor')
  expect(son.text).toContain('[ ] bekliyor')
  expect(son.text).toContain('ilk mesaj')
  expect(son.text).toContain('tarama işi')
})

test('compose: kullanıcı mesajları yeni → eski dizilir, toplam 8000 karakteri aşmaz, en eskiler düşer', async ($, on) => {
  const { iz } = hazirla(on)
  for (let i = 1; i <= 12; i++) await yaz($, `M${String(i).padStart(2, '0')} ` + 'k'.repeat(1400))
  await $.session.compact(KISALT)
  const son = (await $.prompt.compose(COMPOSE)).sections.at(-1)!
  expect(son.text.length).toBeLessThanOrEqual(8000)
  expect(son.text).toContain('M12 ')
  expect(son.text).not.toContain('M01 ')
  expect(son.text.indexOf('M12 ')).toBeLessThan(son.text.indexOf('M11 '))
  expect(son.text).toMatch(/- \d{4}-\d{2}-\d{2}T\S+Z M12 /)
})

test('compose: etiket ayarsızsa nötr başlık gelir', async ($, on) => {
  const ayarsiz = hazirla(on)
  await yaz($, 'ilk mesaj')
  await $.session.compact(KISALT)
  const notr = (await $.prompt.compose(COMPOSE)).sections.at(-1)!.text
  expect(notr).toContain('Kullanıcının son mesajları (yeni → eski):')
  expect(notr).not.toContain('Son mesajlar (')
  expect(ayarsiz.iz().compactSayisi).toBe(1)
})

test('compose: etiket ayarlıysa başlıkta görünür, temizlenir ve 60 karaktere kesilir', async ($, on) => {
  hazirla(on, false, '  Ayşe   Yılmaz ' + 'x'.repeat(100))
  await yaz($, 'ilk mesaj')
  await $.session.compact(KISALT)
  const metin = (await $.prompt.compose(COMPOSE)).sections.at(-1)!.text
  const baslik = metin.split('\n').find((s: string) => s.startsWith('Son mesajlar ('))!
  expect(baslik.startsWith('Son mesajlar (Ayşe Yılmaz x')).toBe(true)
  expect(baslik.endsWith('; yeni → eski):')).toBe(true)
  expect(baslik.length).toBe('Son mesajlar ('.length + 60 + '; yeni → eski):'.length)
  expect(metin).not.toContain('Kullanıcının son mesajları')
})

test('compose: boş etiket nötr başlığa döner', async ($, on) => {
  hazirla(on, false, '   ')
  await yaz($, 'ilk mesaj')
  await $.session.compact(KISALT)
  expect((await $.prompt.compose(COMPOSE)).sections.at(-1)!.text).toContain('Kullanıcının son mesajları (yeni → eski):')
})

test('compact sonrası boş iz sistem istemine bir şey eklemez; alt ajan compact\'ı sayılmaz', async ($, on) => {
  const { iz } = hazirla(on)
  await $.session.compact(KISALT)
  expect((await $.prompt.compose(COMPOSE)).sections.map((s: any) => s.id)).toEqual(['taban'])
  await $.session.compact({ ...KISALT, agentId: 'a1' } as any)
  expect(iz().compactSayisi).toBe(1)
})

test('her durum yazımı lasts: "transcript" ile gider', async ($, on) => {
  const { yazimlar } = hazirla(on)
  await yaz($, 'merhaba')
  await plan($, { items: [{ content: 'a', status: 'pending' }] })
  await $.tool.call({ tool: 'Agent', description: 'iş', prompt: 'p' })
  await $.session.compact(KISALT)
  expect(yazimlar.length).toBe(4)
  for (const y of yazimlar) expect(y).toEqual({ key: 'iz', lasts: 'transcript' })
})
