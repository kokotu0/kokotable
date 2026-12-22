-- SQLite에서 같은 범위의 CSV 세 개를 표로 읽은 뒤 실행한다.
DROP VIEW IF EXISTS temp.seoul_sales;
CREATE TEMP VIEW seoul_sales AS
SELECT s.saleId, s.date, s.name, s.lot, s.match, r.district, r.dong,
       CAST(s.price AS INTEGER) AS price, CAST(s.area AS REAL) AS area,
       CAST(NULLIF(s.year, '') AS INTEGER) AS built,
       c.complexId, c.name AS complexName, CAST(c.households AS INTEGER) AS households,
       CAST(NULLIF(c.parking, '') AS REAL) / NULLIF(CAST(c.households AS INTEGER), 0) AS parkingPerHome
FROM sales s JOIN regions r ON r.regionId = s.regionId
LEFT JOIN complexes c ON c.complexId = s.complexId;

SELECT match, COUNT(*) AS sales, COUNT(DISTINCT saleId) AS uniqueSales,
       COUNT(DISTINCT complexId) AS complexes
FROM seoul_sales GROUP BY match;

-- 자치구 × 면적 구간별 거래량과 평균가(만원)를 긴 형식으로 출력한다.
SELECT district, CASE WHEN area <= 60 THEN '60 이하'
                      WHEN area <= 85 THEN '60 초과 85 이하'
                      WHEN area <= 115 THEN '85 초과 115 이하'
                      ELSE '115 초과' END AS band,
       COUNT(*) AS sales, AVG(price) AS meanPrice
FROM seoul_sales GROUP BY district, band ORDER BY district, MIN(area);

SELECT COUNT(*) AS sales, COUNT(DISTINCT complexId) AS complexes, AVG(price) AS meanPrice
FROM seoul_sales WHERE built >= 2015 AND households >= 1000 AND parkingPerHome >= 1.3;

-- 짝수 건이면 가운데 두 가격의 평균, 홀수 건이면 가운데 한 가격을 쓴다.
WITH ranked AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY complexId ORDER BY price, saleId) AS rn,
         COUNT(*) OVER (PARTITION BY complexId) AS n
  FROM seoul_sales WHERE complexId IS NOT NULL
)
SELECT complexId, district, dong, complexName, COUNT(*) AS sales, MIN(price) AS lowest,
       AVG(CASE WHEN rn IN ((n + 1) / 2, (n + 2) / 2) THEN price END) AS median,
       MAX(price) AS highest
FROM ranked GROUP BY complexId ORDER BY sales DESC, complexId;
