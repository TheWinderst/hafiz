// hafiz-serit: konuşma sıkıştırılırken (compact) mesaj kutusunun üstünde ince bir şerit gösterir.
// Sürerken "Hafız topluyor  0:42 / ~1:40", bitince "Toplandı · 1:38" (20 sn), olmazsa "Toplanamadı" (10 sn).
// Mod compact'ın kendisine asla dokunmaz: sonuç ve hata aynen geçer, modun kendi hataları yutulur.
import type { Register } from 'claude-code'
import { atom, read, update } from 'claude-code'
import type { HafizSerit } from '../types/index'

const SERIT = atom({ plugin: 'hafiz-serit', key: 'serit' } as const, null)

type Saat = { cancel(): void }

const VARSAYILAN_BEKLENEN_SN = 100
const BITTI_KALMA_SN = 20
const HATA_KALMA_SN = 10

// Saniye cinsinden süreyi m:ss biçimine çevirir (100 -> 1:40).
function sure(s: number): string {
  const t = Math.max(0, Math.floor(s))
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

function sn(ms: number): number {
  return Math.max(0, Math.floor(ms / 1000))
}

function sayi(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null
}

// asama.json'u okur; dosya yok, bozuk ya da kimlik güvensizse null.
async function asamaOku($: any): Promise<any | null> {
  try {
    const home = await $.env.get('HOME')
    const id = await $.session.id()
    if (typeof home !== 'string' || !home) return null
    if (typeof id !== 'string' || !id || id.includes('/') || id.includes('..')) return null
    const metin = await $.fs.read(`${home}/.claude/compact-durum/${id}/asama.json`)
    const veri = JSON.parse(typeof metin === 'string' ? metin : String(metin))
    return typeof veri === 'object' && veri !== null ? veri : null
  } catch {
    return null
  }
}

async function beklenenSn($: any): Promise<number> {
  const asama = await asamaOku($)
  const b = asama?.beklenenSn
  return typeof b === 'number' && Number.isFinite(b) && b > 0 ? Math.floor(b) : VARSAYILAN_BEKLENEN_SN
}

// "20 mesaj, 4 kararın, 6 kararım yerinde": eksik alanın parçası yazılmaz, sayı uydurulmaz.
function ozetMetni(sonuc: any): string {
  if (typeof sonuc !== 'object' || sonuc === null) return ''
  const parcalar: string[] = []
  const k = sayi(sonuc.kullaniciMesaj)
  const a = sayi(sonuc.asistanMesaj)
  if (k !== null || a !== null) parcalar.push(`${(k ?? 0) + (a ?? 0)} mesaj`)
  const kullaniciKarari = sayi(sonuc.kullaniciKarar)
  if (kullaniciKarari !== null) parcalar.push(`${kullaniciKarari} kararın`)
  const ben = sayi(sonuc.asistanKarar)
  if (ben !== null) parcalar.push(`${ben} kararım yerinde`)
  const kirpik = sayi(sonuc.kirpikMesaj)
  if (kirpik !== null && kirpik > 0) parcalar.push(`${kirpik} uzun mesaj kısaltıldı`)
  return parcalar.join(', ')
}

// Kayıttaki zamanı milisaniyeye çevirir: ISO yazı, saniye ya da milisaniye sayısı olabilir; anlaşılmazsa NaN.
function zamanMs(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? (v < 1e11 ? v * 1000 : v) : NaN
  if (typeof v !== 'string' || !v.trim()) return NaN
  return /^\d+$/.test(v.trim()) ? zamanMs(Number(v)) : Date.parse(v)
}

// Önceki compact'tan kalmış "bitti" kaydını bu compact'ın sonucu sanmamak için.
// Önce `olay` (compact'ın başlangıç zamanı) bakılır; zaman değilse (kimlik gibi) ya da yoksa `ts` bakılır.
// Zamanı anlaşılmayan kayıt eski sayılmaz değil, bilinmez sayılır; ama saati anlaşılan eski kayıtta sayı yazılmaz.
function taze(asama: any, baslangic: number): boolean {
  if (baslangic < 1e12) return true
  const olay = zamanMs(asama?.olay)
  const t = Number.isNaN(olay) ? zamanMs(asama?.ts) : olay
  if (Number.isNaN(t)) return true
  return t >= baslangic - 5000
}

// Etkin şeridin sayaçları: nesil her compact'ta artar, eski compact'ın zamanlayıcısı yenisine karışmaz.
const kayit: { nesil: number; saat: Saat | null; sonSaat: Saat | null } = { nesil: 0, saat: null, sonSaat: null }

function durdur() {
  try { kayit.saat?.cancel() } catch {}
  try { kayit.sonSaat?.cancel() } catch {}
  kayit.saat = null
  kayit.sonSaat = null
}

async function kapat($: any, benim: number) {
  try { kayit.sonSaat?.cancel() } catch {}
  kayit.sonSaat = null
  if (benim === kayit.nesil) await update($, SERIT, () => null)
}

async function sonlandir($: any, benim: number, baslangic: number, basarili: boolean) {
  if (benim !== kayit.nesil) return
  const gecen = sn((await $.clock.now()) - baslangic)
  if (!basarili) {
    await update($, SERIT, (v: HafizSerit | null) => ({
      faz: 'basarisiz', gecenSn: gecen, beklenenSn: v?.beklenenSn ?? VARSAYILAN_BEKLENEN_SN, ozet: '',
    }))
    kayit.sonSaat = $.clock.after(HATA_KALMA_SN * 1000, () => { kapat($, benim).catch(() => {}) })
    return
  }
  await update($, SERIT, (v: HafizSerit | null) => ({
    faz: 'bitti', gecenSn: gecen, beklenenSn: v?.beklenenSn ?? VARSAYILAN_BEKLENEN_SN, ozet: '',
  }))
  let n = 0
  kayit.sonSaat = $.clock.every(1000, async () => {
    try {
      if (benim !== kayit.nesil) return
      n++
      const asama = await asamaOku($)
      if (asama && taze(asama, baslangic) && asama.asama === 'bitti' && typeof asama.sonuc === 'object' && asama.sonuc !== null) {
        const metin = ozetMetni(asama.sonuc)
        if (metin) {
          await update($, SERIT, (v: HafizSerit | null) => (v && v.faz === 'bitti' ? { ...v, ozet: metin } : v))
        }
      }
    } catch {}
    if (n >= BITTI_KALMA_SN) {
      try { await kapat($, benim) } catch {}
    }
  })
}

export const register: Register = (on) => {
  on('session.compact', async ($, e, next) => {
    // Kullanıcıya görünmeyen ön hazırlık ve alt ajan sıkıştırmalarında şerit yok.
    if (e.trigger === 'precompute' || e.agentId !== undefined) return next(e)

    // Compact'ı önce başlat: mod onu hiçbir koşulda geciktirmez.
    const devam = next(e)
    void Promise.resolve(devam).catch(() => {})

    const benim = ++kayit.nesil
    let baslangic = 0
    try {
      durdur()
      baslangic = await $.clock.now()
      const beklenen = await beklenenSn($)
      await update($, SERIT, () => ({ faz: 'calisiyor', gecenSn: 0, beklenenSn: beklenen, ozet: '' }))
      kayit.saat = $.clock.every(1000, async () => {
        try {
          if (benim !== kayit.nesil) return
          const gecen = sn((await $.clock.now()) - baslangic)
          await update($, SERIT, (v: HafizSerit | null) => (v && v.faz === 'calisiyor' ? { ...v, gecenSn: gecen } : v))
        } catch {}
      })
    } catch {}

    let sonuc: any
    let basarili = false
    try {
      sonuc = await devam
      basarili = !(typeof sonuc === 'object' && sonuc !== null && 'skip' in sonuc)
    } finally {
      // Hata, atlama ve iptalde de zamanlayıcı durur; ilk iş bu.
      if (benim === kayit.nesil) {
        try { kayit.saat?.cancel() } catch {}
        kayit.saat = null
      }
      try { await sonlandir($, benim, baslangic, basarili) } catch {}
    }
    return sonuc
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const alt = await next(e)
    try {
      if ((e as any).props?.hasSurvey) return alt
      const s = (await read($, SERIT)) as HafizSerit | null
      if (!s) return alt
      const { Box, Text } = $.ui.resolve(e) as any
      if (!Box || !Text) return alt

      const renk = s.faz === 'calisiyor' ? 'warning' : s.faz === 'bitti' ? 'success' : 'error'
      const soluk = e.surface === 'terminal' ? { dimColor: true } : { color: 'subtle' }

      const sol =
        s.faz === 'calisiyor' ? 'Hafız topluyor'
        : s.faz === 'bitti' ? `Toplandı · ${sure(s.gecenSn)}`
        : 'Toplanamadı'

      let sag = ''
      if (s.faz === 'calisiyor') {
        sag = s.gecenSn > s.beklenenSn
          ? `${sure(s.gecenSn)} / biraz uzun sürdü`
          : `${sure(s.gecenSn)} / ~${sure(s.beklenenSn)}`
      } else if (s.faz === 'bitti') {
        sag = s.ozet
      }

      const satir = Box({
        key: 'serit-satir',
        width: '100%',
        flexDirection: 'row',
        justifyContent: 'space-between',
        children: [
          Box({
            key: 'serit-sol',
            flexDirection: 'row',
            children: [
              Text({ color: renk, children: '● ' }),
              Text({ color: renk, children: sol }),
            ],
          }),
          Text({ tabular: true, ...soluk, children: sag }),
        ],
      })
      return Box({ flexDirection: 'column', children: [satir, alt] })
    } catch {
      return alt
    }
  })
}
