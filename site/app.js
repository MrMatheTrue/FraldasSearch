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
const SORTS = [["ppu", "Menor preço por fralda", "Menor por fralda"], ["p", "Menor preço do pacote", "Menor pacote"], ["off", "Maior desconto", "Maior desconto"], ["gap", "Melhor vs. histórico", "Vs. histórico"], ["frt", "Menor preço com frete", "Com frete"], ["dia", "Menor custo por dia", "Por dia"]];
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
const S = { tpd: "", uf: "", free: false, kgx: null, kg: "", aud: "infantil", sz: "", kd: "", st: "", so: "ppu", good: false, fav: false, q: "" };
const isAdult = d => d.k === "geriatrica";
const inAud = d => (S.aud === "adulto") === isAdult(d);
const szLabel = (z, adult) => adult && z === "XG" ? "EG/XG" : z;
let favs = new Set();
try { favs = new Set(JSON.parse(localStorage.getItem("rf:fav") || "[]")); } catch (e) { /* sem storage: favoritos só na sessão */ }
const saveFavs = () => { try { localStorage.setItem("rf:fav", JSON.stringify([...favs])); } catch (e) { /* ignora */ } };

/* ---------- duração estimada: fraldas do pacote ÷ trocas por dia (tabela em meta.uso, vinda de normalizer/usage.py) ---------- */
const TPD_OPTS = ["3", "4", "5", "6", "7", "8", "10"];
function tpd(d) {
  const t = M.uso && M.uso[isAdult(d) ? "adulto" : "infantil"]; if (!t) return null;
  if (!isAdult(d) && d.k === "noturna") return t.noturna ?? null;       // noturna: 1 por noite, não segue o ajuste
  return S.tpd ? +S.tpd : (t[d.sz] ?? t["*"] ?? null);
}
const dias = d => { const t = tpd(d); return t ? d.u / t : null; };
const custoDia = d => { const n = dias(d); return n ? d.p / n + (d.k === "noturna" ? 1e6 : 0) : 1e9; };   // noturna (1/noite) não substitui a fralda de dia: vai depois
function duraTxt(n) {
  if (n < 1.5) return "1 dia";
  if (n >= 60) { const m = Math.round(n / 30 * 2) / 2; return String(m).replace(".", ",") + " meses"; }
  return Math.round(n) + " dias";
}

