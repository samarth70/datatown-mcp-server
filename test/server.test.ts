import { describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { DataTownApiError, DataTownClient, type DatasetState } from "../src/client.js";
import { createDataTownMcpServer } from "../src/server.js";
import { clearFinishedMcpSpans, getFinishedMcpSpans } from "../src/telemetry.js";

function makeFakeDatasetState(overrides: Partial<DatasetState> = {}): DatasetState {
  return {
    dataset_name: "urban_housing_messy.csv",
    row_count: 240,
    col_count: 8,
    wide_table_mode: false,
    duplicate_count: 6,
    total_nulls: 24,
    can_undo: false,
    columns: [
      {
        name: "sale_price",
        dtype: "int64",
        kind: "numeric",
        dtype_group: "int",
        null_count: 0,
        null_pct: 0,
        unique_count: 210,
        is_constant: false,
        is_high_cardinality: false,
        samples: [350000, 410000, 520000],
        jammed_error: null,
        outliers: 0,
        stats: { min: 180000, median: 380000, max: 750000, mean: 395000 },
      },
      {
        name: "walk_score",
        dtype: "float64",
        kind: "numeric",
        dtype_group: "float",
        null_count: 0,
        null_pct: 0,
        unique_count: 75,
        is_constant: false,
        is_high_cardinality: false,
        samples: [62, 74, 88],
        jammed_error: null,
        outliers: 0,
        stats: { min: 15, median: 68, max: 98, mean: 66.5 },
      },
    ],
    correlations: [{ source: "walk_score", target: "sale_price", r: 0.72, reason: "strong positive" }],
    pca_cloud: [],
    head: [{ sale_price: 350000, walk_score: 62 }],
    cells: [],
    health: {
      score: 86,
      completeness: 96.9,
      type_purity: 62.5,
      consistency: 90,
      outlier_safety: 95,
      dirty_string_cols: 2,
      total_outliers: 2,
    },
    ...overrides,
  };
}

function createMockFetch(): typeof fetch {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const path = new URL(url).pathname;

    if (path === "/api/state") {
      return new Response(JSON.stringify(makeFakeDatasetState()), { status: 200 });
    }
    if (path === "/api/load-sample") {
      return new Response(JSON.stringify({ ok: true, state: makeFakeDatasetState({ dataset_name: "ecommerce_orders.csv" }) }), {
        status: 200,
      });
    }
    if (path === "/api/autopilot/plan") {
      return new Response(
        JSON.stringify({
          ok: true,
          health_score: 86,
          safe_count: 1,
          total_count: 1,
          recommendations: [
            {
              id: "dup_rows",
              priority: "high",
              category: "consistency",
              column: null,
              title: "Deduplicate 6 exact duplicate rows",
              reason: "Repeated rows",
              preview: "Drop 6 duplicate rows",
              safe_auto: true,
            },
          ],
        }),
        { status: 200 }
      );
    }
    if (path === "/api/autopilot/apply") {
      return new Response(
        JSON.stringify({
          ok: true,
          applied_count: 1,
          applied_titles: ["Deduplicate 6 exact duplicate rows"],
          errors: [],
          state: makeFakeDatasetState({ duplicate_count: 0, health: { ...makeFakeDatasetState().health, score: 94 } }),
          plan: { ok: true, health_score: 94, safe_count: 0, total_count: 0, recommendations: [] },
        }),
        { status: 200 }
      );
    }
    if (path === "/api/compare") {
      const body = JSON.parse(String(init?.body || "{}"));
      return new Response(
        JSON.stringify({
          ok: true,
          kind: body.col_c ? "plane3d" : "scatter",
          col_a: body.col_a,
          col_b: body.col_b,
          col_c: body.col_c,
          r: 0.72,
          r2: 0.518,
          n: 240,
        }),
        { status: 200 }
      );
    }
    if (path === "/api/export-py") {
      return new Response('import pandas as pd\ndf = pd.read_csv("urban_housing_messy.csv")\n', { status: 200 });
    }
    if (path === "/api/eng/state") {
      return new Response(
        JSON.stringify({
          tables: [],
          golden_name: "golden_joined.csv",
          last_join: null,
          preview_table: "orders_raw.csv",
          head: [],
          cells: [],
          lineage: { nodes: [], edges: [] },
        }),
        { status: 200 }
      );
    }
    if (path === "/api/eng/export-contract") {
      return new Response("def test_non_empty(df):\n    assert len(df) > 0\n", { status: 200 });
    }
    if (path === "/api/ai/chat") {
      const body = JSON.parse(String(init?.body || "{}"));
      return new Response(
        JSON.stringify({
          ok: true,
          intent: "clean_plan",
          answer: `Planned fixes for: ${body.question}`,
          requires_approval: false,
          trace: [{ node: "router", duration_ms: 0.4 }, { node: "cleaning_planner", duration_ms: 1.1 }],
        }),
        { status: 200 }
      );
    }
    if (path === "/api/ai/graph") {
      return new Response(
        JSON.stringify({
          ok: true,
          engine: "langgraph.graph.StateGraph",
          checkpointer: "MemorySaver",
          nodes: ["router", "cleaning_planner", "responder", "verifier"],
          mermaid: "graph TD;\n  router --> cleaning_planner;",
        }),
        { status: 200 }
      );
    }
    return new Response("Not Found", { status: 404 });
  };
}

