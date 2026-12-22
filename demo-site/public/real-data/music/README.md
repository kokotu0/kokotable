# 한국 차트 실습 자료

국내 차트에 오른 해외 곡도 포함합니다. Spotify의 관측일과 가온의 집계 주차를 나누어 분석하세요. 모든 CSV는 머리글이 있는 UTF-8 BOM 파일입니다.

| 파일 | 한 행의 의미 | 전체 | 표본 |
|---|---|---:|---:|
| daily.csv | 한국 Spotify 곡 ID와 관측일별 일간 순위 | 29,113 | 3,000 |
| weekly.csv | 가온 수록곡과 주차별 주간 순위 | 515 | 515 |
| songs.csv | 출처별 곡 ID와 앨범 연결 | 646 | 110 |
| albums.csv | 앨범명·앨범 발매일·첫 참여자 조합 | 350 | 67 |
| artists.csv | 참여자 표기와 확인된 그룹 소속사 | 232 | 53 |
| credits.csv | 곡과 참여자 연결, 원문 순서 1부터 | 817 | 126 |

## 출처와 이용 조건

2026년 12월 15일에 내려받았습니다. 전체와 표본, 여기서 파생된 표에 같은 출처를 표시합니다.

- asaniczka, [Top Spotify Songs in 73 Countries (Daily Updated)](https://www.kaggle.com/datasets/asaniczka/top-spotify-songs-in-73-countries-daily-updated), Kaggle 버전 608. 이 실습에는 [Open Data Commons Attribution License 1.0](https://opendatacommons.org/licenses/by/1-0/)으로 제공되는 이 데이터베이스의 정보가 들어 있습니다. 일간 자료를 다시 제공할 때 원본 링크·제공자·라이선스와 가공 사실을 함께 표시하세요.
- Edil Christian, [Gaon Music Chart](https://www.kaggle.com/datasets/edilchristian/gaon-music-chart), 버전 1, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). 수록곡과 피처링은 [BTS 공식 앨범 목록](https://bts.ibighit.com/eng/discography/detail/map_of_the_soul-7.html)과 대조했습니다.
- datartist, [K-Pop Database (1992–2020)](https://www.kaggle.com/datasets/kimjihoo/kpopdb), 버전 1, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). 남녀 그룹 자료의 이름과 회사만 사용했습니다.

## 어떻게 셌나요?

- Spotify 원본에서 국가 코드 KR만 골랐습니다. 2023-10-18부터 2025-06-11까지 603일 중 582일에 관측치가 있습니다. 빠진 21일은 채우지 않았습니다. 같은 날짜와 순위가 겹치는 42건도 곡 ID가 달라 보존했습니다. 631개 곡의 날짜별 순위는 1~50위입니다. 주수는 한 번이라도 관측된 ISO 연도·주차의 고유 개수입니다. 연속 진입 기간이나 주간 차트 순위로 해석할 수 없습니다.
- 가온은 2020년 BTS 앨범 MAP OF THE SOUL : 7의 자료 파일 gaon2020mots7.csv에서 15개 곡 열을 행으로 바꿨습니다. 원본 1~52주에 기록된 순위만 사용했습니다. 주차 표기의 W 뒤 숫자는 원본 주차이며 날짜로 환산하지 않았습니다. 곡명은 열 이름의 밑줄을 공백으로 바꾼 약칭입니다. Boy With Luv에는 Halsey를 참여자로 연결했습니다. 이 곡처럼 앞선 앨범에도 실린 곡이 있어 이 앨범의 수록 여부만 표시하고 발매일은 비워 뒀습니다.
- Spotify의 songId는 원본 트랙 ID입니다. 리믹스나 재발매 등 ID가 다른 곡은 따로 셉니다. 가온 키는 원본 열 앞에 gaon-을 붙였습니다. 같은 곡명으로 두 출처를 합치지 마세요. Spotify의 제목·앨범·참여자 표기가 관측일에 따라 바뀌면 해당 ID의 마지막 관측을 사용했습니다. albumId와 artistId는 실습용 키입니다. 원본에 고유 ID가 없는 앨범과 참여자는 동명이인을 완전히 구분할 수 없습니다. releaseDate는 앨범 기준이며, NAYEON의 ABCD는 원문에 앨범명이 없습니다.
- 참여자는 쉼표와 공백으로 나눴습니다. Tyler, The Creator와 Car, the garden은 각각 한 이름입니다. 곡별 순위와 평균을 구할 때는 credits를 곡당 한 줄로 묶은 뒤 연결합니다. 아티스트별 고유 곡 수는 협업곡을 각 참여자에게 한 번씩 배정합니다.
- 소속사는 2020년 그룹 목록에서 대소문자만 무시하고 이름이 한 곳에 일치할 때 연결했습니다. 공란은 미상입니다. 차트 진입 당시 소속이나 현재 소속을 뜻하지 않습니다. 소속사 피벗에는 단독 명의의 10개 그룹 53곡, 일간 1,402건만 사용했습니다. 연도는 관측일의 연도, 평균은 관측 한 건마다 같은 가중치를 준 순위입니다.
- sample 폴더는 위 53곡을 먼저 담고 나머지를 곡 ID의 SHA-256 오름차순으로 보며 일간 기록 3,000건 안에 이력이 모두 들어가는 곡만 추가했습니다. 총 95곡으로, 전체 차트의 비율을 대표하지 않습니다. 가온은 전부 포함하고 연결에 쓰인 행만 남겼습니다.

## SQL로 확인하기

전체 또는 sample 폴더 한 곳에서 CSV 여섯 개를 골라 빈 SQLite DB에 넣습니다. SQLite 명령줄에서 아래를 실행하세요. 표본을 쓸 때는 마지막 줄의 경로를 ../queries.sql로 바꾸세요.

```text
.mode csv
.import daily.csv daily
.import weekly.csv weekly
.import albums.csv albums
.import songs.csv songs
.import artists.csv artists
.import credits.csv credits
.read queries.sql
```

## 다시 만들기

Kaggle에서 차례로 받은 압축 파일을 songs.zip, gaon.zip, kpop.zip으로 저장한 뒤 저장소 루트에서 아래 명령을 실행합니다. 같은 폴더에 kr.csv가 있으면 songs.zip 대신 사용합니다. 이 중간 파일은 일간 원본 universal_top_spotify_songs.csv의 머리글과 KR 행에서 첫 13열만 순서대로 남긴 UTF-8 CSV입니다.

```sh
python3 scripts/real-data/music.py 원본폴더
```

원본 SHA-256

```text
e048c4726c7ffb0c4e50827b459b760e98561f07202d6efb586f69fc962902ef  songs.zip
640128a1b1228682feba8946934f973b237027501c552f96c4ed8bc67116fd5b  gaon.zip
ecd3b66bdac40978daae63a9685103fb9df1bf9f156f49eef3c41c579075ec53  kpop.zip
e202eecb8696022461c40983ba947d0980628fd4e3f7b953f07715c28ca600f9  kr.csv
```

실습 CSV SHA-256

```text
9d0419c30c77443c41ea07112c5d1d599b9e700e68a321c1c93d6126fcb097a3  albums.csv
412b7e8368d63c7dce796aa0cef6f26f841b7de7bed4cde47ec279be37344107  artists.csv
9943c006b5eedb18e3edf7fe713ef38a64c410f164245cce54ec69ffd26ab66d  credits.csv
038b945b1c88d81f62a5b622f234fc2f4d25af62d9c126fddbb4e379d43915e3  daily.csv
e9cdd3ea8eb63e3f830242101c804af922c5cbf30e04c970c98b10e6a0e6c3b6  songs.csv
4cd5845e6a442ce8cbec658a9e49fee2be0ee1a93b726dc0f1fcf3c8ed31884a  weekly.csv
46a11030ec7545f64a694efc3c84c6d22e0e1229f03b05010877422fddf48eb4  sample/albums.csv
9adb683bef2d24def35fe4eb5cca0f23f437c044a0e5f461d1a7f57c21ff961c  sample/artists.csv
f3488ec7e3ce322215dec2cc9b07c29080f5a17a0251c494e60716e2b667ebda  sample/credits.csv
bfea497cce3e6edd301118f20fb66bb3add0270b1289f0febd3990dd7d8bb16c  sample/daily.csv
21a14e3b472263aefcab1e8dc31287faf1ce7ebea46ead061add0c129dc83ecf  sample/songs.csv
4cd5845e6a442ce8cbec658a9e49fee2be0ee1a93b726dc0f1fcf3c8ed31884a  sample/weekly.csv
```
