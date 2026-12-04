// FoodTrack® — uygulama mantığı. Veriler localStorage'da (sadece bu cihazda).
// Fikir: kesinlik değil tutarlılık. Kaba ama düzenli giriş + kilo eğilimi → gerçek kalori ihtiyacı.
const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
};
const KEYS = { log: "ft.log", foods: "ft.foods", hidden: "ft.hidden", kg: "ft.kg", set: "ft.set" };
let log = store.get(KEYS.log, []);            // [{id, f, n, u, k, e, q, ts}]
let myFoods = store.get(KEYS.foods, {});      // id → yiyecek (yeni eklenen ya da değiştirilen)
let hidden = store.get(KEYS.hidden, []);      // gizlenen hazır yiyecekler
let kg = store.get(KEYS.kg, {});              // "YYYY-MM-DD" → kg
let set = Object.assign({ tdee: 2400, def: 400 }, store.get(KEYS.set, {}));
if (set.goal == null) set.goal = Math.max(1200, (set.tdee || 2400) - (set.def || 0));
const save = () => { store.set(KEYS.log, log); store.set(KEYS.foods, myFoods); store.set(KEYS.hidden, hidden); store.set(KEYS.kg, kg); store.set(KEYS.set, set); };

// ---------- yardımcılar ----------
const pad = n => String(n).padStart(2, "0");
const dkey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => dkey(new Date());
const addDays = (key, n) => { const [y, m, d] = key.split("-").map(Number); return dkey(new Date(y, m - 1, d + n)); };
const daysBetween = (a, b) => Math.round((new Date(b + "T12:00") - new Date(a + "T12:00")) / 864e5);
const r10 = x => Math.round(x / 10) * 10;
const fmt = x => Math.round(x).toLocaleString("tr-TR"); // tam sayı: düşük kalorili şeyler de (çay 2 kcal) halkaya birebir yansısın
const qtxt = q => (q === 0.5 ? "yarım" : String(q).replace(".", ","));
const bucket = (h = new Date().getHours()) => h >= 5 && h < 11 ? "s" : h < 16 ? "o" : h < 21 ? "a" : "g";
const BUCKET_NAME = { s: "Sabah", o: "Öğle", a: "Akşam", g: "Ara / gece" };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const norm = s => s.toLocaleLowerCase("tr-TR").replace(/ı/g, "i").replace(/ş/g, "s").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ö/g, "o").replace(/ç/g, "c").replace(/[^a-z0-9.\s]/g, " ").replace(/\s+/g, " ").trim();

function allFoods() {
  const map = {};
  SEED_FOODS.forEach(f => { if (!hidden.includes(f.id)) map[f.id] = f; });
  Object.values(myFoods).forEach(f => { if (!hidden.includes(f.id)) map[f.id] = Object.assign({}, map[f.id] || {}, f); });
  return Object.values(map);
}
const catOfFood = id => (myFoods[id] && myFoods[id].c) || catOf(id);
const foodById = id => allFoods().find(f => f.id === id) || ROUGH.find(f => f.id === id);
const dayEntries = key => log.filter(e => dkey(new Date(e.ts)) === key);
const dayTotal = key => dayEntries(key).reduce((s, e) => s + e.k * e.q, 0);

// ---------- gerçek ihtiyaç (uyarlanabilir TDEE) ----------
// Kilo eğilimi (EMA) + ortalama alım: ihtiyaç ≈ alım − Δkilo·7700/gün.
// Girişler hep %20 eksikse bile eğilim bunu düzeltir: tutarlılık yeter.
function kgTrend() {
  const keys = Object.keys(kg).sort();
  if (!keys.length) return [];
  const out = []; let ema = null, last = null;
  for (let k = keys[0]; k <= today(); k = addDays(k, 1)) {
    if (kg[k] != null) { last = kg[k]; ema = ema == null ? last : ema + 0.15 * (last - ema); }
    out.push({ d: k, raw: kg[k] ?? null, ema });
  }
  return out;
}
function estimate() {
  const end = addDays(today(), -1), start = addDays(end, -27);
  const logged = [];
  for (let k = start; k <= end; k = addDays(k, 1)) { const t = dayTotal(k); if (t > 0) logged.push(t); }
  const trend = kgTrend().filter(p => p.d >= start && p.d <= end);
  const weighs = Object.keys(kg).filter(k => k >= start && k <= end).length;
  let measured = null, c = 0;
  if (logged.length >= 10 && trend.length >= 10 && weighs >= 2) {
    const avg = logged.reduce((a, b) => a + b, 0) / logged.length;
    const span = daysBetween(trend[0].d, trend[trend.length - 1].d) || 1;
    const dKg = trend[trend.length - 1].ema - trend[0].ema;
    measured = Math.min(4500, Math.max(1200, avg - dKg * 7700 / span));
    c = Math.min(logged.length / 28, 1) * Math.min(weighs / 8, 1);
  }
  const tdee = measured == null ? set.tdee : set.tdee * (1 - c) + measured * c;
  return { tdee, c, logged: logged.length, weighs, measured };
}
const target = () => set.goal; // kullanıcının kendi hedefi

// ---------- öneriler (kişiselleşen ana sayfa) ----------
function suggestions() {
  const b = bucket(), now = Date.now(), score = {};
  allFoods().forEach(f => { score[f.id] = (f.t || "").includes(b) ? 0.8 : 0; });
  log.forEach(e => {
    if (score[e.f] == null) return;
    const age = (now - e.ts) / 864e5; if (age > 60) return;
    score[e.f] += Math.exp(-age / 21) * (bucket(new Date(e.ts).getHours()) === b ? 3 : 1);
  });
  return allFoods().filter(f => score[f.id] > 0).sort((a, c) => score[c.id] - score[a.id]).slice(0, 6);
}
// Sıra dokunurken değişmesin: aynı öğün dilimi içinde kartların yeri sabit kalır, yeniden sıralama dilim değişince / uygulama açılınca
let sugCache = null;
function stableSuggestions() {
  const key = today() + bucket() + allFoods().map(f => f.id + f.k).join();
  if (!sugCache || sugCache.key !== key) sugCache = { key, list: suggestions() };
  return sugCache.list.map(f => foodById(f.id)).filter(Boolean);
}
function yesterdayCombo() {
  const b = bucket(), y = dayEntries(addDays(today(), -1)).filter(e => bucket(new Date(e.ts).getHours()) === b);
  if (y.length < 2) return null;
  const doneToday = dayEntries(today()).some(e => bucket(new Date(e.ts).getHours()) === b);
  return doneToday ? null : y;
}


