// hafiz-iz: süren işin izi, konuşmaya bağlı (lasts: "transcript") tutulur.
// Dış bağımlılık, dosya erişimi ve model çağrısı yoktur; arayüz çizmez.
import type { Register } from 'claude-code'
import { update } from 'claude-code'
import type { HafizIz, HafizIzMesaj, HafizIzIs, HafizIzPlan } from '../types/index'

const IZ = { plugin: 'hafiz-iz', key: 'iz' } as const

const MESAJ_SON = 12
const MESAJ_KIRP = 1500
const ISLER_SON = 10
const PLAN_SON = 50
const PLAN_METIN = 300
const IS_AD = 200
const TOPLAM_SINIR = 8000
const ETIKET_SINIR = 60
const BASLIK = 'SÜREN İŞİN İZİ (hafiz-iz modu; konuşmaya bağlı, geri sarma ve fork ile doğru kalır)'

// Kullanıcının üreticisi olmayan kaynaklar (bildirim, eş oturum, zamanlayıcı ...) kullanıcının mesajı sayılmaz.
const KULLANICI_OLMAYAN = new Set([
  'task-notification', 'scheduled-trigger', 'peer', 'peer-send-message', 'projects-relay', 'channel',
  'coordinator', 'observer', 'observer-activity', 'auto-continuation', 'slack-ping',
])

// Bilinen sır kalıpları iz'e yazılmadan maskelenir.
const SIR_KALIPLARI: [RegExp, string][] = [
  [/\b(?:sk|pk|rk)-[A-Za-z0-9_-]{16,}/g, '[gizli]'],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}/g, '[gizli]'],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}/g, '[gizli]'],
  [/\bAKIA[0-9A-Z]{16}\b/g, '[gizli]'],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[gizli]'],
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/gi, 'Bearer [gizli]'],
  [/\b(parola|şifre|sifre|password|passwd|secret|token|api[_-]?key)(\s*[:=]\s*)\S+/gi, '$1$2[gizli]'],
]

const maskele = (metin: string): string => SIR_KALIPLARI.reduce((m, [kalip, yerine]) => m.replace(kalip, yerine), metin)
const kes = (metin: string, n: number): string => (metin.length > n ? metin.slice(0, n) : metin)
const kayit = (v: unknown): Record<string, unknown> => (v !== null && typeof v === 'object' ? (v as Record<string, unknown>) : {})
const dizi = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const sayi = (v: unknown): number | undefined => (typeof v === 'number' && Number.isInteger(v) ? v : undefined)

// Transkriptten gelen değer elle değişmiş olabilir: her okumada şekli denetlenir.
function normalle(v: unknown): HafizIz {
  const k = kayit(v)
  const mesajlar: HafizIzMesaj[] = dizi(k.mesajlar).flatMap((x) => {
    const o = kayit(x)
    return typeof o.zaman === 'number' && typeof o.metin === 'string' ? [{ zaman: o.zaman, metin: kes(o.metin, MESAJ_KIRP) }] : []
  }).slice(-MESAJ_SON)
  const plan: HafizIzPlan[] = dizi(k.plan).flatMap((x) => {
    const o = kayit(x)
    return typeof o.content === 'string' && typeof o.status === 'string' ? [{ content: kes(o.content, PLAN_METIN), status: kes(o.status, 20) }] : []
  }).slice(0, PLAN_SON)
  const isler: HafizIzIs[] = dizi(k.isler).flatMap((x) => {
    const o = kayit(x)
    return typeof o.zaman === 'number' && typeof o.ad === 'string' && typeof o.arac === 'string'
      ? [{ zaman: o.zaman, ad: kes(o.ad, IS_AD), arac: kes(o.arac, 20) }] : []
  }).slice(-ISLER_SON)
  const compactSayisi = typeof k.compactSayisi === 'number' && k.compactSayisi >= 0 ? Math.floor(k.compactSayisi) : 0
  return { mesajlar, plan, isler, compactSayisi }
}

// Planın bir maddesi: düz metin ya da { content, status } gelebilir.
function maddeyiOku(x: unknown): HafizIzPlan | undefined {
  if (typeof x === 'string') return x.trim() ? { content: kes(maskele(x), PLAN_METIN), status: 'pending' } : undefined
  const o = kayit(x)
  const ad = o.content ?? o.text ?? o.title
  if (typeof ad !== 'string' || !ad.trim()) return undefined
  return { content: kes(maskele(ad), PLAN_METIN), status: typeof o.status === 'string' && o.status ? kes(o.status, 20) : 'pending' }
}

