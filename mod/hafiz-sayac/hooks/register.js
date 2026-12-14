// Dış bağımlılık, dosya erişimi ve model çağrısı yoktur.
const YOKLAMA_MS = 5000;
const SORU_MS = 8000;
const SONUC_MS = 600_000;
const UST_SINIR = 398000;
// Otomatik kısaltma, ayardaki pencereden bu kadar önce başlar (belge: 1M pencerede yaklaşık 967 bin).
const KISALTMA_PAYI = 33000;
const AMBER = "#EF9F27";
const KIRMIZI = "#E24B4A";
const TEMA = "<style>:root,svg{color-scheme:light dark;background:transparent}</style>";
const KOYU_TEMA = "prefers-color-scheme: dark";
const TALIMAT =
  "Süren işin durumunu, kullanıcının kararlarını ve düzeltmelerini birebir koru; dosya yolları tam kalsın.";

const kk = (n) => `${Math.round(n / 1000)}k`;
const pozitif = (n) => Number.isFinite(n) && n > 0;
const sayisal = (n) => Number.isFinite(n) && n >= 0;
const bin = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 3 });

function esikleriAyikla(metin) {
  const sayilar = (metin ?? "").split(",").map((s) => Number(s.trim())).filter(pozitif);
  return [...new Set(sayilar)].sort((a, b) => a - b);
}

// Kısaltma noktası ayardan gelir; 398 bini aşmadıkça gösterilen üst sınır 398 bindir (Claude'un 400 binlik sınırından ayırt edilsin diye).
const kisaltmaNoktasi = (p) => Math.max(0, p - KISALTMA_PAYI);
const ustSinir = (p) => kisaltmaNoktasi(p) <= UST_SINIR ? UST_SINIR : p;
// Kısaltma noktasına varmayan uyarı hiç çalışmaz; gösterilmez.
const gecerliEsikler = (liste, kisaltma) => liste.filter((esik) => esik < kisaltma);

function esikIpucu(esikler, kisaltmaYeri) {
  const degerler = esikler.map((esik) => `${bin.format(esik / 1000)} binde`);
  const kisaltma = `kısaltma ${bin.format(kisaltmaYeri / 1000)} binde.`;
  if (!degerler.length) return `Kısaltma ${bin.format(kisaltmaYeri / 1000)} binde.`;
  if (degerler.length === 1) return `Uyarı ${degerler[0]}, ${kisaltma}`;
  return `Uyarılar ${degerler.slice(0, -1).join(", ")} ve ${degerler.at(-1)}, ${kisaltma}`;
}

function esikRengi(t, esikler, kisaltma) {
  if (t >= esikler[1] || t >= kisaltma) return "error";
  if (t >= esikler[0]) return "warning";
  return "subtle";
}

function doluHucre(oran, adet) {
  return Math.round(Math.min(1, oran) * adet);
}

function bosHucreler(oran, esikler, pencere, adet, kisaltma) {
  const dolu = doluHucre(oran, adet);
  const yer = (deger) => Math.min(adet - 1, Math.floor(deger / pencere * adet));
  const cizgiler = esikler.map(yer);
  const kalin = pozitif(kisaltma) ? yer(kisaltma) : -1;
  return Array.from({ length: adet - dolu }, (_, i) =>
    i + dolu === kalin ? "┃" : cizgiler.includes(i + dolu) ? "│" : "▱").join("");
}

function sonucIpucu({ tetik, baslangic, bitis, ozet, sonra }) {
  const tetikAdi = { manual: "elle", auto: "otomatik", plugin: "mod" }[tetik];
  const fark = ozet === null || sonra === null ? "belirsiz" : `${sonra > ozet ? "+" : sonra < ozet ? "−" : ""}${kk(Math.abs(sonra - ozet))}`;
  return [
    `Kısaltma: ${tetikAdi}`,
    `Süre: ${bin.format((bitis - baslangic) / 1000)} sn`,
    `Yerleşik özet: ${ozet === null ? "belirsiz" : kk(ozet)}`,
    `İlk istek: ${sonra === null ? "belirsiz" : kk(sonra)} · Özetten fark: ${fark}`,
  ].join("\n");
}

