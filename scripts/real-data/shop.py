"""공용 쇼핑몰 DDL로 모델 패널의 읽기 전용 drawDB 입력을 만든다."""
import argparse
import json
import runpy
import sqlite3
from contextlib import closing
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUTPUT = HERE / "shop.json"


def diagram(db):
    db.executescript(runpy.run_path(str(HERE.parent / "demo_db.py"))["SCHEMA"])
    names = ["customers", "orders", "order_items", "products"]
    assert set(names) == {name for name, in db.execute("select name from sqlite_master where type='table'")}
    tables, links = [], []
    for a, name in enumerate(names):
        refs = {source: (parent, key) for _, _, parent, source, key, *_ in db.execute(f"pragma foreign_key_list({name})")}
        fields = []
        for i, column, kind, required, _, primary in db.execute(f"pragma table_info({name})"):
            fields.append(dict(name=column, type=kind, primary=bool(primary), missing=not required, foreign=column in refs))
            if column in refs:
                parent, key = refs[column]
                target = db.execute("select cid from pragma_table_info(?) where name=?", (parent, key)).fetchone()
                links.append(dict(a=a, b=names.index(parent), i=i, j=target[0], one=False))
        tables.append(dict(name=name, fields=fields))
    return dict(tables=tables, links=links)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    with closing(sqlite3.connect(":memory:")) as db:
        content = json.dumps(diagram(db), indent=2) + "\n"
    if parser.parse_args().check:
        assert OUTPUT.read_text() == content, "python3 scripts/real-data/shop.py"
    else:
        OUTPUT.write_text(content)