describe("DataTown TypeScript MCP Server", () => {
  it("exposes all 13 tools, 6 resources, and 3 prompts over InMemoryTransport", async () => {
    const client = new DataTownClient({ baseUrl: "http://mock.local", fetchImpl: createMockFetch() });
    const mcpServer = createDataTownMcpServer(client);
    const mcpClient = new Client({ name: "vitest-client", version: "0.1.0" });

    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([mcpServer.connect(serverTransport), mcpClient.connect(clientTransport)]);

    const tools = await mcpClient.listTools();
    expect(tools.tools).toHaveLength(13);
    expect(tools.tools.map((t) => t.name)).toContain("datatown_compare_columns");
    expect(tools.tools.map((t) => t.name)).toContain("datatown_eng_check_gate_and_join");
    expect(tools.tools.map((t) => t.name)).toContain("datatown_ask_copilot");

    const resources = await mcpClient.listResources();
    expect(resources.resources).toHaveLength(6);
    expect(resources.resources.map((r) => r.uri)).toContain("datatown://dataset/pipeline.py");
    expect(resources.resources.map((r) => r.uri)).toContain("datatown://ai/graph");

    const prompts = await mcpClient.listPrompts();
    expect(prompts.prompts).toHaveLength(3);
    expect(prompts.prompts.map((p) => p.name)).toContain("audit-and-clean-dataset");

    // Invoke profile tool
    const profRes = await mcpClient.callTool({ name: "datatown_profile_dataset", arguments: {} });
    const profText = (profRes.content[0] as { type: "text"; text: string }).text;
    const parsedProf = JSON.parse(profText);
    expect(parsedProf.dataset_name).toBe("urban_housing_messy.csv");
    expect(parsedProf.health.score).toBe(86);

    // Invoke 3D plane comparison tool
    const cmpRes = await mcpClient.callTool({
      name: "datatown_compare_columns",
      arguments: { col_a: "walk_score", col_b: "sale_price", col_c: "lot_age_yrs" },
    });
    const cmpParsed = JSON.parse((cmpRes.content[0] as { type: "text"; text: string }).text);
    expect(cmpParsed.kind).toBe("plane3d");
    expect(cmpParsed.r2).toBe(0.518);

    // Invoke Autopilot apply
    const apRes = await mcpClient.callTool({
      name: "datatown_apply_autopilot",
      arguments: { safe_only: true },
    });
    const apParsed = JSON.parse((apRes.content[0] as { type: "text"; text: string }).text);
    expect(apParsed.applied_count).toBe(1);
    expect(apParsed.health.score).toBe(94);

    // Read exported Python resource
    const pyRes = await mcpClient.readResource({ uri: "datatown://dataset/pipeline.py" });
    expect((pyRes.contents[0] as { text: string }).text).toContain("pd.read_csv");

    // Invoke LangGraph Copilot tool & read graph topology resource
    const copilotRes = await mcpClient.callTool({
      name: "datatown_ask_copilot",
      arguments: { question: "What should I clean first?", thread_id: "t-1" },
    });
    const copilotParsed = JSON.parse((copilotRes.content[0] as { type: "text"; text: string }).text);
    expect(copilotParsed.intent).toBe("clean_plan");
    expect(copilotParsed.trace).toHaveLength(2);

    const graphRes = await mcpClient.readResource({ uri: "datatown://ai/graph" });
    expect(JSON.parse((graphRes.contents[0] as { text: string }).text).engine).toBe("langgraph.graph.StateGraph");

    // Get prompt template
    const promptRes = await mcpClient.getPrompt({
      name: "statistical-hypothesis-investigation",
      arguments: { target_col: "sale_price" },
    });
    expect((promptRes.messages[0]?.content as { text: string }).text).toContain("sale_price");

    // Reject invalid Zod enum domain with structured MCP isError=true response
    const badRes = await mcpClient.callTool({
      name: "datatown_load_sample",
      arguments: { domain: "invalid_domain" },
    });
    expect(badRes.isError).toBe(true);
    expect((badRes.content[0] as { text: string }).text).toContain("Input validation error");

    await mcpClient.close();
    await mcpServer.close();
  });

  it("raises DataTownApiError with HTTP status on backend failure", async () => {
    const client = new DataTownClient({ baseUrl: "http://mock.local", fetchImpl: createMockFetch() });
    await expect(client.exportIpynb()).rejects.toBeInstanceOf(DataTownApiError);
  });

  it("propagates W3C traceparent and x-mcp-tool headers with linked OTel spans", async () => {
    clearFinishedMcpSpans();
    let capturedHeaders: Headers | null = null;
    const baseMock = createMockFetch();
    const spyFetch: typeof fetch = async (input, init) => {
      capturedHeaders = new Headers(init?.headers);
      return baseMock(input, init);
    };

    const client = new DataTownClient({ baseUrl: "http://mock.local", fetchImpl: spyFetch });
    const mcpServer = createDataTownMcpServer(client);
    const mcpClient = new Client({ name: "otel-vitest", version: "0.3.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([mcpServer.connect(serverTransport), mcpClient.connect(clientTransport)]);

    await mcpClient.callTool({
      name: "datatown_ask_copilot",
      arguments: { question: "What should I clean first?", thread_id: "otel-t1" },
    });

    expect(capturedHeaders).not.toBeNull();
    const tp = capturedHeaders!.get("traceparent") ?? "";
    expect(tp).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
    expect(capturedHeaders!.get("x-mcp-tool")).toBe("datatown_ask_copilot");
    expect(capturedHeaders!.get("x-session-id")).toBe("default");

    const spans = getFinishedMcpSpans();
    const toolSpan = spans.find((s) => s.name === "mcp.tool.datatown_ask_copilot");
    const httpSpan = spans.find((s) => s.name === "HTTP POST /api/ai/chat");
    expect(toolSpan).toBeDefined();
    expect(httpSpan).toBeDefined();
    expect(httpSpan!.spanContext().traceId).toBe(toolSpan!.spanContext().traceId);
    expect(tp).toContain(toolSpan!.spanContext().traceId);

    await mcpClient.close();
    await mcpServer.close();
  });
});
