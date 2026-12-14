import { expect, mock, test } from "claude-code/testing";

const MESAJ = { role: "user", text: "Özet", toolUses: [] };
const PROPS = { hasSurvey: false, isWorking: false, bodyColumns: 120, maxRows: 10 };

type Ayarlar = { ortam?: string; ayar?: number | null; pencere?: number; tokensYok?: boolean };

function kur($: any, on: any, secenek: Ayarlar = {}) {
  const saat = mock.clock(on);
  const okumalar = { dosya: 0, ayar: 0, usage: 0, ortam: 0, sid: 0 };
  const olcum: { tokens?: number; hata: boolean } = { tokens: secenek.tokensYok ? undefined : 122_000, hata: false };
  let atlanan = false;
  let once: number | undefined = 367_000;
  let ozet: number | undefined = 123_000;
  let iceride: (() => Promise<void>) | undefined;
  let komut: (() => Promise<object>) | undefined;
  on("env.get", (_: any, e: any) => {
    okumalar.ortam++;
    return { value: e.name === "HAFIZ_SAYAC_ESIKLER" ? secenek.ortam : undefined };
  });
  on("fs.read", () => { okumalar.dosya++; throw new Error("dosya okundu"); });
  on("session.id", () => { okumalar.sid++; return { value: "sinama" }; });
  on("settings.read", () => {
    okumalar.ayar++;
    return { value: secenek.ayar === null ? {} : { autoCompactWindow: secenek.ayar ?? 400_000 } };
  });
  on("session.usage", () => {
    okumalar.usage++;
    if (olcum.hata) throw new Error("ölçüm yok");
    const window = secenek.pencere ?? 1_000_000;
    return { value: { startedAt: 0, context: { tokens: olcum.tokens, window }, rateLimits: [] } };
  });
  on("session.start", (_: any, e: any) => ({ cwd: e.cwd }));
  on("session.compact", async () => {
    await iceride?.();
    return atlanan ? { skip: "test" } : { messages: [MESAJ], tokensBefore: once, tokensAfter: ozet };
  });
  on("command.run", { command: "compact" }, async () => komut ? komut() : { text: "" });
  on("turn.complete", (_: any, e: any) => ({ text: e.answer }));
  return {
    saat, okumalar, olcum,
    atla: () => { atlanan = true; },
    sonuc: (t?: number, o?: number) => { once = t; ozet = o; },
    iceride: (fn: () => Promise<void>) => { iceride = fn; },
    komut: (fn: () => Promise<object>) => { komut = fn; },
    basla: () => $.session.start({ cwd: "/work", surface: "terminal", isInteractive: true }),
    ciz: (bodyColumns = 120, surface = "terminal", isWorking = false) => $.ui.mount({
      plugin: "hafiz-sayac", component: "AbovePrompt", surface, props: { ...PROPS, bodyColumns, isWorking },
    }),
    compact: (trigger = "manual", agentId?: string) => $.session.compact({ trigger, agentId, messages: [MESAJ] }),
    turuBitir: () => $.turn.complete({ turnId: "ana", answer: "tamam", durationMs: 1, isAborted: false, reason: "answer" }),
  };
}

function kolonda(d: any): number {
  if (!d) return 0;
  if (typeof d === "string") return [...d].length;
  if (Array.isArray(d)) return d.reduce((a, x) => a + kolonda(x), 0);
  const c = d.children ?? [];
  if (d.type === "Button" && !c.length) return kolonda(d.props.label);
  return kolonda(c) + (d.props?.gap ?? 0) * Math.max(0, c.length - 1) + 2 * (d.props?.paddingX ?? 0);
}

async function olcek(ui: any) {
  return (await ui.findAll({ type: "Text", text: /^[▰▱│┃]+$/ })).map((d: any) => d.text).join("");
}

async function metin(ui: any) { return (await ui.find({ key: "sayac" }))?.text ?? ""; }

for (const [ad, secenek, beklenen] of [
  ["ayar", { ayar: 400_000 }, "122k / 398k"],
  ["sağlayıcı", { ayar: null }, "122k / 1000k"],
  ["pencere yok", { ayar: null, pencere: 0 }, ""],
] as const) {
  test(`HFZ-12 pencere: ${ad}`, async ($, on) => {
    const o = kur($, on, secenek);
    await o.basla();
    const ui = await o.ciz();
    if (beklenen) expect(await metin(ui)).toContain(beklenen);
    else expect(await ui.find({ key: "sayac" })).toBeFalsy();
    await ui.unmount();
  });
}

