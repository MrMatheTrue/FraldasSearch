# Afiliados — o que dá para monetizar (pesquisa de 21/12/2026, fontes de terceiros: confirme no painel de cada programa)

| Loja | Programa | Como entra no projeto |
|---|---|---|
| Mercado Livre | Programa próprio (Afiliados ML). Link precisa vir do **gerador** do programa; link comum não paga. Comissão por categoria (fontes citam Bebês ≈14%, teto ≈16%) | `affiliates.json` modo `map` + pares URL→link em `affiliate_links.json` |
| Pague Menos | Awin (cookie ≈14 dias) | modo `template` Awin: trocar `MID_*` e `SEU_AWIN_ID`, ligar `enabled` |
| Americanas | Awin | idem |
| Amazon BR | Associados (tag no link; 3 vendas qualificadas em 180 dias) | ainda não coletamos a Amazon; modo `params` `{"tag": "..."}` pronto |
| Farmácia Indiana | Nenhum conhecido | link direto |
| Magalu, Shopee | Programas próprios | lojas ainda não coletadas (bloqueio) |

Regras que protegem a conta: nunca comprar pelos seus próprios links; não divulgar link de afiliado em anúncio de busca (ML); manter o aviso de afiliado no rodapé (já incluído).
Ativar = editar `affiliates.json` → push → Pages republica. Entradas com `MID_`/`SEU_` não preenchidos **não** monetizam (testado), para nunca gerar link quebrado.
