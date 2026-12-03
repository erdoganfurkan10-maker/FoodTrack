// FoodTrack® — yiyecek veri tabanı. Kaynak: Erdo'nun Docs'taki "Kalori Listesi" ve "Tarif Listesi" + sohbetlerden.
// k: 1 birimin kcal'ı · g: 1 birimin gramı · gm: gram bazlı (kart "100 g" gösterir, porsiyon sayfası gramla açılır)
// p: protein (g) · t: hangi saatlerde öne çıksın (s=sabah, o=öğle, a=akşam, g=gece/ara) · a: dikte için eş anlamlılar
const SEED_FOODS = [
  // Çorba
  { id: "mercimek", n: "Mercimek çorbası", u: "kase", g: 250, k: 160, p: 8, t: "o", a: ["mercimek", "çorba"] },
  // Ana yemek (tarifler + dışarıdan)
  { id: "tantuni", n: "Yağsız dana tantuni", u: "dürüm", k: 500, p: 42, t: "oa", a: ["tantuni"] },
  { id: "sulu-tavuk", n: "Patatesli sulu tavuk", u: "porsiyon", k: 400, p: 40, t: "a", a: ["sulu tavuk", "patatesli tavuk"] },
  { id: "bezelyeli-tavuk", n: "Bezelyeli tavuk", u: "porsiyon", k: 310, p: 29, t: "a", a: ["bezelyeli tavuk", "bezelye"] },
  { id: "lazanya", n: "Tavuklu lazanya", u: "porsiyon", k: 440, p: 34, t: "a", a: ["lazanya"] },
  { id: "doner", n: "Tavuk döner dürüm", u: "adet", k: 600, p: 30, t: "oa", a: ["döner", "dürüm"] },
  // Protein
  { id: "tavuk-gogus", n: "Tavuk göğsü", u: "100 g çiğ", g: 100, gm: true, k: 120, p: 23, t: "a", a: ["tavuk", "tavuk göğsü"] },
  { id: "dana-kusbasi", n: "Yağsız dana kuşbaşı", u: "100 g çiğ", g: 100, gm: true, k: 140, p: 21, t: "a", a: ["dana", "kuşbaşı", "et"] },
  { id: "yumurta", n: "Haşlanmış yumurta", u: "adet", g: 55, k: 75, p: 6.5, t: "s", a: ["yumurta"] },
  // Ekmek, tahıl, patates
  { id: "ekmek", n: "Ekmek", u: "dilim", g: 30, k: 80, p: 3, t: "soa", a: ["ekmek", "pide"] },
  { id: "lavas", n: "Tam buğday lavaş", u: "adet", g: 45, k: 130, p: 4.5, t: "oa", a: ["lavaş"] },
  { id: "patates", n: "Haşlanmış patates", u: "100 g", g: 100, gm: true, k: 85, p: 2, t: "a", a: ["patates"] },
  { id: "yulaf", n: "Yulaf ezmesi", u: "40 g", g: 40, gm: true, k: 150, p: 5, t: "s", a: ["yulaf"] },
  // Sebze
  { id: "havuc", n: "Havuç", u: "adet", g: 80, k: 30, p: 0.5, t: "g", a: ["havuç"] },
  { id: "salatalik", n: "Salatalık", u: "adet", g: 200, k: 30, p: 1.5, t: "g", a: ["salatalık"] },
  { id: "mor-lahana", n: "Mor lahana", u: "avuç", g: 100, k: 30, p: 1.5, t: "oa", a: ["lahana", "mor lahana"] },
  { id: "ceri", n: "Çeri domates", u: "adet", g: 15, k: 3, p: 0.1, t: "soa", a: ["domates", "çeri"] },
  // Meyve
  { id: "elma", n: "Elma", u: "adet", g: 180, k: 95, p: 0.5, t: "og", a: ["elma"] },
  { id: "muz", n: "Muz", u: "adet", g: 120, k: 105, p: 1.3, t: "sg", a: ["muz"] },
  { id: "uzum", n: "Üzüm", u: "100 g", g: 100, gm: true, k: 70, p: 0.5, t: "g", a: ["üzüm"] },
  // Kahvaltılık
  { id: "lorlu-kahvalti", n: "Lorlu yumurta kahvaltısı", u: "porsiyon", k: 355, p: 31, t: "s", a: ["lorlu yumurta"] },
  { id: "lor", n: "Lor peyniri", u: "100 g", g: 100, gm: true, k: 95, p: 12, t: "s", a: ["lor"] },
  { id: "granola", n: "Granola", u: "50 g", g: 50, gm: true, k: 220, p: 5, t: "sg", a: ["granola"] },
  { id: "cornflakes", n: "Corn flakes", u: "30 g", g: 30, gm: true, k: 115, p: 2, t: "sg", a: ["corn flakes", "mısır gevreği"] },
  { id: "cokokare", n: "Nesquik Çokokare", u: "30 g", g: 30, gm: true, k: 116, p: 2.5, t: "sg", a: ["çokokare", "nesquik"] },
  { id: "bal", n: "Bal", u: "tatlı kaşığı", g: 7, k: 20, p: 0, t: "s", a: ["bal"] },
  { id: "findik-ezmesi", n: "Fındık ezmesi", u: "yemek kaşığı", g: 15, k: 92, p: 1.7, t: "sg", a: ["fındık ezmesi"] },
  { id: "fistik-ezmesi", n: "Fıstık ezmesi", u: "yemek kaşığı", g: 15, k: 90, p: 3, t: "sg", a: ["fıstık ezmesi"] },
  { id: "kremfistik", n: "Kremfıstık", u: "yemek kaşığı", g: 15, k: 90, p: 3.5, t: "sg", a: ["kremfıstık"] },
  // Süt ürünleri
  { id: "suzme", n: "Süzme yoğurt", u: "100 g", g: 100, gm: true, k: 110, p: 9, t: "ag", a: ["süzme"] },
  { id: "yarim-yogurt", n: "Yarım yağlı yoğurt", u: "100 g", g: 100, gm: true, k: 50, p: 3.8, t: "ag", a: ["yoğurt"] },
  { id: "light-yogurt", n: "Light yoğurt", u: "100 g", g: 100, gm: true, k: 40, p: 4.5, t: "ag", a: ["light yoğurt"] },
  { id: "proteinli-sut", n: "Proteinli süt", u: "kutu (500 ml)", k: 245, p: 26, t: "sg", a: ["proteinli süt"] },
  { id: "sutlac", n: "Yulaflı sütlaç", u: "kap (250 ml)", k: 280, p: 10, t: "g", a: ["sütlaç"] },
  // Atıştırmalık
  { id: "leblebi", n: "Leblebi", u: "avuç", g: 30, k: 110, p: 6, t: "g", a: ["leblebi"] },
  { id: "nohut", n: "Haşlanmış beyaz nohut", u: "kase", g: 150, k: 245, p: 13, t: "g", a: ["nohut"] },
  { id: "ceviz", n: "Ceviz içi", u: "avuç", g: 30, k: 200, p: 4.5, t: "g", a: ["ceviz"] },
  { id: "bitter", n: "Bitter çikolata %85", u: "porsiyon (2–3 kare)", g: 20, k: 120, p: 2, t: "g", a: ["çikolata", "bitter"] },
  // İçecek
  { id: "cay", n: "Çay", u: "bardak", k: 2, p: 0, t: "sog", a: ["çay"] },
  { id: "filtre", n: "Filtre kahve", u: "bardak", k: 5, p: 0.3, t: "so", a: ["kahve", "filtre kahve"] },
  { id: "icetea", n: "Ice tea", u: "adet", k: 100, p: 0, t: "o", a: ["ice tea"] },
  { id: "cola-zero", n: "Coca-Cola Zero", u: "kutu", k: 1, p: 0, t: "oa", a: ["kola", "zero"] }
];
// Makrolar (1 birim için): [protein, karbonhidrat, yağ] gram. Ortalama değerler.
const MACROS = {
  "mercimek": [8, 22, 4.5], "tantuni": [42, 45, 15], "sulu-tavuk": [40, 28, 13], "bezelyeli-tavuk": [29, 25, 10], "lazanya": [34, 32, 19], "doner": [30, 55, 28],
  "tavuk-gogus": [23, 0, 2.6], "dana-kusbasi": [21, 0, 6], "yumurta": [6.5, 0.5, 5],
  "ekmek": [3, 15, 1], "lavas": [4.5, 24, 2], "patates": [2, 19, 0.1], "yulaf": [5, 26, 2.8],
  "havuc": [0.5, 7, 0.2], "salatalik": [1.5, 6, 0.2], "mor-lahana": [1.5, 7, 0.2], "ceri": [0.1, 0.6, 0],
  "elma": [0.5, 25, 0.3], "muz": [1.3, 27, 0.4], "uzum": [0.5, 18, 0.2],
  "lorlu-kahvalti": [31, 3, 24], "lor": [12, 3, 4], "granola": [5, 32, 8], "cornflakes": [2, 25, 0.3], "cokokare": [2.5, 23, 1.5],
  "bal": [0, 5.5, 0], "findik-ezmesi": [1.7, 8, 6], "fistik-ezmesi": [3, 4, 7], "kremfistik": [3.5, 3.5, 7],
  "suzme": [9, 4, 6.5], "yarim-yogurt": [3.8, 4.5, 1.8], "light-yogurt": [4.5, 4.5, 0.5], "proteinli-sut": [26, 25, 4.5], "sutlac": [10, 45, 6],
  "leblebi": [6, 17, 1.8], "nohut": [13, 41, 4], "ceviz": [4.5, 4, 19.5], "bitter": [2, 4, 10],
  "cay": [0, 0.4, 0], "filtre": [0.3, 0, 0], "icetea": [0, 25, 0], "cola-zero": [0, 0, 0]
};
SEED_FOODS.forEach(x => { const m = MACROS[x.id]; if (m) [x.p, x.kh, x.yg] = m; });
const ROUGH = [
  { id: "~kucuk", n: "Küçük öğün", u: "kaba", k: 300 },
  { id: "~orta", n: "Orta öğün", u: "kaba", k: 550 },
  { id: "~buyuk", n: "Büyük öğün", u: "kaba", k: 850 },
  { id: "~atistirma", n: "Atıştırmalık", u: "kaba", k: 150 }
];
// Kategori: kartların rengi bundan gelir. Birleşik "tam öğün" yok: her şey tek parça.
const CAT_OF = {
  corba: ["mercimek"],
  anayemek: ["tantuni", "sulu-tavuk", "bezelyeli-tavuk", "lazanya", "doner"],
  protein: ["tavuk-gogus", "dana-kusbasi", "yumurta"],
  karb: ["ekmek", "lavas", "patates", "yulaf"],
  sebze: ["havuc", "salatalik", "mor-lahana", "ceri"],
  meyve: ["elma", "muz", "uzum"],
  kahvalti: ["lorlu-kahvalti", "lor", "granola", "cornflakes", "cokokare", "bal", "findik-ezmesi", "fistik-ezmesi", "kremfistik"],
  sut: ["suzme", "yarim-yogurt", "light-yogurt", "proteinli-sut", "sutlac"],
  atistirma: ["leblebi", "nohut", "ceviz", "bitter"],
  icecek: ["cay", "filtre", "icetea", "cola-zero"]
};
const CAT_NAME = { corba: "Çorba", anayemek: "Ana yemek", protein: "Protein", karb: "Ekmek, tahıl, patates", sebze: "Sebze", meyve: "Meyve", kahvalti: "Kahvaltılık", sut: "Süt ürünleri", atistirma: "Atıştırmalık", icecek: "İçecek", diger: "Diğer" };
const catOf = id => Object.keys(CAT_OF).find(c => CAT_OF[c].includes(id)) || "diger";
// Miktar yazısı: gram bazlıysa "150 g", değilse "1,5 kase"
const amountTxt = (f, q) => f.gm ? `${Math.round(q * f.g)} g` : `${String(q).replace(".", ",")} ${f.u}`;
const unitTxt = f => f.gm ? f.u : `1 ${f.u}${f.g ? " · " + f.g + " g" : ""}`;