// ---------- halka + animasyonlar ----------
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
let shownEaten = null, numRaf;
// Ortada bugün yenen (yukarı sayar), altta kalan / hedef (aşağı sayar)
function countTo(to, tgt) {
  const from = shownEaten == null ? 0 : shownEaten; shownEaten = to;
  cancelAnimationFrame(numRaf);
  const t0 = performance.now(), dur = REDUCED ? 0 : (from === 0 && to !== 0 ? 1300 : 700);
  const step = now => {
    const p = dur ? Math.min((now - t0) / dur, 1) : 1, e = 1 - Math.pow(1 - p, 3), v = from + (to - from) * e, left = tgt - v;
    $("ringVal").textContent = fmt(v);
    $("ringLeft").textContent = fmt(Math.abs(left));
    $("ringLeftL").textContent = left >= 0 ? "kalan" : "fazla";
    if (p < 1) numRaf = requestAnimationFrame(step);
  };
  numRaf = requestAnimationFrame(step);
}
function drawRing(eaten, tgt) {
  const C = 2 * Math.PI * 48, frac = Math.min(eaten / tgt, 1), mC = 2 * Math.PI * 46;
  const fg = $("ringFg"), mf = $("miniFg"), tip = $("ringTip");
  fg.style.strokeDasharray = C; mf.style.strokeDasharray = mC;
  if (shownEaten == null && !REDUCED) {
    [fg, tip].forEach(el => { el.style.transition = "none"; });
    fg.style.strokeDashoffset = C; tip.style.transform = "rotate(0deg)"; fg.getBoundingClientRect();
    [fg, tip].forEach(el => { el.style.transition = ""; });
  }
  requestAnimationFrame(() => {
    fg.style.strokeDashoffset = C * (1 - frac); mf.style.strokeDashoffset = mC * (1 - frac);
    tip.style.transform = `rotate(${frac * 360}deg)`;
  });
  const pz = !!(set.pizza && set.pizza.day === today() && set.pizza.n === dayEntries(today()).length && eaten >= tgt);
  document.body.classList.toggle("pz-on", pz);
  document.body.classList.toggle("over", eaten > tgt && !pz);
  document.body.classList.toggle("empty", eaten <= 0);
  $("ringTgt").textContent = fmt(tgt);
  if (shownEaten !== eaten) countTo(eaten, tgt);
  else { $("ringLeft").textContent = fmt(Math.abs(tgt - eaten)); }
}
function pulse() {
  if (REDUCED) return;
  [$("ringbox"), $("mini")].forEach(el => { el.classList.remove("hit"); el.getBoundingClientRect(); el.classList.add("hit"); });
}
// Halka üst menünün çizgisinin altına kaydığında (merkezi geçince) üst menüde küçük kopyası belirir
function syncMini() {
  const r = $("ringbox").getBoundingClientRect(), topLine = document.querySelector(".top").getBoundingClientRect().bottom;
  const was = document.body.classList.contains("mini-on"), now = tab === "tum" || (tab === "bugun" && r.top + r.height / 2 < topLine);
  document.body.classList.toggle("mini-on", now);
  if (was && !now && tab === "bugun") replayRing(); // yukarı dönünce açılıştaki gibi yeniden dolsun
}
function replayRing() {
  shownEaten = null; drawRing(dayTotal(today()), target());
}
document.addEventListener("scroll", e => { if (e.target.classList && e.target.classList.contains("view")) syncMini(); }, { passive: true, capture: true });
$("mini").addEventListener("click", () => $("v-" + tab).scrollTo({ top: 0, behavior: REDUCED ? "auto" : "smooth" }));

// ---------- kayıt ----------
let toastTimer;
function toast(msg, undo) {
  $("toastTxt").textContent = msg; $("toast").hidden = false;
  $("toastBtn").hidden = !undo; $("toastBtn").onclick = () => { undo(); $("toast").hidden = true; };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $("toast").hidden = true; }, 4500);
}
function addEntries(items) {
  const ts = Date.now(), before = dayTotal(today());
  const added = items.map((it, i) => ({ id: ts + "-" + i + Math.random().toString(36).slice(2, 6), f: it.f.id, n: it.n || it.f.n, u: it.f.u, k: it.f.k, g: it.f.g, gm: it.f.gm, p: it.f.p, kh: it.f.kh, yg: it.f.yg, q: it.q || 1, ts }));
  log.push(...added);
  // Hedefi ilk geçtiğin eklemede halkada pizza; bir sonraki eklemede normal (kırmızı) hal
  const after = dayTotal(today()), tgt = target();
  if (before < tgt && after >= tgt) set.pizza = { day: today(), n: dayEntries(today()).length }; else delete set.pizza;
  save();
  pulse(); render();
  if (navigator.vibrate) navigator.vibrate(12);
}

