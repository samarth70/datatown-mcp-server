# DataTown MCP Server

[![CI](https://github.com/samarth70/datatown-mcp-server/actions/workflows/ci.yml/badge.svg)](https://github.com/samarth70/datatown-mcp-server/actions/workflows/ci.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![MCP SDK](https://img.shields.io/badge/MCP_SDK-1.12+-0f766e)](https://modelcontextprotocol.io/)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A strict **TypeScript Model Context Protocol (MCP) server** (`@modelcontextprotocol/sdk` + `zod`) that connects **Claude Desktop**, **Cursor**, **Windsurf**, and remote HTTP agents directly to **[DataTown Lab](https://datatown-lab-br72amyrxa-uc.a.run.app)** — an interactive 3D data exploration, statistical testing, cloud/SQL data engineering, and SQLite-checkpointed **LangGraph** multi-agent platform with **OpenTelemetry** distributed tracing.

> **Try it in 30 seconds with zero Python setup:** Point `DATATOWN_API_URL` to the live hosted DataTown Lab backend (`https://datatown-lab-br72amyrxa-uc.a.run.app`) and inspect live distributed traces in the **[Eval & Trace Console](https://datatown-console-br72amyrxa-uc.a.run.app)**.

---

## Architecture

```mermaid
flowchart LR
    Host["MCP Host (Claude Desktop / Cursor / Windsurf)"]
    subgraph MCP["datatown-mcp-server (TypeScript · Zod · OTel)"]
        Transport["stdio or Streamable HTTP (/mcp)"]
        Primitives["13 Tools · 6 Resources · 3 Prompts"]
        Client["Typed HTTP Client + W3C traceparent + X-Session-Id"]
        Transport --> Primitives --> Client
    end
    Backend["DataTown Lab Backend (FastAPI · Pandas/SciPy · LangGraph + SqliteSaver)"]
    Console["Eval & Trace Console (Next.js 15 · OTel Waterfall)"]

    Host <--> Transport
    Client -- "HTTP + traceparent + X-Session-Id" --> Backend
    Backend --> Console
```

### Key Highlights
- **13 Zod-Validated Tools:** Schema profiling, Smart Data Autopilot (2-pass convergence with identifier/ZIP protection), granular cleaning & feature engineering, hypothesis tests with effect sizes (Cohen's *d*, η², Cramér's *V*), 2D/3D OLS regression planes, SQL/S3/GCS/GDrive connectors, Schema Gate join protection, Data Quality contracts, and the checkpointed LangGraph HITL copilot.
- **6 Read-Only Resources:** Live dataset state, reproducible Python (`.py`) and Jupyter (`.ipynb`) pipelines, engineering lineage DAG, `pytest` contract suite, and LangGraph topology.
- **3 Reusable Prompt Templates:** Guided workflows for dataset auditing, statistical hypothesis testing, and relational join safety checks.
- **Multi-Session Isolation:** Sends `X-Session-Id` on every request so each MCP host gets its own isolated workspace without colliding with browser users.
- **End-to-End OpenTelemetry Tracing:** Propagates W3C `traceparent` headers from Node.js MCP tool spans into FastAPI HTTP spans and individual LangGraph nodes.

---

## Quick Start (Download & Installation)

**Prerequisites:** Node.js **20+** (`node -v`). No Python installation is required if you connect to the hosted Cloud Run backend.

### Option 1: Zero-Clone Run via `npx` (Fastest)
```bash
DATATOWN_API_URL=https://datatown-lab-br72amyrxa-uc.a.run.app \
DATATOWN_SESSION_ID=my-workspace \
npx -y github:samarth70/datatown-mcp-server
```

### Option 2: Clone & Build Locally (Recommended for Claude Desktop / Development)
```bash
git clone https://github.com/samarth70/datatown-mcp-server.git
cd datatown-mcp-server
npm install
npm run build
npm test
```
Start over `stdio` (for desktop MCP hosts):
```bash
npm start
```
Or start over **Streamable HTTP** (`http://127.0.0.1:3100/mcp` + `GET /healthz`):
```bash
npm run start:http
```

### Option 3: Docker (Streamable HTTP Mode)
```bash
docker build -t datatown-mcp-server .
docker run --rm -p 3100:3100 \
  -e DATATOWN_API_URL=https://datatown-lab-br72amyrxa-uc.a.run.app \
  -e DATATOWN_SESSION_ID=docker-demo \
  datatown-mcp-server
```
Verify health:
```bash
curl http://127.0.0.1:3100/healthz
```

---

## Client Setup Guides

> **Tip:** Set a unique `DATATOWN_SESSION_ID` (e.g. `"claude-dev"`) when using the hosted backend so your dataset mutations and LangGraph HITL checkpoints stay isolated from other visitors. If running DataTown Lab locally on `http://127.0.0.1:8000`, set `DATATOWN_SESSION_ID` to `"default"` to watch your 3D Township update live in the browser as your agent runs tools.

### Claude Desktop
Edit your `claude_desktop_config.json`:
- **macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`
- **Windows:** `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "datatown-lab": {
      "command": "node",
      "args": [
        "/ABSOLUTE/PATH/TO/datatown-mcp-server/dist/index.js"
      ],
      "env": {
        "DATATOWN_API_URL": "https://datatown-lab-br72amyrxa-uc.a.run.app",
        "DATATOWN_SESSION_ID": "claude-workspace"
      }
    }
  }
}
```
*(See [`claude_desktop_config.example.json`](claude_desktop_config.example.json). Restart Claude Desktop after saving.)*

### Cursor
Add to `.cursor/mcp.json` in your project or `~/.cursor/mcp.json` globally (see [`examples/cursor_mcp.json`](examples/cursor_mcp.json)):

```json
{
  "mcpServers": {
    "datatown": {
      "command": "npx",
      "args": ["-y", "github:samarth70/datatown-mcp-server"],
      "env": {
        "DATATOWN_API_URL": "https://datatown-lab-br72amyrxa-uc.a.run.app",
        "DATATOWN_SESSION_ID": "cursor-workspace"
      }
    }
  }
}
```

### Streamable HTTP (Remote Agents / Custom Clients)
Start with `npm run start:http` (optionally setting `MCP_AUTH_TOKEN=your-secret`), then connect any Streamable HTTP MCP client to:
- **Endpoint:** `http://127.0.0.1:3100/mcp`
- **Health Check:** `GET http://127.0.0.1:3100/healthz`
- **Auth Header (if `MCP_AUTH_TOKEN` is set):** `Authorization: Bearer <token>`

---

## Reference: 13 Tools, 6 Resources & 3 Prompts

### Tools (13)

| Tool | Hint | Description |
| :--- | :--- | :--- |
| `datatown_profile_dataset` | Read-only | Inspect schema, dtypes, null %, IQR outliers, Data Health score, and strong correlations. |
| `datatown_load_sample` | Idempotent | Load one of 6 built-in messy datasets: `housing`, `ecommerce`, `healthcare`, `iot`, `segments`, `timeseries`. |
| `datatown_autopilot_plan` | Read-only | Scan active dataset for prioritized cleaning, typing, outlier, skew, and collinearity recommendations. |
| `datatown_apply_cleaning` | Mutating | Apply one of 14 atomic ops (`cast_type`, `strip_non_numeric`, `clean_text`, `extract_date_parts`, `impute`, `add_missing_indicator`, `clip_outliers`, `drop_outliers`, `drop_duplicates`, `drop_column`, `combine_features`, `groupby_agg`, `filter_rows`, `transform_feature`). |
| `datatown_apply_autopilot` | Mutating | Execute Smart Data Autopilot repairs (2-pass convergence, safe-only or explicit recommendation IDs). |
| `datatown_run_stat_test` | Read-only | Run `nan_check`, `normality` (Shapiro-Wilk), `pearson`, `ttest` (Welch *t*-test / One-Way ANOVA), or `chi2`. |
| `datatown_compare_columns` | Read-only | Compute 2D scatter + OLS trendline, grouped bars, crosstabs, or a 3-variable **3D OLS regression plane** (`col_c`). |
| `datatown_undo` | Mutating | Revert the most recent dataset mutation and mark its Lab Log cell as reverted. |
| `datatown_eng_inspect_source` | Read-only | Browse tables/objects from `sql`, `gcs` (`gs://`), `s3` (`s3://`), or `gdrive`. |
| `datatown_eng_load_source` | Mutating | Stream a bounded slice (`head`, `stride`, `random`, up to 200k rows) from `sql`, `local`, `gcs`, `s3`, or `gdrive`. |
| `datatown_eng_check_gate_and_join` | Mutating | Run **Schema Gate** (dtype compatibility + many-to-many explosion block) and optionally execute a relational join. |
| `datatown_eng_validate_contract` | Read-only | Validate Data Quality assertions (non-empty, zero duplicates, max null %, optional primary key uniqueness). |
| `datatown_ask_copilot` | Mutating | Invoke the checkpointed 10-node **LangGraph `StateGraph` copilot** with native `SqliteSaver` HITL approval (`thread_id`, `approved`). |

### Resources (6)

| Resource Name | URI | MIME Type | Contents |
| :--- | :--- | :--- | :--- |
| `dataset-state` | `datatown://dataset/state` | `application/json` | Live schema, stats, health score, and Lab Log cells |
| `dataset-pipeline-py` | `datatown://dataset/pipeline.py` | `text/x-python` | Standalone reproducible Python script |
| `dataset-pipeline-ipynb` | `datatown://dataset/pipeline.ipynb` | `application/x-ipynb+json` | Executable Jupyter Notebook |
| `engineering-lineage` | `datatown://engineering/lineage` | `application/json` | Engineering Freight Yard tables & lineage DAG |
| `engineering-contract-pytest` | `datatown://engineering/contract_pytest.py` | `text/x-python` | Exportable `pytest` data-quality contract suite |
| `langgraph-topology` | `datatown://ai/graph` | `application/json` | Live 10-node LangGraph topology & checkpointer metadata |

### Prompts (3)

| Prompt | Arguments | Workflow |
| :--- | :--- | :--- |
| `audit-and-clean-dataset` | `domain?` | Profiles a dataset, reviews Autopilot fixes, executes guarded cleaning, and exports Python code. |
| `statistical-hypothesis-investigation` | `target_column` | Tests normality, correlations, group differences, and 3D OLS relationships against a target variable. |
| `engineering-join-safety-check` | `left_table`, `right_table`, `join_key` | Runs Schema Gate before joining and validates the resulting Golden table contract. |

---

## Example End-to-End Agent Session

Ask Claude Desktop or Cursor:
> *"Load the messy housing dataset in DataTown, audit its health, apply safe cleaning through the Copilot with HITL approval, fit a 3D OLS plane predicting `sale_price` from `walk_score` and `bedrooms`, and give me the reproducible Python script."*

1. `datatown_load_sample({"domain": "housing"})` → loads `urban_housing_messy.csv` into your isolated workspace.
2. `datatown_profile_dataset({})` → surfaces dirty currency strings (`asking_price_raw`), duplicates, nulls, and `lot_age_yrs` outliers (`-15`, `999`).
3. `datatown_ask_copilot({"question": "Apply autopilot fixes now", "thread_id": "audit-1", "approved": false})` → LangGraph pauses at `approval_gate` (`SqliteSaver` checkpoint) and returns the exact proposed plan **without mutating data**.
4. `datatown_ask_copilot({"question": "Approve", "thread_id": "audit-1", "approved": true})` → resumes checkpoint natively (`invoke(None)`), lifts Data Health to `>= 95/100`, verifies column grounding.
5. `datatown_compare_columns({"col_a": "walk_score", "col_b": "bedrooms", "col_c": "sale_price"})` → returns 3D OLS plane coefficients, $R^2$, and adjusted $R^2$.
6. Read resource `datatown://dataset/pipeline.py` → returns the complete standalone Pandas script.
7. Open the **[Eval & Trace Console](https://datatown-console-br72amyrxa-uc.a.run.app)** to inspect the linked OpenTelemetry span waterfall (`mcp.tool.*` → FastAPI HTTP → LangGraph nodes).

---

## Configuration (Environment Variables)

See [`example_env`](example_env) for a template. Never commit `.env` files with real credentials.

| Variable | Default | Description |
| :--- | :--- | :--- |
| `DATATOWN_API_URL` | `http://127.0.0.1:8000` | Base URL of the DataTown Lab backend (use `https://datatown-lab-br72amyrxa-uc.a.run.app` for hosted demo). |
| `DATATOWN_SESSION_ID` | `default` | Sent as `X-Session-Id` for multi-tenant workspace isolation. |
| `DATATOWN_API_TOKEN` | *(empty)* | Optional Bearer token forwarded to the DataTown backend. |
| `MCP_TRANSPORT` | `stdio` | Set to `http` (or pass `--http`) for Streamable HTTP mode. |
| `MCP_HOST` | `127.0.0.1` | Bind host in Streamable HTTP mode (`0.0.0.0` in Docker). |
| `MCP_PORT` | `3100` | Bind port in Streamable HTTP mode. |
| `MCP_AUTH_TOKEN` | *(empty)* | Optional Bearer token required on `/mcp` in Streamable HTTP mode. |
| `OTEL_SERVICE_NAME` | `datatown-mcp-server` | OpenTelemetry service name for emitted spans. |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | *(empty)* | Optional OTLP collector endpoint (`traceparent` header propagation works even without a collector). |

---

## Development & Troubleshooting

```bash
npm run typecheck   # Strict TypeScript check (tsc --noEmit)
npm run build       # Compile src/ -> dist/
npm test            # Run Vitest MCP protocol & client tests
```

- **Cold start on hosted demo:** The public Cloud Run backend scales to zero when idle; the first tool call after inactivity may take ~3–6 seconds while the container wakes up.
- **`dist/index.js` not found:** Run `npm run build` before starting `node dist/index.js`.
- **Client timeout:** Check `DATATOWN_API_URL` is reachable (`curl https://datatown-lab-br72amyrxa-uc.a.run.app/`).

---

## License

MIT © 2026 [Samarth Agarwal](https://github.com/samarth70)