// Parçalar metin ve ikincil renk bilgisini taşır. Genişlik görünür metinden hesaplanır.
function sonucParcalari({ once, sonra, kanit }, dar) {
  const parcalar = [[once === null ? "Kısaltıldı" : kk(once)], [dar ? "→" : " → ", true]];
  if (sonra === null) return [...parcalar, [dar ? "…" : "ölçülüyor", true]];
  const isaret = kanit ? "✓" : "?";
  return [...parcalar, [kk(sonra)], [dar ? ` ${isaret}` : kanit ? " ✓ son sözler" : " ? doğrulanmadı", true]];
}

function cubukSvg(oran, renk, esikler, pencere, ipucu, tema, kisaltma) {
  const dolu = doluHucre(oran, 48);
  const dolgu = renk === "error" ? KIRMIZI : renk === "warning" ? AMBER : null;
  const stil = dolgu
    ? `.f{fill:${dolgu}}`
    : `.f{fill:#6b6b6b}@media (${KOYU_TEMA}){.f{fill:#a8a8a8}}`;
  const yer = (deger) => Math.min(47, Math.floor(deger / pencere * 48));
  const kalin = pozitif(kisaltma) ? Math.min(46, yer(kisaltma)) : -1;
  const cizgiler = [...new Set(esikler.map(yer))].filter((x) => x !== kalin && x !== kalin + 1);
  const centikler = cizgiler.filter((x) => x >= dolu)
    .map((x) => `<rect class="c" x="${x}" width="1" height="4"/>`).join("") +
    (kalin >= dolu ? `<rect class="c k" x="${kalin}" width="2" height="4"/>` : "");
  const baslik = ipucu.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="4" viewBox="0 0 48 4">${tema}` +
    `<title>${baslik}</title><style>${stil}.c{fill:#565656}@media (${KOYU_TEMA}){.c{fill:#bcbcbc}}</style>` +
    '<rect width="48" height="4" rx="2" fill="#7f7f7f" fill-opacity="0.25"/>' +
    (dolu > 0 ? `<rect class="f" width="${dolu}" height="4" rx="2"/>` : "") + centikler + "</svg>";
}

export function olcum(context, ayar) {
  const pencere = pozitif(ayar) ? ayar : context?.window;
  const tokens = context?.tokens;
  if (!pozitif(pencere) || !sayisal(tokens)) return null;
  const oran = tokens / pencere;
  const ust = ustSinir(pencere);
  return {
    metin: `${kk(tokens)} / ${kk(ust)}`,
    yuzde: Math.min(100, tokens / ust * 100),
    renk: oran >= 0.95 || tokens >= kisaltmaNoktasi(pencere) ? "error" : oran >= 0.8 ? "warning" : "subtle",
    temiz: oran >= 0.8,
  };
}

function yenile($) { $.ui.invalidate("ui.render"); }

function sayacImzasi(sayac) {
  if (!sayac) return "yok";
  const { metin, renk, temiz, eski, pencere, oran, kisaltma } = sayac;
  return `${metin}|${renk}|${temiz}|${eski}|${pencere}|${kisaltma}|${[6, 12, 48].map(n => doluHucre(oran, n))}`;
}

async function yokla($, d, sonucOlc = true) {
  const sira = ++d.yoklamaSirasi;
  const nesil = d.kisaltmaKimligi;
  const [kullanim, ayar] = await Promise.all([
    $.session.usage().catch(() => null),
    $.settings.read({ key: "autoCompactWindow" }).catch(() => undefined),
  ]);
  if (sira !== d.yoklamaSirasi || nesil !== d.kisaltmaKimligi) return;
  const context = kullanim?.context;
  const ayarDegeri = ayar?.autoCompactWindow ?? ayar;
  if (context) d.saglayiciPenceresi = pozitif(context.window) ? context.window : null;
  const pencere = pozitif(ayarDegeri) ? ayarDegeri : d.saglayiciPenceresi;
  const t = sayisal(context?.tokens) ? context.tokens : null;
  const onceki = d.sayac;
  const pencereDegisti = d.pencere !== pencere;
  d.pencere = pencere;
  const olculen = olcum({ tokens: t ?? onceki?.t, window: pencere });
  const kisaltma = kisaltmaNoktasi(pencere);
  const gecerli = gecerliEsikler(d.esikler, kisaltma);
  d.sayac = olculen ? {
    ...olculen, pencere, kisaltma, t: t ?? onceki.t, oran: (t ?? onceki.t) / ustSinir(pencere), eski: t === null,
    renk: gecerli.length ? esikRengi(t ?? onceki.t, gecerli, kisaltma) : olculen.renk,
  } : null;
  if (t !== null) d.sonTokens = t;
  if (pencereDegisti || sayacImzasi(d.sayac) !== sayacImzasi(onceki)) yenile($);
  if (sonucOlc && d.asilKisaltma === null) await sonucuOlc($, d, t);
}

function sonucuKaldir($, d, kimlik) {
  if (d.sonuc?.kimlik !== kimlik) return;
  d.sonuc = null;
  d.sonucSaati?.cancel();
  d.sonucSaati = null;
  yenile($);
}

async function sonucuOlc($, d, t) {
  const sonuc = d.sonuc;
  if (!sonuc) return;
  const simdi = await $.clock.now();
  if (d.sonuc !== sonuc || d.asilKisaltma !== null) return;
  if (simdi >= sonuc.bitis + SONUC_MS) sonucuKaldir($, d, sonuc.kimlik);
  else if (t !== null && sonuc.sonra === null && t !== sonuc.bitisTokens) {
    d.sonuc = { ...sonuc, sonra: t, kanit: false };
    yenile($);
  }
}

async function kisaltmaKaydet($, d, e, sonuc, kimlik, baslangic, once) {
  const bitis = await $.clock.now();
  const kullanim = await $.session.usage().catch(() => null);
  const tokens = kullanim?.context?.tokens;
  const kalan = Math.max(0, bitis + SONUC_MS - await $.clock.now());
  if (d.kisaltmaKimligi !== kimlik) return;
  d.sonuc = {
    kimlik, tetik: e.trigger, baslangic, bitis, once: sayisal(sonuc.tokensBefore) ? sonuc.tokensBefore : once,
    ozet: sayisal(sonuc.tokensAfter) ? sonuc.tokensAfter : null, bitisTokens: sayisal(tokens) ? tokens : null,
    sonra: null, kanit: null,
  };
  d.sonucSaati?.cancel();
  d.sonucSaati = $.clock.after(kalan, () => sonucuKaldir($, d, kimlik));
}

function saatiBaslat($, d) {
  if (d.saat === null) d.saat = $.clock.every(YOKLAMA_MS, () => yokla($, d));
}

// Sayaca basınca soru açılır; 8 sn cevap gelmezse kapanır. Eski zamanlayıcı
// sonradan açılan yeni soruyu kapatmasın diye soru kimliği karşılaştırılır.
function soruAc($, d) {
  if (d.sirada || d.kisaltiyor) return;
  const kimlik = ++d.soruKimlik;
  d.soruyor = true;
  yenile($);
  $.clock.after(SORU_MS, () => {
    if (d.soruyor && d.soruKimlik === kimlik) { d.soruyor = false; yenile($); }
  });
}

async function dogrudan($, d) {
  d.sirada = false;
  d.kisaltiyor = true;
  yenile($);
  try {
    const sonuc = await $.session.compact({ instructions: TALIMAT });
    if (sonuc?.skip) $.ui.toast("Compact yapılmadı: bir kısaltma kancası işlemi durdurdu.");
  } catch {
    // Tıklama ile çağrı arasına gelen bir mesaj yeni bir tur başlatabilir.
    $.ui.toast("Compact başlatılamadı. Başka oturumdan gelen bir mesaj da tur başlatabilir; tur bitince yeniden deneyin.");
  } finally {
    d.kisaltiyor = false;
    yenile($);
  }
}

async function evet($, d) {
  if (d.sirada || d.kisaltiyor) return;
  d.soruyor = false;
  // Tur sürerken de sorulabilir: /compact motor tarafından oturum boşalınca çalıştırılır.
  if (d.anaTur || d.calisiyor) d.sirada = true; else d.kisaltiyor = true;
  yenile($);
  try {
    await $.command.run({ command: "compact", args: TALIMAT });
    d.sirada = d.kisaltiyor = false;
    yenile($);
    return;
  } catch {}
  if (d.anaTur || d.calisiyor) {
    // Komut reddedildi: ana turun turn.complete'inde doğrudan denenir.
    d.bekleyen = true;
    d.sirada = true;
    d.kisaltiyor = false;
    yenile($);
    return;
  }
  await dogrudan($, d);
}

export function register(on) {
  const d = {
    saat: null, anaTur: false, calisiyor: false, soruyor: false, kisaltiyor: false,
    sirada: false, bekleyen: false, soruKimlik: 0,
    esikler: [], sayac: null, pencere: null, saglayiciPenceresi: null, sonTokens: null, yoklamaSirasi: 0,
    sonuc: null, sonucSaati: null, kisaltmaKimligi: 0, asilKisaltma: null,
  };

  on("session.start", async ($, e, next) => {
    const sonuc = await next(e);
    d.esikler = esikleriAyikla(await $.env.get("HAFIZ_SAYAC_ESIKLER").catch(() => undefined));
    saatiBaslat($, d);
    await yokla($, d);
    return sonuc;
  });

  on("session.end", ($, e, next) => {
    if (d.saat !== null) d.saat.cancel();
    d.saat = null;
    d.sonucSaati?.cancel();
    d.sonucSaati = d.sonuc = d.sayac = d.pencere = d.saglayiciPenceresi = d.sonTokens = d.asilKisaltma = null;
    d.kisaltmaKimligi += 1;
    d.anaTur = d.calisiyor = d.soruyor = d.kisaltiyor = d.sirada = d.bekleyen = false;
    return next(e);
  });

  on("turn.start", async ($, e, next) => {
    if (e.agentId === undefined) {
      d.anaTur = d.calisiyor = true;
      saatiBaslat($, d);
      if (!d.sayac) await yokla($, d);
      yenile($);
    }
    return next(e);
  });

  on("turn.complete", async ($, e, next) => {
    const sonuc = await next(e);
    if (e.agentId === undefined) {
      d.anaTur = d.calisiyor = false;
      await yokla($, d);
      yenile($);
      if (d.bekleyen) {
        d.bekleyen = false;
        // Turun kendisi bu kancayı bekler; compact tur kapandıktan sonra denenir.
        $.clock.after(400, () => { void dogrudan($, d); });
      }
    }
    return sonuc;
  });

  on("session.compact", async ($, e, next) => {
    const izle = e.agentId === undefined && ["manual", "auto", "plugin"].includes(e.trigger);
    const kimlik = izle ? ++d.kisaltmaKimligi : null;
    if (izle) d.asilKisaltma = kimlik;
    d.kisaltiyor = true;
    d.sirada = false;
    yenile($);
    try {
      const baslangic = izle ? await $.clock.now() : null;
      const once = d.sonTokens;
      const sonuc = await next(e);
      if (izle && sonuc?.skip === undefined) await kisaltmaKaydet($, d, e, sonuc, kimlik, baslangic, once);
      return sonuc;
    } finally {
      if (izle && d.asilKisaltma === kimlik) d.asilKisaltma = null;
      d.kisaltiyor = d.soruyor = false;
      yenile($);
    }
  });

  on("ui.render", { component: "AbovePrompt" }, async ($, e, next) => {
    const alt = await next(e);
    d.calisiyor = d.anaTur || e.props.isWorking;
    if (e.props.hasSurvey || !d.pencere || (!d.sayac && !d.sonuc)) return alt;

    const { Box } = $.ui.resolve(e);
    const hap = sayaciCiz($, e, d);
    const satir = Box({ key: "sayac-satir", width: "100%", flexDirection: "row", justifyContent: "flex-end", children: [hap] });
    // Yalnız kendi satırını çizer; başka modların satırlarına/anahtarlarına dokunmaz.
    return Box({ flexDirection: "column", children: [satir, alt] });
  });
}

const TERMINAL_KADEME = [[12, true, false], [6, true, true], [0, true, true], [0, false, true]];
const genislik = (metin) => [...metin].length;

function sayaciCiz($, e, d) {
  const { Box, Text, Button, Svg } = $.ui.resolve(e);
  const { sayac } = d;
  const terminal = e.surface === "terminal";
  const kolon = Number(e.props.bodyColumns) || Number(e.viewport?.columns) || 80;
  const mesgul = d.sirada || d.kisaltiyor;
  const soru = d.soruyor && !mesgul;
  const sonuc = mesgul || soru ? null : d.sonuc;
  const kisaltma = kisaltmaNoktasi(d.pencere);
  const esikler = gecerliEsikler(d.esikler, kisaltma);
  const pencere = ustSinir(d.pencere);
  const ipucu = esikIpucu(esikler, kisaltma) + (sayac?.eski ? " son ölçüm eski." : "");
  const etiket = sonuc ? sonucIpucu(sonuc) : ipucu;
  const cubukTokens = sonuc ? sonuc.sonra ?? 0 : sayac?.t ?? 0;
  const olcumRengi = olcum({ tokens: cubukTokens, window: d.pencere })?.renk ?? "subtle";
  const cubukRengi = esikler.length ? esikRengi(cubukTokens, esikler, kisaltma) : olcumRengi;

  const yazi = (children, props = {}) => ({ el: Text({ ...props, children }), w: genislik(children) });
  const yanit = (key, label, onPress, dimColor) => ({
    el: Button({ key, label, onPress, plain: true, variant: "secondary", dimColor, children: `  ${label}  ` }),
    w: genislik(label) + 4,
  });
  const parcala = (adet, pencereGoster, dar) => {
    const sayilar = [];
    if (sonuc) {
      sayilar.push(...sonucParcalari(sonuc, dar).map(([metin, soluk]) =>
        yazi(metin, soluk ? terminal ? { dimColor: true } : { color: "subtle" } : { color: "text" })));
    } else if (sayac) {
      if (adet) {
        const dolu = doluHucre(sayac.oran, adet);
        if (dolu) sayilar.push(yazi("▰".repeat(dolu), { key: "dolu", color: sayac.renk === "subtle" ? "text" : sayac.renk }));
        const bos = bosHucreler(sayac.oran, esikler, pencere, adet, kisaltma);
        if (bos) sayilar.push(yazi(bos, { key: "bos", dimColor: true }));
        sayilar.push(yazi(" "));
      }
      sayilar.push(yazi(`${sayac.eski ? "~" : ""}${pencereGoster ? sayac.metin : kk(sayac.t)}`,
        { key: "sayi", color: "text", ...(sayac.eski ? { dimColor: true } : {}) }));
      if (sayac.renk === "error") sayilar.push(yazi(" !", { key: "tehlike", color: "text" }));
    }
    const w = sayilar.reduce((toplam, p) => toplam + p.w, 0);
    if (mesgul || soru) {
      const sayi = { el: Box({ key: "sayi-kutu", flexDirection: "row", children: sayilar.map(p => p.el) }), w };
      if (mesgul) return [
        d.sirada
          ? yazi(dar ? "Compact sırada" : "Compact sırada · tur bitince", { key: "kisaltma-durum", color: "suggestion" })
          : yazi("Kısaltılıyor…", { key: "kisaltma-durum", dimColor: true }),
        sayi,
      ];
      return [
        yazi(dar ? "Compact?" : "Compact edilsin mi?", { key: "emin" }),
        yanit("evet", "Evet", () => { void evet($, d); }),
        yanit("vazgec", "Vazgeç", () => { d.soruyor = false; yenile($); }, true),
        sayi,
      ];
    }
    const temiz = !sonuc && sayac?.temiz;
    const temizMetni = terminal ? "Temiz compact " : "Temiz compact";
    return [{
      el: Button({ key: "sayac", label: etiket, plain: true, variant: "secondary", onPress: () => soruAc($, d),
        children: [...(temiz ? [Text({ key: "temiz-yazi", children: temizMetni }), ...(terminal ? [] : ["\u00a0\u00a0"])] : []),
          ...sayilar.map(p => p.el)] }),
      w: w + (temiz ? genislik(temizMetni) : 0),
    }];
  };

  let parcalar;
  if (terminal) {
    for (const [adet, pencereGoster, dar] of TERMINAL_KADEME) {
      parcalar = parcala(adet, pencereGoster, dar || (sonuc && kolon <= 50));
      // Kenarlık 2 + iç boşluk 2 sütun.
      if (parcalar.reduce((toplam, p) => toplam + p.w, 4) + parcalar.length - 1 <= kolon) break;
    }
  } else {
    parcalar = parcala(0, true, false);
    if (pencere) parcalar.unshift({
      el: Svg({ key: "cubuk", source: cubukSvg(cubukTokens / pencere, cubukRengi, esikler, pencere, etiket, TEMA, kisaltma),
        alt: etiket, width: 48, height: 4, isInteractive: true }),
    });
  }
  return Box({ key: "sayac-hap", flexDirection: "row", alignItems: "center", flexShrink: 1,
    borderStyle: "round", ...(!terminal ? { paddingY: 0.25 } : {}),
    borderColor: mesgul || soru ? "suggestion" : cubukRengi,
    paddingX: 1, gap: 1, children: parcalar.map(p => p.el) });
}