// ---------- dikte / yazı çözümleyici ----------
const NUMS = { bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10, yarim: 0.5, ceyrek: 0.25 };
function parse(text) {
  const foods = allFoods();
  const aliases = [];
  foods.forEach(f => [f.n, ...(f.a || [])].forEach(a => aliases.push({ a: norm(a), f })));
  aliases.sort((x, y) => y.a.length - x.a.length);
  return text.split(/,|;|\+|\n|\bve\b|\bile\b/i).map(s => s.trim()).filter(Boolean).map(raw => {
    const c = " " + norm(raw) + " ";
    let q = null; const words = c.trim().split(" ");
    words.forEach((w, i) => {
      if (/^\d+([.]\d+)?$/.test(w) && q == null) q = parseFloat(w);
      else if (NUMS[w] != null && q == null) q = NUMS[w];
      if (w === "bucuk") q = (q || 0) + 0.5;
    });
    if (/ kucuk /.test(c)) q = (q || 1) * 0.75;
    if (/ buyuk /.test(c)) q = (q || 1) * 1.3;
    const hit = aliases.find(x => c.includes(" " + x.a + " ") || c.includes(" " + x.a + "si ") || c.includes(" " + x.a + "lar"));
    return { raw, f: hit ? hit.f : null, q: Math.round((q || 1) * 100) / 100 };
  });
}
let pending = [];
function showParse(items) {
  pending = items;
  const box = $("parseBox");
  if (!items.length) { box.hidden = true; return; }
  const known = items.filter(i => i.f);
  const kc = known.reduce((s, i) => s + i.f.k * i.q, 0);
  box.innerHTML = items.map((it, i) => it.f
    ? `<div class="pi"><span><b>${qtxt(it.q)} ${esc(it.f.u)}</b> ${esc(it.f.n)}</span><span class="pk">≈${fmt(it.f.k * it.q)}</span><button class="x" data-rm="${i}" aria-label="Çıkar">×</button></div>`
    : `<div class="pi unk"><span>“${esc(it.raw)}” tanınmadı. Kabaca:</span><button class="x" data-rm="${i}" aria-label="Çıkar">×</button><div class="row">${ROUGH.slice(0, 3).map(r => `<button class="opt mini" data-rough="${i}" data-r="${r.id}">${r.n.split(" ")[0]} <small>≈${r.k}</small></button>`).join("")}</div></div>`
  ).join("") + (known.length ? `<button class="btn" id="parseOk">${known.length} kalemi ekle · ≈${fmt(kc)} kcal</button>` : "");
  box.hidden = false;
}
$("sayForm")?.addEventListener("submit", e => {
  e.preventDefault(); const v = $("sayIn").value.trim(); if (!v) return;
  showParse(parse(v)); $("sayIn").blur();
});
$("parseBox")?.addEventListener("click", e => {
  const t = e.target.closest("button"); if (!t) return;
  if (t.dataset.rm != null) { pending.splice(+t.dataset.rm, 1); showParse(pending); }
  else if (t.dataset.rough != null) { const it = pending[+t.dataset.rough]; it.f = foodById(t.dataset.r); it.n = it.raw; showParse(pending); }
  else if (t.id === "parseOk") {
    addEntries(pending.filter(i => i.f).map(i => ({ f: i.f, q: i.q, n: i.n })));
    pending = []; $("parseBox").hidden = true; $("sayIn").value = "";
  }
});

// ---------- çizim ----------
// Bugünün makroları: kayıttaki değer yoksa yiyeceğin güncel değerinden
function dayMacros(key) {
  const m = { p: 0, kh: 0, yg: 0 };
  dayEntries(key).forEach(e => { const f = foodById(e.f) || {}; ["p", "kh", "yg"].forEach(k => { m[k] += (e[k] ?? f[k] ?? 0) * e.q; }); });
  return m;
}
function drawMacros() {
  const m = dayMacros(today()), kc = { kh: m.kh * 4, yg: m.yg * 9, p: m.p * 4 }, tot = kc.kh + kc.yg + kc.p;
  const pct = k => tot ? Math.round(kc[k] / tot * 100) : 0;
  [["kh", "Kh"], ["yg", "Yg"], ["p", "P"]].forEach(([k, id]) => {
    $("m" + id).textContent = Math.round(m[k]);
    $("m" + id + "P").textContent = pct(k);
    $("m" + id + "B").style.width = pct(k) + "%"; // çizgi = günün kalorisindeki payı (yüzdeyle aynı)
  });
}
// Halka ↔ makrolar: yana kaydır
$("slides").addEventListener("scroll", () => {
  const i = Math.round($("slides").scrollLeft / $("slides").clientWidth);
  [...$("dots").children].forEach((d, j) => d.classList.toggle("on", i === j));
}, { passive: true });
function renderToday() {
  const eaten = dayTotal(today()), tgt = target(), left = tgt - eaten;
  drawRing(eaten, tgt); drawMacros();

  const sug = stableSuggestions();
  $("sugGrid").innerHTML =
    sug.map(f => `<button class="card" data-f="${f.id}" data-c="${catOfFood(f.id)}"><span class="cn">${esc(f.n)}</span><span class="cf"><span class="ck">${f.k}<small>kcal</small></span><span class="cu">${esc(unitTxt(f))}</span></span></button>`).join("");
  fitNames($("sugGrid"));

  const list = dayEntries(today()).sort((a, c) => c.ts - a.ts);
  $("todayList").innerHTML = list.length ? list.map(e => `
    <li class="row-c" data-c="${catOfFood(e.f)}"><div class="li-m"><span class="d">${esc(e.n)}</span><span class="t">${new Date(e.ts).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })} · ${esc(amountTxt(e, e.q))} · ${fmt(e.k * e.q)} kcal</span></div>
    <button class="del" data-del="${e.id}" aria-label="Sil">×</button></li>`).join("")
    : "";
  // Her zaman 4 yer: liste kısalınca sayfa katlanmasın
  $("todayList").insertAdjacentHTML("beforeend", Array.from({ length: Math.max(0, 4 - list.length) }, () => `<li class="slot" aria-hidden="true"></li>`).join(""));
}
// Dokun = 1 porsiyon ekle · Basılı tut = porsiyon sayfası
let pressTimer = null, longFired = false, pressXY = null;
function bindCards(grid, info = false) {
  grid.addEventListener("pointerdown", e => {
    const t = e.target.closest(".card"); if (!t) return;
    longFired = false; pressXY = [e.clientX, e.clientY];
    t.classList.add("pressing");
    pressTimer = setTimeout(() => { longFired = true; t.classList.remove("pressing"); if (navigator.vibrate) navigator.vibrate(18); info ? openInfo(t.dataset.f) : openSheet(t.dataset.f); }, 450);
  });
  grid.addEventListener("pointermove", e => { if (pressXY && Math.hypot(e.clientX - pressXY[0], e.clientY - pressXY[1]) > 10) cancelPress(); });
  ["pointerup", "pointercancel", "pointerleave"].forEach(ev => grid.addEventListener(ev, cancelPress));
  grid.addEventListener("contextmenu", e => e.preventDefault());
  grid.addEventListener("click", e => {
    const t = e.target.closest(".card"); if (!t) return;
    if (longFired) { longFired = false; return; }
    if (info) return openInfo(t.dataset.f); // Listem: dokununca sadece bilgi, kalori eklenmez
    const f = foodById(t.dataset.f); if (f) addEntries([{ f }]);
  });
}
const cancelPress = () => { clearTimeout(pressTimer); document.querySelectorAll(".card.pressing").forEach(c => c.classList.remove("pressing")); };
bindCards($("sugGrid")); bindCards($("allGrid")); bindCards($("listGrid"), true);

