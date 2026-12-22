/* "Avisar quando baixar": e-mail (com confirmação) ou aviso no navegador. Só aparece se o servidor tiver os alertas ativos. */
(function () {
  "use strict";
  const LS = "rf:alerts";
  const h = (tag, cls, text, attrs) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const brl3 = n => "R$ " + n.toFixed(3).replace(".", ",");
  const load = () => { try { return JSON.parse(localStorage.getItem(LS) || "[]"); } catch (_) { return []; } };
  const save = a => { try { localStorage.setItem(LS, JSON.stringify(a.slice(-100))); } catch (_) { /* ignora */ } };
  let cfgP = null;
  const config = () => cfgP || (cfgP = fetch("/api/config").then(r => r.ok ? r.json() : { enabled: false }).catch(() => ({ enabled: false })));
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const pushOK = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  const api = async (path, body) => {
    try { const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); return { ok: r.ok, data: await r.json().catch(() => ({})) }; }
    catch (_) { return { ok: false, data: { error: "Sem conexão. Tente de novo." } }; }
  };
  const parse = v => parseFloat(String(v).replace(",", "."));

  async function enablePush(cfg, d, target) {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return { ok: false, data: { error: "Permissão negada. Ative as notificações deste site no navegador." } };
    const reg = await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64u(cfg.vapid) });
    const r = await api("/api/push/subscribe", { endpoint: sub.endpoint, pid: d.x, target });
    if (r.ok) r.endpoint = sub.endpoint;
    return r;
  }
  async function removePush(d) {
    try {
      const reg = await navigator.serviceWorker.getRegistration(), sub = reg && await reg.pushManager.getSubscription();
      if (sub) await api("/api/push/unsubscribe", { endpoint: sub.endpoint, pid: d.x });
    } catch (_) { /* ignora */ }
  }

  async function mount(host, d) {
    host.replaceChildren(); host.hidden = true; host.dataset.pid = d.x || "";
    const cfg = await config(); if (!cfg.enabled || !d.x || host.dataset.pid !== d.x) return;   // outro produto abriu enquanto carregava
    const draw = (forceForm) => {
      host.replaceChildren(); host.hidden = false;
      host.append(h("h3", "sh-h", "Avisar quando baixar"));
      const mine = load().find(a => a.pid === d.x);
      if (mine && !forceForm) {
        const row = h("div", "al-on"), t = h("span");
        t.append(h("b", null, "Alerta ativo: até " + brl3(mine.target) + " por fralda"), h("small", null, mine.kind === "email" ? " · por e-mail (confirme no e-mail enviado; para cancelar, use o link no rodapé dele)" : " · neste navegador"));
        const edit = h("button", "btn ghost sm", null, { type: "button" }); edit.append(h("span", null, "Alterar"));
        edit.addEventListener("click", () => draw(true)); row.append(t, edit);
        if (mine.kind === "push") { const rm = h("button", "btn ghost sm", null, { type: "button" }); rm.append(h("span", null, "Remover")); rm.addEventListener("click", async () => { await removePush(d); save(load().filter(a => a.pid !== d.x)); draw(); }); row.append(rm); }
        host.append(row); return;
      }
      const f = h("form", "fm", null, { novalidate: "" }), st = h("p", "tip", null, { role: "status", "aria-live": "polite" }); st.hidden = true;
      const lt = h("label"); lt.append("Avisar quando custar até (R$ por fralda)");
      const ti = h("input", null, null, { type: "text", inputmode: "decimal", maxlength: "7", autocomplete: "off" }); ti.value = (Math.round(d.ppu * 0.9 * 1000) / 1000).toFixed(3).replace(".", ","); lt.append(ti);
      const hint = h("small", "tip", "Hoje: " + brl3(d.ppu) + ". Sugerimos 10% abaixo."); lt.append(hint);
      const say = (m, bad) => { st.textContent = m; st.hidden = !m; st.classList.toggle("bad", !!bad); };
      const target = () => { const v = parse(ti.value); if (!(v >= 0.05) || v >= d.ppu) { say("Escolha um valor abaixo de " + brl3(d.ppu) + ".", true); ti.focus(); return null; } return v; };
      f.append(lt);

      if (cfg.email) {
        const le = h("label"); le.append("Seu e-mail"); const em = h("input", null, null, { type: "email", inputmode: "email", autocomplete: "email", maxlength: "120", placeholder: "voce@exemplo.com" }); le.append(em);
        const hp = h("input", "hp", null, { type: "text", name: "website", tabindex: "-1", autocomplete: "off", "aria-hidden": "true" });
        const ck = h("label", "chk"), cb = h("input", null, null, { type: "checkbox" }); const tx = h("span"); tx.append("Concordo em receber avisos de preço deste produto por e-mail e li a ", h("a", null, "Política de Privacidade", { href: "/privacidade.html", target: "_blank", rel: "noopener" }), ". Posso cancelar quando quiser."); ck.append(cb, tx);
        const go = h("button", "btn pop", null, { type: "submit" }); go.append(h("span", null, "Avisar por e-mail"));
        f.append(le, hp, ck, go);
        f.addEventListener("submit", async e => {
          e.preventDefault(); const t = target(); if (t == null) return;
          if (!/^\S+@\S+\.\S+$/.test(em.value.trim())) { say("Confira o e-mail.", true); em.focus(); return; }
          if (!cb.checked) { say("Marque a caixa de concordância para receber o aviso.", true); return; }
          go.disabled = true; say("Enviando…");
          const r = await api("/api/alert/email", { email: em.value.trim(), pid: d.x, target: t, consent: true, website: hp.value });
          go.disabled = false;
          if (!r.ok) { say(r.data.error || "Não foi possível criar o alerta.", true); return; }
          save(load().filter(a => a.pid !== d.x).concat({ pid: d.x, target: t, kind: "email" }));
          say("Quase lá: enviamos um e-mail para confirmar. Olhe também o spam.");
          setTimeout(() => draw(), 3500);
        });
      }
      if (cfg.push) {
        const sep = cfg.email ? h("p", "or", "ou") : null; if (sep) f.append(sep);
        if (ios && !standalone) f.append(h("p", "tip", "No iPhone, o aviso no navegador só funciona com o Radar instalado: toque em Compartilhar, depois em “Adicionar à Tela de Início”, abra o ícone e volte aqui."));
        else if (!pushOK) f.append(h("p", "tip", "Este navegador não permite avisos. Use o e-mail."));
        else {
          const pb = h("button", "btn ghost", null, { type: "button" }); pb.append(h("span", null, "Receber aviso no navegador"));
          pb.addEventListener("click", async () => {
            const t = target(); if (t == null) return; pb.disabled = true; say("Aguardando permissão…");
            let r; try { r = await enablePush(cfg, d, t); } catch (_) { r = { ok: false, data: { error: "Não foi possível ativar neste navegador." } }; }
            pb.disabled = false;
            if (!r.ok) { say(r.data.error || "Não foi possível ativar.", true); return; }
            save(load().filter(a => a.pid !== d.x).concat({ pid: d.x, target: t, kind: "push" })); draw();
          });
          f.append(pb);
        }
      }
      if (!cfg.email && !cfg.push) f.append(h("p", "tip", "Os avisos ainda não estão ativos."));
      f.append(st); host.append(f);
    };
    draw();
  }
  window.Alerta = { mount };
})();
