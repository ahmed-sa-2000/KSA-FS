// Shared health-check SQL pieces, used by hc_compare.sqlx (simple tables)
// and every hc_complex_<schema>_<table>.sqlx file (complex tables).
// In SQLX they are called as ${hc.sourceMetrics(...)}, ${hc.compare(...)}, ${hc.statusUpdate(...)}.

/**
 * Source metrics from the parquet external table: one row per table per metric.
 * Columns: schema_name, table_name, cutoff_date, metric_key, source_value
 */
function sourceMetrics(extRef) {
  return `
  SELECT
    s.schema_name,
    s.table_name,
    DATE(s.cutoff_date)              AS cutoff_date,
    JSON_VALUE(e, '$.metric_key')    AS metric_key,
    JSON_VALUE(e, '$.value')         AS source_value
  FROM ${extRef} AS s,
    UNNEST(JSON_QUERY_ARRAY(s.result_json)) AS e`;
}

/**
 * Generic compare. Append after your own CTEs (WITH ..., <your CTEs>, ${hc.compare(...)}).
 *   expectedCte : schema_name, table_name                 — tables this file is responsible for
 *   sourceCte   : output of sourceMetrics()
 *   destinationCte      : schema_name, table_name, metric_key, destination_value
 * Output grain: one row per table per metric. status = PASS | FAIL.
 */
function compare(expectedCte, sourceCte, destinationCte) {
  return `
hc_joined AS (
  SELECT
    COALESCE(s.schema_name, c.schema_name) AS schema_name,
    COALESCE(s.table_name,  c.table_name)  AS table_name,
    COALESCE(s.metric_key,  c.metric_key)  AS metric_key,
    s.cutoff_date,
    s.source_value,
    c.destination_value,
    s.metric_key IS NOT NULL               AS in_source,
    c.metric_key IS NOT NULL               AS in_destination
  FROM ${sourceCte} AS s
  FULL OUTER JOIN ${destinationCte} AS c
    ON  s.schema_name = c.schema_name
    AND s.table_name  = c.table_name
    AND s.metric_key  = c.metric_key
)

SELECT
  j.schema_name,
  j.table_name,
  j.metric_key,
  j.cutoff_date,
  j.source_value,
  j.destination_value,
  SAFE_CAST(j.destination_value AS BIGNUMERIC) - SAFE_CAST(j.source_value AS BIGNUMERIC) AS diff,   -- destination minus source
  IF(fail_reason IS NULL, 'PASS', 'FAIL') AS status,
  fail_reason,
  CURRENT_TIMESTAMP() AS checked_at
FROM hc_joined AS j
JOIN ${expectedCte} AS x USING (schema_name, table_name),
UNNEST([
  CASE
    WHEN NOT j.in_source                                 THEN 'MISSING_IN_SOURCE_RESULT'
    WHEN NOT j.in_destination                                    THEN 'MISSING_IN_DESTINATION_RESULT'
    WHEN j.source_value IS NULL AND j.destination_value IS NULL  THEN NULL
    WHEN j.source_value IS NULL OR  j.destination_value IS NULL  THEN 'NULL_ON_ONE_SIDE'
    WHEN SAFE_CAST(j.source_value AS BIGNUMERIC) IS DISTINCT FROM SAFE_CAST(j.destination_value AS BIGNUMERIC)
                                                         THEN 'VALUE_MISMATCH'
    ELSE NULL
  END
]) AS fail_reason

UNION ALL

-- Expected table with no parquet result at all
SELECT
  x.schema_name, x.table_name, CAST(NULL AS STRING), CAST(NULL AS DATE),
  CAST(NULL AS STRING), CAST(NULL AS STRING), CAST(NULL AS BIGNUMERIC),
  'FAIL', 'NO_SOURCE_RESULT', CURRENT_TIMESTAMP()
FROM ${expectedCte} AS x
WHERE NOT EXISTS (
  SELECT 1 FROM ${sourceCte} AS s
  WHERE s.schema_name = x.schema_name AND s.table_name = x.table_name
)`;
}

/**
 * post_operations: write last_check_* back to hc_watermarks for the tables in this file's output.
 */
function statusUpdate(selfRef, watermarksRef) {
  return `
UPDATE ${watermarksRef} AS w
SET
  last_check_at             = s.checked_at,
  last_check_status         = s.status,
  last_check_failure_reason = s.reason,
  updated_at                = s.checked_at
FROM (
  SELECT
    schema_name,
    table_name,
    MAX(checked_at) AS checked_at,
    IF(COUNTIF(status = 'FAIL') > 0, 'FAIL', 'PASS') AS status,
    STRING_AGG(
      IF(status = 'FAIL',
         FORMAT('%s: %s (source=%s, destination=%s, diff=%s)',
                IFNULL(metric_key, '-'), fail_reason,
                IFNULL(source_value, 'NULL'), IFNULL(destination_value, 'NULL'),
                IFNULL(CAST(diff AS STRING), '-')),
         NULL),
      '; ' ORDER BY metric_key) AS reason
  FROM ${selfRef}
  GROUP BY schema_name, table_name
) AS s
WHERE w.schema_name       = s.schema_name
  AND w.source_table_name = s.table_name`;
}

module.exports = { sourceMetrics, compare, statusUpdate };