// ---------- Ekle sayfası: tüm yiyecekler, kategoriye göre ----------
function renderAll(el = $("allGrid")) {
  const groups = {};
  allFoods().forEach(f => { const c = catOfFood(f.id); (groups[c] = groups[c] || []).push(f); });
  el.innerHTML = Object.keys(CAT_NAME).filter(c => groups[c]).map(c =>
    `<h3 class="cat-h">${CAT_NAME[c]}</h3>` + groups[c].sort((x, y) => x.n.localeCompare(y.n, "tr")).map(f =>
      `<button class="card sm" data-f="${f.id}" data-c="${c}"><span class="cn">${esc(f.n)}</span><span class="cf"><span class="ck">${f.k}<small>kcal</small></span><span class="cu">${esc(unitTxt(f))}</span></span></button>`).join("")
  ).join("");
  fitNames(el);
}

// ---------- porsiyon sayfası ----------
let sheetFood = null, sheetQ = 1, sheetG = false;
// Porsiyon sayfası: gramı bilinen yiyeceklerde porsiyon ↔ gram arasında geçilebilir
function sheetMode(info) {
  $("shInfo").hidden = !info;
  document.querySelectorAll(".sh-amt, #shChips, #shAdd").forEach(el => { el.hidden = info; });
}
// Listem'de: yiyeceğin değerleri (eklemeden)
function openInfo(id) {
  const f = foodById(id); if (!f) return; sheetFood = f; sheetMode(true); $("shMode").hidden = true;
  $("shCard").dataset.c = catOfFood(id); $("shName").textContent = f.n;
  const rows = [["Kalori", `${f.k} kcal`], ["Ölçü", unitTxt(f)]];
  if (f.g) rows.push(["100 g", `${Math.round(f.k / f.g * 100)} kcal`]);
  const gtxt = v => `${String(Math.round(v * 10) / 10).replace(".", ",")} g`;
  if (f.kh != null) rows.push(["Karbonhidrat", gtxt(f.kh)]);
  if (f.yg != null) rows.push(["Yağ", gtxt(f.yg)]);
  if (f.p != null) rows.push(["Protein", gtxt(f.p)]);
  rows.push(["Kategori", CAT_NAME[catOfFood(id)]]);
  if (f.recipe) rows.push(["Malzemeler", f.recipe.map(x => { const i = foodById(x.f); return i ? `${amountTxt(i, x.q)} ${i.n}` : ""; }).join(", ")]);
  $("shInfo").innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("");
  $("sheet").hidden = false;
  requestAnimationFrame(() => { document.body.classList.add("sheet-open"); fitNames($("shCard")); });
}
function openSheet(id) {
  sheetMode(false);
  sheetFood = foodById(id); if (!sheetFood) return; sheetQ = 1; sheetG = !!sheetFood.gm; $("shIn").hidden = true; $("shQ").hidden = false;
  $("shCard").dataset.c = catOfFood(id);
  $("shName").textContent = sheetFood.n;
  $("shMode").hidden = !sheetFood.g;
  drawSheet(); $("sheet").hidden = false;
  requestAnimationFrame(() => { document.body.classList.add("sheet-open"); fitNames($("shCard")); });
}
const gStep = () => sheetFood.g >= 100 ? 10 : 5;
function drawSheet() {
  const f = sheetFood, grams = Math.round(sheetQ * (f.g || 0));
  document.querySelectorAll("#shMode button").forEach(b => b.setAttribute("aria-pressed", (b.dataset.m === "g") === sheetG));
  if (sheetG) { $("shQ").textContent = grams; $("shUnit").textContent = "gram"; }
  else { $("shQ").textContent = qtxt(sheetQ); $("shUnit").textContent = f.gm ? `× ${f.u}` : f.u + (f.g ? ` · ${grams} g` : ""); }
  $("shK").textContent = fmt(f.k * sheetQ);
  const qs = [0.5, 1, 1.5, 2, 3];
  $("shChips").innerHTML = qs.map(q => `<button data-q="${q}" aria-pressed="${Math.abs(q - sheetQ) < 1e-6}">${sheetG ? Math.round(q * f.g) : String(q).replace(".", ",")}</button>`).join("");
}
function closeSheet() { document.body.classList.remove("sheet-open"); setTimeout(() => { $("sheet").hidden = true; }, REDUCED ? 0 : 260); }
// Gram modunda sayıya dokun: tam gramı klavyeyle yaz
$("shQ").addEventListener("click", () => {
  if (!sheetG) return;
  const inp = $("shIn"); inp.value = Math.round(sheetQ * sheetFood.g); inp.hidden = false; $("shQ").hidden = true; inp.focus(); inp.select();
});
const commitGram = () => {
  const inp = $("shIn"); if (inp.hidden) return;
  const v = parseInt(inp.value, 10); if (v > 0) sheetQ = v / sheetFood.g;
  inp.hidden = true; $("shQ").hidden = false; drawSheet();
};
$("shIn").addEventListener("blur", commitGram);
$("shIn").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $("shIn").blur(); } });
$("sheet").addEventListener("click", e => {
  const t = e.target.closest("button");
  if (e.target === $("sheet")) return closeSheet();
  if (!t) return;
  if (t.dataset.m) { sheetG = t.dataset.m === "g"; drawSheet(); }
  else if (t.dataset.step) {
    if (sheetG) { const g = Math.max(gStep(), Math.round(sheetQ * sheetFood.g / gStep()) * gStep() + Math.sign(+t.dataset.step) * gStep()); sheetQ = g / sheetFood.g; }
    else sheetQ = Math.max(0.5, Math.min(10, Math.round((sheetQ + +t.dataset.step) * 2) / 2));
    drawSheet();
  }
  else if (t.dataset.q) { sheetQ = +t.dataset.q; drawSheet(); }
  else if (t.id === "shAdd") { addEntries([{ f: sheetFood, q: sheetQ }]); closeSheet(); }
  else if (t.id === "shClose") closeSheet();
});

