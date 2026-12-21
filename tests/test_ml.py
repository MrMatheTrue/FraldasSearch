import sys, pathlib, os, json
import pytest
ROOT = pathlib.Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "collector"))
import ml_auth, mercadolivre

def test_to_record():
    it = {"id": "MLB1", "title": "Fralda Pampers G 80un", "price": 89.9, "original_price": None,
          "available_quantity": 5, "permalink": "https://x/MLB1"}
    r = mercadolivre.to_record(it)
    assert r["price"] == 89.9 and r["list_price"] == 89.9 and r["available"] is True
    assert mercadolivre.to_record({"id": "MLB2", "price": None}) is None

def test_missing_credentials(monkeypatch):
    for v in ("ML_CLIENT_ID", "ML_CLIENT_SECRET", "ML_TOKEN_KEY"): monkeypatch.delenv(v, raising=False)
    with pytest.raises(ml_auth.MissingCredentials): ml_auth.access_token()

def test_refresh_rotates_and_persists_encrypted(monkeypatch, tmp_path):
    monkeypatch.setenv("ML_CLIENT_ID", "1"); monkeypatch.setenv("ML_CLIENT_SECRET", "s")
    monkeypatch.setenv("ML_TOKEN_KEY", "frase-de-teste-longa")
    st = tmp_path / "ml_token.enc"
    ml_auth.save_state("TG-OLD", st)
    assert b"TG-OLD" not in st.read_bytes()                      # criptografado em repouso
    calls = []
    def fake_post(data):
        calls.append(data); return {"access_token": "APP_USR-new", "refresh_token": "TG-NEW"}
    monkeypatch.setattr(ml_auth, "_post", fake_post)
    assert ml_auth.access_token(st) == "APP_USR-new"
    assert calls[0]["refresh_token"] == "TG-OLD"
    assert ml_auth.load_state(st) == "TG-NEW"                    # rotacionou e persistiu

def test_wrong_key_fails(monkeypatch, tmp_path):
    monkeypatch.setenv("ML_TOKEN_KEY", "chave-certa-123456")
    st = tmp_path / "t.enc"; ml_auth.save_state("TG-X", st)
    monkeypatch.setenv("ML_TOKEN_KEY", "chave-errada-654321")
    with pytest.raises(RuntimeError): ml_auth.load_state(st)

def test_records_paginates(monkeypatch):
    monkeypatch.setattr(ml_auth, "access_token", lambda *a: "tok")
    page = [{"id": f"MLB{i}", "title": "Fralda", "price": 10, "available_quantity": 1, "permalink": "u"} for i in range(50)]
    seq = iter([{"results": page}, {"results": page[:3]}])
    monkeypatch.setattr(mercadolivre, "_get", lambda url, tok: next(seq))
    monkeypatch.setattr(mercadolivre.time, "sleep", lambda s: None)
    out = list(mercadolivre.records({"queries": ["fralda"], "pages": 4}))
    assert len(out) == 53
