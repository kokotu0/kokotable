"""서버 DB와 정적 사이트 표본에 같은 조인과 집계 기준을 적용한다."""
import csv
import json
import sqlite3
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = HERE.parents[1] / "demo-site/public/real-data"
TABLES = json.loads((HERE / "tables.json").read_text())
NUMERIC = {"price", "area", "floor", "year", "households", "parking", "rank", "position"}


def load(db, sample=False):
    for topic, names in [("sales", "sales regions complexes"), ("music", "artists albums songs credits daily weekly")]:
        for name in names.split():
            path = DATA / topic / ("sample" if sample else "") / (name + ".csv")
            with path.open(encoding="utf-8-sig", newline="") as f:
                reader = csv.reader(f)
                fields = next(reader)
                cols = ", ".join(f'"{k}" {"NUMERIC" if k in NUMERIC else "TEXT"}' for k in fields)
                db.execute(f"CREATE TEMP TABLE raw_{name} ({cols})")
                marks = ",".join("?" for k in fields)
                db.executemany(f"INSERT INTO raw_{name} VALUES ({marks})",
                               ([v or None for v in row] for row in reader))
    for name, fields in TABLES.items():
        cols = ", ".join(f'"{key}" {kind}' for key, kind in fields.items())
        db.execute(f"CREATE TABLE {name} ({cols}, PRIMARY KEY(idx))")
    db.executescript((HERE / "join.sql").read_text())


if __name__ == "__main__":
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    load(db, sample=True)
    for name, fields in TABLES.items():
        rows = [dict(row) for row in db.execute(f"SELECT * FROM {name} ORDER BY idx DESC")]
        for key, kind in fields.items():
            if kind == "boolean":
                for row in rows:
                    if row[key] is not None:
                        row[key] = bool(row[key])
        path = DATA / ("sales" if name in ("seoul", "complexes") else "music") / "sample"
        (path / f"{name}.json").write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + "\n")
