"""OAuth do Mercado Livre com refresh token de USO ÚNICO (rotaciona a cada renovação).
O novo refresh token é gravado criptografado em data/ml_token.enc ANTES de usar o access token.
Segredos só por variável de ambiente (nunca no repo): ML_CLIENT_ID, ML_CLIENT_SECRET, ML_TOKEN_KEY.
"""
import json, os, pathlib, subprocess, urllib.parse, urllib.request, urllib.error, datetime as dt

STATE = pathlib.Path(__file__).resolve().parent.parent / "data" / "ml_token.enc"
TOKEN_URL = "https://api.mercadolibre.com/oauth/token"

class MissingCredentials(Exception):
    """Credenciais/token ausentes: a fonte é pulada (não é falha da coleta)."""

def _env(name):
    v = os.environ.get(name, "")
    if not v:
        raise MissingCredentials(f"variável {name} não definida")
    return v

def _openssl(args, data: bytes) -> bytes:
    r = subprocess.run(["openssl", "enc", "-aes-256-cbc", "-pbkdf2", "-salt", "-pass", "env:ML_TOKEN_KEY", *args],
                       input=data, capture_output=True)
    if r.returncode:
        raise RuntimeError("falha ao (des)criptografar ml_token.enc (ML_TOKEN_KEY errada?)")
    return r.stdout

def save_state(refresh_token: str, path=STATE):
    _env("ML_TOKEN_KEY")
    blob = json.dumps({"refresh_token": refresh_token, "updated": dt.datetime.now(dt.timezone.utc).isoformat()}).encode()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(_openssl(["-e", "-a"], blob))

def load_state(path=STATE):
    if not path.exists():
        return None
    try:
        return json.loads(_openssl(["-d", "-a"], path.read_bytes()))["refresh_token"]
    except (ValueError, KeyError, TypeError) as e:   # chave errada pode "decifrar" lixo com padding válido
        raise RuntimeError("ML_TOKEN_KEY não abre o token salvo (chave errada ou arquivo corrompido)") from e

def _post(data: dict) -> dict:
    req = urllib.request.Request(TOKEN_URL, urllib.parse.urlencode(data).encode(),
                                 {"accept": "application/json", "content-type": "application/x-www-form-urlencoded"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        try: msg = json.loads(e.read()).get("message", "")
        except Exception: msg = ""
        raise RuntimeError(f"ML oauth HTTP {e.code}: {msg} — se 'invalid_grant', refaça tools/ml_authorize.py")

def exchange_code(code: str, redirect_uri: str) -> dict:
    return _post({"grant_type": "authorization_code", "client_id": _env("ML_CLIENT_ID"),
                  "client_secret": _env("ML_CLIENT_SECRET"), "code": code, "redirect_uri": redirect_uri})

def access_token(path=STATE) -> str:
    """Prefere refresh token (se já autorizado); senão usa client_credentials (token do app, sem login de usuário)."""
    cid, secret = _env("ML_CLIENT_ID"), _env("ML_CLIENT_SECRET")
    has_state = path.exists() or bool(os.environ.get("ML_REFRESH_TOKEN"))
    if not has_state:
        # Fluxo app-only: sem refresh token para guardar/rotacionar. Exige "Client Credentials" ligado no app.
        tok = _post({"grant_type": "client_credentials", "client_id": cid, "client_secret": secret})
        return tok["access_token"]
    _env("ML_TOKEN_KEY")
    refresh = load_state(path) or os.environ.get("ML_REFRESH_TOKEN")
    tok = _post({"grant_type": "refresh_token", "client_id": cid, "client_secret": secret, "refresh_token": refresh})
    save_state(tok["refresh_token"], path)   # persistir ANTES de qualquer outra coisa: o antigo já foi invalidado
    return tok["access_token"]
