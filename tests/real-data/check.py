"""정적 CSV를 SQLite에 읽어 브라우저에서 비교할 집계값을 출력한다."""

import csv
import json
import sqlite3
from codecs import BOM_UTF8
from datetime import date
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / "demo-site/public/real-data"
KEYS = {
    "sales": {"sales": "saleId", "complexes": "complexId", "regions": "regionId"},
    "music": {
        "songs": "songId", "albums": "albumId", "artists": "artistId",
        "credits": "songId,artistId", "daily": "songId,date", "weekly": "songId,week",
    },
}
NUMERIC = {"price", "year", "area", "households", "parking", "rank", "position"}


def load(db, sample):
    for topic, tables in KEYS.items():
        for table, key in tables.items():
            path = DATA / topic / ("sample" if sample else "") / f"{table}.csv"
            with path.open("rb") as raw:
                assert raw.read(3) == BOM_UTF8, path
            with path.open(encoding="utf-8-sig", newline="") as f:
                reader = csv.reader(f, strict=True)
                fields = next(reader)
                columns = ", ".join(f"{x} {'numeric' if x in NUMERIC else 'text'}" for x in fields)
                db.execute(f"create table {table} ({columns}, primary key ({key}))")
                params = ",".join("?" for _ in fields)
                db.executemany(f"insert into {table} values ({params})", reader)
                for field in key.split(","):
                    assert not db.execute(f"select 1 from {table} where {field}=''").fetchone(), path
                for field in NUMERIC.intersection(fields):
                    assert not db.execute(f"""
                        select 1 from {table} where {field}!='' and typeof({field})='text'
                    """).fetchone(), (path, field)


def rows(db, query):
    return [dict(row) for row in db.execute(query)]


def sales(db, sample):
    for table, count in {"sales": 3000 if sample else 75129,
                         "regions": 246 if sample else 316,
                         "complexes": 769 if sample else 2900}.items():
        assert db.execute(f"select count(*) from {table}").fetchone()[0] == count, table
    db.execute("""
        create temp view joined as
        select s.*, r.district, r.dong, c.name as complexName, c.households, c.parking,
               case when area<=60 then 1 when area<=85 then 2 when area<=115 then 3 else 4 end as band
        from sales s join regions r using(regionId)
        left join complexes c on c.complexId=s.complexId and c.district=r.district
                             and c.dong=r.dong and (c.lot='' or c.lot=s.lot)
                             and c.approvalYear=s.year and s.year!=''
    """)
    assert not db.execute("""
        select 1 from joined where date not like '2025-__-__' or date(date) is null
        or price='' or price<=0 or area='' or area<=0
        or match not in ('joined','missing','ambiguous')
        or (match='joined') != (complexId!='') or (complexId!='') != (complexName is not null)
    """).fetchone()
    result, = rows(db, """
        select count(*) as count, count(distinct nullif(complexId,'')) as distinctCount,
               sum(year!='' and year>=2015 and households!='' and households>=1000
                   and parking!='' and parking*10>=households*13) as filtered
        from joined
    """)
    result["distinct"] = result.pop("distinctCount")
    assert result["count"] == (3000 if sample else 75129), result
    assert result["distinct"] == (769 if sample else 1512)
    assert dict(db.execute("select match,count(*) from joined group by match")) == (
        {"joined": 1586, "missing": 1309, "ambiguous": 105} if sample
        else {"joined": 39652, "missing": 32534, "ambiguous": 2943}
    )
    result["links"] = rows(db, """
        select complexName is not null as linked, district, count(*) as n
        from joined group by complexName is not null, district
    """)
    result["estate"] = rows(db, """
        select district, dong, count(*) as n from joined
        where complexName is not null and households!='' and households>=1000
          and parking!='' and parking*10>=households*13
        group by district, dong
    """)
    result["pivot"] = rows(db, """
        select district, band, count(*) as count, avg(price) as mean
        from joined group by district, band order by district, band
    """)
    result["nowon"] = rows(db, """
        select dong, count(*) as count, avg(price) as mean
        from joined where district='노원구' group by dong
    """)
    result["complexes"] = rows(db, """
        with ordered as (
          select *, row_number() over (partition by complexId order by price) as n,
                 count(*) over (partition by complexId) as total from joined where complexId!=''
        )
        select complexId, complexName as name, min(price) as min, max(price) as max,
               avg(case when n between (total+1)/2 and (total+2)/2 then price end) as median,
               count(*) as count from ordered group by complexId order by complexName, complexId
    """)
    return result


