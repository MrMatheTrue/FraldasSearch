"""Frete por estado: simula 1 produto de referência por loja VTEX em um CEP da capital de cada UF e
descobre o frete base, o prazo e o valor mínimo do carrinho para frete grátis. Saída: site/data/frete.json.
É estimativa (capital do estado, produto de referência): o valor final aparece no carrinho da loja.
Uso: python collector/shipping.py   (nunca derruba a coleta de preços: erros só pulam a loja)"""
import json, pathlib, re, sys, time, datetime as dt, urllib.request, urllib.error
ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "collector"))
import vtex

OUT = ROOT / "site/data/frete.json"
QTYS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30]   # sobe até o frete zerar; passos finos para achar o mínimo
CAP = 400.0      # não simula carrinhos acima disso (frete grátis por valor costuma ficar bem abaixo)
PAUSE = 1.5      # as lojas limitam chamadas seguidas (HTTP 429)
BUDGET = 600.0   # segundos no total para o frete (o que não der fica com o dado anterior e entra no dia seguinte)

# CEPs de referência por UF (capital); o primeiro que a loja aceitar é usado.
UF_CEPS = {
    "AC": ["69900000", "69900052", "69920000"], "AL": ["57010000", "57020000", "57036000"],
    "AP": ["68900000", "68900070", "68903000"], "AM": ["69010000", "69005010", "69050000"],
    "BA": ["40010000", "40020000", "41820000"], "CE": ["60010000", "60115170", "60160230"],
    "DF": ["70040010", "70070000", "70297400"], "ES": ["29010000", "29010120", "29055000"],
    "GO": ["74003010", "74000000", "74110000"], "MA": ["65010000", "65010190", "65076000"],
    "MT": ["78005100", "78005000", "78050000"], "MS": ["79002170", "79002000", "79004000"],
    "MG": ["30130010", "30110000", "30140000"], "PA": ["66010000", "66015000", "66060000"],
    "PB": ["58013000", "58010000", "58030000"], "PR": ["80010010", "80010000", "80420000"],
    "PE": ["50030230", "50010000", "51020000"], "PI": ["64000020", "64000000", "64049000"],
    "RJ": ["20040020", "20010000", "22250040"], "RN": ["59012300", "59010000", "59075000"],
    "RS": ["90010150", "90010000", "90035000"], "RO": ["76801059", "76801000", "76820000"],
    "RR": ["69301020", "69301000", "69305000"], "SC": ["88010400", "88010000", "88015000"],
    "SP": ["01310100", "01001000", "04538133"], "SE": ["49010040", "49010000", "49025000"],
    "TO": ["77001000", "77006000", "77015000"],
}

class Opts(list):
    """Opções de entrega; .pickup = existe retirada grátis em loja para o CEP."""
    pickup = False

def days_text(est):
    """VTEX: '7bd' (dias úteis), '2d' (dias), '60m' (minutos), '3h' -> texto curto."""
    m = re.fullmatch(r"(\d+)\s*(bd|d|h|m)", str(est or "").strip().lower())
    if not m:
        return None
    n, u = int(m.group(1)), m.group(2)
    if u == "bd": return f"{n} dia útil" if n == 1 else f"{n} dias úteis"
    if u == "d": return f"{n} dia" if n == 1 else f"{n} dias"
    return "no mesmo dia"

def simulate(base, item_id, seller, cep, qty):
    """Opções de ENTREGA (sem retirada em loja) para o CEP: lista [(preço R$, estimativa)], ou [] se não entrega."""
    body = json.dumps({"items": [{"id": item_id, "quantity": qty, "seller": seller}],
                       "postalCode": cep, "country": "BRA"}).encode()
    req = urllib.request.Request(f"{base}/api/checkout/pub/orderForms/simulation?sc=1", data=body, headers={
        "User-Agent": vtex.UA, "Accept": "application/json", "Content-Type": "application/json"})
    for wait in (8, 20, None):          # 429/5xx: espera e repete; esgotou -> propaga o erro
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                d = json.loads(r.read().decode("utf-8", "replace"))
            break
        except urllib.error.HTTPError as e:
            if wait is None or e.code not in (429, 500, 502, 503, 504):
                raise
            time.sleep(wait)
    opts = Opts()
    for li in d.get("logisticsInfo") or []:
        for s in li.get("slas") or []:
            if s.get("deliveryChannel", "delivery") == "delivery":
                opts.append((round(s["price"] / 100, 2), s.get("shippingEstimate")))
            elif s.get("price") == 0:
                opts.pickup = True
    return opts

