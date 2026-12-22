// Worker: /go (redirecionador de afiliado), /api/* (alertas de preço), cron diário e site estático (pasta site/, binding ASSETS).
import { handleGo } from "./lib/go.js";
import { handleApi, scheduled } from "./lib/api.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/go" && request.method === "GET") return handleGo(request, env);
    if (url.pathname.startsWith("/api/")) return handleApi(request, env);
    return env.ASSETS.fetch(request);
  },
  async scheduled(event, env, ctx) { ctx.waitUntil(scheduled(env)); },
};
