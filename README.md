# DataTown TypeScript MCP Server (`datatown-mcp-server`)

Strict **TypeScript** Model Context Protocol server (`@modelcontextprotocol/sdk` + `zod`) connecting Claude Desktop, Cursor, Antigravity, or remote HTTP agents to **DataTown Lab**.

## Capabilities
- **13 Tools:** profiling, 6-domain sample loading, Smart Data Autopilot preview & apply, column cleaning/imputation/outlier/feature actions, Shapiro-Wilk/Pearson/Welch t-test/ANOVA/Chi-square, 2D & 3D OLS regression plane comparisons, undo, Engineering connectors (`sql`, `local`, `gs://`, `s3://`, `gdrive://`), Schema Gate + Join, Data Quality contract checks, and **`datatown_ask_copilot` (LangGraph `StateGraph` multi-agent copilot with HITL approval)**.
- **6 Resources:** `datatown://dataset/state`, `datatown://dataset/pipeline.py`, `datatown://dataset/pipeline.ipynb`, `datatown://engineering/lineage`, `datatown://engineering/contract_pytest.py`, `datatown://ai/graph`.
- **3 Prompts:** `audit-and-clean-dataset`, `statistical-hypothesis-investigation`, `engineering-join-safety-check`.
- **Dual Transport:** `stdio` (default) and `Streamable HTTP` (`--http`, `/mcp` + `/healthz`).
- **Workspace Isolation:** Sends `X-Session-Id` targeting the `"default"` backend workspace (keeping local browser UI + MCP synced) unless `DATATOWN_SESSION_ID` is set.

## Commands
```bash
npm install
npm run typecheck   # tsc --noEmit
npm run build       # compiles to dist/
npm test            # vitest protocol & client suite
npm start           # stdio transport
npm run start:http  # Streamable HTTP on http://127.0.0.1:3100/mcp
```
