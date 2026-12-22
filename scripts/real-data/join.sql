-- 원본의 최신 행부터 보여 주기 위해 원본 순서의 역순으로 키를 매긴다.
INSERT INTO seoul
SELECT row_number() OVER (ORDER BY s.rowid DESC), r.district, r.dong, s.name, s.price, s.area,
       CASE WHEN area <= 60 THEN '① 60 이하' WHEN area <= 85 THEN '② 60 초과~85'
            WHEN area <= 115 THEN '③ 85 초과~115' ELSE '④ 115 초과' END,
       s.date, s.floor, s.year, c.households, c.parking * 1.0 / NULLIF(c.households, 0), c.complexId,
       c.name, c.complexId IS NOT NULL,
       CASE s.match WHEN 'joined' THEN '연결' WHEN 'ambiguous' THEN '판별 보류' ELSE '미연결' END
FROM raw_sales s JOIN raw_regions r USING(regionId) LEFT JOIN raw_complexes c USING(complexId);

INSERT INTO complexes
WITH ranked AS (
    SELECT complex, price, count(*) OVER (PARTITION BY complex) AS n,
           row_number() OVER (PARTITION BY complex ORDER BY price) AS i
    FROM seoul WHERE complex IS NOT NULL
)
SELECT row_number() OVER (ORDER BY n, complex), c.district, c.dong, c.name, n,
       min(price), avg(CASE WHEN i BETWEEN (n+1)/2 AND (n+2)/2 THEN price END), max(price), complex,
       c.households, c.parking * 1.0 / NULLIF(c.households, 0)
FROM ranked JOIN raw_complexes c ON complex = c.complexId GROUP BY complex;

-- 참여자 목록을 먼저 한 행으로 접어 순위 관측 수를 보존한다.
CREATE TEMP TABLE tracks AS
WITH credits AS (
    SELECT songId, group_concat(artist, ', ') AS artist,
           CASE WHEN count(*) = 1 THEN max(agency) END AS agency
    FROM (SELECT * FROM raw_credits JOIN raw_artists USING(artistId) ORDER BY position)
    GROUP BY songId
)
SELECT songId, title, artist, album, agency
FROM raw_songs JOIN raw_albums USING(albumId) JOIN credits USING(songId);

INSERT INTO spotify
SELECT row_number() OVER (ORDER BY d.rowid DESC), title, artist, date, rank, week, album, songId
FROM raw_daily d JOIN tracks USING(songId);

INSERT INTO gaon
SELECT row_number() OVER (ORDER BY week, rank DESC), title, artist, week, rank, album, songId
FROM raw_weekly JOIN tracks USING(songId);

INSERT INTO hits
SELECT row_number() OVER (ORDER BY count(DISTINCT week), song), title, artist, min(position),
       count(DISTINCT week), count(*), min(observed), max(observed), album, song
FROM spotify WHERE position <= 50 GROUP BY song;

INSERT INTO weekly_hits
SELECT row_number() OVER (ORDER BY count(DISTINCT week), song), title, artist, min(position),
       count(DISTINCT week), album, song
FROM gaon GROUP BY song;

-- 공동 참여곡은 각 아티스트의 조건에서 한 번씩만 센다.
INSERT INTO artist_tracks
SELECT row_number() OVER (ORDER BY artistId, song), artistId, song, title, best, album
FROM raw_credits JOIN hits ON song = songId;
CREATE UNIQUE INDEX artist_tracks_by_artist ON artist_tracks(artistId, song);

INSERT INTO performers
SELECT row_number() OVER (ORDER BY count(*), artistId), a.artist, count(*), min(best), artistId
FROM artist_tracks JOIN raw_artists a USING(artistId)
GROUP BY artistId;

INSERT INTO agencies
SELECT row_number() OVER (ORDER BY d.rowid DESC), agency, substr(date,1,4), artist, title, rank, date, songId
FROM raw_daily d JOIN tracks USING(songId) WHERE agency IS NOT NULL;

-- 부모 한 행마다 거래나 차트 전체를 다시 훑지 않고 연결된 행에서 조건을 찾는다.
-- 거래에서 참조하는 단지 코드는 하나의 단지만 가리킨다.
CREATE UNIQUE INDEX complexes_by_code ON complexes(complex);
CREATE INDEX seoul_by_complex ON seoul(complex);
CREATE INDEX spotify_by_song ON spotify(song);
CREATE INDEX gaon_by_song ON gaon(song);
