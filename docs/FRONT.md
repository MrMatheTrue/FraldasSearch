# Front (site/)

Estático, sem build: `index.html` + `app.css` + `app.js` + `fonts/` + `logo.svg`/`favicon.svg`. Dados: `data/deals.json`.

## Design
- **Cores 60/30/10** (tokens em `app.css`): 60% creme/branco (fundos e cards) · 30% azul-bebê (hero, abas, destaques) · 10% coral `--pop` **somente** em ações clicáveis principais (CTA, "Ver na loja", coração ativo).
- **Cantos concêntricos (HIG):** raio interno = raio externo − espaçamento (`--r-in`, `--r-panel-in`); `corner-shape: squircle` quando o navegador suporta.
- **Fontes OFL:** Fredoka (títulos) + Nunito (texto), hospedadas em `site/fonts` (sem CDN). Ícones no estilo Lucide (ISC), inline.
- **Preço:** cada card mostra **Pacote** (valor real) e **Por fralda** (R$/un, 3 casas) lado a lado.

## Componentes (app.js)
`Tabs` (pill glide) · `Menu` (origin-aware) · `magnet` · `velocityTilt` · `holdToConfirm` · `progressBtn` · busca expansível · toggle elástico (`.tg`) · coração líquido (`.heart`, favoritos em `localStorage`) · skeleton → cards.
Movimento reduzido (`prefers-reduced-motion`) desliga animações e efeitos de ponteiro.

## Trocar o logo
Substitua `site/logo.svg` (quadrado 1:1) e `site/favicon.svg`. O nome "Radar de Fraldas" é texto HTML ao lado.

## Segurança
`_headers`: CSP sem script inline (`script-src 'self'`), `font-src 'self'`. Textos dos dados entram só via `textContent`.
