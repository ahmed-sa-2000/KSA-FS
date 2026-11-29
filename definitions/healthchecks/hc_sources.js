// Tables Dataform reads but does not own.
const project = dataform.projectConfig.defaultDatabase; // rifd-datascience-sa

// Health-check tables (created by DDL; NiFi writes hc_watermarks and the parquet files)
declare({ database: project, schema: "aman_test", name: "hc_watermarks" });
declare({ database: project, schema: "aman_test", name: "hc_source_results_ext" });
