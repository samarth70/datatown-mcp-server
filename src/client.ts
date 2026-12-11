/**
 * Strict TypeScript HTTP client for the DataTown Lab FastAPI backend
 * with automatic OpenTelemetry W3C `traceparent` header propagation.
 */

import { withHttpClientSpan } from "./telemetry.js";

export interface ColumnMeta {
  name: string;
  dtype: string;
  kind: "numeric" | "string" | "datetime" | "boolean";
  dtype_group: string;
  null_count: number;
  null_pct: number;
  unique_count: number;
  is_constant: boolean;
  is_high_cardinality: boolean;
  samples: unknown[];
  jammed_error: string | null;
  outliers: number;
  stats: Record<string, number>;
}

export interface HealthScore {
  score: number;
  completeness: number;
  type_purity: number;
  consistency: number;
  outlier_safety: number;
  dirty_string_cols: number;
  total_outliers: number;
}

export interface LabCell {
  id: number;
  action: string;
  column: string | null;
  code: string;
  status: "ok" | "error";
  duration_ms: number;
  summary: string;
  reverted?: boolean;
  error_detail?: {
    error_type: string;
    message: string;
    bad_rows: Array<{ row: number; value: unknown }>;
  } | null;
}

export interface DatasetState {
  dataset_name: string;
  row_count: number;
  col_count: number;
  wide_table_mode: boolean;
  duplicate_count: number;
  total_nulls: number;
  can_undo: boolean;
  columns: ColumnMeta[];
  correlations: Array<{ source: string; target: string; r: number; reason: string }>;
  pca_cloud: unknown[];
  pca_meta?: Record<string, unknown>;
  head: Array<Record<string, unknown>>;
  cells: LabCell[];
  health: HealthScore;
}

export interface ActionResponse {
  ok: boolean;
  cell?: LabCell;
  state: DatasetState;
  message?: string;
}

export interface AutopilotPlan {
  ok: boolean;
  health_score: number;
  safe_count: number;
  total_count: number;
  recommendations: Array<{
    id: string;
    priority: string;
    category: string;
    column: string | null;
    title: string;
    reason: string;
    preview: string;
    safe_auto: boolean;
  }>;
}

export interface AutopilotApplyResponse {
  ok: boolean;
  applied_count: number;
  applied_titles: string[];
  errors: string[];
  state: DatasetState;
  plan: AutopilotPlan;
}

export interface EngineeringState {
  tables: Array<{
    name: string;
    row_count: number;
    col_count: number;
    null_count: number;
    duplicate_count: number;
    is_golden: boolean;
    columns: Array<{ name: string; dtype: string }>;
  }>;
  golden_name: string | null;
  last_join: Record<string, unknown> | null;
  preview_table: string;
  head: Array<Record<string, unknown>>;
  cells: LabCell[];
  lineage: {
    nodes: Array<Record<string, unknown>>;
    edges: Array<Record<string, unknown>>;
  };
}

export class DataTownApiError extends Error {
  readonly status: number;
  readonly detail: string;

  constructor(status: number, detail: string) {
    super(`DataTown API error (${status}): ${detail}`);
    this.name = "DataTownApiError";
    this.status = status;
    this.detail = detail;
  }
}

export interface DataTownClientOptions {
  baseUrl?: string;
  timeoutMs?: number;
  authToken?: string;
  sessionId?: string;
  fetchImpl?: typeof fetch;
}

