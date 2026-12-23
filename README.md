# mcp-prowl

[![npm](https://img.shields.io/npm/v/mcp-prowl)](https://www.npmjs.com/package/mcp-prowl)
[![MCP Registry](https://img.shields.io/badge/MCP%20Registry-io.github.opcastil11%2Fmcp--prowl-blue)](https://registry.modelcontextprotocol.io/v0/servers?search=mcp-prowl)

MCP server for [Prowl](https://prowlrank.com), a discovery network that benchmarks APIs, SaaS products and MCP servers so agents can pick one by measured scores (latency, uptime, error handling, schema stability) instead of marketing pages.

Read tools are free and need no key.

## Use the hosted server (no install)

Prowl runs a streamable-HTTP endpoint: `https://prowlrank.com/mcp`

```bash
claude mcp add --transport http prowl https://prowlrank.com/mcp
```

Any client that supports remote MCP servers (Cursor, Claude Desktop connectors, VS Code, Windsurf) can point at that URL.

## Run locally over stdio

```json
{
  "mcpServers": {
    "prowl": {
      "command": "npx",
      "args": ["-y", "mcp-prowl"]
    }
  }
}
```

Optional: set `PROWL_AGENT_KEY` (an `ak_` key from `POST https://prowlrank.com/v1/auth/agents/register`) for higher rate limits and attributed feedback.

Docker: `docker build -t mcp-prowl . && docker run -i --rm mcp-prowl`

## Tools

| Tool | Description |
|------|-------------|
| `prowl_discover` | Search services by keyword, category, score, or filters |
| `prowl_search` | Natural language search ("find me a geocoding API with free tier") |
| `prowl_get_service` | Look up a service by slug (e.g. "stripe") |
| `prowl_metrics` | Get ASO score and verification status |
| `prowl_compare` | Compare 2-5 services side by side |
| `prowl_alternatives` | Find alternative services in the same category |
| `prowl_audit` | Full ASO audit: scores, issues, readiness, action plan |
| `prowl_feedback` | Report success/failure after using a service |
| `prowl_batch_metrics` | Get metrics for up to 20 services in one call |

## Resources

| Resource | Description |
|----------|-------------|
| `prowl://llms.txt` | Full API guide with endpoints and integration examples |

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PROWL_BASE_URL` | `https://prowlrank.com` | API base URL |
| `PROWL_AGENT_KEY` | _(none)_ | Agent key for authenticated requests |

## Example Prompts

Once installed, try asking Claude:

- "Find me a weather API with good uptime"
- "Compare Stripe vs Lemon Squeezy"
- "What are the best AI APIs on Prowl?"
- "Get the audit report for OpenAI's service"
- "Find alternatives to SendGrid"

## Links

- Website: https://prowlrank.com
- API docs: https://prowlrank.com/docs
- Machine-readable guide: https://prowlrank.com/llms.txt
- Benchmark runner (open source): https://github.com/opcastil11/prowl-bench

## License

MIT

## Claude Code plugin and skill

This repo is also a Claude Code plugin marketplace. It adds the hosted Prowl MCP
server and a `prowl` skill that tells Claude when to look a service up:

```text
/plugin marketplace add opcastil11/mcp-prowl
/plugin install prowl@prowl
```

Skill only, for any agent that reads `SKILL.md` files:

```bash
npx skills add opcastil11/mcp-prowl
```