def music(db, sample):
    assert not db.execute("""
        select 1 from daily where rank not between 1 and 50 or date(date) is null
        or date not between '2023-10-18' and '2025-06-11'
        or week!=iso_week(date)
    """).fetchone()
    assert not db.execute("""
        select 1 from weekly where rank not between 1 and 200 or week not like '2020-W__'
    """).fetchone()
    assert not db.execute("""
        select 1 from credits group by songId having count(distinct position)!=count(*)
            or min(position)!=1 or max(position)!=count(*)
    """).fetchone()
    result = {}
    for table, name in [("daily", "songs"), ("weekly", "gaon")]:
        result[table] = db.execute(f"select count(*) from {table}").fetchone()[0]
        result[name] = rows(db, f"""
            select songId, title, min(rank) as best, count(distinct week) as weeks, count(*) as count
            from {table} join songs using(songId) join albums using(albumId)
            group by songId order by title, songId
        """)
        assert sum(s["count"] for s in result[name]) == result[table]
    assert result["daily"] == (3000 if sample else 29113)
    assert len(result["songs"]) == (95 if sample else 631)
    assert result["weekly"] == 515 and len(result["gaon"]) == 15
    assert db.execute("select count(distinct date) from daily").fetchone()[0] == 582
    result["long"] = db.execute("""
        select count(*) from (select songId from daily where rank<=50
                              group by songId having count(distinct week)>=10)
    """).fetchone()[0]
    result["artists"] = rows(db, """
        select artist, count(distinct songId) as count from daily
        join credits using(songId) join artists using(artistId)
        group by artistId order by artist
    """)
    result["topArtists"] = rows(db, """
        with tracks as (
            select artistId, songId, min(rank) as best
            from daily join credits using(songId) group by artistId, songId
        )
        select artistId, count(*) as n, min(best) as best
        from tracks group by artistId having min(best)<=10
    """)
    db.execute("""
        create temp view known as
        select songId, agency, date, rank from daily join credits using(songId)
        join artists using(artistId) where agency!='' and songId in
            (select songId from credits group by songId having count(*)=1)
    """)
    assert tuple(db.execute("select count(*), count(distinct songId) from known").fetchone()) == (1402, 53)
    result["agencies"] = rows(db, """
        select agency, cast(substr(date,1,4) as integer) as year,
               count(distinct songId) as count, avg(rank) as mean
        from known
        group by agency, year order by agency, year
    """)
    return result


def relations(db):
    result = {}
    for name, source, match, first, second, axes in [
        ("complexes", "joined where complexId!=''", "price=85000",
         "price<100000", "area>80", "district, dong"),
        ("hits", "daily", "rank=14", "rank<20", "week='2025-W24'", "min(rank), count(distinct week)"),
        ("weekly_hits", "weekly", "rank=24", "rank<15", "week='2020-W03'", "min(rank), count(distinct week)"),
    ]:
        key = "complexId" if name == "complexes" else "songId"
        x, y = axes.split(", ")
        # 같은 자식 한 행에서 두 조건이 맞는지와 서로 다른 행에서 하나씩 맞는지 구분한다.
        parents = rows(db, f"""
            select {key} as id, {x} as x, {y} as y,
                   max({match}) as matched, max({first} and {second}) as same,
                   max({first}) and max({second}) as both, max({first} or {second}) as either
            from {source} group by {key}
        """)
        result[name] = dict(
            equals=sum(row["matched"] for row in parents),
            both=sum(row["both"] for row in parents),
            either=sum(row["either"] for row in parents),
            same=[row for row in parents if row["same"]],
        )
    return result


def validate(sample):
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    db.create_function("iso_week", 1, lambda d: date.fromisoformat(d).strftime("%G-W%V"))
    load(db, sample)
    for dimension, key, fact in [
        ("regions", "regionId", "sales"), ("complexes", "complexId", "sales"),
        ("artists", "artistId", "credits"), ("songs", "songId", "credits"),
        ("albums", "albumId", "songs"), ("songs", "songId", "(select songId from daily union select songId from weekly)"),
    ]:
        expected = f"select {key} from {dimension}"
        actual = f"select {key} from {fact} where {key}!=''"
        assert not db.execute(f"{actual} except {expected}").fetchone(), fact
        if sample or dimension != "complexes":
            assert not db.execute(f"{expected} except {actual}").fetchone(), dimension
    expected = {"sales": sales(db, sample), "music": music(db, sample)}
    expected["relations"] = relations(db)
    db.executescript((DATA / "sales/query.sql").read_text(encoding="utf-8"))
    db.executescript((DATA / "music/queries.sql").read_text(encoding="utf-8"))
    return db, expected


if __name__ == "__main__":
    full, expected = validate(False)
    subset, example = validate(True)
    for tables in KEYS.values():
        for table in tables:
            query = f"select * from {table}"
            original = set(full.execute(query))
            if table in ("daily", "weekly", "credits"):
                ids = {row[0] for row in subset.execute("select songId from songs")}
                original = {row for row in original if row[0] in ids}
                assert set(subset.execute(query)) == original, table
            else:
                assert set(subset.execute(query)) <= original, table
    print(json.dumps({"full": expected, "sample": example}, ensure_ascii=False))