// İsimler büyük yazılır; sığmazsa küçülür (en fazla 3 satır, uzun kelime taşmaz)
function fitNames(root = document) {
  root.querySelectorAll(".card .cn, .sh-name").forEach(el => {
    const max = el.classList.contains("sh-name") ? 44 : el.closest(".sm") ? 23 : 30, min = 17, lines = el.classList.contains("sh-name") ? 2 : 3;
    let s = max; el.style.fontSize = s + "px";
    while (s > min && (el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().height > s * 1.04 * lines + 2)) { s -= 1; el.style.fontSize = s + "px"; }
  });
}
addEventListener("resize", () => fitNames());
$("todayList").addEventListener("click", e => {
  const t = e.target.closest("button"); if (!t) return;
  if (t.dataset.del) { const gone = log.find(x => x.id === t.dataset.del); log = log.filter(x => x.id !== t.dataset.del); save(); render(); }
  if (t.dataset.q) { const x = log.find(y => y.id === t.dataset.q); x.q = Math.max(0.5, Math.round((x.q + +t.dataset.d) * 2) / 2); save(); render(); }
});

function renderTrend() {
  const est = estimate();
  $("tTdee").textContent = "≈ " + fmt(est.tdee);
  const last7 = []; for (let i = 1; i <= 7; i++) { const t = dayTotal(addDays(today(), -i)); if (t > 0) last7.push(t); }
  $("tAvg").textContent = last7.length ? "≈ " + fmt(last7.reduce((a, b) => a + b, 0) / last7.length) : "–";
  $("confBar").style.width = Math.round(est.c * 100) + "%";
  $("confTxt").textContent = `${est.logged}/28 gün kayıt · ${est.weighs} tartı`;
  $("confNote").textContent = est.measured == null
    ? `Şimdilik başlangıç tahminin (${fmt(set.tdee)}) kullanılıyor. En az 10 gün kayıt ve 2 tartı olunca uygulama kendi ölçümüne geçmeye başlar.`
    : `Ölçülen ≈ ${fmt(est.measured)} kcal. Güven arttıkça başlangıç tahmininden buna kayıyor.`;
  const tr = kgTrend().slice(-30);
  if (tr.length < 2) { $("kgChart").innerHTML = `<p class="muted small">En az iki tartı girince grafik çıkar.</p>`; return; }
  const vals = tr.flatMap(p => [p.raw, p.ema]).filter(v => v != null);
  const lo = Math.min(...vals) - 0.5, hi = Math.max(...vals) + 0.5, W = 320, H = 140;
  const x = i => 8 + i * (W - 16) / (tr.length - 1), y = v => H - 18 - (v - lo) / (hi - lo) * (H - 30);
  const line = tr.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.ema).toFixed(1)}`).join("");
  const dots = tr.map((p, i) => p.raw == null ? "" : `<circle cx="${x(i).toFixed(1)}" cy="${y(p.raw).toFixed(1)}" r="3"/>`).join("");
  const lastEma = tr[tr.length - 1].ema;
  $("kgChart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Kilo eğilimi"><path d="${line}"/>${dots}
    <text x="${W - 8}" y="${y(lastEma) - 8}" text-anchor="end">${lastEma.toFixed(1).replace(".", ",")} kg</text>
    <text x="8" y="${H - 2}" class="ax">${tr[0].d.slice(5).replace("-", ".")}</text><text x="${W - 8}" y="${H - 2}" text-anchor="end" class="ax">bugün</text></svg>`;
}
$("kgForm")?.addEventListener("submit", e => {
  e.preventDefault(); const v = parseFloat($("kgIn").value.replace(",", "."));
  if (!(v > 30 && v < 300)) return;
  kg[today()] = v; save(); $("kgIn").value = ""; $("kgIn").blur(); render(); toast(`Bugün ${String(v).replace(".", ",")} kg`);
});

// Mifflin-St Jeor × 1,45 (hafif aktif): sadece öneri, asıl değer kullanıcının
function bmrHint() {
  const lastKg = latestKg();
  if (!set.boy || !lastKg || !set.yas || !set.sex) return null;
  return r10((10 * lastKg + 6.25 * set.boy - 5 * set.yas + (set.sex === "e" ? 5 : -161)) * 1.45);
}
const latestKg = () => { const k = Object.keys(kg).sort().pop(); return k ? kg[k] : null; };
function renderSettings() {
  $("sGoal").value = set.goal;
  $("pBoy").value = set.boy || ""; $("pYas").value = set.yas || ""; $("pKg").value = latestKg() ?? "";
  document.querySelectorAll("#pSex button").forEach(b => b.setAttribute("aria-pressed", b.dataset.s === set.sex));
  const foods = allFoods().sort((a, b) => a.n.localeCompare(b.n, "tr"));
  $("foodList").innerHTML = foods.map(f => `<li><span><b>${esc(f.n)}</b> <small>${esc(unitTxt(f))}</small></span>
    <input type="number" inputmode="numeric" value="${f.k}" data-k="${f.id}" aria-label="${esc(f.n)} kcal"><button class="x" data-hide="${f.id}" aria-label="Kaldır">×</button></li>`).join("");
}
$("sGoal").addEventListener("change", e => { set.goal = Math.max(800, Math.min(6000, +e.target.value || 2000)); save(); render(); });
$("pBoy").addEventListener("change", e => { set.boy = +e.target.value || null; save(); render(); });
$("pYas").addEventListener("change", e => { set.yas = +e.target.value || null; save(); render(); });
$("pKg").addEventListener("change", e => { const v = parseFloat(String(e.target.value).replace(",", ".")); if (v > 30 && v < 300) { kg[today()] = v; save(); render(); } });
$("pSex").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { set.sex = b.dataset.s; save(); render(); } });
$("foodList").addEventListener("change", e => {
  const id = e.target.dataset.k; if (!id) return;
  const f = foodById(id); myFoods[id] = Object.assign({}, f, { k: Math.max(0, +e.target.value || 0) }); save(); render();
});
$("foodList").addEventListener("click", e => {
  const id = e.target.dataset && e.target.dataset.hide; if (!id) return;
  const f = foodById(id);
  if (id.startsWith("my-")) delete myFoods[id]; else hidden.push(id);
  save(); render(); toast(`${f.n} kaldırıldı`, () => { if (id.startsWith("my-")) myFoods[id] = f; else hidden = hidden.filter(h => h !== id); save(); render(); });
});
$("exportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ app: "FoodTrack", v: 1, log, myFoods, hidden, kg, set }, null, 1)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `foodtrack-yedek-${today()}.json`; a.click();
});
$("importIn").addEventListener("change", async e => {
  try {
    const d = JSON.parse(await e.target.files[0].text());
    if (d.app !== "FoodTrack") throw 0;
    ({ log, myFoods, hidden, kg } = d); set = Object.assign(set, d.set); save(); render(); toast("Yedek yüklendi");
  } catch (_) { toast("Bu dosya bir FoodTrack yedeği değil"); }
});


