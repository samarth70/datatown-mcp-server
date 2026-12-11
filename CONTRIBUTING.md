# Contributing to DataTown MCP Server

Thanks for your interest in contributing!

## Development Setup

```bash
git clone https://github.com/samarth70/datatown-mcp-server.git
cd datatown-mcp-server
npm install
```

## Verification Before Opening a PR

All pull requests must pass strict TypeScript typechecking, compilation, and the Vitest protocol suite:

```bash
npm run typecheck
npm run build
npm test
```

## Guidelines

- Keep all tool arguments validated with strict `zod` schemas in `src/server.ts`.
- Wrap new tools with `registerTracedTool(...)` so OpenTelemetry spans and W3C `traceparent` propagation stay intact.
- Add unit/protocol test coverage in `test/server.test.ts` for any new tool, resource, or prompt.
- Never commit `.env` files or credentials; document new variables in `example_env` and `README.md`.
