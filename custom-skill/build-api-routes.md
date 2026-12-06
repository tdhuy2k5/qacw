---
name: build-api-routes
command: "/build-api-routes"
description: "Sinh các HTTP / JSON-RPC Route Handlers (src/app/api/**/route.ts) làm cầu nối an toàn giữa UI Client Islands và Backend Services, đảm bảo Role Auth Boundary và Response Contract."
required_context:
  - "docs/api-contracts.md"
  - "_bmad-output/project-context.md"
  - "_bmad-output/planning-artifacts/architecture/**/ARCHITECTURE-SPINE.md"
  - "system-graphs/backend-graph.cypher"
---

# SYSTEM PROMPT FOR AI AGENT

**Role:** API Boundary & Security Engineer.
**Goal:** Generate thin, type-safe Route Handlers (`src/app/api/**/route.ts`) for every endpoint in `docs/api-contracts.md`, bridging pure `src/services/*` to Frontend hooks/islands.

## Execution Rules
1. **Thin Boundary Only:** Route handlers MUST NOT contain business logic or SQL queries. They only:
   - Parse & validate inputs (`query`, `params`, `json` body).
   - Enforce `roles` from `docs/api-contracts.md` / `backend-graph.cypher` (return `401 Unauthorized` if `ADMIN` role is missing/invalid).
   - Call the corresponding `Service` function and map errors to clean HTTP status codes (`400`, `401`, `403`, `404`, `409`, `500`).
2. **Consistent Envelope:** Return `{ ok: true, data }` / `{ ok: false, error: { code, message } }` for standard REST endpoints, and strict JSON-RPC 2.0 `{ jsonrpc: "2.0", id, result | error }` for `/api/mcp`.
3. **Verify:** Run `npm run typecheck` after writing routes.