// ---------- Ekle sekmesi: listeye yeni yiyecek (tarif de aynı formdan, malzemeden hesaplanır) ----------
const UNITS = ["porsiyon", "tabak", "kase", "dilim", "adet", "bardak", "avuç", "fincan", "kupa"];
let nfCat = "anayemek", nfUnit = "porsiyon", ing = [];
function renderNew() {
  $("nfCat").innerHTML = Object.keys(CAT_NAME).filter(c => c !== "diger").map(c => `<button type="button" data-c="${c}" aria-pressed="${c === nfCat}">${CAT_NAME[c]}</button>`).join("");
  $("nfUnit").innerHTML = UNITS.map(u => `<button type="button" data-u="${u}" aria-pressed="${u === nfUnit}">${u}</button>`).join("");
  document.querySelectorAll("#v-ekle .u-l").forEach(s => { s.textContent = nfUnit; });
  const opts = allFoods().sort((a, b) => a.n.localeCompare(b.n, "tr"));
  $("ingPick").innerHTML = `<option value="">Malzeme seç…</option>` + opts.map(f => `<option value="${f.id}">${esc(f.n)} (${esc(unitTxt(f))} · ${f.k})</option>`).join("");
  drawIng(false);
}
function drawIng(fill = true) {
  $("ingList").innerHTML = ing.map((x, i) => { const f = foodById(x.f); return f ? `<li><span><b>${esc(f.n)}</b><small>${esc(amountTxt(f, x.q))} · ${fmt(f.k * x.q)} kcal</small></span>
    <span class="step"><button type="button" data-iq="${i}" data-d="-0.5" aria-label="Azalt">−</button><button type="button" data-iq="${i}" data-d="0.5" aria-label="Artır">+</button><button type="button" class="del" data-irm="${i}" aria-label="Çıkar">×</button></span></li>` : ""; }).join("");
  const total = ing.reduce((s, x) => s + (foodById(x.f)?.k || 0) * x.q, 0), serv = Math.max(1, +$("nfServ").value || 1);
  const grams = ing.reduce((s, x) => s + (foodById(x.f)?.g || 0) * x.q, 0);
  $("nfPer").textContent = fmt(total / serv);
  if (fill && ing.length) { $("nfKcal").value = Math.round(total / serv); if (grams) $("nfG").value = Math.round(grams / serv); link("kcal"); }
}
// gram ↔ kcal bağlantısı
function link(from) {
  const g = +$("nfG").value, k = +$("nfKcal").value, k100 = +$("nf100").value;
  if (!(g > 0)) return;
  if (from === "100" && k100 > 0) $("nfKcal").value = Math.round(k100 * g / 100);
  else if (k > 0) $("nf100").value = Math.round(k / g * 100);
}
$("nfG").addEventListener("input", () => link(+$("nf100").value && !+$("nfKcal").value ? "100" : "kcal"));
$("nfKcal").addEventListener("input", () => link("kcal"));
$("nf100").addEventListener("input", () => link("100"));
$("nfCat").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { nfCat = b.dataset.c; renderNew(); } });
$("nfUnit").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { nfUnit = b.dataset.u; renderNew(); } });
$("ingAdd").addEventListener("click", () => { const id = $("ingPick").value; if (!id) return; const ex = ing.find(x => x.f === id); ex ? ex.q += 1 : ing.push({ f: id, q: 1 }); drawIng(); });
$("ingList").addEventListener("click", e => {
  const t = e.target.closest("button"); if (!t) return;
  if (t.dataset.irm != null) ing.splice(+t.dataset.irm, 1);
  if (t.dataset.iq != null) { const x = ing[+t.dataset.iq]; x.q = Math.max(0.5, x.q + +t.dataset.d); }
  drawIng();
});
$("nfServ").addEventListener("input", () => drawIng());
$("nfForm").addEventListener("submit", e => {
  e.preventDefault();
  const n = $("nfName").value.trim(); if (!n) return;
  link("100");
  const k = +$("nfKcal").value, g = +$("nfG").value || null;
  if (!(k > 0)) { $("nfStatus").textContent = "Kaloriyi yaz (1 birim ya da 100 g)"; return; }
  const id = "my-" + Date.now().toString(36);
  myFoods[id] = { id, n, c: nfCat, u: nfUnit, g, k: Math.round(k), t: "soag", a: [n] };
  if (ing.length) Object.assign(myFoods[id], { recipe: ing.map(x => ({ ...x })), serv: Math.max(1, +$("nfServ").value || 1) });
  save(); e.target.reset(); ing = []; $("nfServ").value = 1; $("nfCalc").open = false;
  $("nfStatus").textContent = `${n} listene eklendi`; setTimeout(() => { $("nfStatus").textContent = ""; }, 2500);
  sugCache = null; render();
});
$("goAdd").addEventListener("click", () => show("ekle"));
$("ekleBack").addEventListener("click", () => show("liste"));

