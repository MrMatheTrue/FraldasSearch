"use strict";
/* Radar de Fraldas — front. Sem dependências. Todo texto vindo dos dados entra via textContent (sem innerHTML). */
const $ = id => document.getElementById(id);
const SZ = ["PRE", "RN", "P", "M", "G", "XG", "XXG", "XXXG"];
// faixas de peso (kg) para o filtro; o overlap com a faixa de cada oferta decide o que aparece
const KG_BANDS = { infantil: [[0, 4], [4, 6], [6, 8], [8, 10], [10, 12], [12, 15], [15, 99]], adulto: [[0, 40], [40, 70], [70, 90], [90, 999]] };
const kgN = n => String(n).replace(".", ",");
const kgBand = ([a, b]) => a === 0 ? "Até " + b + " kg" : b >= 99 ? "Acima de " + a + " kg" : a + " a " + b + " kg";
const kgText = d => (d.ke ? "≈ " : "") + (d.kg[0] === 0 ? "até " + kgN(d.kg[1]) + " kg" : d.kg[1] == null ? "acima de " + kgN(d.kg[0]) + " kg" : kgN(d.kg[0]) + "–" + kgN(d.kg[1]) + " kg");
const kgFits = (d, band) => !!d.kg && d.kg[0] < band[1] && (d.kg[1] ?? 999) > band[0];
const KN = { descartavel: "Descartável", calca: "Calça", noturna: "Noturna" };
const SORTS = [["ppu", "Menor preço por fralda", "Menor por fralda"], ["p", "Menor preço do pacote", "Menor pacote"], ["off", "Maior desconto", "Maior desconto"], ["gap", "Melhor vs. histórico", "Vs. histórico"]];
const PAGE = 24, NS = "http://www.w3.org/2000/svg";
const fine = matchMedia("(pointer:fine)").matches, calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
const brl = (n, mx = 2) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: mx });
const unit = n => brl(n, 3);
const dmy = s => s.split("-").reverse().join("/");

function h(tag, cls, txt, attrs) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
  return e;
}
function svgUse(id, cls, vb) {
  const s = document.createElementNS(NS, "svg");
  if (cls) s.setAttribute("class", cls);
  if (vb) s.setAttribute("viewBox", vb);
  s.setAttribute("aria-hidden", "true");
  const u = document.createElementNS(NS, "use");
  u.setAttribute("href", "#" + id);
  s.appendChild(u);
  return s;
}

/* ---------- estado ---------- */
let D = [], M = {}, shown = 0, view = [];
const S = { kg: "", aud: "infantil", sz: "", kd: "", st: "", so: "ppu", good: false, fav: false, q: "" };
const isAdult = d => d.k === "geriatrica";
const inAud = d => (S.aud === "adulto") === isAdult(d);
const szLabel = (z, adult) => adult && z === "XG" ? "EG/XG" : z;
let favs = new Set();
try { favs = new Set(JSON.parse(localStorage.getItem("rf:fav") || "[]")); } catch (e) { /* sem storage: favoritos só na sessão */ }
const saveFavs = () => { try { localStorage.setItem("rf:fav", JSON.stringify([...favs])); } catch (e) { /* ignora */ } };

/* ---------- abas com "pill glide" ---------- */
function Tabs(root, onPick) {
  const pill = root.querySelector(".tab-pill");
  let btns = [];
  const api = {
    items(list, sel) {
      btns.forEach(b => b.remove());
      btns = list.map(([v, label, aria]) => {
        const b = h("button", "tab", label, { role: "tab", type: "button", "aria-selected": "false", "data-v": v });
        if (aria) b.setAttribute("aria-label", aria);
        b.addEventListener("click", () => { api.set(v); onPick(v); });
        root.appendChild(b);
        return b;
      });
      api.set(sel ?? list[0][0], true);
    },
    set(v, instant) {
      btns.forEach(b => b.setAttribute("aria-selected", String(b.dataset.v === v)));
      const a = btns.find(b => b.dataset.v === v) || btns[0];
      if (!a) return;
      if (instant) pill.style.transition = "none";
      pill.style.width = a.offsetWidth + "px";
      pill.style.transform = "translateX(" + a.offsetLeft + "px)";
      if (instant) { void pill.offsetWidth; pill.style.transition = ""; }
      root.scrollTo({ left: a.offsetLeft - (root.clientWidth - a.offsetWidth) / 2, behavior: calm || instant ? "auto" : "smooth" });
    },
    refresh() { const a = btns.find(b => b.getAttribute("aria-selected") === "true"); if (a) api.set(a.dataset.v, true); }
  };
  root.addEventListener("keydown", e => {
    const i = btns.findIndex(b => b.getAttribute("aria-selected") === "true");
    const n = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : null;
    if (n == null || !btns[n]) return;
    e.preventDefault(); btns[n].focus(); btns[n].click();
  });
  addEventListener("resize", api.refresh);
  if (document.fonts) document.fonts.ready.then(api.refresh);
  return api;
}

