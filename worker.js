// Worker: /go (redirecionador de afiliado) + site estático (pasta site/ via binding ASSETS).
import { handleGo } from "./lib/go.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/go" && request.method === "GET") return handleGo(request, env);
    return env.ASSETS.fetch(request);
  },
};
