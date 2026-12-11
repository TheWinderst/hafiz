import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { Asama } from '../types/index'

const BASLANGIC = Date.parse('2026-01-01T10:00:00Z')
const MESAJ = { role: 'user' as const, text: 'Bir mesaj', toolUses: [] }
const KISALT = { trigger: 'manual' as const, messages: [MESAJ] }
const PANE = { plugin: 'hafiz-defter', component: 'Pane', requestId: 'defter' } as const
const KOMUT = { command: 'defter', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 150 } } as const
const ILK_KARAR = 'Karar: bu satır  aynı kalsın.'
const BASLADI: Asama = { asama: 'basladi', olay: 'ilk-olay', ts: new Date(BASLANGIC).toISOString() }
const BITTI: Asama = {
  ...BASLADI, asama: 'bitti', ts: new Date(BASLANGIC + 98000).toISOString(),
  kalemler: { kullaniciKarar: 2, asistanKarar: 1, sonMesaj: 20, isler: 1, ozet: true },
  karne: { gecen: 62, ortanca10: 70, son10: [78, 62] },
  sonuc: { sureSn: 98, kararlar: [ILK_KARAR, 'Eski karar.'], asistanKararlari: ['Raporu yazacağım.'] },
}

function hazirla(on: Parameters<typeof mock.clock>[0], ilkDosya?: Asama, klasor = 'compact-durum') {
  const saat = mock.clock(on, { now: BASLANGIC })
  let dosya = ilkDosya
  let bitir: () => void = () => {}
  let acik = false
  const acilanlar: string[] = []
  const kapananlar: string[] = []
  on('env.get', (_, e) => ({ value: e.name === 'HOME' ? '/home/deneme' : undefined }))
  on('session.id', () => ({ value: 'sinama' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('fs.read', (_, e) => ({ value: dosya && e.path.endsWith(`/${klasor}/sinama/asama.json`) ? JSON.stringify(dosya) : '' }))
  on('ui.open', (_, e) => { acilanlar.push(e.id); acik = true; return { value: { isPlaced: true } } })
  on('ui.close', (_, e) => { kapananlar.push(e.id); return { value: undefined } })
  on('session.compact', () => new Promise(coz => { bitir = () => coz({ messages: [MESAJ] }) }))
  return {
    saat, acilanlar, kapananlar, bitir: () => bitir(), yaz: (a: Asama) => { dosya = a },
    panelAcik: () => acik, yuzeyKapat: () => { acik = false },
  }
}

async function bak($: Engine, surface: 'terminal' | 'desktop' = 'terminal') {
  const props = { title: 'Hafız defteri', isFocused: false, bodyColumns: 42, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} } as const
  const ui = await $.ui.mount({ ...PANE, surface, props })
  const metinler = await ui.findAll({ type: 'Text' })
  await ui.unmount()
  return { metinler, metin: metinler.map(m => m.text) }
}

for (const yuzey of ['terminal', 'desktop'] as const) {
  test(`${yuzey}: başlangıçta panel ve amber sayaç açılır, kaydedilen kalemler tik alır`, async ($, on) => {
    const h = hazirla(on, BASLADI, yuzey === 'desktop' ? 'hafiz-durum' : 'compact-durum')
    const devam = $.session.compact(KISALT)
    await h.saat.settle()
    expect(h.acilanlar).toEqual(['defter'])
    const ilk = await bak($, yuzey)
    expect(ilk.metin).toContain('Hafız defteri')
    expect(ilk.metinler.find(m => m.text === '0:00')?.props.color).toBe('#EF9F27')
    expect(ilk.metin.filter(m => m === '○')).toHaveLength(5)
    h.yaz({ ...BASLADI, kalemler: { kullaniciKarar: 2, asistanKarar: 0, sonMesaj: false, isler: 1, ozet: false } })
    await h.saat.advance(2000)
    const sonra = (await bak($, yuzey)).metin
    expect(sonra.filter(m => m === '✓')).toHaveLength(3)
    expect(sonra).toContain('Senin kararların · 2 cümle, birebir')
    expect(sonra).toContain('Benim kararlarım · 0 karar')
    expect(sonra).toContain('Süren işler · 1 işçi, kimlikleriyle')
    expect(sonra).toContain('0:02')
    h.bitir()
    await devam
  })
}

test('bitişte kararlar, özet tiki ve süre karnesi görünür, panel açık kalır', async ($, on) => {
  const h = hazirla(on, BASLADI)
  const devam = $.session.compact(KISALT)
  await h.saat.advance(98000)
  h.bitir()
  expect(await devam).toEqual({ messages: [MESAJ] })
  h.yaz(BITTI)
  await h.saat.advance(2000)
  const { metin, metinler } = await bak($)
  expect(metin.filter(m => m === '✓')).toHaveLength(5)
  expect(metin).toContain(ILK_KARAR)
  expect(metin.indexOf(ILK_KARAR)).toBeLessThan(metin.indexOf('Eski karar.'))
  expect(metin).toContain('Raporu yazacağım.')
  expect(metin).toContain('Geçen sefer 1:02 · son 10 ortanca 1:10')
  expect(metinler.find(m => m.text === '1:38')?.props.color).toBe('#5DCAA5')
  const cubuk = metinler.filter(m => /^[▁▂▃▄▅▆▇█]$/.test(String(m.text)))
  expect(cubuk).toHaveLength(3)
  expect(cubuk.at(-1)?.props.color).toBe('#5DCAA5')
  await h.saat.advance(30000)
  expect(h.kapananlar).toEqual([])
  expect((await bak($)).metin).toContain('1:38')
})

test('eski bitiş kaydı yeni kısaltmaya taşınmaz', async ($, on) => {
  const h = hazirla(on, { ...BITTI, ts: new Date(BASLANGIC - 2000).toISOString() })
  const devam = $.session.compact(KISALT)
  await h.saat.advance(1000)
  expect((await bak($)).metin.filter(m => m === '○')).toHaveLength(5)
  h.bitir()
  await devam
  await h.saat.advance(25000)
  const { metin } = await bak($)
  expect(metin).toContain('0:01')
  expect(metin).not.toContain('1:38')
  expect(metin).not.toContain('Raporu yazacağım.')
})

test('eski aşama sonucu okunur, geçmiş süre yoksa karne satırı gizlenir', async ($, on) => {
  const h = hazirla(on, BASLADI)
  const devam = $.session.compact(KISALT)
  await h.saat.advance(1000)
  h.yaz({ ...BASLADI, asama: 'bitti', sonuc: { sureSn: 1, kullaniciKarar: 3, kullaniciMesaj: 5 } })
  h.bitir()
  await devam
  const { metin } = await bak($)
  expect(metin).toContain('Senin kararların · 3 cümle, birebir')
  expect(metin.some(m => String(m).startsWith('Geçen sefer'))).toBe(false)
})

test('/defter oturumun son kaydını açar ve paneli yeniden çağırır', async ($, on) => {
  const h = hazirla(on, BITTI)
  await $.session.start({ cwd: '/work', surface: 'terminal', isInteractive: true })
  await $.command.run(KOMUT)
  expect(h.panelAcik()).toBe(true)
  expect((await bak($)).metin).toContain('Raporu yazacağım.')
  h.yuzeyKapat()
  await $.command.run(KOMUT)
  expect(h.acilanlar).toEqual(['defter', 'defter'])
  expect(h.panelAcik()).toBe(true)
})