const maddeler = (liste: unknown): HafizIzPlan[] =>
  dizi(liste).flatMap((x) => { const m = maddeyiOku(x); return m ? [m] : [] }).slice(0, PLAN_SON)

function planUygula(eski: HafizIzPlan[], girdi: Record<string, unknown>): HafizIzPlan[] {
  let plan = girdi.items !== undefined ? maddeler(girdi.items) : eski.map((m) => ({ ...m }))
  if (girdi.advance === true) {
    plan = plan.map((m) => (m.status === 'in_progress' ? { ...m, status: 'completed' } : m))
    const siradaki = plan.findIndex((m) => m.status === 'pending')
    if (siradaki >= 0) plan = plan.map((m, i) => (i === siradaki ? { ...m, status: 'in_progress' } : m))
  }
  const biten = new Set(dizi(girdi.done).concat(sayi(girdi.done) !== undefined ? [girdi.done] : []).filter((n) => !Array.isArray(n)).map(sayi))
  if (Array.isArray(girdi.done) || sayi(girdi.done) !== undefined) {
    plan = plan.map((m, i) => (biten.has(i + 1) ? { ...m, status: 'completed' } : m))
  }
  const baslayan = sayi(girdi.start)
  if (baslayan !== undefined) plan = plan.map((m, i) => (i + 1 === baslayan ? { ...m, status: 'in_progress' } : m))
  return plan
}

function isOku(arac: string, girdi: Record<string, unknown>): { ad: string; arac: string } | undefined {
  const al = (v: unknown) => (typeof v === 'string' && v.trim() ? kes(maskele(v.trim()), IS_AD) : '(adsız)')
  if (arac === 'Agent') return { ad: al(girdi.description), arac: 'Agent' }
  if (arac === 'mcp__ccd_session__start_session') return { ad: al(girdi.title), arac: 'oturum' }
  return undefined
}

// Kullanıcı etiketi (HAFIZ_KULLANICI_ETIKETI ortam değişkeni, kullanıcı ayarlarındaki env): temizlenir, 60 karaktere kesilir.
const etiketTemizle = (ham: unknown): string | undefined => {
  const etiket = typeof ham === 'string' ? ham.replace(/\s+/g, ' ').trim().slice(0, ETIKET_SINIR) : ''
  return etiket || undefined
}

function izMetni(iz: HafizIz, etiket?: string): string {
  const tarih = (z: number) => { try { return new Date(z).toISOString() } catch { return '?' } }
  const isaret = (s: string) => (s === 'completed' ? '[x]' : s === 'in_progress' ? '[>]' : '[ ]')
  const kur = (mesajlar: HafizIzMesaj[]): string => {
    const bolumler = [BASLIK]
    if (iz.plan.length) bolumler.push(['Görev listesi:', ...iz.plan.map((m) => `${isaret(m.status)} ${m.content}`)].join('\n'))
    if (mesajlar.length) bolumler.push([etiket ? `Son mesajlar (${etiket}; yeni → eski):` : 'Kullanıcının son mesajları (yeni → eski):', ...mesajlar.map((m) => `- ${tarih(m.zaman)} ${m.metin}`)].join('\n'))
    if (iz.isler.length) bolumler.push(['Verilen işler:', ...iz.isler.map((i) => `- ${tarih(i.zaman)} ${i.ad} (${i.arac})`)].join('\n'))
    return bolumler.join('\n\n')
  }
  let mesajlar = [...iz.mesajlar].reverse() // yeni → eski
  let metin = kur(mesajlar)
  while (metin.length > TOPLAM_SINIR && mesajlar.length > 1) { mesajlar = mesajlar.slice(0, -1); metin = kur(mesajlar) } // en eski düşer
  if (metin.length > TOPLAM_SINIR && mesajlar.length === 1) { // tek mesaj kaldı, o da sığmıyorsa o kırpılır
    const fazla = metin.length - TOPLAM_SINIR
    const kalan = mesajlar[0]!.metin.length - fazla
    mesajlar = kalan > 0 ? [{ ...mesajlar[0]!, metin: mesajlar[0]!.metin.slice(0, kalan) }] : []
    metin = kur(mesajlar)
  }
  return metin.length > TOPLAM_SINIR ? metin.slice(0, TOPLAM_SINIR) : metin
}

