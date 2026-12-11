# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `0.3.x` | Yes |
| `< 0.3.0` | No |

## Reporting a Vulnerability

If you discover a security vulnerability in `datatown-mcp-server` (for example, token leakage, SSRF/LFI via connector arguments, prompt-injection bypasses, or dependency vulnerabilities), **please do not open a public GitHub issue**.

Instead, report it privately via one of the following channels:
1. **GitHub Security Advisories:** Use the **Security → Report a vulnerability** button on this repository.
2. **Email:** Send details and reproduction steps to `samagarwal082@gmail.com` with the subject `[SECURITY] datatown-mcp-server`.

You can expect an initial acknowledgment within **48 hours** and a remediation plan or patch once verified.

## Security Best Practices for Operators

- **Never commit `.env` files** or real tokens (`DATATOWN_API_TOKEN`, `MCP_AUTH_TOKEN`).
- When running **Streamable HTTP** (`--http`), always set `MCP_AUTH_TOKEN` and bind to `127.0.0.1` unless fronted by TLS/reverse proxy.
- Use a unique `DATATOWN_SESSION_ID` per user/agent to preserve multi-tenant workspace isolation.
- Run the backend with `DATATOWN_ENV=cloud` in hosted environments to enforce LFI/SSRF and CORS guards.
