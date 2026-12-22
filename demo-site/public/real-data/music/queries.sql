-- SQLite에서 같은 폴더의 CSV 여섯 개를 확장자를 뺀 이름의 표로 불러온 뒤 실행한다.
-- 참여자 표를 바로 붙이면 협업곡의 순위가 인원수만큼 반복된다.
WITH names AS (
  SELECT songId, group_concat(artist, ', ') AS artist
  FROM (
    SELECT songId, artist FROM credits JOIN artists USING (artistId)
    ORDER BY songId, CAST(position AS INTEGER)
  )
  GROUP BY songId
)
SELECT d.date, d.rank, s.songId, s.title, n.artist, a.album, a.releaseDate
FROM daily d JOIN songs s USING (songId) JOIN albums a USING (albumId)
JOIN names n USING (songId)
ORDER BY d.date DESC, CAST(d.rank AS INTEGER), s.songId;

-- Spotify 일간 50위 안에 한 번이라도 든 서로 다른 관측 주가 10주 이상인 곡
SELECT songId, title, MIN(CAST(rank AS INTEGER)) AS best, COUNT(*) AS days,
       COUNT(DISTINCT week) AS weeks, MIN(date) AS first_seen, MAX(date) AS last_seen
FROM daily JOIN songs USING (songId)
WHERE CAST(rank AS INTEGER) <= 50
GROUP BY songId, title HAVING COUNT(DISTINCT week) >= 10
ORDER BY weeks DESC, songId;

-- 가온 주간 순위가 있는 주와 그중 50위 안에 든 주
SELECT songId, title, MIN(CAST(rank AS INTEGER)) AS best, COUNT(*) AS weeks,
       SUM(CAST(rank AS INTEGER) <= 50) AS top50Weeks
FROM weekly JOIN songs USING (songId)
GROUP BY songId, title ORDER BY weeks DESC, songId;

-- 협업곡은 참여자마다 한 곡으로 센다.
SELECT artistId, artist, COUNT(DISTINCT songId) AS songs, MIN(CAST(rank AS INTEGER)) AS best
FROM daily JOIN credits USING (songId) JOIN artists USING (artistId)
GROUP BY artistId, artist ORDER BY songs DESC, artist;

-- 피벗에 넣을 셀 값. 소속사 분류는 2020년 기준이며, 단독 명의 그룹 곡만 포함한다.
WITH solo AS (
  SELECT songId, MIN(artistId) AS artistId FROM credits GROUP BY songId HAVING COUNT(*) = 1
)
SELECT agency, substr(date, 1, 4) AS yr, COUNT(DISTINCT songId) AS songs,
       AVG(CAST(rank AS INTEGER)) AS mean_rank, COUNT(*) AS observations
FROM daily JOIN solo USING (songId) JOIN artists USING (artistId)
WHERE agency <> ''
GROUP BY agency, yr ORDER BY agency, yr;
