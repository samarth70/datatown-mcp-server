/**
 * DataTown Lab MCP Server definition: 12 Tools, 5 Resources, and 3 Prompts
 * validated with strict Zod schemas over @modelcontextprotocol/sdk.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z, type ZodRawShape } from "zod";
import { DataTownClient } from "./client.js";
import { withMcpToolSpan } from "./telemetry.js";

function jsonResult(payload: unknown, isError = false) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
    isError,
  };
}

export function createDataTownMcpServer(client: DataTownClient): McpServer {
  const server = new McpServer({
    name: "datatown-mcp-server",
    version: "0.3.0",
  });

  function registerTracedTool<Args extends ZodRawShape>(
    name: string,
    description: string,
    schema: Args,
    annotations: Record<string, boolean>,
    handler: (args: z.infer<z.ZodObject<Args>>) => Promise<ReturnType<typeof jsonResult>>
  ) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (server.tool as any)(name, description, schema, annotations, async (args: z.infer<z.ZodObject<Args>>) =>
      withMcpToolSpan(name, {}, () => handler(args))
    );
  }

  // -------------------------------------------------------------------------
  // 13 TOOLS (OpenTelemetry Traced)
  // -------------------------------------------------------------------------

  registerTracedTool(
    "datatown_profile_dataset",
    "Inspect the active dataset's schema, dtypes, null percentages, IQR outliers, Data Health score, and strong correlations.",
    {},
    { readOnlyHint: true },
    async () => {
      const state = await client.getState();
      return jsonResult({
        dataset_name: state.dataset_name,
        row_count: state.row_count,
        col_count: state.col_count,
        duplicate_count: state.duplicate_count,
        total_nulls: state.total_nulls,
        can_undo: state.can_undo,
        health: state.health,
        columns: state.columns.map((c) => ({
          name: c.name,
          dtype: c.dtype,
          kind: c.kind,
          null_count: c.null_count,
          null_pct: c.null_pct,
          unique_count: c.unique_count,
          outliers: c.outliers,
          jammed_error: c.jammed_error,
          stats: c.stats,
          samples: c.samples,
        })),
        correlations: state.correlations,
      });
    }
  );

  registerTracedTool(
    "datatown_load_sample",
    "Reset and load one of the 6 built-in messy domain datasets (housing, ecommerce, healthcare, iot, segments, timeseries).",
    {
      domain: z.enum(["housing", "ecommerce", "healthcare", "iot", "segments", "timeseries"]),
    },
    { idempotentHint: true },
    async ({ domain }) => {
      const res = await client.loadSample(domain);
      return jsonResult({
        ok: res.ok,
        dataset_name: res.state.dataset_name,
        row_count: res.state.row_count,
        col_count: res.state.col_count,
        health: res.state.health,
      });
    }
  );

  registerTracedTool(
    "datatown_autopilot_plan",
    "Scan the active dataset for prioritized cleaning, typing, outlier, skew, and collinearity recommendations.",
    {},
    { readOnlyHint: true },
    async () => {
      const plan = await client.getAutopilotPlan();
      return jsonResult(plan);
    }
  );

  registerTracedTool(
    "datatown_apply_cleaning",
    "Apply a single data cleaning, casting, imputation, outlier, filter, or feature-engineering operation on the active dataset.",
    {
      action: z.enum([
        "cast_type",
        "strip_non_numeric",
        "clean_text",
        "extract_date_parts",
        "impute",
        "add_missing_indicator",
        "clip_outliers",
        "drop_outliers",
        "drop_duplicates",
        "drop_column",
        "combine_features",
        "groupby_agg",
        "filter_rows",
        "transform_feature",
      ]),
      column: z.string().nullable().optional().describe("Target column name (null for drop_duplicates)."),
      params: z.record(z.unknown()).optional().describe("Action-specific parameters, e.g. {strategy:'median'} or {target_type:'float', coerce:true}."),
    },
    { destructiveHint: false },
    async ({ action, column = null, params = {} }) => {
      const res = await client.applyAction(action, column, params);
      return jsonResult(
        {
          ok: res.ok,
          cell: res.cell,
          health: res.state.health,
          row_count: res.state.row_count,
          col_count: res.state.col_count,
        },
        !res.ok
      );
    }
  );

  registerTracedTool(
    "datatown_apply_autopilot",
    "Apply Smart Data Autopilot recommendations (either all safe_auto repairs with 2-pass convergence, or specific recommendation IDs).",
    {
      rec_ids: z.array(z.string()).nullable().optional().describe("Optional explicit recommendation IDs to apply."),
      safe_only: z.boolean().optional().default(true).describe("When rec_ids is omitted, apply only safe_auto fixes."),
    },
    { destructiveHint: false },
    async ({ rec_ids = null, safe_only = true }) => {
      const res = await client.applyAutopilot(rec_ids, safe_only);
      return jsonResult(
        {
          ok: res.ok,
          applied_count: res.applied_count,
          applied_titles: res.applied_titles,
          errors: res.errors,
          health: res.state.health,
          remaining_safe_fixes: res.plan.safe_count,
        },
        !res.ok
      );
    }
  );

  registerTracedTool(
    "datatown_run_stat_test",
    "Run a statistical hypothesis or diagnostic test: nan_check, normality (Shapiro-Wilk), pearson, ttest (Welch or One-Way ANOVA), or chi2.",
    {
      test_type: z.enum(["nan_check", "normality", "pearson", "ttest", "chi2"]),
      col_a: z.string().nullable().optional(),
      col_b: z.string().nullable().optional(),
    },
    { readOnlyHint: true },
    async ({ test_type, col_a = null, col_b = null }) => {
      const res = await client.runStatTest(test_type, col_a, col_b);
      return jsonResult({ ok: res.ok, cell: res.cell }, !res.ok);
    }
  );

  registerTracedTool(
    "datatown_compare_columns",
    "Compute 2D scatter + OLS trendline, grouped category bars, contingency crosstab, or a 3-variable 3D OLS regression plane (when col_c is provided).",
    {
      col_a: z.string(),
      col_b: z.string(),
      col_c: z.string().nullable().optional(),
    },
    { readOnlyHint: true },
    async ({ col_a, col_b, col_c = null }) => {
      const res = await client.compareColumns(col_a, col_b, col_c);
      return jsonResult(res, res.ok === false);
    }
  );

  registerTracedTool(
    "datatown_undo",
    "Undo the most recent mutation on the active dataset and mark its Lab Log cell as reverted.",
    {},
    { destructiveHint: false },
    async () => {
      const res = await client.undo();
      return jsonResult(
        {
          ok: res.ok,
          message: res.message,
          row_count: res.state.row_count,
          col_count: res.state.col_count,
          can_undo: res.state.can_undo,
        },
        !res.ok
      );
    }
  );

  registerTracedTool(
    "datatown_eng_inspect_source",
    "Inspect available tables or objects from a SQL database, GCS bucket, AWS S3 bucket, or Google Drive folder/query.",
    {
      source_type: z.enum(["sql", "gcs", "s3", "gdrive"]),
      target: z.string().optional().default("").describe("DB URL (or 'sample_sqlite'), gs:// URI, s3:// URI, or Drive folder/search."),
      max_results: z.number().int().min(1).max(200).optional().default(50),
    },
    { readOnlyHint: true },
    async ({ source_type, target, max_results }) => {
      if (source_type === "sql") return jsonResult(await client.inspectSql(target));
      if (source_type === "gcs") return jsonResult(await client.listGcs(target, max_results));
      if (source_type === "s3") return jsonResult(await client.listS3(target, max_results));
      return jsonResult(await client.listGDrive(target, max_results));
    }
  );

  registerTracedTool(
    "datatown_eng_load_source",
    "Stream a bounded slice (head, stride, or random sample) from SQL, local CSV/Parquet, GCS, S3, or Google Drive into the Engineering Freight Yard.",
    {
      source_type: z.enum(["sql", "local", "gcs", "s3", "gdrive"]),
      target: z.string().describe("SQL DB URL (or 'sample_sqlite'), local file path, gs:// URI, s3:// URI, or Drive ID/URL."),
      table_name: z.string().optional().describe("Required when source_type is 'sql'."),
      row_limit: z.number().int().min(1).max(200000).optional().default(10000),
      sample_mode: z.enum(["head", "stride", "random"]).optional().default("head"),
    },
    { destructiveHint: false },
    async ({ source_type, target, table_name, row_limit, sample_mode }) => {
      let res: Record<string, unknown>;
      if (source_type === "sql") {
        if (!table_name) {
          return jsonResult({ ok: false, error: "table_name is required when source_type='sql'." }, true);
        }
        res = await client.loadSql(target, table_name, row_limit, sample_mode);
      } else if (source_type === "local") {
        res = await client.loadLocalFile(target, row_limit, sample_mode);
      } else if (source_type === "gcs") {
        res = await client.loadGcs(target, row_limit, sample_mode);
      } else if (source_type === "s3") {
        res = await client.loadS3(target, row_limit, sample_mode);
      } else {
        res = await client.loadGDrive(target, row_limit, sample_mode);
      }
      return jsonResult(res, res.ok === false);
    }
  );

  registerTracedTool(
    "datatown_eng_check_gate_and_join",
    "Validate join key dtype compatibility and many-to-many safety via Schema Gate, then optionally execute the relational join.",
    {
      left_table: z.string(),
      right_table: z.string(),
      left_key: z.string(),
      right_key: z.string(),
      how: z.enum(["left", "inner", "right", "outer"]).optional().default("left"),
      output_name: z.string().optional().default("golden_joined.csv"),
      execute_if_passed: z.boolean().optional().default(true),
    },
    { destructiveHint: false },
    async ({ left_table, right_table, left_key, right_key, how, output_name, execute_if_passed }) => {
      const gate = await client.checkSchemaGate(left_table, right_table, left_key, right_key);
      if (!gate.ok || !execute_if_passed) {
        return jsonResult({ gate_only: true, gate }, gate.ok === false);
      }
      const joined = await client.joinTables(left_table, right_table, left_key, right_key, how, output_name);
      return jsonResult({ gate, joined }, joined.ok === false);
    }
  );

  registerTracedTool(
    "datatown_eng_validate_contract",
    "Run automated Data Quality assertions (non-empty, zero duplicates, max null %, optional unique key) against the active Golden table.",
    {
      max_null_pct: z.number().min(0).max(100).optional().default(5.0),
      unique_col: z.string().optional().default(""),
    },
    { readOnlyHint: true },
    async ({ max_null_pct, unique_col }) => {
      const res = await client.validateContract(max_null_pct, unique_col);
      return jsonResult(res, res.ok === false);
    }
  );

  registerTracedTool(
    "datatown_ask_copilot",
    "Query the checkpointed LangGraph multi-agent copilot (routes across profiler, cleaning planner, HITL approval gate, stat/3D viz, join architect, and schema verifier).",
    {
      question: z.string().min(1).describe("Natural-language question or command for DataTown Copilot"),
      thread_id: z.string().optional().default("mcp-default").describe("LangGraph MemorySaver thread ID"),
      approved: z.boolean().optional().default(false).describe("Set true to approve a paused HITL cleaning plan"),
    },
    { destructiveHint: false },
    async ({ question, thread_id, approved }) => {
      const res = await client.askCopilot(question, thread_id, approved);
      return jsonResult(res, res.ok === false);
    }
  );

  // -------------------------------------------------------------------------
  // 6 RESOURCES
  // -------------------------------------------------------------------------

  server.resource(
    "dataset-state",
    "datatown://dataset/state",
    { mimeType: "application/json", description: "Live DataTown dataset schema, stats, health score, and execution cells." },
    async (uri) => {
      const state = await client.getState();
      return {
        contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(state, null, 2) }],
      };
    }
  );

  server.resource(
    "dataset-pipeline-py",
    "datatown://dataset/pipeline.py",
    { mimeType: "text/x-python", description: "Reproducible Python script exported from active Lab Log cells." },
    async (uri) => {
      const code = await client.exportPython();
      return {
        contents: [{ uri: uri.href, mimeType: "text/x-python", text: code }],
      };
    }
  );

  server.resource(
    "dataset-pipeline-ipynb",
    "datatown://dataset/pipeline.ipynb",
    { mimeType: "application/x-ipynb+json", description: "Executable Jupyter notebook exported from active Lab Log cells." },
    async (uri) => {
      const nb = await client.exportIpynb();
      return {
        contents: [{ uri: uri.href, mimeType: "application/x-ipynb+json", text: nb }],
      };
    }
  );

  server.resource(
    "engineering-lineage",
    "datatown://engineering/lineage",
    { mimeType: "application/json", description: "Engineering Freight Yard tables and table-to-join-to-contract lineage DAG." },
    async (uri) => {
      const eng = await client.getEngineeringState();
      return {
        contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(eng, null, 2) }],
      };
    }
  );

  server.resource(
    "engineering-contract-pytest",
    "datatown://engineering/contract_pytest.py",
    { mimeType: "text/x-python", description: "Runnable pytest Data Quality contract suite for the active Golden table." },
    async (uri) => {
      const py = await client.exportContractPytest();
      return {
        contents: [{ uri: uri.href, mimeType: "text/x-python", text: py }],
      };
    }
  );

  server.resource(
    "langgraph-topology",
    "datatown://ai/graph",
    { mimeType: "application/json", description: "LangGraph StateGraph topology, nodes, conditional edges, and Mermaid diagram." },
    async (uri) => {
      const g = await client.getCopilotGraph();
      return {
        contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(g, null, 2) }],
      };
    }
  );

  // -------------------------------------------------------------------------
  // 3 PROMPTS
  // -------------------------------------------------------------------------

  server.prompt(
    "audit-and-clean-dataset",
    "Step-by-step workflow to profile, preview Autopilot fixes, apply safe repairs, and export a reproducible Python pipeline.",
    {},
    () => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              "Audit the currently loaded DataTown dataset:",
              "1. Call `datatown_profile_dataset` to inspect nulls, dirty strings, outliers, and Data Health.",
              "2. Call `datatown_autopilot_plan` to preview recommended fixes without modifying data yet.",
              "3. Summarize high-priority risks, then call `datatown_apply_autopilot` (safe_only=true) if repairs are needed.",
              "4. Read `datatown://dataset/pipeline.py` to verify the exported reproducible Python pipeline.",
            ].join("\n"),
          },
        },
      ],
    })
  );

  server.prompt(
    "statistical-hypothesis-investigation",
    "Investigate relationships between target and driver columns using parametric/non-parametric tests and 2D/3D comparisons.",
    {
      target_col: z.string().describe("Primary outcome or numeric column to investigate."),
    },
    ({ target_col }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              `Investigate drivers of \`${target_col}\` in the active DataTown dataset:`,
              "1. Call `datatown_profile_dataset` to check strong correlations and candidate grouping columns.",
              `2. Run \`datatown_run_stat_test\` with \`normality\` on \`${target_col}\`.`,
              `3. Run \`pearson\`, \`ttest\` (or ANOVA), or \`chi2\` against top candidate predictors, and inspect \`datatown_compare_columns\` (including 3-variable 3D OLS plane where applicable).`,
              "4. Summarize effect sizes, p-values, and data caveats.",
            ].join("\n"),
          },
        },
      ],
    })
  );

  server.prompt(
    "engineering-join-safety-check",
    "Verify join keys with Schema Gate before merging two Freight Yard tables and validate the resulting data contract.",
    {
      left_table: z.string(),
      right_table: z.string(),
      left_key: z.string(),
      right_key: z.string(),
    },
    ({ left_table, right_table, left_key, right_key }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              `Safely join \`${left_table}.${left_key}\` with \`${right_table}.${right_key}\`:`,
              "1. Call `datatown_eng_check_gate_and_join` with `execute_if_passed=false` first if uncertain, or `true` to run once Schema Gate passes.",
              "2. Call `datatown_eng_validate_contract` on the resulting Golden table.",
              "3. Read `datatown://engineering/contract_pytest.py` to review the exported pytest quality suite.",
            ].join("\n"),
          },
        },
      ],
    })
  );

  return server;
}
