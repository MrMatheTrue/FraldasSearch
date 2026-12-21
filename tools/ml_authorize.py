"""Autorização ÚNICA do Mercado Livre (rode na SUA máquina; nada de segredo vai para o chat).
Pré-requisitos: app criado em developers.mercadolivre.com.br com Redirect URI cadastrada.
  export ML_CLIENT_ID=... ML_CLIENT_SECRET=... ML_REDIRECT_URI=https://sua-url ML_TOKEN_KEY='frase-longa'
  python tools/ml_authorize.py
Abra a URL exibida, autorize, copie o parâmetro `code=` da URL de retorno e cole aqui.
Gera data/ml_token.enc (criptografado) → faça commit dele.
"""
import os, sys, pathlib, urllib.parse
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "collector"))
import ml_auth

def main():
    cid, ru = ml_auth._env("ML_CLIENT_ID"), ml_auth._env("ML_REDIRECT_URI")
    ml_auth._env("ML_CLIENT_SECRET"); ml_auth._env("ML_TOKEN_KEY")
    code = os.environ.get("ML_CODE", "").strip()      # modo não interativo (workflow do GitHub)
    if not code:
        url = "https://auth.mercadolivre.com.br/authorization?" + urllib.parse.urlencode(
            {"response_type": "code", "client_id": cid, "redirect_uri": ru})
        print("1) Abra e autorize:\n  ", url)
        code = input("2) Cole o valor de code= da URL de retorno: ").strip()
    tok = ml_auth.exchange_code(code, ru)
    ml_auth.save_state(tok["refresh_token"])
    print("OK: data/ml_token.enc gravado (criptografado). Faça commit dele.")

if __name__ == "__main__":
    try: main()
    except ml_auth.MissingCredentials as e: sys.exit(f"faltando: {e}")
