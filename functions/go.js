// Rota /go quando publicado como Cloudflare Pages (alternativa ao Worker). Lógica em lib/go.js.
import { handleGo } from "../lib/go.js";
export const onRequestGet = ({ request, env }) => handleGo(request, env);