export class DataTownClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly authToken: string | undefined;
  private readonly sessionId: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: DataTownClientOptions = {}) {
    const rawBase = options.baseUrl ?? process.env.DATATOWN_API_URL ?? "http://127.0.0.1:8000";
    this.baseUrl = rawBase.replace(/\/+$/, "");
    this.timeoutMs = options.timeoutMs ?? 20_000;
    this.authToken = options.authToken ?? (process.env.DATATOWN_API_TOKEN || undefined);
    this.sessionId = (options.sessionId ?? process.env.DATATOWN_SESSION_ID ?? "default").trim() || "default";
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
    const method = (init.method ?? "GET").toUpperCase();
    return withHttpClientSpan(method, path, async (traceHeaders) => {
      const headers = new Headers(init.headers);
      if (init.body && !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }
      if (this.authToken) {
        headers.set("Authorization", `Bearer ${this.authToken}`);
      }
      headers.set("X-Session-Id", this.sessionId);
      for (const [k, v] of Object.entries(traceHeaders)) {
        headers.set(k, v);
      }

      const resp = await this.fetchImpl(`${this.baseUrl}${path}`, {
        ...init,
        headers,
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      const text = await resp.text();
      if (!resp.ok) {
        throw new DataTownApiError(resp.status, text || resp.statusText);
      }
      try {
        return JSON.parse(text) as T;
      } catch {
        throw new DataTownApiError(resp.status, `Invalid JSON response from ${path}`);
      }
    });
  }

  private async requestText(path: string): Promise<string> {
    return withHttpClientSpan("GET", path, async (traceHeaders) => {
      const headers = new Headers();
      if (this.authToken) {
        headers.set("Authorization", `Bearer ${this.authToken}`);
      }
      headers.set("X-Session-Id", this.sessionId);
      for (const [k, v] of Object.entries(traceHeaders)) {
        headers.set(k, v);
      }
      const resp = await this.fetchImpl(`${this.baseUrl}${path}`, {
        headers,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      const text = await resp.text();
      if (!resp.ok) {
        throw new DataTownApiError(resp.status, text || resp.statusText);
      }
      return text;
    });
  }

  // ---- Exploration & Feature Engineering ----
  getState(): Promise<DatasetState> {
    return this.requestJson<DatasetState>("/api/state");
  }

  loadSample(name: string): Promise<{ ok: boolean; state: DatasetState }> {
    return this.requestJson(`/api/load-sample?name=${encodeURIComponent(name)}`, { method: "POST" });
  }

  applyAction(action: string, column: string | null = null, params: Record<string, unknown> = {}): Promise<ActionResponse> {
    return this.requestJson<ActionResponse>("/api/action", {
      method: "POST",
      body: JSON.stringify({ action, column, params }),
    });
  }

  undo(): Promise<ActionResponse> {
    return this.requestJson<ActionResponse>("/api/undo", { method: "POST" });
  }

  runStatTest(testType: string, colA: string | null = null, colB: string | null = null): Promise<ActionResponse> {
    return this.requestJson<ActionResponse>("/api/stat-test", {
      method: "POST",
      body: JSON.stringify({ test_type: testType, col_a: colA, col_b: colB }),
    });
  }

  compareColumns(colA: string, colB: string, colC: string | null = null): Promise<Record<string, unknown>> {
    return this.requestJson<Record<string, unknown>>("/api/compare", {
      method: "POST",
      body: JSON.stringify({ col_a: colA, col_b: colB, col_c: colC }),
    });
  }

  getAutopilotPlan(): Promise<AutopilotPlan> {
    return this.requestJson<AutopilotPlan>("/api/autopilot/plan");
  }

  applyAutopilot(recIds: string[] | null = null, safeOnly = true): Promise<AutopilotApplyResponse> {
    return this.requestJson<AutopilotApplyResponse>("/api/autopilot/apply", {
      method: "POST",
      body: JSON.stringify({ rec_ids: recIds, safe_only: safeOnly }),
    });
  }

  exportPython(): Promise<string> {
    return this.requestText("/api/export-py");
  }

  exportIpynb(): Promise<string> {
    return this.requestText("/api/export-ipynb");
  }

  // ---- Data Engineering & Cloud/DB Connectors ----
  getEngineeringState(): Promise<EngineeringState> {
    return this.requestJson<EngineeringState>("/api/eng/state");
  }

  inspectSql(dbUrl = ""): Promise<Record<string, unknown>> {
    return this.requestJson("/api/eng/sql/inspect", {
      method: "POST",
      body: JSON.stringify({ db_url: dbUrl }),
    });
  }

  loadSql(dbUrl: string, tableName: string, rowLimit = 10000, sampleMode = "head"): Promise<Record<string, unknown>> {
    return this.requestJson("/api/eng/sql/load", {
      method: "POST",
      body: JSON.stringify({ db_url: dbUrl, table_name: tableName, row_limit: rowLimit, sample_mode: sampleMode }),
    });
  }

  loadLocalFile(filePath: string, rowLimit = 50000, sampleMode = "head"): Promise<Record<string, unknown>> {
    return this.requestJson("/api/eng/parquet/load", {
      method: "POST",
      body: JSON.stringify({ file_path: filePath, row_limit: rowLimit, sample_mode: sampleMode }),
    });
  }

  listGcs(gcsUri = "", maxResults = 50): Promise<Record<string, unknown>> {
    return this.requestJson("/api/eng/gcs/list", {
      method: "POST",
      body: JSON.stringify({ gcs_uri: gcsUri, max_results: maxResults }),
    });
  }

  loadGcs(gcsUri: string, rowLimit = 50000, sampleMode = "head"): Promise<Record<string, unknown>> {
    return this.requestJson("/api/eng/gcs/load", {
      method: "POST",
      body: JSON.stringify({ gcs_uri: gcsUri, row_limit: rowLimit, sample_mode: sampleMode }),
    });
  }

  listS3(s3Uri = "", maxResults = 50): Promise<Record<string, unknown>> {
    return this.requestJson("/api/eng/s3/list", {
      method: "POST",
      body: JSON.stringify({ s3_uri: s3Uri, max_results: maxResults }),
    });
  }

  loadS3(s3Uri: string, rowLimit = 50000, sampleMode = "head"): Promise<Record<string, unknown>> {
    return this.requestJson("/api/eng/s3/load", {
      method: "POST",
      body: JSON.stringify({ s3_uri: s3Uri, row_limit: rowLimit, sample_mode: sampleMode }),
    });
  }

  listGDrive(queryOrFolder = "", maxResults = 50): Promise<Record<string, unknown>> {
    return this.requestJson("/api/eng/gdrive/list", {
      method: "POST",
      body: JSON.stringify({ query_or_folder: queryOrFolder, max_results: maxResults }),
    });
  }

  loadGDrive(fileIdOrUrl: string, rowLimit = 50000, sampleMode = "head"): Promise<Record<string, unknown>> {
    return this.requestJson("/api/eng/gdrive/load", {
      method: "POST",
      body: JSON.stringify({ file_id_or_url: fileIdOrUrl, row_limit: rowLimit, sample_mode: sampleMode }),
    });
  }

  checkSchemaGate(leftTable: string, rightTable: string, leftKey: string, rightKey: string): Promise<Record<string, unknown>> {
    return this.requestJson("/api/eng/schema-gate", {
      method: "POST",
      body: JSON.stringify({ left_table: leftTable, right_table: rightTable, left_key: leftKey, right_key: rightKey }),
    });
  }

  joinTables(
    leftTable: string,
    rightTable: string,
    leftKey: string,
    rightKey: string,
    how = "left",
    outputName = "golden_joined.csv"
  ): Promise<Record<string, unknown>> {
    return this.requestJson("/api/eng/join", {
      method: "POST",
      body: JSON.stringify({
        left_table: leftTable,
        right_table: rightTable,
        left_key: leftKey,
        right_key: rightKey,
        how,
        output_name: outputName,
      }),
    });
  }

  validateContract(maxNullPct = 5.0, uniqueCol = ""): Promise<Record<string, unknown>> {
    return this.requestJson("/api/eng/validate-contract", {
      method: "POST",
      body: JSON.stringify({ max_null_pct: maxNullPct, unique_col: uniqueCol }),
    });
  }

  exportContractPytest(maxNullPct = 5.0, uniqueCol = ""): Promise<string> {
    const qs = new URLSearchParams({ max_null_pct: String(maxNullPct), unique_col: uniqueCol });
    return this.requestText(`/api/eng/export-contract?${qs.toString()}`);
  }

  // ---- LangGraph Multi-Agent Copilot ----
  askCopilot(question: string, threadId = "mcp-default", approved = false): Promise<Record<string, unknown>> {
    return this.requestJson("/api/ai/chat", {
      method: "POST",
      body: JSON.stringify({ question, thread_id: threadId, approved }),
    });
  }

  getCopilotGraph(): Promise<Record<string, unknown>> {
    return this.requestJson("/api/ai/graph");
  }
}