// ---------- görünümler ----------
// ---------- sekmeler ----------
let tab = "bugun", tumFrom = "bugun";
function show(v, from) {
  $("v-" + v).scrollTop = 0;
  tab = v;
  if (v === "tum") { tumFrom = from || "bugun"; $("tumBackL").textContent = tumFrom === "ekle" ? "Ekle" : "Bugün"; }
  const navTab = v === "tum" ? "bugun" : v === "ekle" ? "liste" : v;
  document.querySelectorAll("#tabs button").forEach(x => x.dataset.tab === navTab ? x.setAttribute("aria-current", "page") : x.removeAttribute("aria-current"));
  ["bugun", "tum", "liste", "ekle", "ayar"].forEach(t => { $("v-" + t).hidden = t !== v; });
  $("v-" + v).scrollTop = 0; render(); syncMini(); syncInd();
}

// ---------- SportTrack'teki gibi: kayan menü göstergesi + kaydırarak sayfa geçişi ----------
const PAGES = ["bugun", "liste", "ayar"];
const tabBtn = t => document.querySelector(`#tabs button[data-tab="${t}"]`);
const navOf = v => v === "tum" ? "bugun" : v === "ekle" ? "liste" : v;
function placeInd(a, b, p, dragging) {
  const ind = $("tabInd"); if (!ind || !a) return; b = b || a;
  ind.classList.toggle("drag", !!dragging);
  ind.style.left = (a.offsetLeft + (b.offsetLeft - a.offsetLeft) * p) + "px";
  ind.style.width = (a.offsetWidth + (b.offsetWidth - a.offsetWidth) * p) + "px";
}
const syncInd = () => { if (drag && drag.d && !drag.busy) return; placeInd(tabBtn(navOf(tab)), null, 0); };
addEventListener("resize", syncInd);
function prepView(v) { if (v === "liste") renderAll($("listGrid")); if (v === "ayar") renderSettings(); if (v === "bugun") renderToday(); }
// Dokunarak geçiş: çıkan sayfa bulanıklaşıp kayar, gelen bulanıktan netleşir
function goPage(v) {
  if (v === tab) return;
  const from = PAGES.indexOf(navOf(tab)), to = PAGES.indexOf(v), dir = to > from ? 1 : -1;
  const oldEl = $("v-" + tab);
  show(v);
  if (REDUCED) return;
  // Çıkan sayfa kendi yerinde (kaydırması korunarak) bulanıklaşıp kayar, gelen sayfa en üstten netleşir
  oldEl.hidden = false; oldEl.style.zIndex = "4"; oldEl.style.pointerEvents = "none";
  oldEl.style.setProperty("--dx", -dir * innerWidth + "px"); oldEl.classList.add("xfade-out");
  setTimeout(() => { oldEl.classList.remove("xfade-out"); oldEl.style.zIndex = ""; oldEl.style.pointerEvents = ""; if (tab !== oldEl.id.slice(2)) oldEl.hidden = true; }, 420);
  const el = $("v-" + v);
  el.style.setProperty("--dx", dir * innerWidth + "px"); el.classList.remove("xfade-in"); void el.offsetWidth; el.classList.add("xfade-in"); setTimeout(() => el.classList.remove("xfade-in"), 450);
}
$("tabs").addEventListener("click", e => { const b = e.target.closest("button[data-tab]"); if (b) goPage(b.dataset.tab); });

