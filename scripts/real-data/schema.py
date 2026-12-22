"""실습에서 쓰는 원본 키와 SQLite 열 정의를 drawDB 입력으로 내보낸다."""
import argparse
import json
import sqlite3

from prepare import HERE, load

OUTPUT = HERE / "schema.json"
KEYS = {
    "sales": {"regions": "regionId", "sales": "saleId", "complexes": "complexId"},
    "music": {
        "daily": "songId date", "weekly": "songId week", "songs": "songId",
        "albums": "albumId", "credits": "songId artistId", "artists": "artistId",
    },
}
REFERENCES = {
    "sales": {"regionId": "regions", "complexId": "complexes"},
    "daily": {"songId": "songs"}, "weekly": {"songId": "songs"},
    "songs": {"albumId": "albums"},
    "credits": {"songId": "songs", "artistId": "artists"},
}


def describe(db, name, key):
    table = "raw_" + name
    fields = {col: kind for _, col, kind, *_ in db.execute(f"PRAGMA table_info({table})")}
    primary = key.split()
    db.execute(f"CREATE UNIQUE INDEX key_{name} ON {table} ({','.join(primary)})")
    missing = [col for col in fields if db.execute(f"SELECT 1 FROM {table} WHERE {col} IS NULL LIMIT 1").fetchone()]
    assert not set(primary).intersection(missing), name
    references = REFERENCES.get(name, {})
    for col, parent in references.items():
        assert not db.execute(f"""SELECT 1 FROM {table} c LEFT JOIN raw_{parent} p USING({col})
            WHERE c.{col} IS NOT NULL AND p.{col} IS NULL LIMIT 1""").fetchone(), (name, col)
    return dict(name=name, fields=fields, primary=primary, missing=missing, references=references)


def schema(sample):
    db = sqlite3.connect(":memory:")
    load(db, sample=sample)
    return {topic: [describe(db, name, key) for name, key in tables.items()] for topic, tables in KEYS.items()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    full = schema(False)
    for topic, tables in schema(True).items():
        for table, source in zip(tables, full[topic]):
            assert list(table["fields"].items()) == list(source["fields"].items())
            assert set(table["missing"]) <= set(source["missing"])
    content = json.dumps(full, indent=2) + "\n"
    if args.check:
        assert OUTPUT.read_text() == content, "python3 scripts/real-data/schema.py"
    else:
        OUTPUT.write_text(content)