/* ---------- frete por estado (CEP -> UF só no navegador; guardamos apenas a UF) ---------- */
let FR = null, frP = null;
const loadFR = () => frP || (frP = fetch("/data/frete.json").then(r => r.ok ? r.json() : null).then(j => { FR = j; }).catch(() => { FR = null; }));
const brlN = v => "R$ " + v.toFixed(2).replace(".", ",");
function frete(d) {
  if (!S.uf || !FR) return null;
  const s = FR.stores[d.s], r = s && s.uf[S.uf];
  if (!r) return { k: "none" };
  if (r.free_min != null && d.p >= r.free_min) return { k: "free", days: r.days };
  return { k: "paid", fee: r.base, days: r.days, min: r.free_min, pickup: !!r.pickup };
}
const comFrete = d => { const f = frete(d); return !f || f.k === "none" ? 1e9 : (d.p + (f.k === "paid" ? f.fee : 0)) / d.u; };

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
/* ---------- blocos reutilizados no cartão e na página do produto ---------- */
function iconEl(d) {
  const ico = h("div", "ico"), sl = szLabel(d.sz, isAdult(d));
  ico.appendChild(svgUse("i-diaper", null, "0 0 64 64")); ico.appendChild(h("b", sl.length > 3 ? "long" : null, sl));
  if (d.i) {   // imagem direto da loja (só a URL é nossa); sem referrer; se falhar, volta o ícone
    const im = h("img", "pimg", null, { src: d.i, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer", width: 52, height: 52 });
    im.addEventListener("load", () => ico.classList.add("has"));
    im.addEventListener("error", () => im.remove());
    ico.appendChild(im);
  }
  return ico;
}
function chipsEl(d) {
  const ch = h("div", "chips"); ch.appendChild(h("span", "chip", d.s)); if (!isAdult(d)) ch.appendChild(h("span", "chip", KN[d.k] || d.k));
  if (d.kg) ch.appendChild(h("span", "chip w", kgText(d), d.ke ? { title: "Média do tamanho; confira na embalagem" } : null));
  const sg = signal(d); if (sg) ch.appendChild(sg);
  if (d.off > 0) ch.appendChild(h("span", "chip", "−" + d.off + "% de desconto"));
  return ch;
}
function pricesEl(d) {
  const pr = h("div", "prices"), a = h("div", "pbox"), b = h("div", "pbox main");
  a.append(h("small", null, "Pacote"), h("strong", null, brl(d.p)), h("em", null, d.u + " fraldas"));
  b.append(h("small", null, "Por fralda"), h("strong", null, unit(d.ppu)), h("em", null, "valor unitário"));
  pr.append(a, b); return pr;
}
function duraEl(d) {
  const nd = dias(d); if (!nd) return null;
  const el = h("div", "dura", null, { title: "Estimativa: média de trocas por dia do tamanho. Varia de criança para criança." });
  const tx = h("span"); tx.append(h("b", null, "Dura cerca de " + duraTxt(nd)), h("small", null, " · " + tpd(d) + (tpd(d) === 1 ? " troca" : " trocas") + " por dia · " + brlN(d.p / nd) + " por dia"));
  el.append(svgUse("i-cal", "ic"), tx); return el;
}
function freteEl(d) {
  if (!(S.uf && FR)) return null;
  const fr = frete(d), f = h("div", "frt");
  if (fr.k === "free") { f.append(h("span", "chip k", "Frete grátis"), h("small", null, "para " + S.uf + (fr.days ? " · " + fr.days : ""))); }
  else if (fr.k === "paid") f.append(h("span", null, "Frete a partir de " + brlN(fr.fee)), h("small", null, [fr.min != null ? "grátis a partir de " + brlN(fr.min) : "", fr.days || "", fr.pickup ? "retirada grátis em loja" : ""].filter(Boolean).join(" · ")));
  else f.append(h("small", null, "Frete: consulte na loja"));
  return f;
}
function goBtn(d) {
  const go = h("a", "btn pop sm");
  go.href = "/go?u=" + encodeURIComponent(d.url); go.target = "_blank"; go.rel = "sponsored nofollow noopener";
  go.append(h("span", null, "Ver na " + d.s), svgUse("i-arrow", "ic arr"), h("span", "fill"), h("span", "lab-2", "Abrindo loja…"));
  go.addEventListener("click", () => { go.style.setProperty("--dur", "1100ms"); go.classList.remove("loading"); void go.offsetWidth; go.classList.add("loading");
    go.querySelector(".fill").addEventListener("animationend", () => go.classList.remove("loading"), { once: true }); });
  return go;
}
function openOnKey(el, fn) {   // área clicável acessível (Enter/Espaço)
  el.tabIndex = 0; el.setAttribute("role", "button"); el.classList.add("tap");
  el.addEventListener("click", fn);
  el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(); } });
}
let openProduct = () => {};   // definido depois que os dados carregam
function card(d, i) {
  const c = h("article", "card"); c.style.setProperty("--i", Math.min(i, 12));
  const hd = h("div", "hd"), info = h("div");
  info.append(h("h3", null, d.t), chipsEl(d)); hd.append(iconEl(d), info);
  openOnKey(hd, () => openProduct(d)); hd.setAttribute("aria-label", "Ver histórico de preço: " + d.t);

  const hi = h("div", "hist");
  const sp = spark(d.h); if (sp) hi.appendChild(sp);
  if (d.n >= 2) hi.appendChild(h("span", null, "Menor já visto: " + unit(d.lo) + " em " + dmy(d.lod).slice(0, 5)));
  else {
    const pg = h("span", "prog", null, { role: "img", "aria-label": "Acompanhando o preço" });
    for (let k = 0; k < 7; k++) pg.appendChild(h("i", k < d.n ? "on" : ""));
    hi.append(pg, h("span", null, "Acompanhando o preço"));
  }
  hi.append(h("span", "more-l", "Ver gráfico ›")); openOnKey(hi, () => openProduct(d)); hi.setAttribute("aria-label", "Ver gráfico de preço: " + d.t);

  const ft = h("div", "ft"); ft.append(heartBtn(d), goBtn(d));
  c.append(hd, pricesEl(d)); const du = duraEl(d), fr = freteEl(d); if (du) c.append(du); if (fr) c.append(fr); c.append(hi, ft);
  return c;
}