// Parmağı takip eden sürükleme: sayfada ya da alt menüde yana kaydır
const NO_SWIPE = ".slides, .sheet, input, select, textarea, .scrolly, .catpick, .unitpick";
let drag = null, suppressClick = 0;
function startDrag(dx, zone) {
  const from = PAGES.indexOf(navOf(tab));
  const to = from + (zone === "tabs" ? (dx > 0 ? 1 : -1) : (dx < 0 ? 1 : -1)), dir = to > from ? 1 : -1;
  const cur = $("v-" + tab), d = { zone, from, to, dir, cur, tgt: null, W: innerWidth, span: innerWidth };
  if (to >= 0 && to < PAGES.length && PAGES.indexOf(navOf(tab)) === PAGES.indexOf(tab)) {
    const tgt = $("v-" + PAGES[to]); prepView(PAGES[to]);
    tgt.scrollTop = 0; tgt.hidden = false; // her sayfa kendi kaydırmasında: gelen sayfa hep en üstten
    Object.assign(tgt.style, { zIndex: "5", pointerEvents: "none" });
    d.tgt = tgt;
    if (zone === "tabs") { const A = tabBtn(PAGES[from]), B = tabBtn(PAGES[to]); d.span = Math.max(40, Math.abs((B.offsetLeft + B.offsetWidth / 2) - (A.offsetLeft + A.offsetWidth / 2))); }
  }
  [cur, d.tgt].forEach(el => el && (el.style.willChange = "transform, filter, opacity", el.style.transition = "none"));
  return d;
}
const rawProgress = (d, dx) => (dx * (d.zone === "page" ? -d.dir : d.dir)) / d.span;
const progressOf = (d, dx) => Math.max(0, Math.min(1, rawProgress(d, dx)));
// Menüde zincirleme (SportTrack 3.8): hedefe ulaşınca anında geç ve sonrakine devam et; başlangıcın gerisine çekilince ters yöne dön
const parkInd = () => placeInd(tabBtn(navOf(tab)), null, 0, true);
function commitInstant(d) { clearStyles(d.cur); clearStyles(d.tgt); d.cur.hidden = true; show(PAGES[d.to]); }
function cancelInstant(d) { clearStyles(d.cur); clearStyles(d.tgt); if (d.tgt) d.tgt.hidden = true; }
function paint(d, p, dragging = true) {
  placeInd(tabBtn(PAGES[d.from]), tabBtn(PAGES[d.to]), p, dragging);
  const x = -d.dir * p * d.W, pc = p * p * (3 - 2 * p);
  d.cur.style.transform = `translateX(${x}px)`; d.cur.style.filter = `blur(${(12 * pc).toFixed(1)}px)`; d.cur.style.opacity = (1 - 0.4 * pc).toFixed(3);
  d.tgt.style.transform = `translateX(${(d.dir * d.W + x).toFixed(1)}px)`; d.tgt.style.filter = `blur(${(12 * (1 - pc)).toFixed(1)}px)`; d.tgt.style.opacity = (0.6 + 0.4 * pc).toFixed(3);
}
const clearStyles = el => { if (el) ["transform", "filter", "opacity", "transition", "willChange", "position", "top", "left", "right", "zIndex", "pointerEvents"].forEach(k => el.style[k] = ""); };
function endDrag(d, prog, v) {
  const done = !!d.tgt && (prog > 0.4 || (v > 0.45 && prog > 0.05));
  const ease = "transform .28s cubic-bezier(.2,.8,.2,1), filter .28s ease, opacity .28s ease";
  [d.cur, d.tgt].forEach(el => el && (el.style.transition = ease));
  requestAnimationFrame(() => { if (d.tgt) paint(d, done ? 1 : 0, false); else d.cur.style.transform = ""; });
  setTimeout(() => {
    if (done) {
      // Yeni sayfa her zaman en üstten başlasın: önce kaydırmayı sıfırla, sonra sayfayı yerine koy
      clearStyles(d.cur); clearStyles(d.tgt); show(PAGES[d.to], true);
    } else { clearStyles(d.cur); clearStyles(d.tgt); if (d.tgt) d.tgt.hidden = true; syncInd(); }
  }, 290);
}
document.addEventListener("touchstart", e => {
  if (drag && drag.busy) return;
  const tg = e.target;
  if (e.touches.length !== 1 || document.body.classList.contains("sheet-open") || (tg.closest && tg.closest(NO_SWIPE))) { drag = null; return; }
  const t = e.touches[0];
  drag = { zone: tg.closest && tg.closest("#tabs") ? "tabs" : "page", x0: t.clientX, y0: t.clientY, lx: t.clientX, lt: Date.now(), vx: 0, d: null, dead: false };
}, { passive: true });
document.addEventListener("touchmove", e => {
  if (!drag || drag.dead) return;
  const t = e.touches[0], dx = t.clientX - drag.x0, dy = t.clientY - drag.y0;
  if (!drag.d) {
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag.dead = true; return; }
    if (Math.abs(dx) < 10) return;
    cancelPress();
    const d = startDrag(dx, drag.zone);
    if (!d.tgt) { clearStyles(d.cur); if (drag.zone !== "page") { drag.dead = true; return; } }
    drag.d = d;
  }
  e.preventDefault();
  const now = Date.now(); drag.vx = (t.clientX - drag.lx) / Math.max(1, now - drag.lt); drag.lx = t.clientX; drag.lt = now;
  if (drag.zone === "tabs" && (drag.d.tgt || drag.d.parked)) {
    let guard = 0;
    while (guard++ < 4) {
      const d = drag.d; if (d.parked) break;
      const raw = rawProgress(d, t.clientX - drag.x0);
      if (raw >= 1) {
        // Hedef sekmeye ulaşıldı: geç, yeni başlangıç noktası buradan
        drag.x0 += d.dir * d.span; commitInstant(d);
        const ndx = t.clientX - drag.x0;
        if (Math.abs(ndx) < 1) { drag.d = { tgt: null, cur: $("v-" + tab), zone: "tabs", parked: true }; parkInd(); break; }
        const nd = startDrag(ndx, "tabs"); if (!nd.tgt) { clearStyles(nd.cur); drag.d = { tgt: null, cur: nd.cur, zone: "tabs", parked: true }; parkInd(); break; }
        drag.d = nd; continue;
      }
      if (raw < 0) {
        // Başlangıcın gerisine çekildi: ters yöndeki sekmeye dön
        cancelInstant(d);
        const nd = startDrag(t.clientX - drag.x0, "tabs"); if (!nd.tgt) { clearStyles(nd.cur); drag.d = { tgt: null, cur: nd.cur, zone: "tabs", parked: true }; parkInd(); break; }
        drag.d = nd; continue;
      }
      break;
    }
    if (drag.d.parked) {
      // Uçtaki sekmede: parmak tekrar hareket edince yeni hedef ara
      const ndx = t.clientX - drag.x0;
      if (Math.abs(ndx) >= 8) { const nd = startDrag(ndx, "tabs"); if (nd.tgt) drag.d = nd; else clearStyles(nd.cur); }
    }
  }
  const ddx = t.clientX - drag.x0;
  if (drag.d.tgt) { drag.prog = progressOf(drag.d, ddx); paint(drag.d, drag.prog); }
  else if (!drag.d.parked) drag.d.cur.style.transform = `translateX(${ddx * 0.25}px)`; // kenarda hafif lastik etkisi
}, { passive: false });
function finishTouch(cancel) {
  if (!drag || !drag.d) { drag = null; return; }
  if (drag.d.parked && !drag.d.tgt) { suppressClick = Date.now(); drag = null; syncInd(); return; }
  const g = drag; g.busy = true; suppressClick = Date.now();
  const sgn = g.d.zone === "page" ? -g.d.dir : g.d.dir;
  endDrag(g.d, cancel ? 0 : (g.prog || 0), cancel ? 0 : g.vx * sgn);
  setTimeout(() => { if (drag === g) drag = null; }, 300);
}
document.addEventListener("touchend", () => finishTouch(false), { passive: true });
document.addEventListener("touchcancel", () => finishTouch(true), { passive: true });
// Sürüklemeden sonra gelen tıklamayı yut (kart eklenmesin, sekme yanlış seçilmesin)
document.addEventListener("click", e => { if (Date.now() - suppressClick < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
$("moreBtn").addEventListener("click", () => show("tum"));
$("tumBack").addEventListener("click", () => show(tumFrom));
function render() {
  $("topSub").textContent = new Date().toLocaleDateString("tr-TR", { day: "numeric", month: "short", weekday: "short" });
  renderToday(); if (tab === "tum") renderAll(); if (tab === "ekle") renderNew(); if (tab === "liste") renderAll($("listGrid")); if (tab === "ayar") renderSettings();
}
render(); requestAnimationFrame(syncInd);
setInterval(render, 5 * 60 * 1000); // saat dilimi değişince öneriler güncellensin
document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });

// ---------- çevrimdışı + güncelleme ----------
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").then(reg => {
    const notify = w => { $("updateToast").hidden = false; $("updateBtn").onclick = () => w.postMessage("skip"); };
    if (reg.waiting && navigator.serviceWorker.controller) notify(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const w = reg.installing;
      w && w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) notify(w); });
    });
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!reloaded) { reloaded = true; location.reload(); } });
}
setTimeout(() => { const sp = $("splash"); sp.classList.add("hide"); setTimeout(() => sp.remove(), 450); }, 700);
