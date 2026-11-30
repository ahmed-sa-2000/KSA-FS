
function sourceMetrics(extRef) {
  return `
  SELECT
    SAFE_CAST(REGEXP_EXTRACT(s._FILE_NAME, r'/(\\d+)__[^/]*\\.parquet$') AS INT64) AS hc_id,
    s.schema_name,
    s.table_name,
    JSON_VALUE(e, '$.metric_key')    AS metric_key,
    JSON_VALUE(e, '$.value')         AS source_value
  FROM ${extRef} AS s,
    UNNEST(JSON_QUERY_ARRAY(s.result_json)) AS e`;
}

function compare(expectedCte, sourceCte, destinationCte) {
  return `
hc_joined AS (
  SELECT
    COALESCE(s.hc_id, c.hc_id)             AS hc_id,
    COALESCE(s.metric_key, c.metric_key)   AS metric_key,
    s.source_value,
    c.destination_value,
    s.metric_key IS NOT NULL               AS in_source,
    c.metric_key IS NOT NULL               AS in_destination
  FROM (SELECT * FROM ${sourceCte} WHERE hc_id IN (SELECT hc_id FROM ${expectedCte})) AS s
  FULL OUTER JOIN ${destinationCte} AS c
    ON  s.hc_id      = c.hc_id
    AND s.metric_key = c.metric_key
)

SELECT
  x.hc_id,
  x.schema_name,
  x.table_name,
  x.destination_table_name,
  j.metric_key,
  j.source_value,
  j.destination_value,
  SAFE_CAST(j.destination_value AS BIGNUMERIC) - SAFE_CAST(j.source_value AS BIGNUMERIC) AS diff,   -- destination minus source
  IF(fail_reason IS NULL, 'PASS', 'FAIL') AS status,
  fail_reason,
  CURRENT_TIMESTAMP() AS checked_at
FROM hc_joined AS j
JOIN ${expectedCte} AS x USING (hc_id),
UNNEST([
  CASE
    WHEN NOT j.in_source                                         THEN 'MISSING_IN_SOURCE_RESULT'
    WHEN NOT j.in_destination                                    THEN 'MISSING_IN_DESTINATION_RESULT'
    WHEN j.source_value IS NULL AND j.destination_value IS NULL  THEN NULL
    WHEN j.source_value IS NULL OR  j.destination_value IS NULL  THEN 'NULL_ON_ONE_SIDE'
    WHEN SAFE_CAST(j.source_value AS BIGNUMERIC) IS DISTINCT FROM SAFE_CAST(j.destination_value AS BIGNUMERIC)
                                                                 THEN 'VALUE_MISMATCH'
    ELSE NULL
  END
]) AS fail_reason

UNION ALL

-- Expected check with no parquet result at all
SELECT
  x.hc_id, x.schema_name, x.table_name, x.destination_table_name,
  '(table)',
  CAST(NULL AS STRING), CAST(NULL AS STRING), CAST(NULL AS BIGNUMERIC),
  'FAIL', 'NO_SOURCE_RESULT', CURRENT_TIMESTAMP()
FROM ${expectedCte} AS x
WHERE NOT EXISTS (SELECT 1 FROM ${sourceCte} AS s WHERE s.hc_id = x.hc_id)`;
}

/**
 * post_operations: write last_check_* back to hc_watermarks (by id) for the checks in this file's output.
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
    hc_id,
    MAX(checked_at) AS checked_at,
    IF(COUNTIF(status = 'FAIL') > 0, 'FAIL', 'PASS') AS status,
    STRING_AGG(
      IF(status = 'FAIL',
         FORMAT('%s: %s (source=%s, destination=%s, diff=%s)',
                metric_key, fail_reason,
                IFNULL(source_value, 'NULL'), IFNULL(destination_value, 'NULL'),
                IFNULL(CAST(diff AS STRING), '-')),
         NULL),
      '; ' ORDER BY metric_key) AS reason
  FROM ${selfRef}
  WHERE checked_at = (SELECT MAX(checked_at) FROM ${selfRef})   -- latest run only
  GROUP BY hc_id
) AS s
WHERE w.id = s.hc_id`;
}

module.exports = { sourceMetrics, compare, statusUpdate };