/* ---------- render ---------- */
function filtered() {
  const q = S.q.toLowerCase().trim(), words = q.split(/\s+/).filter(Boolean);
  const r = D.filter(d => inAud(d) && (!S.sz || d.sz === S.sz) && (S.kgx != null ? (!!d.kg && d.kg[0] <= S.kgx && S.kgx <= (d.kg[1] ?? 999)) : (!S.kg || kgFits(d, S.kg.split("-").map(Number)))) && (!S.free || (frete(d) || {}).k === "free") && (!S.kd || d.k === S.kd) && (!S.st || d.s === S.st) &&
    (!S.good || d.sig === "COMPRE" || d.sig === "BOM") && (!S.fav || favs.has(d.url)) &&
    words.every(w => d.t.toLowerCase().includes(w) || d.s.toLowerCase().includes(w)));
  const key = { ppu: d => d.ppu, p: d => d.p, off: d => -d.off, gap: d => -(d.gap ?? -999), frt: comFrete, dia: custoDia }[S.so];
  return r.sort((a, b) => key(a) - key(b) || a.ppu - b.ppu);
}
function active() { return !!(S.tpd || S.kgx != null || S.free || S.kg || S.sz || S.kd || S.st || S.good || S.fav || S.q.trim() || S.so !== "ppu"); }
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
  const setKg = Menu($("mkg"), kgOpts, () => S.kg, (v, t) => { S.kg = v; S.kgx = null; kgx.value = ""; kgTip(); setKg("Peso: " + (v ? t.toLowerCase() : "qualquer")); render(); });

  const setTr = Menu($("mtr"), () => [["", "Automático (por tamanho)"], ...TPD_OPTS.map(n => [n, n + " trocas por dia"])], () => S.tpd,
    (v, t) => { S.tpd = v; setTr(v ? "Uso: " + v + "/dia" : "Uso: auto"); render(); });

  // peso exato: recomenda o tamanho e avisa quando o bebê está perto da troca
  const kgx = $("kgx"), kgtip = $("kgtip"), cepIn = $("cep"), ceptip = $("ceptip"), freeBtn = $("free");
  const kgRange = r => r.lo === 0 ? "até " + kgN(r.hi) + " kg" : r.hi >= 99 ? "acima de " + kgN(r.lo) + " kg" : kgN(r.lo) + "–" + kgN(r.hi) + " kg";
  function sizeRanges() {
    const adult = S.aud === "adulto", by = {}, med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
    D.filter(d => inAud(d) && d.kg).forEach(d => (by[d.sz] = by[d.sz] || []).push(d.kg));
    return SZ.filter(z => by[z]).map(z => ({ z, lo: med(by[z].map(k => k[0])), hi: med(by[z].map(k => k[1] ?? 999)), lab: szLabel(z, adult) }));
  }
  function pickSize(w) {   // tamanhos cuja faixa cobre w, do mais indicado (meio da faixa mais perto) ao menos
    const adult = S.aud === "adulto", cap = adult ? 60 : 6, mid = r => (r.lo + Math.min(r.hi, r.lo + cap)) / 2;
    const rs = sizeRanges().filter(r => r.lo <= w && w <= r.hi).sort((a, b) => Math.abs(w - mid(a)) - Math.abs(w - mid(b)));
    return { rs, best: rs[0] || null };
  }
  function kgTip() {
    kgtip.replaceChildren(); kgtip.hidden = S.kgx == null;
    if (S.kgx == null) return;
    const w = S.kgx, { rs, best } = pickSize(w);
    if (!best) { kgtip.textContent = "Nenhum tamanho cobre " + kgN(w) + " kg. Tente outro peso."; return; }
    kgtip.append("Para " + kgN(w) + " kg: tamanho ", h("b", null, best.lab), " (" + kgRange(best) + ").");
    const more = rs.slice(1).map(r => r.lab + (r.lo < best.lo ? " (até " + kgN(r.hi) + " kg)" : " (a partir de " + kgN(r.lo) + " kg)"));
    if (more.length) kgtip.append(" Também serve " + more.join(" e ") + ".");
  }
  kgx.addEventListener("input", () => {
    kgx.value = kgx.value.replace(/[^\d.,]/g, "");
    const v = parseFloat(kgx.value.replace(",", "."));
    S.kgx = isFinite(v) && v > 0 && v < 300 ? v : null;
    if (S.kgx != null) { S.kg = ""; setKg("Peso: " + kgN(S.kgx) + " kg"); } else if (!S.kg) setKg("Peso: qualquer");
    kgTip(); render();
  });

  // frete por estado: o CEP vira UF no navegador e só a UF fica salva
  function freeState() {   // o filtro só liga se alguma loja realmente tem frete grátis para a UF escolhida
    const has = !!(FR && S.uf && Object.values(FR.stores).some(s => s.uf[S.uf] && s.uf[S.uf].free_min != null));
    freeBtn.disabled = !has;
    $("freeh").textContent = !S.uf ? "informe o CEP" : FR && !has ? "nenhuma loja oferece hoje no seu estado" : "";
    if (!has && S.free) { S.free = false; freeBtn.setAttribute("aria-checked", "false"); }
  }
  const cepTipSet = m => { ceptip.hidden = !m; ceptip.textContent = m || ""; };
  function setUF(uf) {
    S.uf = uf || "";
    try { uf ? localStorage.setItem("rf:uf", uf) : localStorage.removeItem("rf:uf"); } catch (e) { /* ignora */ }
    freeState();
    if (!uf) { if (S.so === "frt") { S.so = "ppu"; setSo(SORTS[0][2]); } }
    cepTipSet(uf ? "Entrega para " + Cep.NOMES[uf] + ". Estimativa para a capital do estado; o valor final aparece no carrinho da loja." : "");
  }
  cepIn.addEventListener("input", () => {
    const d = cepIn.value.replace(/\D/g, "").slice(0, 8);
    cepIn.value = d.length > 5 ? d.slice(0, 5) + "-" + d.slice(5) : d;
    if (d.length < 8) { if (S.uf) { setUF(""); render(); } else cepTipSet(""); return; }
    const uf = Cep.cepUF(d);
    if (!uf) { setUF(""); cepTipSet("CEP não reconhecido. Confira os números."); render(); return; }
    setUF(uf);
    loadFR().then(() => { if (!FR) cepTipSet("Dados de frete indisponíveis agora."); freeState(); render(); });
  });
  freeBtn.addEventListener("click", e => { if (e.currentTarget.disabled) return; S.free = !S.free; e.currentTarget.setAttribute("aria-checked", String(S.free)); render(); });

  // monta tamanhos + carrossel para o público escolhido (infantil | geriátrica)
  function buildAudience() {
    const adult = S.aud === "adulto", pool = D.filter(inAud);
    const sizes = SZ.filter(z => pool.some(d => d.sz === z));
    S.sz = ""; S.kd = ""; S.kg = ""; S.kgx = null; kgx.value = ""; kgTip(); setKg("Peso: qualquer"); S.tpd = ""; setTr("Uso: auto");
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
  const setSo = Menu($("mso"), () => SORTS.filter(s => s[0] !== "frt" || S.uf), () => S.so, (v, t) => { S.so = v; setSo(SORTS.find(s => s[0] === v)[2]); render(); });

  // bom momento: só com histórico suficiente
  const sigs = D.filter(d => d.sig === "COMPRE" || d.sig === "BOM").length;
  if (!sigs) { const g = $("good"); g.disabled = true; $("goodh").textContent = "disponível em breve"; }

  holdToConfirm($("clr"), 700, () => {
    Object.assign(S, { tpd: "", kgx: null, free: false, kg: "", sz: "", kd: "", st: "", so: "ppu", good: false, fav: false, q: "" });
    q.value = ""; closeS(); tsz.set(""); tkd.set(""); setSt("Todas as lojas"); setSo(SORTS[0][2]); setKg("Peso: qualquer"); setTr("Uso: auto");
    kgx.value = ""; kgTip(); freeBtn.setAttribute("aria-checked", "false");
    $("good").setAttribute("aria-checked", "false"); $("favbtn").setAttribute("aria-pressed", "false"); render();
  });


  /* ---------- página do produto: gráfico de preço por dia, semana, mês e ano ---------- */
  const sheet = $("sheet"), histCache = new Map();
  const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const ymd = t => t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
  const dd = t => String(t.getDate()).padStart(2, "0") + "/" + String(t.getMonth() + 1).padStart(2, "0");
  const wk = t => { const x = new Date(t); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; };
  const GROUPS = {
    dias: { n: 30, key: t => ymd(t), lab: dd },
    semanas: { n: 26, key: t => ymd(wk(t)), lab: t => dd(wk(t)) },
    meses: { n: 24, key: t => ymd(t).slice(0, 7), lab: t => MES[t.getMonth()] + "/" + String(t.getFullYear()).slice(2) },
    anos: { n: 10, key: t => String(t.getFullYear()), lab: t => String(t.getFullYear()) }
  };
  function aggregate(pts, mode) {
    const g = GROUPS[mode], m = new Map();
    pts.forEach(p => { const k = g.key(p.t), e = m.get(k) || { t: p.t, sp: 0, su: 0, n: 0 }; e.sp += p.p; e.su += p.u; e.n++; m.set(k, e); });
    return [...m.values()].slice(-g.n).map(e => ({ t: e.t, p: e.sp / e.n, u: e.su / e.n, lab: g.lab(e.t) }));
  }
  function loadHist(d) {
    if (!histCache.has(d.x)) {
      const fb = () => d.h.map(([i, pp]) => ({ t: new Date(M.hist[i] + "T12:00:00"), p: +(pp * d.u).toFixed(2), u: pp }));   // plano B: série curta do deals.json
      histCache.set(d.x, fetch("/data/h/" + d.x + ".json").then(r => r.ok ? r.json() : Promise.reject())
        .then(j => j.d.map(([t, p, u]) => ({ t: new Date(t + "T12:00:00"), p, u }))).catch(fb));
    }
    return histCache.get(d.x);
  }
  const SVGN = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  function drawChart(host, pts, metric) {
    host.replaceChildren();
    if (pts.length < 2) { host.appendChild(h("div", "empty-c", "Ainda não há pontos suficientes neste período. O gráfico aparece a partir do 2º dia de acompanhamento.")); return; }
    const W = 600, H = 230, L = 58, R = 14, T = 14, B = 30, val = p => metric === "u" ? p.u : p.p, fmt = v => metric === "u" ? unit(v) : brl(v);
    const vs = pts.map(val); let lo = Math.min(...vs), hi = Math.max(...vs); if (hi - lo < hi * 0.02) { lo *= 0.97; hi *= 1.03; }
    const pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
    const x = i => L + (W - L - R) * i / (pts.length - 1), y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    const s = SVGN("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Gráfico do histórico de preço" });
    [lo + pad, (lo + hi) / 2, hi - pad].forEach(v => { s.append(SVGN("line", { class: "grid", x1: L, x2: W - R, y1: y(v), y2: y(v) })); const t = SVGN("text", { x: L - 8, y: y(v) + 4, "text-anchor": "end" }); t.textContent = fmt(v).replace("R$", "").trim(); s.append(t); });
    const line = pts.map((p, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(val(p)).toFixed(1)).join(" ");
    s.append(SVGN("path", { class: "ar", d: line + ` L${x(pts.length - 1)} ${H - B} L${x(0)} ${H - B} Z` }), SVGN("path", { class: "ln", d: line }));
    const labs = pts.length > 4 ? [0, Math.floor((pts.length - 1) / 2), pts.length - 1] : [0, pts.length - 1];
    labs.forEach((i, k) => { const t = SVGN("text", { x: x(i), y: H - 8, "text-anchor": k === 0 ? "start" : i === pts.length - 1 ? "end" : "middle" }); t.textContent = pts[i].lab; s.append(t); });
    if (pts.length <= 31) pts.forEach((p, i) => s.append(SVGN("circle", { class: "dot", cx: x(i), cy: y(val(p)), r: i === pts.length - 1 ? 5 : 3 })));
    const tip = SVGN("g", { visibility: "hidden" }), tb = SVGN("rect", { class: "tipb", rx: 8, height: 24 }), tt = SVGN("text", { class: "tipt", y: 16 }), tc = SVGN("circle", { class: "dot", r: 6 });
    tip.append(tb, tt); s.append(tc, tip); tc.setAttribute("visibility", "hidden");
    const hit = SVGN("rect", { x: L, y: T, width: W - L - R, height: H - T - B, fill: "transparent" });
    const move = ev => {
      const r = s.getBoundingClientRect(), px = (ev.clientX - r.left) / r.width * W, i = Math.max(0, Math.min(pts.length - 1, Math.round((px - L) / (W - L - R) * (pts.length - 1))));
      tt.textContent = pts[i].lab + " · " + fmt(val(pts[i])); const w = tt.getComputedTextLength() + 16;
      const tx = Math.max(L, Math.min(W - R - w, x(i) - w / 2)); tb.setAttribute("width", w); tb.setAttribute("x", tx); tt.setAttribute("x", tx + 8);
      const ty = Math.max(0, y(val(pts[i])) - 36); tb.setAttribute("y", ty); tt.setAttribute("y", ty + 16);
      tc.setAttribute("cx", x(i)); tc.setAttribute("cy", y(val(pts[i]))); tc.removeAttribute("visibility"); tip.removeAttribute("visibility");
    };
    hit.addEventListener("pointermove", move); hit.addEventListener("pointerdown", move);
    hit.addEventListener("pointerleave", () => { tip.setAttribute("visibility", "hidden"); tc.setAttribute("visibility", "hidden"); });
    s.append(hit); host.appendChild(s);
  }
  const tPer = Tabs($("shper"), () => paint()), tMet = Tabs($("shmet"), () => paint());
  let cur = null;   // { d, pts }
  function paint() {
    if (!cur) return;
    const mode = $("shper").querySelector("[aria-selected=true]").dataset.v, metric = $("shmet").querySelector("[aria-selected=true]").dataset.v;
    drawChart($("shchart"), aggregate(cur.pts, mode), metric);
  }
  openProduct = async d => {
    cur = null;
    const top = $("shtop"), buy = $("shbuy"), ft = $("shft");
    const info = h("div", "sh-info"); info.append(h("h2", null, d.t), chipsEl(d));
    top.replaceChildren(iconEl(d), info);
    buy.replaceChildren(pricesEl(d)); [duraEl(d), freteEl(d)].forEach(e => e && buy.appendChild(e));
    ft.replaceChildren(heartBtn(d), goBtn(d)); sheet.setAttribute("aria-label", d.t);
    $("shstats").replaceChildren(); $("shverd").textContent = ""; $("shchart").replaceChildren(h("div", "empty-c", "Carregando histórico…"));
    tPer.items([["dias", "Dias"], ["semanas", "Semanas"], ["meses", "Meses"], ["anos", "Anos"]], "dias");
    tMet.items([["u", "Por fralda"], ["p", "Pacote"]], "u");
    if (window.Alerta) Alerta.mount($("shal"), d); else $("shal").hidden = true;
    if (!sheet.open) sheet.showModal();
    document.body.classList.add("lock"); if (location.hash !== "#p=" + d.x) location.hash = "p=" + d.x;
    [tPer, tMet].forEach(t => t.refresh());
    const pts = await loadHist(d); cur = { d, pts };
    [["dias", "dias"], ["semanas", "semanas"], ["meses", "meses"], ["anos", "anos"]].forEach(([m]) => {
      const b = $("shper").querySelector(`[data-v=${m}]`); b.disabled = aggregate(pts, m).length < 2;
    });
    paint();
    const us = pts.map(p => p.u), n = us.length, avg = us.reduce((a, b) => a + b, 0) / n, cu = us[n - 1];
    const mn = pts.reduce((a, b) => (b.u < a.u ? b : a)), mx = pts.reduce((a, b) => (b.u > a.u ? b : a));
    const stat = (l, v, e) => { const s = h("div", "stat"); s.append(h("small", null, l), h("strong", null, v)); if (e) s.append(h("em", null, e)); return s; };
    $("shstats").replaceChildren(stat("Hoje", unit(cu), brl(pts[n - 1].p) + " o pacote"), stat("Menor já visto", unit(mn.u), dmy(ymd(mn.t))),
      stat("Média do período", unit(avg), n + (n === 1 ? " dia" : " dias") + " de histórico"), stat("Maior já visto", unit(mx.u), dmy(ymd(mx.t))));
    const df = (cu - avg) / avg * 100;
    $("shverd").textContent = n < 2 ? "Estamos acompanhando este produto desde hoje. Quanto mais dias, mais confiável a comparação." :
      Math.abs(df) < 2 ? "O preço de hoje está na média do período." : "O preço de hoje está " + Math.abs(df).toFixed(0).replace(".", ",") + "% " + (df < 0 ? "abaixo" : "acima") + " da média do período.";
  };
  const closeSheet = () => { if (sheet.open) sheet.close(); };
  sheet.addEventListener("close", () => { document.body.classList.remove("lock"); if (location.hash.startsWith("#p=")) history.replaceState(null, "", location.pathname + location.search); });
  sheet.addEventListener("click", e => { if (e.target === sheet) closeSheet(); });
  $("shx").addEventListener("click", closeSheet);
  addEventListener("hashchange", () => {
    if (!location.hash.startsWith("#p=")) { closeSheet(); return; }
    const d = D.find(x => x.x === location.hash.slice(3)); if (d && !sheet.open) openProduct(d);
  });

  /* ---------- perfil de quem usa a fralda (fica só no navegador) ---------- */
  const PF_KEY = "rf:perfil", pfBox = $("perfil"), pf = $("pf");
  let perfil = null; try { perfil = JSON.parse(localStorage.getItem(PF_KEY) || "null"); } catch (e) { /* ignora */ }
  const savePerfil = p => { perfil = p; try { p ? localStorage.setItem(PF_KEY, JSON.stringify(p)) : localStorage.removeItem(PF_KEY); } catch (e) { /* ignora */ } };
  const tPf = Tabs($("pftabs"), v => pfMode(v));
  let pfT = "infantil";
  const ageTxt = m => m < 24 ? m + (m === 1 ? " mês" : " meses") : Math.floor(m / 12) + " anos" + (m % 12 ? " e " + (m % 12) + (m % 12 === 1 ? " mês" : " meses") : "");
  function pfMode(v) {
    pfT = v; $("pfbaby").hidden = v !== "infantil"; $("pfcw").hidden = v !== "adulto"; $("pferr").hidden = true;
  }
  (() => {   // opções de mês e ano
    const ms = $("pfmes"), as = $("pfano"), y = new Date().getFullYear();
    ms.append(h("option", null, "Selecione", { value: "" })); MES.forEach((m, i) => ms.append(h("option", null, m.charAt(0).toUpperCase() + m.slice(1), { value: String(i + 1).padStart(2, "0") })));
    as.append(h("option", null, "Ano", { value: "" })); for (let a = y; a >= y - 4; a--) as.append(h("option", null, String(a), { value: String(a) }));
  })();
  function pfKg(p) {
    if (p.kg) return { kg: p.kg, est: false };
    const m = p.t === "infantil" && p.nasc ? Perfil.ageMonths(p.nasc) : null;
    return m == null ? null : { kg: Math.round(Perfil.medianKg(m, p.sex) * 10) / 10, est: true };
  }
  function renderPerfil() {
    pfBox.replaceChildren();
    if (!perfil) {
      const c = h("div", "pf-cta"), tx = h("div"); tx.append(h("b", null, "Quem usa a fralda?"), h("small", null, "Informe a idade e o peso e mostramos só o tamanho certo. Fica salvo só neste aparelho."));
      const b = h("button", "btn pop sm", null, { type: "button" }); b.append(h("span", null, "Informar")); b.addEventListener("click", () => openPerfil());
      c.append(tx, b); pfBox.appendChild(c); return;
    }
    const w = pfKg(perfil), c = h("div", "pf-sum"), tx = h("div"), adult = perfil.t === "adulto";
    const m = !adult && perfil.nasc ? Perfil.ageMonths(perfil.nasc) : null;
    tx.append(h("b", null, (adult ? "Adulto" : "Bebê") + (m != null ? " · " + ageTxt(m) : "") + (w ? " · " + kgN(w.kg) + " kg" + (w.est ? " (estimado)" : "") : "")));
    let sub = "";
    if (w && S.aud === perfil.t) {
      const { best } = pickSize(w.kg);
      if (best) {
        sub = "Tamanho indicado: " + best.lab + " (" + kgRange(best) + ").";
        if (!adult && m != null && best.hi < 99) {
          const mu = Perfil.monthsUntil(w.kg, m, perfil.sex, best.hi), nx = sizeRanges().find(r => r.lo > best.lo);
          if (mu === 0) sub += " Já está no limite do tamanho: veja o próximo.";
          else if (mu != null && nx) { const wks = Math.round(mu * 4.345); sub += " Deve passar para o " + nx.lab + " em cerca de " + (wks >= 13 ? Math.round(mu) + " meses" : Math.max(wks, 1) + (wks <= 1 ? " semana" : " semanas")) + "."; }
        }
      }
      if (!w.est && Date.now() - (perfil.ts || 0) > 30 * 864e5) sub += " Atualize o peso para uma sugestão melhor.";
    }
    if (sub) tx.append(h("small", null, sub));
    const b = h("button", "btn ghost sm", null, { type: "button" }); b.append(h("span", null, "Editar")); b.addEventListener("click", () => openPerfil());
    c.append(tx, b); pfBox.appendChild(c);
  }
  function applyPerfil() {   // aplica o perfil nos filtros: público e peso
    if (!perfil) { renderPerfil(); return; }
    const w = pfKg(perfil); S.aud = perfil.t; taud.set(S.aud); buildAudience();
    if (w) { S.kgx = w.kg; kgx.value = kgN(w.kg); S.kg = ""; setKg("Peso: " + kgN(w.kg) + " kg"); kgTip(); }
    render(); renderPerfil();
  }
  function openPerfil() {
    const p = perfil || { t: S.aud };
    tPf.items([["infantil", "Bebê ou criança"], ["adulto", "Adulto"]], p.t); pfMode(p.t);
    const [yy, mm] = (p.nasc || "").split("-"); $("pfano").value = yy || ""; $("pfmes").value = mm || ""; $("pfsex").value = p.sex || "";
    $("pfkg").value = p.kg ? kgN(p.kg) : ""; $("pfcint").value = p.cint || ""; $("pfdel").hidden = !perfil; $("pferr").hidden = true;
    pf.showModal(); document.body.classList.add("lock"); tPf.refresh();
  }
  $("pff").addEventListener("submit", e => {
    e.preventDefault();
    const err = m => { $("pferr").textContent = m; $("pferr").hidden = false; };
    const kg = parseFloat($("pfkg").value.replace(",", ".")) || null, adult = pfT === "adulto";
    let nasc = null;
    if (!adult) {
      if ($("pfano").value && $("pfmes").value) nasc = $("pfano").value + "-" + $("pfmes").value;
      if (nasc && Perfil.ageMonths(nasc) == null) return err("Confira o mês e o ano de nascimento (até 4 anos).");
      if (!nasc && !kg) return err("Informe o mês e ano de nascimento ou o peso.");
      if (kg && (kg < 1.5 || kg > 40)) return err("Peso de bebê ou criança entre 1,5 e 40 kg.");
    } else if (!kg || kg < 25 || kg > 250) return err("Informe o peso do adulto (25 a 250 kg).");
    const cint = parseInt($("pfcint").value, 10);
    savePerfil({ t: pfT, nasc, kg, sex: $("pfsex").value, cint: adult && cint >= 40 && cint <= 250 ? cint : null, ts: Date.now() });
    pf.close(); applyPerfil();
  });
  $("pfdel").addEventListener("click", () => { savePerfil(null); pf.close(); S.kgx = null; kgx.value = ""; kgTip(); setKg("Peso: qualquer"); render(); renderPerfil(); });
  $("pfx").addEventListener("click", () => pf.close());
  pf.addEventListener("close", () => document.body.classList.remove("lock"));
  pf.addEventListener("click", e => { if (e.target === pf) pf.close(); });

  let saved = ""; try { saved = localStorage.getItem("rf:uf") || ""; } catch (e) { /* ignora */ }
  if (Cep.NOMES[saved]) { setUF(saved); loadFR().then(() => { if (!FR) cepTipSet("Dados de frete indisponíveis agora."); freeState(); render(); }); }

  buildAudience();
  if (perfil) applyPerfil(); else renderPerfil();
  // handoff skeleton → cards reais
  $("list").classList.add("swap");
  setTimeout(render, calm ? 0 : 280);
}).catch(() => {
  $("upd").textContent = "Não foi possível carregar os preços agora";
  const L = $("list"); L.replaceChildren(h("div", "empty", "Tente novamente em instantes.")); L.removeAttribute("aria-busy");
});