// Kısaltma, ayardaki pencereden 33 bin önce başlar; üst sınır 398 binde kalır.
for (const [ortam, beklenen, ayar, kalin, ipucu] of [
  ["290000,350000", [8, 10], 400_000, 11, "Uyarılar 290 binde ve 350 binde, kısaltma 367 binde."],
  ["200000,100000,100000,-3,geçersiz", [3, 6], 400_000, 11, "Uyarılar 100 binde ve 200 binde, kısaltma 367 binde."],
  [undefined, [], 400_000, 11, "Kısaltma 367 binde."],
  ["290000,350000", [8], 370_000, 10, "Uyarı 290 binde, kısaltma 337 binde."],
  ["290000,350000", [8, 10], 403_000, 11, "Uyarılar 290 binde ve 350 binde, kısaltma 370 binde."],
  ["290000,350000", [8, 10], 408_000, 11, "Uyarılar 290 binde ve 350 binde, kısaltma 375 binde."],
] as const) {
  test(`HFZ-12 eşik işaretleri: ${beklenen.join(", ") || "yok"} · ayar ${ayar / 1000} bin`, async ($, on) => {
    const o = kur($, on, { ortam, ayar });
    o.olcum.tokens = 50_000;
    await o.basla();
    const ui = await o.ciz();
    expect([...await olcek(ui)].flatMap((x, i) => x === "│" ? [i] : [])).toEqual(beklenen);
    expect([...await olcek(ui)].indexOf("┃")).toBe(kalin);
    expect(await metin(ui)).toContain("50k / 398k");
    expect((await ui.find({ key: "sayac" }))?.props.label).toBe(ipucu);
    await o.saat.advance(10_000);
    expect(o.okumalar.ortam).toBe(1);
    expect(o.okumalar.dosya).toBe(0);
    await ui.unmount();
  });
}

for (const [ad, ortam, uyari, tehlike] of [
  ["varsayılan oran", undefined, 320_000, 380_000],
  ["değişken eşik", "290000,350000", 290_000, 350_000],
] as const) {
  test(`HFZ-12 nötr, uyarı, tehlike; işaret yalnız tehlikede: ${ad}`, async ($, on) => {
    const o = kur($, on, { ortam });
    await o.basla();
    const ui = await o.ciz();
    for (const [tokens, renk, isaret] of [[uyari - 1, "text", false], [uyari, "warning", false], [tehlike, "error", true]] as const) {
      o.olcum.tokens = tokens;
      await o.saat.advance(5000);
      expect((await ui.find({ type: "Text", text: /^▰+$/ }))?.props.color).toBe(renk);
      expect((await ui.find({ type: "Text", text: /^\d+k \/ 398k$/ }))?.props.color).toBe("text");
      expect((await metin(ui)).includes("!")).toBe(isaret);
    }
    await ui.unmount();
  });
}

test("HFZ-12 masaüstü: 48×4, iki tema, çentikler ve ipucu", async ($, on) => {
  const o = kur($, on, { ortam: "290000,350000" });
  await o.basla();
  const ui = await o.ciz(120, "desktop");
  const svg = await ui.find({ type: "Svg" });
  expect(svg?.props).toMatchObject({ width: 48, height: 4, isInteractive: true });
  expect(svg?.props.source).toContain("<title>Uyarılar 290 binde ve 350 binde, kısaltma 367 binde.</title>");
  expect(svg?.props.source).toContain('class="c k" x="44" width="2" height="4"');
  expect(svg?.props.source).toContain('class="c" x="34"');
  expect(svg?.props.source).toContain('class="c" x="42"');
  expect(svg?.props.source).toContain("color-scheme: dark");
  await ui.unmount();
});

test("HFZ-12 eski ölçüm: hata ya da eksik sayı, soluk; taze ölçümde kaldırılır", async ($, on) => {
  const o = kur($, on);
  await o.basla();
  const ui = await o.ciz();
  o.olcum.hata = true;
  await o.saat.advance(5000);
  expect((await ui.find({ type: "Text", text: /^~122k/ }))?.props.dimColor).toBe(true);
  expect((await ui.find({ key: "sayac" }))?.props.label).toContain("son ölçüm eski");
  o.olcum.hata = false;
  o.olcum.tokens = undefined;
  await o.saat.advance(5000);
  expect(await metin(ui)).toContain("~122k");
  o.olcum.tokens = 122_000;
  await o.saat.advance(5000);
  expect(await metin(ui)).not.toContain("~");
  await ui.unmount();
});

test("HFZ-13 ilk farklı ölçüm özete karışmaz, doğrulama işareti yoktur ve dosya okunmaz", async ($, on) => {
  const o = kur($, on);
  await o.basla();
  const ui = await o.ciz();
  o.iceride(async () => { o.olcum.tokens = 123_000; });
  await o.compact();
  await o.saat.advance(5000);
  expect(await metin(ui)).toContain("367k → ölçülüyor");
  o.olcum.tokens = 154_000;
  await o.turuBitir();
  expect(await metin(ui)).toContain("367k → 154k ? doğrulanmadı");
  expect((await ui.find({ key: "sayac" }))?.props.label).toBe("Kısaltma: elle\nSüre: 0 sn\nYerleşik özet: 123k\nİlk istek: 154k · Özetten fark: +31k");
  o.olcum.tokens = 165_000;
  await o.saat.advance(5000);
  expect(await metin(ui)).toContain("367k → 154k");
  expect(o.okumalar.dosya).toBe(0);
  expect(o.okumalar.sid).toBe(0);
  await ui.unmount();
});

