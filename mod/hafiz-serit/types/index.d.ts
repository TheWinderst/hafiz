// hafiz-serit durum sözleşmesi: compact sırasında mesaj kutusunun üstündeki şeridin durumu.
export type HafizSerit = {
  /** calisiyor: compact sürüyor; bitti: toplandı; basarisiz: atlandı ya da hata verdi */
  faz: 'calisiyor' | 'bitti' | 'basarisiz'
  /** Başlangıçtan beri geçen saniye */
  gecenSn: number
  /** Beklenen süre (saniye); asama.json'dan, yoksa 100 */
  beklenenSn: number
  /** 'bitti' evresinde "20 mesaj, 4 kararın, 6 kararım yerinde" parçaları; yoksa '' */
  ozet: string
}

declare module 'claude-code' {
  interface PluginState {
    'hafiz-serit': { serit: HafizSerit | null }
  }
}
