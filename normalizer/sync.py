"""Lê preços do PriceBuddy (MySQL), normaliza títulos e grava no catálogo (Postgres)."""
import os, pathlib
from urllib.parse import urlparse
import pymysql, psycopg
from parse import parse_title

def mysql_conn(dsn: str):
    u = urlparse(dsn)
    return pymysql.connect(host=u.hostname, port=u.port or 3306, user=u.username,
                           password=u.password, database=u.path.lstrip("/"),
                           cursorclass=pymysql.cursors.DictCursor)

def main():
    query = pathlib.Path(os.environ.get("SOURCE_SQL", "/app/sql/pricebuddy_source.sql")).read_text()
    with mysql_conn(os.environ["PB_DSN"]) as src:
        cur = src.cursor(); cur.execute(query); rows = cur.fetchall()

    with psycopg.connect(os.environ["CATALOG_DSN"]) as db, db.cursor() as c:
        for r in rows:
            p = parse_title(r["title"])
            c.execute("""INSERT INTO product (source_id,title,brand,line,size,kind,units)
                         VALUES (%s,%s,%s,%s,%s,%s,%s)
                         ON CONFLICT (source_id) DO UPDATE SET title=EXCLUDED.title,
                           brand=EXCLUDED.brand, line=EXCLUDED.line, size=EXCLUDED.size,
                           kind=EXCLUDED.kind, units=EXCLUDED.units
                         RETURNING id""",
                      (r["source_id"], r["title"], p.brand, p.line, p.size, p.kind, p.units))
            pid = c.fetchone()[0]
            c.execute("""INSERT INTO store (name) VALUES (%s)
                         ON CONFLICT (name) DO UPDATE SET name=EXCLUDED.name RETURNING id""",
                      (r["store"],))
            sid = c.fetchone()[0]
            c.execute("""INSERT INTO price (product_id,store_id,price,collected_on)
                         VALUES (%s,%s,%s,%s)
                         ON CONFLICT (product_id,store_id,collected_on)
                         DO UPDATE SET price=EXCLUDED.price""",
                      (pid, sid, r["price"], r["collected_on"]))
    print(f"ok: {len(rows)} preços sincronizados")

if __name__ == "__main__":
    main()
