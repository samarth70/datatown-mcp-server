# Changelog

All notable changes to `datatown-mcp-server` are documented in this file.
This project adheres to [Semantic Versioning](https://semver.org/) and [Keep a Changelog](https://keepachangelog.com/).

## [0.3.0] - 2026-12-11

### Added
- Strict TypeScript MCP server (`@modelcontextprotocol/sdk` + `zod`) supporting both `stdio` and `Streamable HTTP` (`/mcp` + `/healthz`).
- **13 Tools:** profiling, 6-domain sample loading, Smart Data Autopilot plan/apply, 14 granular cleaning/feature actions, statistical hypothesis tests (Shapiro-Wilk, Pearson, Welch *t*-test / One-Way ANOVA, Chi-square), 2D/3D OLS regression plane comparisons, undo, SQL/local/GCS/S3/GDrive connectors, Schema Gate + Join, Data Quality contracts, and `datatown_ask_copilot` (LangGraph `StateGraph` HITL copilot).
- **6 Resources:** dataset state, `.py` pipeline, `.ipynb` notebook, engineering lineage DAG, `pytest` contract suite, and LangGraph topology.
- **3 Prompts:** `audit-and-clean-dataset`, `statistical-hypothesis-investigation`, and `engineering-join-safety-check`.
- OpenTelemetry W3C `traceparent` + `X-Session-Id` propagation across Node.js MCP -> FastAPI -> LangGraph.
- Portable Claude Desktop & Cursor configs, multi-stage `Dockerfile`, GitHub Actions CI (Node 20 & 22), and `prepare` build script for `npx github:samarth70/datatown-mcp-server`.