/* ---------- menu que nasce da origem do botão ---------- */
const menuEl = $("menu");
let menuOwner = null, menuY = 0;
function closeMenu() {
  if (!menuOwner) return;
  menuEl.classList.remove("open");
  menuOwner.setAttribute("aria-expanded", "false");
  const o = menuOwner; menuOwner = null; o.focus({ preventScroll: true });
}
function Menu(btn, getOpts, getVal, onPick) {
  const label = btn.querySelector("span");
  btn.addEventListener("click", () => {
    if (menuOwner === btn) return closeMenu();
    if (menuOwner) closeMenu();
    menuEl.replaceChildren();
    const cur = getVal();
    getOpts().forEach(([v, t]) => {
      const o = h("button", null, t, { role: "option", type: "button", "aria-selected": String(v === cur) });
      o.append(""); // espaço do ✓ (CSS)
      o.addEventListener("click", () => { onPick(v, t); closeMenu(); });
      menuEl.appendChild(o);
    });
    const r = btn.getBoundingClientRect(), vw = innerWidth, vh = innerHeight;
    menuEl.style.visibility = "hidden"; menuEl.style.transition = "none"; menuEl.classList.remove("open");
    menuEl.style.left = "0px"; menuEl.style.top = "0px";
    const w = menuEl.offsetWidth, hh = menuEl.offsetHeight;
    const left = Math.max(8, Math.min(r.left, vw - w - 8));
    const below = r.bottom + 8 + hh <= vh || r.top < hh + 16;
    const top = below ? r.bottom + 8 : r.top - 8 - hh;
    menuEl.style.left = left + "px"; menuEl.style.top = top + "px";
    menuEl.style.transformOrigin = (r.left + r.width / 2 - left) + "px " + (below ? "0" : hh + "px");
    void menuEl.offsetWidth; menuEl.style.transition = ""; menuEl.style.visibility = "";
    menuEl.classList.add("open"); menuOwner = btn; menuY = scrollY; btn.setAttribute("aria-expanded", "true");
    (menuEl.querySelector("[aria-selected=true]") || menuEl.firstChild).focus({ preventScroll: true });
  });
  return t => { label.textContent = t; };
}
document.addEventListener("pointerdown", e => { if (menuOwner && !menuEl.contains(e.target) && !menuOwner.contains(e.target)) closeMenu(); });
document.addEventListener("keydown", e => {
  if (!menuOwner) return;
  if (e.key === "Escape") return closeMenu();
  const o = [...menuEl.children], i = o.indexOf(document.activeElement);
  if (e.key === "ArrowDown") { e.preventDefault(); o[(i + 1) % o.length].focus(); }
  if (e.key === "ArrowUp") { e.preventDefault(); o[(i - 1 + o.length) % o.length].focus(); }
});
addEventListener("scroll", () => menuOwner && Math.abs(scrollY - menuY) > 60 && closeMenu(), { passive: true });
addEventListener("resize", closeMenu);

