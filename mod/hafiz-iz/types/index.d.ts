export type HafizIzMesaj = { zaman: number; metin: string }
export type HafizIzPlan = { content: string; status: string }
export type HafizIzIs = { zaman: number; ad: string; arac: string }
export type HafizIz = {
  mesajlar: HafizIzMesaj[]
  plan: HafizIzPlan[]
  isler: HafizIzIs[]
  compactSayisi: number
}

declare module 'claude-code' {
  interface PluginState {
    'hafiz-iz': { iz: HafizIz }
  }
}
