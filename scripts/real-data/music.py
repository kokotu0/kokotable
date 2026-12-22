"""한국 차트 실습 CSV 만들기. 원본과 키 정의는 music/README.md 참조."""

import csv
import sys
from collections import Counter, defaultdict
from datetime import date
from hashlib import sha256
from io import TextIOWrapper
from pathlib import Path
from zipfile import ZipFile


def read_zip(path, member):
    with ZipFile(path) as archive, archive.open(member) as raw:
        yield from csv.DictReader(TextIOWrapper(raw, encoding="utf-8-sig", newline=""))


def companies(folder):
    groups = defaultdict(list)
    for kind in ("boy", "girl"):
        for row in read_zip(folder / "kpop.zip", f"kpop_idols_{kind}_groups.csv"):
            groups[row["Name"].casefold()].append(row["Company"])
    return {key: names[0] for key, names in groups.items() if len(names) == 1}


def participants(text):
    # 두 가수 이름에는 구분자와 같은 쉼표가 들어 있다.
    for name in ("Tyler, The Creator", "Car, the garden"):
        text = text.replace(name, name.replace(", ", "\0"))
    return [part.replace("\0", ", ") for part in text.split(", ")]


def spotify(folder):
    if (folder / "kr.csv").exists():
        with (folder / "kr.csv").open(encoding="utf-8-sig", newline="") as stream:
            yield from csv.DictReader(stream)
    else:
        yield from read_zip(folder / "songs.zip", "universal_top_spotify_songs.csv")


def save(folder, table, fields, rows):
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / f"{table}.csv").open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(fields.split())
        writer.writerows(rows)


def generate(folder, output):
    agency = companies(folder)
    latest = {}
    daily, weekly = [], []
    for row in spotify(folder):
        if row["country"] != "KR":
            continue
        song, day = row["spotify_id"], row["snapshot_date"]
        year, week, _ = date.fromisoformat(day).isocalendar()
        daily.append((song, day, f"{year}-W{week:02}", int(row["daily_rank"])))
        if song not in latest or latest[song]["snapshot_date"] < day:
            latest[song] = row

    songs, credits, artists, albums = [], [], {}, {}

    def add(song, title, album, released, names):
        album_id = albums.setdefault((album, released, names[0]), f"al{len(albums)+1}")
        songs.append((song, title, album_id))
        for pos, name in enumerate(names, 1):
            artist_id = artists.setdefault(name, f"ar{len(artists)+1}")
            credits.append((song, artist_id, pos))

    for song, row in sorted(latest.items()):
        add(song, row["name"], row["album_name"], row["album_release_date"],
            participants(row["artists"]))

    member = "Gaon Music Chart Data/map of the soul 7/gaon2020mots7.csv"
    for row in read_zip(folder / "gaon.zip", member):
        week = int(row.pop("week"))
        for key, rank in row.items():
            song = "gaon-" + key
            if week == 1:
                names = ["BTS", "Halsey"] if key == "boy_with_luv" else ["BTS"]
                add(song, key.replace("_", " "), "MAP OF THE SOUL : 7", "", names)
            if rank:
                weekly.append((song, f"2020-W{week:02}", int(rank)))

    def write(path, selected):
        related = selected | {s for s, _, _ in weekly}
        album_ids = {album for s, _, album in songs if s in related}
        artist_ids = {artist for s, artist, _ in credits if s in related}
        save(path, "daily", "songId date week rank", (r for r in daily if r[0] in selected))
        save(path, "weekly", "songId week rank", weekly)
        save(path, "songs", "songId title albumId", (r for r in songs if r[0] in related))
        save(path, "albums", "albumId album releaseDate",
             ((i, key[0], key[1]) for key, i in albums.items() if i in album_ids))
        save(path, "artists", "artistId artist agency",
             ((i, n, agency.get(n.casefold(), "")) for n, i in artists.items() if i in artist_ids))
        save(path, "credits", "songId artistId position", (r for r in credits if r[0] in related))
        print(path, len(selected), "곡", sum(counts[s] for s in selected), "일간 기록",
              len(weekly), "주간 기록", len(artist_ids), "아티스트", len(album_ids), "앨범")

    counts = Counter(r[0] for r in daily)
    write(output, set(latest))
    sample = {s for s, row in latest.items() if row["artists"].casefold() in agency}
    remaining = 3000 - sum(counts[s] for s in sample)
    for song in sorted(set(latest) - sample, key=lambda s: sha256(s.encode()).digest()):
        if counts[song] <= remaining:
            sample.add(song)
            remaining -= counts[song]
    write(output / "sample", sample)


if __name__ == "__main__":
    generate(Path(sys.argv[1]), Path(__file__).resolve().parents[2] / "demo-site/public/real-data/music")
