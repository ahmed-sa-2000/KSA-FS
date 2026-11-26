/**
 * Asserts that a table is not empty (row count != 0).
 *
 * @param {string} tableName - The target table name to test
 */
function assertNotEmpty(tableName) {
  return assert(`assert_${tableName}_not_empty`)
    .description(`Verify ${tableName} has at least 1 row and is not empty`)
    .query(ctx => `
      SELECT
        row_count
      FROM (
        SELECT
          COUNT(*) AS row_count
        FROM
          ${ctx.ref(tableName)}
      )
      WHERE
        row_count = 0
    `);
}

function assertLookupsNotNull(cfg) {
  if (!cfg || !cfg.model || !cfg.source || !Array.isArray(cfg.checks) || cfg.checks.length === 0) {
    throw new Error(`assertLookupsNotNull needs model, source and checks: ${JSON.stringify(cfg)}`);
  }
  cfg.checks.forEach((c) => {
    ["fkColumn", "lookup", "lookupKey", "lookupColumn"].forEach((f) => {
      if (!c[f] || (Array.isArray(c[f]) && c[f].length === 0)) {
        throw new Error(`assertLookupsNotNull(${cfg.model}): check is missing '${f}': ${JSON.stringify(c)}`);
      }
    });
  });

  const lit = (s) => `'${String(s).replace(/'/g, "\\'")}'`;
  const toList = (v) => (Array.isArray(v) ? v : [v]);
  const srcCols = [...new Set([cfg.sourceKey, ...cfg.checks.map((c) => c.fkColumn)].filter(Boolean))];

  // One joined CTE per lookup (the lookup is joined once, however many columns you check)
  const joinCte = (ctx, chk, i) => {
    const cols = [...new Set([chk.lookupKey, ...toList(chk.lookupColumn)])];
    return `
      j${i} AS (
        SELECT s.*, ${toList(chk.lookupColumn).map((c) => `l.${c} AS lk_${c}`).join(", ")},
               l.${chk.lookupKey} IS NOT NULL AS lk_matched
        FROM src AS s
        LEFT JOIN (
          SELECT ${cols.join(", ")}
          FROM ${ctx.ref(chk.lookup)}
        ) AS l
          ON s.${chk.fkColumn} = l.${chk.lookupKey}
      )`;
  };

  // One result row per lookup column that has failures
  const checkSql = (chk, i, col) => {
    const isNull = `lk_${col} IS NULL`;
    const cond = chk.allowNullFk === false
      ? `(${chk.fkColumn} IS NULL OR ${isNull})`
      : `(${chk.fkColumn} IS NOT NULL AND ${isNull})`;
    const sampleKeys = cfg.sourceKey
      ? `ARRAY_AGG(CAST(${cfg.sourceKey} AS STRING) IGNORE NULLS LIMIT 10)`
      : `CAST([] AS ARRAY<STRING>)`;

    return `
      SELECT
        ${lit(cfg.model)} AS model_name,
        ${lit(chk.lookup)} AS lookup_table,
        ${lit(col)} AS lookup_column,
        ${lit(chk.fkColumn)} AS fk_column,
        COUNT(*) AS failed_rows,
        COUNTIF(NOT lk_matched) AS unmatched_fk_rows,
        ${sampleKeys} AS sample_source_keys,
        ARRAY_AGG(DISTINCT CAST(${chk.fkColumn} AS STRING) IGNORE NULLS LIMIT 10) AS failing_fk_values
      FROM j${i}
      WHERE ${cond}
      HAVING COUNT(*) > 0`;
  };

  const allColumns = cfg.checks
    .map((c) => toList(c.lookupColumn).map((col) => `${c.lookup}.${col}`).join(", "))
    .join(", ");

  return assert(`assert_${cfg.model}_lookups_not_null`)
    .description(`Verify lookups (${allColumns}) are not NULL for ${cfg.source} before building ${cfg.model}`)
    .query(ctx => `
      WITH src AS (
        SELECT ${srcCols.join(", ")}
        FROM ${ctx.ref(cfg.source)}
        ${cfg.where ? `WHERE ${cfg.where}` : ""}
      ),${cfg.checks.map((chk, i) => joinCte(ctx, chk, i)).join(",")}
      ${cfg.checks
        .flatMap((chk, i) => toList(chk.lookupColumn).map((col) => checkSql(chk, i, col)))
        .join("\n      UNION ALL")}
    `);
}

module.exports = {
  assertNotEmpty,
  assertLookupsNotNull
};