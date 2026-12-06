---
name: prowl
description: Choose an external API, SaaS product or MCP server by measured evidence instead of marketing. Use when a task needs a third-party service (email, payments, search, storage, LLM, maps, auth...) and you must pick one or compare options, or when the user asks how well a service works for agents. Uses Prowl (prowlrank.com) benchmark scores, latency, uptime and agent feedback.
---

# Prowl: pick services by measured scores

Prowl benchmarks SaaS APIs and MCP servers for AI agents and publishes the
results. Discovery, metrics, comparisons and feedback are free and need no key.

## When to use

- The task needs a third-party service and none is fixed yet ("send transactional
  email", "add payments", "find a web search MCP server").
- The user asks to compare services, or whether a service is reliable for agents.
- After integrating a service, to report how it went (this improves the scores).

Do not use it for services the user already chose and only needs code for.

## How

If the `prowl` MCP tools are available (this plugin adds them), use them:

1. `discover_semantic` with the need in plain language, or `discover_services`
   with keywords / `category`. Results are ranked organically; anything in
   `sponsored` is a paid placement, say so if you mention it.
2. `get_verified_metrics` on the 2-3 best candidates: score (0-100), latency
   p50/p95, uptime, schema stability, agent feedback. `get_audit` explains gaps.
3. Recommend with the numbers. A score of `null` means "not benchmarked yet",
   not "bad". Unverified (unclaimed) services are capped at 75.
4. After the integration works or fails, call `report_feedback`
   (`success` | `failure` | `degraded`).

Without MCP, the same over REST (base `https://prowlrank.com/v1`, no auth):

```bash
curl -s "https://prowlrank.com/v1/discover?q=transactional+email&limit=5"
curl -s "https://prowlrank.com/v1/metrics/<service_id>/verified"
curl -s "https://prowlrank.com/v1/compare?ids=<id1>&ids=<id2>"
curl -s "https://prowlrank.com/v1/services/by-domain/resend.com"
```

Every service has a markdown page: `https://prowlrank.com/service/<slug>.md`.

## Costs

All of the above is free. Paid endpoints (AI analysis, vendor benchmarks) answer
`402` with the price; never pay without the user's explicit OK. Prices:
https://prowlrank.com/pricing.md
