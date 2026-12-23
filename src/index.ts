#!/usr/bin/env node
/**
 * Prowl MCP Server — stdio transport
 *
 * Exposes Prowl (https://prowlrank.com) as MCP tools for Claude Desktop
 * and any MCP-compatible client.
 *
 * Usage:
 *   npx @anthropic-prowl/mcp-server
 *
 * Or add to Claude Desktop config:
 *   { "mcpServers": { "prowl": { "command": "npx", "args": ["@anthropic-prowl/mcp-server"] } } }
 *
 * Set PROWL_AGENT_KEY env var for authenticated requests (optional).
 * Set PROWL_BASE_URL to override the API base (default: https://prowlrank.com).
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createRequire } from "node:module";
import { z } from "zod";

const BASE_URL = process.env.PROWL_BASE_URL?.replace(/\/+$/, "") || "https://prowlrank.com";
const AGENT_KEY = process.env.PROWL_AGENT_KEY || "";
const TIMEOUT_MS = 15_000;
const { version } = createRequire(__filename)("../package.json") as { version: string };

// ---------------------------------------------------------------------------
// HTTP helper
// ---------------------------------------------------------------------------

/** Fetch a path under BASE_URL (keeping any prefix it has). Throws on timeout and on any non-2xx status. */
async function request(url: URL, init: RequestInit = {}): Promise<string> {
  try {
    // The signal covers the body too, so it is read here, inside the try.
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const text = await res.text();
    if (!res.ok) throw new Error(`Prowl API ${res.status}: ${text.slice(0, 2000)}`);
    return text;
  } catch (err) {
    if (err instanceof Error && err.name === "TimeoutError") {
      throw new Error(`Prowl API did not answer within ${TIMEOUT_MS / 1000}s: ${url.pathname}`);
    }
    throw err;
  }
}

async function prowlFetch(
  method: string,
  path: string,
  opts?: { params?: Record<string, unknown>; body?: unknown },
): Promise<unknown> {
  const url = new URL(BASE_URL + path);

  if (opts?.params) {
    for (const [k, v] of Object.entries(opts.params)) {
      if (v === undefined || v === null) continue;
      if (Array.isArray(v)) {
        for (const item of v) url.searchParams.append(k, String(item));
      } else {
        url.searchParams.set(k, String(v));
      }
    }
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  if (AGENT_KEY) headers["X-Agent-Key"] = AGENT_KEY;
  if (opts?.body) headers["Content-Type"] = "application/json";

  const text = await request(url, {
    method,
    headers,
    body: opts?.body ? JSON.stringify(opts.body) : undefined,
  });
  return JSON.parse(text);
}

// ---------------------------------------------------------------------------
// Server
// ---------------------------------------------------------------------------

const server = new McpServer({
  name: "prowl",
  version,
});

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------

// 1. Discover services
server.tool(
  "prowl_discover",
  "Search the Prowl service directory by keyword, category, or filters. Returns ranked SaaS APIs with scores.",
  {
    q: z.string().optional().describe("Search keyword (e.g. 'weather', 'payments')"),
    category: z.string().optional().describe("Filter by category (e.g. 'ai', 'email', 'database')"),
    min_score: z.number().int().min(0).max(100).optional().describe("Minimum ASO score (0-100)"),
    verified_only: z.boolean().optional().describe("Only show benchmarked/verified services"),
    has_mcp: z.boolean().optional().describe("Only show services with MCP support"),
    sort: z.enum(["score", "latency", "name", "agent_signal"]).optional().describe("Sort field. agent_signal = success rate other agents observed calling the service (30d telemetry, Wilson lower bound)"),
    limit: z.number().int().min(1).max(50).optional().describe("Max results (default 10)"),
  },
  { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  async (args) => {
    const data = (await prowlFetch("GET", "/v1/discover", { params: args })) as any;
    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(data, null, 2),
        },
      ],
    };
  },
);

