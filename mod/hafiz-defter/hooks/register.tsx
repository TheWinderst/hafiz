import type { EngineInterface, Register } from 'claude-code'
import { atom, read, update } from 'claude-code'
import type { Asama, HafizDefter, Kalemler } from '../types/index'

const PANE = 'defter'
const BASLIK = 'Hafız defteri'
const DEFTER = atom({ plugin: 'hafiz-defter', key: 'defter' } as const, null)
const RENK = { zemin: '#151833', metin: '#EEF0FF', ikincil: '#A9AED6', amber: '#EF9F27', turkuaz: '#5DCAA5' }
const CUBUKLAR = '▁▂▃▄▅▆▇█'
const KALEMLER = [
  ['kullaniciKarar', 'Senin kararların', 'birebir'],
  ['asistanKarar', 'Benim kararlarım', ''],
  ['sonMesaj', 'Son 20 mesaj', 'ikimizinki de'],
  ['isler', 'Süren işler', 'kimlikleriyle'],
  ['ozet', 'Özet yazılıyor', 'kısa ve Türkçe'],
] as const

type Takip = { saat?: { cancel(): void }; olay?: string; okuyor?: boolean }
let etkin: Takip | undefined

function sure(saniye: number): string {
  const s = Math.max(0, Math.round(saniye))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function sayi(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0
}

async function asamaOku($: EngineInterface): Promise<Asama | null> {
  try {
    const [home, id, durumDizini] = await Promise.all([
      $.env.get('HOME'), $.session.id(), $.env.get('HAFIZ_DURUM_DIZIN').catch(() => undefined),
    ])
    if (!home || typeof id !== 'string' || !/^[\w-][\w.-]{0,99}$/.test(id) || id.includes('..')) return null

    async function oku(kok: string): Promise<Asama | null> {
      try {
        const metin = await $.fs.read(`${kok}/${id}/asama.json`)
        const a = JSON.parse(String(metin))
        return a?.asama === 'basladi' || a?.asama === 'bitti' ? a : null
      } catch {
        return null
      }
    }

    if (durumDizini === '~') return oku(home)
    if (durumDizini?.startsWith('~/')) return oku(`${home}${durumDizini.slice(1)}`)
    if (durumDizini && /^(?:\/|[A-Za-z]:[\\/]|\\\\)/.test(durumDizini)) return oku(durumDizini)
    const [compact, hafiz] = await Promise.all([oku(`${home}/.claude/compact-durum`), oku(`${home}/.claude/hafiz-durum`)])
    if (!compact || (hafiz && zamanMs(hafiz.ts) > (zamanMs(compact.ts) || 0))) return hafiz
    return compact
  } catch {
    return null
  }
}

function zamanMs(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? (v < 1e11 ? v * 1000 : v) : NaN
  if (typeof v !== 'string' || !v.trim()) return NaN
  return /^\d+$/.test(v.trim()) ? zamanMs(Number(v)) : Date.parse(v)
}

function taze(a: Asama | null, baslangic: number, olay?: string): a is Asama {
  if (!a) return false
  if (olay && a.olay) return a.olay === olay
  // Başlangıç saati okunamadıysa bitmiş kaydın bu compact'a ait olduğu kanıtlanamaz: eski sonuç gösterilmez.
  if (baslangic < 1e12) return a.asama !== 'bitti'
  const olayZamani = zamanMs(a.olay)
  const ts = zamanMs(a.ts)
  // Aynı compact'ın başlangıcı birkaç saniye önce yazılmış olabilir. Bitişin saati ise eski olamaz.
  if (a.asama === 'bitti' && Number.isFinite(ts) && ts < baslangic) return false
  const t = Number.isFinite(olayZamani) ? olayZamani : ts
  return !Number.isFinite(t) || t >= baslangic - 5000
}

function ac($: EngineInterface) {
  return $.ui.open({ id: PANE, title: BASLIK, backgroundColor: RENK.zemin, columns: 42, rows: 14 })
}

function kalemler(a: Asama | null): Kalemler {
  const s = a?.sonuc
  return {
    kullaniciKarar: s?.kullaniciKarar,
    asistanKarar: s?.asistanKarar,
    sonMesaj: sayi(s?.kullaniciMesaj) || sayi(s?.asistanMesaj),
    isler: s?.isSayisi,
    ...a?.kalemler,
  }
}

function kararlar(liste: unknown): string[] {
  return Array.isArray(liste) ? liste.filter(m => typeof m === 'string').slice(0, 12) : []
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    try { await $.command.register({ name: 'defter', description: 'Son kısaltmanın defterini aç' }) } catch {}
    return next(e)
  })

  on('command.run', { command: 'defter' }, async $ => {
    const mevcut = await read($, DEFTER)
    const a = await asamaOku($)
    if (a?.asama === 'bitti' && mevcut?.faz !== 'calisiyor') {
      const gecenSn = sayi(a.sonuc?.sureSn) ? a.sonuc.sureSn : mevcut?.gecenSn ?? 0
      await update($, DEFTER, (): HafizDefter => ({ faz: 'bitti', gecenSn, kayit: a }))
    } else if (!mevcut) {
      return { text: 'Henüz tamamlanmış bir kısaltma yok.' }
    }
    await ac($)
    return { text: '' }
  })

  on('session.compact', async ($, e, next) => {
    if (e.trigger === 'precompute' || e.agentId !== undefined) return next(e)

    const devam = next(e)
    void Promise.resolve(devam).catch(() => {})
    etkin?.saat?.cancel()
    const takip: Takip = {}
    etkin = takip
    let baslangic = 0

    async function izle() {
      if (etkin !== takip || takip.okuyor) return
      takip.okuyor = true
      try {
        const [simdi, a] = await Promise.all([$.clock.now(), asamaOku($)])
        if (etkin !== takip) return
        const kayit = taze(a, baslangic, takip.olay) && a.asama === 'basladi' ? a : null
        if (kayit?.olay) takip.olay = kayit.olay
        const gecenSn = (simdi - baslangic) / 1000
        await update($, DEFTER, (v: HafizDefter | null) => v?.faz === 'calisiyor'
          ? { ...v, gecenSn, kayit: kayit ?? v.kayit } : v)
      } finally {
        takip.okuyor = false
      }
    }

    async function sonucOku() {
      const a = await asamaOku($)
      if (etkin !== takip || !taze(a, baslangic, takip.olay) || a.asama !== 'bitti') return false
      await update($, DEFTER, (v: HafizDefter | null) => v?.faz === 'bitti'
        ? { ...v, gecenSn: sayi(a.sonuc?.sureSn) ? a.sonuc.sureSn : v.gecenSn, kayit: a } : v)
      return true
    }

    try {
      baslangic = await $.clock.now()
      if (etkin === takip) await update($, DEFTER, (): HafizDefter => ({ faz: 'calisiyor', gecenSn: 0, kayit: null }))
      if (etkin === takip) {
        void ac($).catch(() => {})
        takip.saat = $.clock.every(1000, () => { void izle().catch(() => {}) })
        await izle()
      }
    } catch {}

    let basarili = false
    try {
      const sonuc = await devam
      basarili = !(typeof sonuc === 'object' && sonuc !== null && 'skip' in sonuc)
      return sonuc
    } finally {
      takip.saat?.cancel()
      if (etkin === takip) {
        try {
          const gecenSn = ((await $.clock.now()) - baslangic) / 1000
          await update($, DEFTER, (v): HafizDefter | null => etkin !== takip ? v : ({
            faz: basarili ? 'bitti' : 'basarisiz', gecenSn, kayit: v?.kayit ?? null,
          }))
          if (basarili && !await sonucOku() && etkin === takip) {
            // PostCompact yazımı geç ulaşabilir. Panel açık kalır, dosya izlemesi en çok 20 saniye sürer.
            let kalan = 20
            takip.saat = $.clock.every(1000, async () => {
              if (etkin !== takip || --kalan <= 0) takip.saat?.cancel()
              try { if (etkin === takip && await sonucOku()) takip.saat?.cancel() } catch {}
            })
          }
        } catch {}
      }
    }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    const d = await read($, DEFTER)
    if (!d) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const bitti = d.faz === 'bitti'
    const durum = kalemler(d.kayit)
    const karne = d.kayit?.karne
    const gecmis = Array.isArray(karne?.son10) ? karne.son10.filter(sayi).slice(-10) : []
    const karneMetni = gecmis.length > 0 && sayi(karne?.gecen) && sayi(karne?.ortanca10)
      ? `Geçen sefer ${sure(karne.gecen)} · son 10 ortanca ${sure(karne.ortanca10)}` : ''
    const buSure = bitti ? d.kayit?.sonuc?.sureSn : null
    const cubuklar = sayi(buSure) ? [...gecmis.slice(-9), buSure] : gecmis
    const enBuyuk = Math.max(1, ...cubuklar)
    const senin = bitti ? kararlar(d.kayit?.sonuc?.kararlar) : []
    const benim = bitti ? kararlar(d.kayit?.sonuc?.asistanKararlari) : []

    return (
      <Box flexDirection="column" width="100%" backgroundColor={RENK.zemin}>
        <Box flexDirection="row" justifyContent="space-between" gap={1}>
          <Text size="heading" weight="bold" color={RENK.metin}>{BASLIK}</Text>
          <Text size="title" weight="bold" tabular color={bitti ? RENK.turkuaz : RENK.amber}>{sure(d.gecenSn)}</Text>
        </Box>
        {karneMetni && (
          <Box flexDirection="column" marginBottom={1}>
            <Text size="caption" color={RENK.ikincil}>{karneMetni}</Text>
            <Box flexDirection="row" gap={1}>
              {cubuklar.map((s, i) => (
                <Text key={`sure-${i}`} color={sayi(buSure) && i === cubuklar.length - 1 ? RENK.turkuaz : RENK.ikincil}>
                  {CUBUKLAR[Math.round(s / enBuyuk * 7)]}
                </Text>
              ))}
            </Box>
          </Box>
        )}
        {KALEMLER.map(([anahtar, baslik, ayrinti]) => {
          const deger = durum[anahtar]
          const tamam = anahtar === 'ozet' ? bitti : deger === true || sayi(deger)
          const adet = sayi(deger) ? deger : null
          let alt: string = ayrinti
          if (adet !== null && anahtar === 'kullaniciKarar') alt = `${adet} cümle, ${ayrinti}`
          if (adet !== null && anahtar === 'asistanKarar') alt = `${adet} karar`
          if (adet !== null && anahtar === 'isler') alt = `${adet} işçi, ${ayrinti}`
          return (
            <Box key={anahtar} flexDirection="row" gap={1}>
              <Text weight="bold" color={tamam ? RENK.turkuaz : RENK.ikincil}>{tamam ? '✓' : '○'}</Text>
              <Text color={RENK.metin}>{alt ? `${baslik} · ${alt}` : baslik}</Text>
            </Box>
          )
        })}
        {d.faz === 'basarisiz' && <Text color={RENK.amber}>Toplanamadı</Text>}
        {!!senin.length && (
          <Box flexDirection="column" marginTop={1}>
            <Text weight="bold" color={RENK.turkuaz}>Senin kararların</Text>
            {senin.map((m, i) => <Text key={`kullanici-${i}`} color={RENK.metin}>{m}</Text>)}
          </Box>
        )}
        {!!benim.length && (
          <Box flexDirection="column" marginTop={1}>
            <Text weight="bold" color={RENK.turkuaz}>Benim kararlarım</Text>
            {benim.map((m, i) => <Text key={`asistan-${i}`} color={RENK.metin}>{m}</Text>)}
          </Box>
        )}
      </Box>
    )
  })
}
