#!/usr/bin/env node
/**
 * DataTown MCP Server entrypoint.
 * Supports:
 *   - stdio (default): `node dist/index.js`
 *   - Streamable HTTP: `node dist/index.js --http` or `MCP_TRANSPORT=http`
 */

import http from "node:http";
import { randomUUID } from "node:crypto";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { DataTownClient } from "./client.js";
import { createDataTownMcpServer } from "./server.js";

function isHttpMode(): boolean {
  return process.argv.includes("--http") || (process.env.MCP_TRANSPORT || "").toLowerCase() === "http";
}

async function runStdio(client: DataTownClient): Promise<void> {
  const server = createDataTownMcpServer(client);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("[datatown-mcp] Connected via stdio transport.");
}

async function runStreamableHttp(client: DataTownClient): Promise<void> {
  const port = Number(process.env.MCP_PORT || 3100);
  const host = process.env.MCP_HOST || "127.0.0.1";
  const expectedToken = (process.env.MCP_AUTH_TOKEN || "").trim();

  const transports = new Map<string, StreamableHTTPServerTransport>();

  const httpServer = http.createServer(async (req, res) => {
    const urlPath = (req.url || "/").split("?")[0];

    if (req.method === "GET" && urlPath === "/healthz") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, service: "datatown-mcp-server", transport: "streamable-http" }));
      return;
    }

    if (urlPath !== "/mcp") {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Not found. Use POST/GET /mcp or GET /healthz." }));
      return;
    }

    if (expectedToken) {
      const auth = req.headers.authorization || "";
      if (auth !== `Bearer ${expectedToken}`) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Unauthorized" }));
        return;
      }
    }

    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const rawBody = Buffer.concat(chunks).toString("utf-8");
    let parsedBody: unknown = undefined;
    if (rawBody.trim().length > 0) {
      try {
        parsedBody = JSON.parse(rawBody);
      } catch {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Invalid JSON body" }));
        return;
      }
    }

    const sessionIdHeader = req.headers["mcp-session-id"];
    const sessionId = typeof sessionIdHeader === "string" ? sessionIdHeader : undefined;

    let transport = sessionId ? transports.get(sessionId) : undefined;
    if (!transport) {
      transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: (sid) => {
          transports.set(sid, transport!);
        },
      });
      transport.onclose = () => {
        if (transport?.sessionId) {
          transports.delete(transport.sessionId);
        }
      };
      const server = createDataTownMcpServer(client);
      await server.connect(transport);
    }

    await transport.handleRequest(req, res, parsedBody);
  });

  await new Promise<void>((resolve) => {
    httpServer.listen(port, host, () => resolve());
  });
  console.error(`[datatown-mcp] Streamable HTTP listening on http://${host}:${port}/mcp`);
}

async function main(): Promise<void> {
  const client = new DataTownClient();
  if (isHttpMode()) {
    await runStreamableHttp(client);
  } else {
    await runStdio(client);
  }
}

main().catch((err) => {
  console.error("[datatown-mcp] Fatal error:", err);
  process.exit(1);
});
