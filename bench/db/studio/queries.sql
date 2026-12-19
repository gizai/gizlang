-- The statements vokapp/view (app/view.vok) runs for each action of Data Studio on the 100M rows of ClickBench's hits,
-- in the form it writes them. bench/db/engine/hot.vok times them on VokDB and DuckDB.
-- Q1 open: the count of the rows
SELECT COUNT(*) FROM hits vok_v;
-- Q2 open: the first window
SELECT * FROM hits vok_v LIMIT 200;
-- Q3 scroll to the middle
SELECT * FROM hits vok_v LIMIT 200 OFFSET 50000000;
-- Q4 scroll to the end
SELECT * FROM hits vok_v LIMIT 200 OFFSET 99999800;
-- Q5 sort by a column
SELECT * FROM hits vok_v ORDER BY EventTime DESC LIMIT 200;
-- Q6 sorted, scrolled down
SELECT * FROM hits vok_v ORDER BY EventTime DESC LIMIT 200 OFFSET 100000;
-- Q7 filter: the count
SELECT COUNT(*) FROM hits vok_v WHERE URL LIKE '%google%';
-- Q8 filter: the first window
SELECT * FROM hits vok_v WHERE URL LIKE '%google%' LIMIT 200;
-- Q9 column head of a number column
SELECT COUNT(*), COUNT(ResolutionWidth), COUNT(DISTINCT ResolutionWidth), MIN(ResolutionWidth), MAX(ResolutionWidth), MIN(CAST(ResolutionWidth AS DOUBLE PRECISION)), MAX(CAST(ResolutionWidth AS DOUBLE PRECISION)), CAST(AVG(CAST(ResolutionWidth AS DOUBLE PRECISION)) AS DOUBLE PRECISION) FROM hits vok_v;
-- Q10 its histogram
SELECT 0 AS vok_c, (CASE WHEN CAST(FLOOR(((CAST(ResolutionWidth AS DOUBLE PRECISION)) - (0)) / (400)) AS BIGINT) >= 24 THEN 23 ELSE CAST(FLOOR(((CAST(ResolutionWidth AS DOUBLE PRECISION)) - (0)) / (400)) AS BIGINT) END) AS vok_b, COUNT(*) AS vok_n FROM hits vok_v WHERE (ResolutionWidth IS NOT NULL) GROUP BY (CASE WHEN CAST(FLOOR(((CAST(ResolutionWidth AS DOUBLE PRECISION)) - (0)) / (400)) AS BIGINT) >= 24 THEN 23 ELSE CAST(FLOOR(((CAST(ResolutionWidth AS DOUBLE PRECISION)) - (0)) / (400)) AS BIGINT) END) ORDER BY 1, 2;
-- Q11 column head of a text column
SELECT COUNT(*), COUNT(SearchPhrase), COUNT(DISTINCT SearchPhrase), MIN(SearchPhrase), MAX(SearchPhrase) FROM hits vok_v;
-- Q12 its top values
SELECT SearchPhrase, COUNT(*) FROM hits vok_v GROUP BY SearchPhrase ORDER BY 2 DESC, 1 ASC LIMIT 8;
-- Q13 pivot: two axes and two measures
SELECT RegionID, TraficSourceID, COUNT(*), SUM(ResolutionWidth) FROM hits vok_v GROUP BY RegionID, TraficSourceID;
-- Q14 group level
SELECT SearchEngineID, COUNT(*) FROM hits vok_v GROUP BY SearchEngineID ORDER BY 2 DESC LIMIT 10000;
-- Q15 time chart by day
SELECT EventDate, COUNT(*) FROM hits vok_v GROUP BY EventDate ORDER BY EventDate;
-- Q16 filtered pivot
SELECT RegionID, COUNT(*), AVG(CAST(ResolutionWidth AS DOUBLE PRECISION)) FROM hits vok_v WHERE CounterID = 62 GROUP BY RegionID ORDER BY 2 DESC LIMIT 100;