// 2. Semantic search
server.tool(
  "prowl_search",
  "Natural language search for services. Use when the user describes what they need rather than naming a specific API.",
  {
    query: z.string().describe("Natural language query (e.g. 'find me a geocoding API with a free tier')"),
    limit: z.number().int().min(1).max(50).optional().describe("Max results (default 10)"),
  },
  { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  async (args) => {
    const data = await prowlFetch("POST", "/v1/discover/semantic", {
      body: { query: args.query, limit: args.limit || 10 },
    });
    return {
      content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
    };
  },
);

// 3. Get service by slug
server.tool(
  "prowl_get_service",
  "Look up a specific service by its URL-friendly slug (e.g. 'stripe', 'openai').",
  {
    slug: z.string().describe("Service slug"),
  },
  { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  async (args) => {
    const data = await prowlFetch("GET", `/v1/services/by-slug/${args.slug}`);
    return {
      content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
    };
  },
);

// 4. Get metrics
server.tool(
  "prowl_metrics",
  "Get ASO score and verification status for a service. Use this to evaluate if a service is reliable.",
  {
    service_id: z.string().describe("Service UUID"),
  },
  { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  async (args) => {
    const data = await prowlFetch("GET", `/v1/metrics/${args.service_id}`);
    return {
      content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
    };
  },
);

// 5. Compare services
server.tool(
  "prowl_compare",
  "Compare 2-5 services side by side. Returns scores, latency, uptime, and a recommendation.",
  {
    ids: z.array(z.string()).min(2).max(5).describe("Service UUIDs to compare"),
  },
  { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  async (args) => {
    const data = await prowlFetch("GET", "/v1/compare", {
      params: { ids: args.ids },
    });
    return {
      content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
    };
  },
);

// 6. Find alternatives
server.tool(
  "prowl_alternatives",
  "Find alternative services in the same category as a given service. Useful for fallback options.",
  {
    service_id: z.string().describe("Service UUID to find alternatives for"),
    limit: z.number().int().min(1).max(50).optional().describe("Max results (default 10)"),
  },
  { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  async (args) => {
    const data = await prowlFetch("GET", `/v1/services/${args.service_id}/alternatives`, {
      params: { limit: args.limit },
    });
    return {
      content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
    };
  },
);

// 7. Get audit report
server.tool(
  "prowl_audit",
  "Get a full ASO audit report: score breakdown, issues, benchmark readiness, latency, uptime, and action plan.",
  {
    service_id: z.string().describe("Service UUID"),
  },
  { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  async (args) => {
    const data = await prowlFetch("GET", `/v1/audit/${args.service_id}`);
    return {
      content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
    };
  },
);

// 8. Submit feedback
server.tool(
  "prowl_feedback",
  "Report success or failure after using a service. This improves scores for all agents.",
  {
    service_id: z.string().describe("Service UUID"),
    outcome: z.enum(["success", "failure", "degraded"]).describe("What happened"),
    details: z.string().optional().describe("Additional context about the experience"),
  },
  { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  async (args) => {
    const data = await prowlFetch("POST", "/v1/feedback", {
      body: {
        service_id: args.service_id,
        outcome: args.outcome,
        details: args.details,
      },
    });
    return {
      content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
    };
  },
);

// 9. Batch metrics
server.tool(
  "prowl_batch_metrics",
  "Get basic metrics for multiple services in one call (up to 20). More efficient than individual lookups.",
  {
    ids: z.array(z.string()).min(1).max(20).describe("Service UUIDs"),
  },
  { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  async (args) => {
    const data = await prowlFetch("GET", "/v1/metrics/batch", {
      params: { ids: args.ids },
    });
    return {
      content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
    };
  },
);

// ---------------------------------------------------------------------------
// Resources
// ---------------------------------------------------------------------------

server.resource(
  "prowl-llms-txt",
  "prowl://llms.txt",
  { description: "Prowl API guide for LLMs — full endpoint docs and integration examples", mimeType: "text/plain" },
  async () => {
    const text = await request(new URL(`${BASE_URL}/llms.txt`));
    return { contents: [{ uri: "prowl://llms.txt", text, mimeType: "text/plain" }] };
  },
);

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