def reference_sku(base):
    """Produto de referência: o disponível de menor preço entre R$ 15 e R$ 60 (barato = limite de grátis mais fino)."""
    best = None
    for p in vtex.fetch(base, "fralda", max_items=100, pause=0.3):
        it = (p.get("items") or [None])[0]
        for s in (it or {}).get("sellers", [])[:1]:
            o = s.get("commertialOffer", {})
            if o.get("IsAvailable") and (o.get("AvailableQuantity") or 0) > 40 and 15 <= (o.get("Price") or 0) <= 60:
                if not best or o["Price"] < best[2]:
                    best = (it["itemId"], s["sellerId"], o["Price"])
    return best

def probe_uf(base, sku, uf, sim=simulate):
    """{'base','days','free_min','tested_to'} para a UF, ou None se a loja não entrega/ não respondeu."""
    item, seller, unit = sku
    cep = opts = None
    for c in UF_CEPS[uf]:
        try:
            opts = sim(base, item, seller, c, 1)
        except (urllib.error.URLError, TimeoutError, ValueError):
            opts = []
        time.sleep(PAUSE)
        if opts:
            cep = c; break
    if not opts:
        return None
    cheapest = min(opts)
    res = {"base": cheapest[0], "days": days_text(cheapest[1]), "free_min": None, "tested_to": round(unit * QTYS[0], 2)}
    if getattr(opts, "pickup", False):
        res["pickup"] = True
    for q in QTYS:
        if unit * q > CAP and q > 1:
            break
        try:
            o = sim(base, item, seller, cep, q)
        except (urllib.error.URLError, TimeoutError, ValueError):
            res["partial"] = True       # não deu para testar tudo: o site não afirma nada sobre frete grátis
            break
        time.sleep(PAUSE)
        if not o:
            res["partial"] = True
            break
        res["tested_to"] = round(unit * q, 2)
        if min(o)[0] == 0:
            res["free_min"] = round(unit * q, 2)
            if q == 1:
                res["base"] = 0.0
            break
    return res

def merge_uf(new, old):
    """Por estado: não perde dado bom. Sem resposta nova, ou resposta parcial (429) quando já havia uma completa,
    mantém a anterior. Resposta completa nova sempre vence."""
    out = {}
    for uf in set(new) | set(old):
        n, o = new.get(uf), old.get(uf)
        if n and not n.get("partial"): out[uf] = n
        elif o and (not n or not o.get("partial")): out[uf] = o
        else: out[uf] = n or o
    return {k: out[k] for k in new if k in out} | {k: v for k, v in out.items() if k not in new}

def run(stores, sim=simulate, prev=None, budget=BUDGET, clock=time.monotonic, today=None):
    out = {}
    start = clock()
    ufs = list(UF_CEPS)
    k = (today or dt.date.today()).toordinal() % len(ufs)    # começa em um estado diferente a cada dia: ninguém fica sem atualizar
    ufs = ufs[k:] + ufs[:k]
    for n, (name, base) in enumerate(stores):
        deadline = start + budget * (n + 1) / len(stores)   # cada loja tem a sua fatia do tempo
        try:
            sku = reference_sku(base)
        except Exception as e:
            print(f"{name}: sem produto de referência ({type(e).__name__})"); sku = None
        if not sku:
            if prev and name in prev: out[name] = prev[name]
            continue
        data, misses = {}, 0
        for uf in ufs:
            if clock() > deadline:
                print(f"{name}: tempo esgotado em {len(data)} UFs; o resto mantém o dado anterior"); break
            r = probe_uf(base, sku, uf, sim)
            data[uf] = r
            misses = 0 if r else misses + 1
            if len(data) == misses == 4:   # 4 primeiras UFs sem nada: a loja não expõe frete por aqui
                break
        data = merge_uf(data, (prev or {}).get(name, {}).get("uf", {}))
        got = {k: v for k, v in data.items() if v}
        print(f"{name}: {len(got)} UFs com frete" + (f" (ref. R$ {sku[2]:.2f})" if got else " — pulada"))
        if got:
            out[name] = {"ref_price": sku[2], "updated": dt.date.today().isoformat(), "uf": data}
        elif prev and name in prev:
            out[name] = prev[name]
    return out

def main():
    cfg = json.loads((ROOT / "collector/sources.json").read_text(encoding="utf-8"))
    stores = [(s["store"], s["base"]) for s in cfg["sources"] if s.get("type") == "vtex" and s.get("enabled", True) is not False]
    prev = json.loads(OUT.read_text(encoding="utf-8")).get("stores") if OUT.exists() else None
    res = run(stores, prev=prev)
    if not res:
        print("frete: nenhuma loja respondeu; arquivo anterior mantido"); return 0
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"updated": dt.date.today().isoformat(), "stores": res}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"gravado {OUT.relative_to(ROOT)}")
    return 0

if __name__ == "__main__":
    sys.exit(main())