for (const [ad, trigger, agentId] of [["ön hesap", "precompute", undefined], ["alt ajan", "auto", "alt"], ["atlanmış", "auto", undefined]] as const) {
  test(`HFZ-13 sonuç kurulmaz: ${ad}`, async ($, on) => {
    const o = kur($, on);
    if (ad === "atlanmış") o.atla();
    await o.basla();
    const ui = await o.ciz();
    await o.compact(trigger, agentId);
    expect(await metin(ui)).toContain("122k / 398k");
    expect(await metin(ui)).not.toContain("ölçülüyor");
    await ui.unmount();
  });
}

test("HFZ-13 eksik önce ölçümünde sayı uydurmaz; önceki yoklamayı varsa kullanır", async ($, on) => {
  const o = kur($, on, { tokensYok: true });
  o.sonuc(undefined, undefined);
  await o.basla();
  const ui = await o.ciz();
  await o.compact();
  expect(await metin(ui)).toContain("Kısaltıldı → ölçülüyor");
  o.olcum.tokens = 154_000;
  await o.saat.advance(5000);
  expect(await metin(ui)).toContain("Kısaltıldı → 154k");
  await o.compact();
  expect(await metin(ui)).toContain("154k → ölçülüyor");
  await ui.unmount();
});

test("HFZ-13 sonuç 10 dakikada kalkar", async ($, on) => {
  const o = kur($, on);
  await o.basla();
  const ui = await o.ciz();
  await o.compact();
  await o.saat.advance(599_999);
  expect(await metin(ui)).toContain("ölçülüyor");
  await o.saat.advance(1);
  expect(await metin(ui)).toContain("122k / 398k");
  await ui.unmount();
});

test("HFZ-13 yeni kısaltma öncekini değiştirir; eski süre yenisini kaldırmaz", async ($, on) => {
  const o = kur($, on);
  await o.basla();
  const ui = await o.ciz();
  await o.compact();
  await o.saat.advance(100_000);
  o.sonuc(300_000, 111_000);
  await o.compact("auto");
  await o.saat.advance(500_000);
  expect(await metin(ui)).toContain("300k → ölçülüyor");
  expect(await metin(ui)).not.toContain("367k");
  await ui.unmount();
});

test("HFZ-12 dar terminalde sayı kalır; 12 → 6 → ölçek yok", async ($, on) => {
  const o = kur($, on, { ortam: "290000,350000" });
  o.olcum.tokens = 370_000;
  await o.basla();
  for (const [kolon, boy] of [[120, 12], [80, 12], [50, 12], [40, 6], [32, 0]]) {
    const ui = await o.ciz(kolon);
    expect(kolonda(await ui.drawn())).toBeLessThanOrEqual(kolon);
    expect(await metin(ui)).toContain("370k");
    expect(await olcek(ui)).toHaveLength(boy);
    await ui.unmount();
  }
});

test("HFZ-13 dar sonuç kısalır ve terminalde ölçek taşımaz", async ($, on) => {
  const o = kur($, on);
  await o.basla();
  const ui = await o.ciz(50);
  await o.compact();
  expect(await metin(ui)).toBe("367k→…");
  o.olcum.tokens = 154_000;
  await o.saat.advance(5000);
  expect(await metin(ui)).toBe("367k→154k ?");
  expect(await olcek(ui)).toBe("");
  await ui.unmount();
});

test("HFZ-13 normalde ve sonuçta sayaç sorar; sıra ve çalışma durumları aynı yerde görünür", async ($, on) => {
  const o = kur($, on);
  await o.basla();
  const ui = await o.ciz(120, "terminal", true);
  let bitir!: (sonuc: object) => void;
  o.komut(() => new Promise(resolve => { bitir = resolve; }));
  for (const kip of ["normal", "sonuç"]) {
    if (kip === "sonuç") await o.compact();
    await ui.press({ key: "sayac" });
    expect(await ui.find({ key: "evet" })).toBeTruthy();
    expect(await ui.find({ key: "vazgec" })).toBeTruthy();
    await ui.press({ key: "vazgec" });
  }
  await ui.press({ key: "sayac" });
  await ui.press({ key: "evet" });
  await o.saat.advance(0);
  expect(await ui.find({ type: "Text", text: /Compact sırada/ })).toBeTruthy();
  bitir({ text: "" });
  await o.saat.advance(0);
  o.iceride(async () => {
    await ui.redraw(PROPS);
    expect(await ui.find({ type: "Text", text: "Kısaltılıyor…" })).toBeTruthy();
  });
  await o.compact();
  await ui.unmount();
});

test("HFZ-12 yirmi çizim kullanım, ayar, dosya, ortam ve oturum kimliği okumaz", async ($, on) => {
  const o = kur($, on);
  await o.basla();
  const ui = await o.ciz();
  const once = { ...o.okumalar };
  for (let i = 0; i < 20; i++) await ui.redraw(PROPS);
  expect(o.okumalar).toEqual(once);
  await ui.unmount();
});