/* ---------- botão magnético ---------- */
function magnet(el) {
  if (!fine || calm) return;
  let x = 0, y = 0, tx = 0, ty = 0, raf = 0;
  const loop = () => { x += (tx - x) * .18; y += (ty - y) * .18; el.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`;
    raf = Math.abs(tx - x) + Math.abs(ty - y) > .05 || tx || ty ? requestAnimationFrame(loop) : (el.style.transform = "", 0); };
  addEventListener("pointermove", e => {
    const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, dx = e.clientX - cx, dy = e.clientY - cy;
    if (Math.hypot(dx, dy) < Math.max(r.width, 90)) { tx = dx * .28; ty = dy * .38; } else { tx = ty = 0; }
    if (!raf) raf = requestAnimationFrame(loop);
  }, { passive: true });
}

/* ---------- inclinação por velocidade (ponteiro + rolagem do carrossel) ---------- */
const clampN = (v, m) => Math.max(-m, Math.min(m, v));
function velocityTilt(items) {
  if (calm) return;
  items.forEach(el => {
    let lx = 0, ly = 0, lt = 0, ry = 0, rx = 0, ty = 0, tx = 0, raf = 0;
    const step = () => {
      ry += (ty - ry) * .2; rx += (tx - rx) * .2; ty *= .86; tx *= .86;
      el.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      raf = Math.abs(ry) + Math.abs(rx) + Math.abs(ty) + Math.abs(tx) > .05 ? requestAnimationFrame(step) : (el.style.transform = "", 0);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(step); };
    el.addEventListener("pointermove", e => {
      if (e.pointerType !== "mouse") return;
      const t = performance.now(), dt = Math.max(8, t - lt);
      if (lt && t - lt < 120) { ty = clampN((e.clientX - lx) / dt * 9, 16); tx = clampN(-(e.clientY - ly) / dt * 9, 16); kick(); }
      lx = e.clientX; ly = e.clientY; lt = t;
    });
    el.addEventListener("pointerleave", () => { lt = 0; });
    el._kick = v => { ty = clampN(v, 18); kick(); };
  });
}
function scrollTilt(scroller, getItems) {
  if (calm) return;
  let ls = scroller.scrollLeft, lt = performance.now();
  scroller.addEventListener("scroll", () => {
    const t = performance.now(), dt = Math.max(8, t - lt), v = (scroller.scrollLeft - ls) / dt * 6;
    ls = scroller.scrollLeft; lt = t; getItems().forEach(el => el._kick && el._kick(-v));
  }, { passive: true });
}

/* ---------- segurar para confirmar ---------- */
function holdToConfirm(btn, ms, done) {
  let t0 = 0, raf = 0;
  const label = btn.firstElementChild, idle = label.textContent;
  const tick = () => {
    const p = Math.min(1, (performance.now() - t0) / ms);
    btn.style.setProperty("--h", p);
    if (p >= 1) { stop(true); return; }
    raf = requestAnimationFrame(tick);
  };
  const start = () => { if (btn.disabled || t0) return; t0 = performance.now(); btn.classList.add("on"); label.textContent = "Segurando…"; raf = requestAnimationFrame(tick); };
  const stop = ok => {
    cancelAnimationFrame(raf); raf = 0; t0 = 0; btn.classList.remove("on"); btn.style.setProperty("--h", 0); label.textContent = idle;
    if (ok) { btn.classList.add("done"); setTimeout(() => btn.classList.remove("done"), 450); done(); }
  };
  btn.addEventListener("pointerdown", e => { btn.setPointerCapture?.(e.pointerId); start(); });
  ["pointerup", "pointercancel", "pointerleave"].forEach(ev => btn.addEventListener(ev, () => t0 && stop(false)));
  btn.addEventListener("keydown", e => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); start(); } });
  btn.addEventListener("keyup", e => { if ((e.key === " " || e.key === "Enter") && t0) stop(false); });
  btn.addEventListener("contextmenu", e => e.preventDefault());
}

/* ---------- botão → progresso ---------- */
function progressBtn(btn, ms, work) {
  const fill = btn.querySelector(".fill");
  btn.addEventListener("click", () => {
    btn.style.setProperty("--dur", ms + "ms");
    btn.classList.remove("loading"); void btn.offsetWidth; btn.classList.add("loading");
    fill.addEventListener("animationend", () => { if (work) work(); btn.classList.remove("loading"); }, { once: true });
  });
}

/* ---------- dados derivados ---------- */
function spark(hs) {
  if (hs.length < 2) return null;
  const W = 96, H = 26, v = hs.map(p => p[1]), a = Math.min(...v), b = Math.max(...v), r = b - a || 1, x0 = hs[0][0], xr = (hs[hs.length - 1][0] - x0) || 1;
  const pts = hs.map(p => [((p[0] - x0) / xr * (W - 6) + 3), (H - 4 - (p[1] - a) / r * (H - 8))]);
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("width", W); s.setAttribute("height", H); s.setAttribute("role", "img"); s.setAttribute("aria-label", "histórico de preço por fralda");
  const l = document.createElementNS(NS, "polyline");
  l.setAttribute("points", pts.map(p => p.map(n => n.toFixed(1)).join(",")).join(" "));
  l.setAttribute("fill", "none"); l.setAttribute("stroke", "#3B8DB8"); l.setAttribute("stroke-width", "2.5"); l.setAttribute("stroke-linecap", "round"); l.setAttribute("stroke-linejoin", "round");
  const c = document.createElementNS(NS, "circle"), q = pts[pts.length - 1];
  c.setAttribute("cx", q[0]); c.setAttribute("cy", q[1]); c.setAttribute("r", "3.5"); c.setAttribute("fill", "#15304A");
  s.append(l, c); return s;
}
function signal(d) {
  if (d.sig === "COMPRE") return h("span", "chip k", "Compre agora");
  if (d.sig === "BOM") return h("span", "chip g", "Bom momento");
  if (d.sig === "ESPERE") return h("span", "chip w", "Espere");
  return null;
}
function heartBtn(d) {
  const b = h("button", "heart", null, { type: "button", "aria-pressed": String(favs.has(d.url)), "aria-label": "Favoritar: " + d.t });
  b.appendChild(svgUse("i-heart", "hrt", "0 0 24 24"));
  b.addEventListener("click", () => {
    const on = !favs.has(d.url);
    on ? favs.add(d.url) : favs.delete(d.url);
    b.setAttribute("aria-pressed", String(on)); b.classList.remove("pulse"); void b.offsetWidth; b.classList.add("pulse");
    saveFavs(); favCount();
    if (S.fav && !on) setTimeout(render, 450);
  });
  return b;
}
function card(d, i) {
  const c = h("article", "card"); c.style.setProperty("--i", Math.min(i, 12));
  const hd = h("div", "hd"), ico = h("div", "ico"), info = h("div");
  const sl = szLabel(d.sz, isAdult(d));
  ico.appendChild(svgUse("i-diaper", null, "0 0 64 64")); ico.appendChild(h("b", sl.length > 3 ? "long" : null, sl));
  info.appendChild(h("h3", null, d.t));
  const ch = h("div", "chips"); ch.appendChild(h("span", "chip", d.s)); if (!isAdult(d)) ch.appendChild(h("span", "chip", KN[d.k] || d.k));
  if (d.kg) ch.appendChild(h("span", "chip w", kgText(d), d.ke ? { title: "Média do tamanho; confira na embalagem" } : null));
  const sg = signal(d); if (sg) ch.appendChild(sg);
  if (d.off > 0) ch.appendChild(h("span", "chip", "−" + d.off + "% de desconto"));
  info.appendChild(ch); hd.append(ico, info);

  const pr = h("div", "prices"), a = h("div", "pbox"), b = h("div", "pbox main");
  a.append(h("small", null, "Pacote"), h("strong", null, brl(d.p)), h("em", null, d.u + " fraldas"));
  b.append(h("small", null, "Por fralda"), h("strong", null, unit(d.ppu)), h("em", null, "valor unitário"));
  pr.append(a, b);

  const hi = h("div", "hist");
  const sp = spark(d.h); if (sp) hi.appendChild(sp);
  if (d.n >= 2) hi.appendChild(h("span", null, "Menor já visto: " + unit(d.lo) + " em " + dmy(d.lod).slice(0, 5)));
  else {
    const pg = h("span", "prog", null, { role: "img", "aria-label": "Acompanhando o preço" });
    for (let k = 0; k < 7; k++) pg.appendChild(h("i", k < d.n ? "on" : ""));
    hi.append(pg, h("span", null, "Acompanhando o preço"));
  }

  const ft = h("div", "ft"), go = h("a", "btn pop sm");
  go.href = "/go?u=" + encodeURIComponent(d.url); go.target = "_blank"; go.rel = "sponsored nofollow noopener";
  go.append(h("span", null, "Ver na " + d.s), svgUse("i-arrow", "ic arr"), h("span", "fill"), h("span", "lab-2", "Abrindo loja…"));
  go.addEventListener("click", () => { go.style.setProperty("--dur", "1100ms"); go.classList.remove("loading"); void go.offsetWidth; go.classList.add("loading");
    go.querySelector(".fill").addEventListener("animationend", () => go.classList.remove("loading"), { once: true }); });
  ft.append(heartBtn(d), go);
  c.append(hd, pr, hi, ft);
  return c;
}

/* ---------- render ---------- */
function filtered() {
  const q = S.q.toLowerCase().trim(), words = q.split(/\s+/).filter(Boolean);
  const r = D.filter(d => inAud(d) && (!S.sz || d.sz === S.sz) && (!S.kg || kgFits(d, S.kg.split("-").map(Number))) && (!S.kd || d.k === S.kd) && (!S.st || d.s === S.st) &&
    (!S.good || d.sig === "COMPRE" || d.sig === "BOM") && (!S.fav || favs.has(d.url)) &&
    words.every(w => d.t.toLowerCase().includes(w) || d.s.toLowerCase().includes(w)));
  const key = { ppu: d => d.ppu, p: d => d.p, off: d => -d.off, gap: d => -(d.gap ?? -999) }[S.so];
  return r.sort((a, b) => key(a) - key(b) || a.ppu - b.ppu);
}
function active() { return !!(S.kg || S.sz || S.kd || S.st || S.good || S.fav || S.q.trim() || S.so !== "ppu"); }
function render() {
  view = filtered(); shown = 0;
  const L = $("list"); L.replaceChildren(); L.removeAttribute("aria-busy"); L.classList.remove("swap");
  $("cnt").textContent = view.length ? view.length + (view.length === 1 ? " oferta" : " ofertas") + (S.aud === "adulto" ? " geriátricas" : " infantis") : "";
  $("clr").disabled = !active();
  if (!view.length) {
    const e = h("div", "empty"); e.appendChild(svgUse("i-diaper", "ic", "0 0 64 64")); e.firstChild.setAttribute("style", "width:64px;height:64px;margin:0 auto");
    e.append(h("h3", null, S.fav ? "Nenhum favorito ainda" : "Nenhuma oferta com esses filtros"), h("p", null, S.fav ? "Toque no coração de uma oferta para guardá-la aqui." : "Tente outro tamanho, outra loja ou limpe os filtros."));
    L.appendChild(e); $("more").hidden = true; return;
  }
  more();
}
function more() {
  const L = $("list"), next = view.slice(shown, shown + PAGE);
  next.forEach((d, i) => L.appendChild(card(d, i)));
  shown += next.length;
  const left = view.length - shown;
  $("more").hidden = left <= 0;
  $("morel").textContent = "Carregar mais ofertas (" + left + ")";
}
function favCount() {
  const n = D.length ? D.filter(d => favs.has(d.url)).length : favs.size;
  $("favn").textContent = n;
}

/* ---------- boot ---------- */
magnet($("cta"));
$("cta").addEventListener("click", e => { e.preventDefault(); $("ofertas").scrollIntoView({ behavior: calm ? "auto" : "smooth" }); });
progressBtn($("more"), 500, more);

// busca expansível
const sx = $("sx"), hdr = $("top"), q = $("q"), sbtn = $("sbtn");
const openS = () => { sx.classList.add("open"); hdr.classList.add("searching"); sbtn.setAttribute("aria-expanded", "true"); q.focus(); };
const closeS = () => { if (q.value) return; sx.classList.remove("open"); hdr.classList.remove("searching"); sbtn.setAttribute("aria-expanded", "false"); };
sbtn.addEventListener("click", () => sx.classList.contains("open") && !q.value ? closeS() : openS());
q.addEventListener("blur", () => setTimeout(closeS, 120));
q.addEventListener("keydown", e => { if (e.key === "Escape") { q.value = ""; S.q = ""; render(); closeS(); sbtn.focus(); } });
q.addEventListener("input", () => { S.q = q.value; render(); });
q.addEventListener("search", () => { S.q = q.value; render(); });

// favoritos (header)
$("favbtn").addEventListener("click", () => { S.fav = !S.fav; $("favbtn").setAttribute("aria-pressed", String(S.fav)); render(); if (S.fav) $("ofertas").scrollIntoView({ behavior: calm ? "auto" : "smooth" }); });

// toggle elástico
$("good").addEventListener("click", e => { if (e.currentTarget.disabled) return; S.good = !S.good; e.currentTarget.setAttribute("aria-checked", String(S.good)); render(); });

fetch("/data/deals.json").then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => {
  D = j.deals; M = j.meta;
  $("upd").textContent = "Atualizado em " + dmy(M.updated);
  $("s-n").textContent = M.n; $("s-s").textContent = M.stores.length;
  favCount();

  const tsz = Tabs($("szt"), v => { S.sz = v; render(); });
  const tkd = Tabs($("kdt"), v => { S.kd = v; render(); });
  tkd.items([["", "Todos os tipos"], ["descartavel", "Descartável"], ["calca", "Calça"], ["noturna", "Noturna"]]);
  const car = $("car"); let cards = [];
  scrollTilt(car, () => cards);

  const kgOpts = () => [["", "Qualquer peso"], ...KG_BANDS[S.aud].map(b => [b.join("-"), kgBand(b)])];
  const setKg = Menu($("mkg"), kgOpts, () => S.kg, (v, t) => { S.kg = v; setKg("Peso: " + (v ? t.toLowerCase() : "qualquer")); render(); });

  // monta tamanhos + carrossel para o público escolhido (infantil | geriátrica)
  function buildAudience() {
    const adult = S.aud === "adulto", pool = D.filter(inAud);
    const sizes = SZ.filter(z => pool.some(d => d.sz === z));
    S.sz = ""; S.kd = ""; S.kg = ""; setKg("Peso: qualquer");
    tsz.items([["", "Todos"], ...sizes.map(z => [z, szLabel(z, adult), "Tamanho " + szLabel(z, adult)])]);
    $("kdrow").hidden = adult; if (!adult) tkd.set("", true);
    car.replaceChildren(); cards = [];
    sizes.forEach(z => {
      const d = pool.filter(x => x.sz === z).sort((a, b) => a.ppu - b.ppu)[0], lab = szLabel(z, adult);
      const b = h("button", "bsz", null, { type: "button", "aria-label": "Tamanho " + lab + ": melhor preço " + unit(d.ppu) + " por fralda. Ver ofertas." });
      const tp = h("div", "sz"); tp.append(h("b", null, lab), svgUse("i-diaper", "ic", "0 0 64 64")); tp.lastChild.setAttribute("style", "width:34px;height:34px");
      const v = h("div", "v"); v.append(h("strong", null, unit(d.ppu)), h("small", null, "por fralda"));
      const w = h("div", "v"); w.append(h("strong", null, brl(d.p)), h("small", null, "pacote · " + d.u + " fraldas"));
      b.append(tp, v, w, h("span", "st", d.s));
      b.addEventListener("click", () => { S.sz = z; tsz.set(z); render(); $("ofertas").scrollIntoView({ behavior: calm ? "auto" : "smooth" }); });
      car.appendChild(b); cards.push(b);
    });
    velocityTilt(cards);
  }
  const taud = Tabs($("audt"), v => { S.aud = v; buildAudience(); render(); });
  taud.items([["infantil", "Infantil"], ["adulto", "Geriátrica"]], "infantil");

  const setSt = Menu($("mst"), () => [["", "Todas as lojas"], ...M.stores.map(s => [s, s])], () => S.st, (v, t) => { S.st = v; setSt(t); render(); });
  const setSo = Menu($("mso"), () => SORTS, () => S.so, (v, t) => { S.so = v; setSo(SORTS.find(s => s[0] === v)[2]); render(); });

  // bom momento: só com histórico suficiente
  const sigs = D.filter(d => d.sig === "COMPRE" || d.sig === "BOM").length;
  if (!sigs) { const g = $("good"); g.disabled = true; $("goodh").textContent = "disponível em breve"; }

  holdToConfirm($("clr"), 700, () => {
    Object.assign(S, { kg: "", sz: "", kd: "", st: "", so: "ppu", good: false, fav: false, q: "" });
    q.value = ""; closeS(); tsz.set(""); tkd.set(""); setSt("Todas as lojas"); setSo(SORTS[0][2]); setKg("Peso: qualquer");
    $("good").setAttribute("aria-checked", "false"); $("favbtn").setAttribute("aria-pressed", "false"); render();
  });

  buildAudience();
  // handoff skeleton → cards reais
  $("list").classList.add("swap");
  setTimeout(render, calm ? 0 : 280);
}).catch(() => {
  $("upd").textContent = "Não foi possível carregar os preços agora";
  const L = $("list"); L.replaceChildren(h("div", "empty", "Tente novamente em instantes.")); L.removeAttribute("aria-busy");
});