const izVarMi = (iz: HafizIz) => iz.mesajlar.length > 0 || iz.plan.length > 0 || iz.isler.length > 0

export const register: Register = (on) => {
  // Kullanıcının mesajı: yalnız ana oturum, boş ve / ile başlayanlar atlanır; metin değişmez.
  on('prompt.submit', async ($, e, next) => {
    const sonuc = await next(e)
    try {
      const ham = (e as { text?: unknown }).text
      const kaynak = kayit((e as { origin?: unknown }).origin)
      const kullanicininMi = !KULLANICI_OLMAYAN.has(String(kaynak.kind)) && (kaynak.kind !== 'plugin' || kaynak.asUser === true)
      if (
        typeof ham === 'string' && (e as { agentId?: unknown }).agentId === undefined &&
        (e as { isMeta?: unknown }).isMeta !== true && kullanicininMi && !('drop' in kayit(sonuc))
      ) {
        const metin = ham.trim()
        if (metin && !metin.startsWith('/')) {
          const zaman = await $.clock.now()
          const temiz = kes(maskele(kes(metin, MESAJ_KIRP)), MESAJ_KIRP)
          await update($, IZ, (v) => {
            const iz = normalle(v)
            return { ...iz, mesajlar: [...iz.mesajlar, { zaman, metin: temiz }].slice(-MESAJ_SON) }
          }, { lasts: "transcript" })
        }
      }
    } catch { /* iz tutulamadıysa istem yine de geçer */ }
    return sonuc
  })

  // Görev listesi ve verilen işler: yalnız ana oturumun başarılı araç çağrılarından.
  on('tool.call', async ($, e, next) => {
    const sonuc = await next(e)
    try {
      const girdi = kayit(e)
      const arac = String(girdi.tool)
      const basarili = kayit(sonuc).deny === undefined && kayit(sonuc).isError !== true
      if (girdi.agentId === undefined && basarili) {
        if (arac === 'mcp__ccd_turn__update_plan' || (arac === 'TodoWrite' && Array.isArray(girdi.todos))) {
          await update($, IZ, (v) => {
            const iz = normalle(v)
            const plan = arac === 'TodoWrite' ? maddeler(girdi.todos) : planUygula(iz.plan, girdi)
            return { ...iz, plan }
          }, { lasts: "transcript" })
        } else {
          const is = isOku(arac, girdi)
          if (is) {
            const zaman = await $.clock.now()
            await update($, IZ, (v) => {
              const iz = normalle(v)
              return { ...iz, isler: [...iz.isler, { zaman, ...is }].slice(-ISLER_SON) }
            }, { lasts: "transcript" })
          }
        }
      }
    } catch { /* iz tutulamadıysa araç sonucu aynen döner */ }
    return sonuc
  })

  // Compact olduysa say; alt ajanın, ön hesabın ve atlanan kısaltmanın sayılmaz.
  on('session.compact', async ($, e, next) => {
    const sonuc = await next(e)
    try {
      if (e.agentId === undefined && e.trigger !== 'precompute' && !('skip' in kayit(sonuc))) {
        await update($, IZ, (v) => {
          const iz = normalle(v)
          return { ...iz, compactSayisi: iz.compactSayisi + 1 }
        }, { lasts: "transcript" })
      }
    } catch { /* sayaç artmadıysa kısaltma sonucu aynen döner */ }
    return sonuc
  })

  // Compact sonrası iz sistem isteminin sonuna (session bölümü) eklenir; öncesinde hiçbir şey eklenmez.
  on('prompt.compose', async ($, e, next) => {
    const sonuc = await next(e)
    try {
      const iz = normalle((await $.state.get(IZ)).value)
      if (iz.compactSayisi > 0 && izVarMi(iz)) {
        const etiket = etiketTemizle(await $.env.get('HAFIZ_KULLANICI_ETIKETI').catch(() => undefined))
        return { ...sonuc, sections: [...sonuc.sections, { id: 'hafiz-iz:iz', text: izMetni(iz, etiket), scope: 'session' as const }] }
      }
    } catch { /* bölüm eklenemediyse istem olduğu gibi gider */ }
    return sonuc
  })
}
