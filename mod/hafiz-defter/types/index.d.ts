export type Kalemler = {
  kullaniciKarar?: boolean | number
  asistanKarar?: boolean | number
  sonMesaj?: boolean | number
  isler?: boolean | number
  ozet?: boolean | number
}

export type Karne = { gecen: number | null; ortanca10: number | null; son10: number[] }

export type Asama = {
  asama: 'basladi' | 'bitti'
  olay?: string | null
  ts?: string | number
  kalemler?: Kalemler
  karne?: Karne
  sonuc?: {
    sureSn?: number | null
    kullaniciMesaj?: number
    asistanMesaj?: number
    kullaniciKarar?: number
    asistanKarar?: number
    isSayisi?: number
    kararlar?: string[]
    asistanKararlari?: string[]
  } | null
}

export type HafizDefter = {
  faz: 'calisiyor' | 'bitti' | 'basarisiz'
  gecenSn: number
  kayit: Asama | null
}

declare module 'claude-code' {
  interface PluginState {
    'hafiz-defter': { defter: HafizDefter | null }
  }
}
