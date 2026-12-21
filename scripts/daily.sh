#!/usr/bin/env bash
# Rotina diária: coleta -> análise -> commit -> push. Chamada pelo agendamento do Claude.
set -euo pipefail
cd "$(dirname "$0")/.."
BRANCH="claude/eager-hamilton-dhjr0c"
[ "$(git rev-parse --abbrev-ref HEAD)" = "$BRANCH" ] || git checkout "$BRANCH"
git pull --ff-only origin "$BRANCH" || true

python3 -m pytest -q tests                # falha cedo se o parser quebrou
set +e; python3 collector/collect.py; RC=$?; set -e   # erro só se NENHUMA loja respondeu

# O refresh token do Mercado Livre é de uso único: o novo precisa ir ao repositório
# mesmo que o resto falhe, senão a integração exige nova autorização.
if [ -f data/ml_token.enc ]; then
  git add data/ml_token.enc
  if ! git diff --cached --quiet; then
    git commit -q -m "chore: rotate ML token (encrypted)" \
      -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" \
      -m "Claude-Session: https://claude.ai/code/session_01UfNP342i88dMtX3ndE9Qya"
    for i in 1 2 3 4; do git push -u origin "$BRANCH" && break; sleep $((i * 3)); done
  fi
fi
[ "$RC" -eq 0 ] || exit "$RC"

python3 analyze.py
python3 build_site.py                     # site/data/deals.json → Cloudflare Pages republica no push

git add data reports site
if git diff --cached --quiet; then echo "sem mudanças"; exit 0; fi
git commit -q -m "data: preços de $(date +%F)" \
  -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" \
  -m "Claude-Session: https://claude.ai/code/session_01UfNP342i88dMtX3ndE9Qya"
for i in 1 2 3 4; do git push -u origin "$BRANCH" && exit 0; sleep $((i * 3)); done
echo "ERRO: push falhou" >&2; exit 1
