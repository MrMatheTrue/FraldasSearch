/* Avisos de preço no navegador. O servidor manda um "toque" vazio (sem conteúdo); aqui buscamos o texto em /api/push/pop. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("push", e => e.waitUntil((async () => {
  let n = { title: "Radar de Fraldas", body: "Há preços novos nas fraldas que você acompanha.", url: "/" };
  try {
    const sub = await self.registration.pushManager.getSubscription();
    if (sub) {
      const r = await fetch("/api/push/pop", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
      const j = r.ok ? await r.json() : null, it = j && j.items;
      if (it && it.length === 1) n = it[0];
      else if (it && it.length > 1) n = { title: it.length + " fraldas baixaram de preço", body: it.map(i => i.body.split(" — ")[0]).join(" · ").slice(0, 160), url: "/" };
    }
  } catch (_) { /* mostra a mensagem padrão: o navegador exige uma notificação a cada push */ }
  await self.registration.showNotification(n.title, { body: n.body, icon: "/icon-512.png", badge: "/favicon-32.png", data: { url: n.url }, tag: "preco" });
})()));

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const raw = e.notification.data && e.notification.data.url, u = typeof raw === "string" && raw[0] === "/" && raw[1] !== "/" ? raw : "/";   // só caminho do próprio site
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => new URL(x.url).origin === self.location.origin);
    if (c) { c.navigate(u).catch(() => {}); return c.focus(); }
    return self.clients.openWindow(u);
  }));
});
