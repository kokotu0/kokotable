"""서울 열린데이터광장 CP949 원본 두 개를 실습용 CSV로 정리한다."""

import csv
import hashlib
import re
import sys
import unicodedata
from bisect import bisect_left
from collections import Counter, defaultdict
from pathlib import Path

OUTPUT = Path(__file__).resolve().parents[2] / 'demo-site/public/real-data/sales'


def source(path, digest):
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f'원본 버전을 확인하세요: {path}')
    with path.open(encoding='cp949', newline='') as file:
        yield from csv.DictReader(file)


def write(folder, filename, columns, rows):
    folder.mkdir(exist_ok=True, parents=True)
    with (folder / filename).open('w', encoding='utf-8-sig', newline='') as file:
        writer = csv.writer(file, lineterminator='\n')
        writer.writerow(columns.split())
        writer.writerows(rows)


def lot(main, sub):
    return str(int(main)) + (f'-{int(sub)}' if sub and int(sub) else '')


def master_lot(address):
    # 나머지주소에는 건물명이나 관리사무소 표기도 있어 확실한 지번만 채택한다.
    match = re.fullmatch(r'(\d+)(?:-(\d+))?(?:번지)?(?:\s+관리사무소)?', address.strip())
    return lot(*match.groups()) if match else ''


def normalize(name):
    return re.sub(r'[\s.·-]', '', unicodedata.normalize('NFKC', name).casefold()).removesuffix('아파트')


def sample(sales, regions):
    groups = defaultdict(list)
    for row in sales:
        groups[regions[row[1]][0], bisect_left([60, 85, 115], float(row[6]))].append(row)
    # 누적 비율을 반올림해 층별 오차를 한 건 미만으로 제한한다.
    chosen = set()
    total = 0
    for key, group in sorted(groups.items()):
        total += len(group)
        count = round(total * 3000 / len(sales)) - len(chosen)
        group.sort(key=lambda row: hashlib.sha256(row[0].encode()).digest())
        chosen.update(row[0] for row in group[:count])
    return [row for row in sales if row[0] in chosen]


def generate(folder):
    complexes = {}
    lots = defaultdict(set)
    names = defaultdict(set)
    for r in source(folder / 'OA-15818.csv', 'f91032ce6635876a4169d56502afcc598f35bb7e9a803ad30c6de344a53a8676'):
        cid = r['k-아파트코드']
        place = r['주소(시군구)'], r['주소(읍면동)']
        address = master_lot(r['나머지주소'])
        name = r['k-아파트명'].strip()
        year = r['k-사용검사일-사용승인일'][:4]
        complexes[cid] = (name, *place, address, r['k-전체세대수'], r['주차대수'], year)
        if address:
            lots[place, address].add(cid)
        elif name:
            names[place, normalize(name)].add(cid)

    records = []
    regions = {}
    buildings = defaultdict(set)
    for i, r in enumerate(source(folder / 'sales.csv', '3bd9c597a6b8b90a818a8185e2ad9eb19bf8d9302b5332679e01740f440e2221'), 1):
        date = r['계약일']
        if not date.startswith('2025') or r['건물용도'] != '아파트' or r['취소일'] or r['권리구분']:
            continue
        rid = r['자치구코드'] + r['법정동코드']
        regions[rid] = r['자치구명'], r['법정동명']
        address = ('' if r['지번구분'] == '1' else r['지번구분명']) + lot(r['본번'], r['부번'])
        name = r['건물명'].strip()
        buildings[rid, address].add(normalize(name))
        year = r['건축년도']
        records.append((f'S{i}', rid, address, name, f'{date[:4]}-{date[4:6]}-{date[6:]}',
                        r['물건금액(만원)'], r['건물면적(㎡)'], r['층'], year if year.isdigit() else ''))

    sales = []
    name_lots = defaultdict(set)
    for _, rid, address, name, *_ in records:
        name_lots[rid, normalize(name)].add(address)
    for row in records:
        _, rid, address, name = row[:4]
        place = regions[rid]
        key = normalize(name)
        by_lot = lots[place, address]
        by_name = names[place, key]
        candidates = by_lot | by_name
        cid, status = '', 'missing'
        if len(candidates) > 1 or (by_lot and len(buildings[rid, address]) > 1) or (
                by_name and len(name_lots[rid, key]) > 1):
            status = 'ambiguous'
        elif candidates and row[8] and complexes[next(iter(candidates))][-1] == row[8]:
            cid, status = next(iter(candidates)), 'joined'
        sales.append((*row, cid, status))

    for path, rows in [(OUTPUT, sales), (OUTPUT / 'sample', sample(sales, regions))]:
        rids = {row[1] for row in rows}
        cids = {row[9] for row in rows}
        write(path, 'sales.csv', 'saleId regionId lot name date price area floor year complexId match', rows)
        write(path, 'regions.csv', 'regionId district dong',
              [(k, *v) for k, v in regions.items() if k in rids])
        write(path, 'complexes.csv', 'complexId name district dong lot households parking approvalYear',
              [(k, *v) for k, v in complexes.items() if path == OUTPUT or k in cids])
        print(path.name, len(rows), len(rids), len(cids - {''}), Counter(row[-1] for row in rows))


if __name__ == '__main__':
    generate(Path(sys.argv[1]))
