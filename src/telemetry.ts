/**
 * OpenTelemetry tracing & W3C `traceparent` context propagation for DataTown MCP Server.
 * Uses AsyncLocalStorage so concurrent MCP tool invocations propagate isolated trace contexts
 * directly into outgoing HTTP headers (`traceparent`, `x-mcp-tool`) sent to FastAPI + LangGraph.
 */

import { AsyncLocalStorage } from "node:async_hooks";
import {
  ROOT_CONTEXT,
  SpanKind,
  SpanStatusCode,
  defaultTextMapSetter,
  trace,
  type Attributes,
  type Span,
} from "@opentelemetry/api";
import { W3CTraceContextPropagator } from "@opentelemetry/core";
import {
  BasicTracerProvider,
  InMemorySpanExporter,
  SimpleSpanProcessor,
  type ReadableSpan,
} from "@opentelemetry/sdk-trace-base";

interface ActiveTraceStore {
  span: Span;
  toolName?: string;
}

const traceStorage = new AsyncLocalStorage<ActiveTraceStore>();
const propagator = new W3CTraceContextPropagator();

export const mcpSpanExporter = new InMemorySpanExporter();
const provider = new BasicTracerProvider({
  spanProcessors: [new SimpleSpanProcessor(mcpSpanExporter)],
});
const tracer = provider.getTracer("datatown-mcp-server", "0.3.0");

export async function withMcpToolSpan<T>(
  toolName: string,
  attributes: Attributes,
  fn: (traceId: string) => Promise<T>
): Promise<T> {
  const parentStore = traceStorage.getStore();
  const parentCtx = parentStore ? trace.setSpan(ROOT_CONTEXT, parentStore.span) : ROOT_CONTEXT;
  const span = tracer.startSpan(
    `mcp.tool.${toolName}`,
    {
      kind: SpanKind.SERVER,
      attributes: {
        "mcp.tool.name": toolName,
        ...attributes,
      },
    },
    parentCtx
  );
  const traceId = span.spanContext().traceId;

  return traceStorage.run({ span, toolName }, async () => {
    try {
      const result = await fn(traceId);
      span.setStatus({ code: SpanStatusCode.OK });
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      span.recordException(err instanceof Error ? err : new Error(msg));
      span.setStatus({ code: SpanStatusCode.ERROR, message: msg });
      throw err;
    } finally {
      span.end();
    }
  });
}

export async function withHttpClientSpan<T>(
  method: string,
  path: string,
  fn: (injectedHeaders: Record<string, string>) => Promise<T>
): Promise<T> {
  const active = traceStorage.getStore();
  const parentCtx = active ? trace.setSpan(ROOT_CONTEXT, active.span) : ROOT_CONTEXT;
  const clientSpan = tracer.startSpan(
    `HTTP ${method} ${path}`,
    {
      kind: SpanKind.CLIENT,
      attributes: {
        "http.method": method,
        "http.route": path,
        ...(active?.toolName ? { "mcp.tool.name": active.toolName } : {}),
      },
    },
    parentCtx
  );

  const spanCtx = trace.setSpan(parentCtx, clientSpan);
  const carrier: Record<string, string> = {};
  propagator.inject(spanCtx, carrier, defaultTextMapSetter);
  if (active?.toolName) {
    carrier["x-mcp-tool"] = active.toolName;
  }

  try {
    const out = await fn(carrier);
    clientSpan.setStatus({ code: SpanStatusCode.OK });
    return out;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    clientSpan.recordException(err instanceof Error ? err : new Error(msg));
    clientSpan.setStatus({ code: SpanStatusCode.ERROR, message: msg });
    throw err;
  } finally {
    clientSpan.end();
  }
}

export function getFinishedMcpSpans(): ReadableSpan[] {
  return mcpSpanExporter.getFinishedSpans();
}

export function clearFinishedMcpSpans(): void {
  mcpSpanExporter.reset();
}
