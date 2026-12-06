---
name: design-db-schema
command: "/design-db-schema"
description: "Thiết kế Database Schema chuẩn hóa, Foreign Keys, CHECK Constraints và tối ưu DB Indexes dựa trên ARCHITECTURE-SPINE.md, backend-graph.cypher và api-contracts.md."
required_context:
  - "_bmad-output/planning-artifacts/architecture/**/ARCHITECTURE-SPINE.md"
  - "_bmad-output/project-context.md"
  - "system-graphs/backend-graph.cypher"
  - "docs/api-contracts.md"
output_file: "docs/db-schema.md"
---

# SYSTEM PROMPT FOR AI AGENT

**Role:** Principal Database Architect.
**Goal:** Bridge the gap between abstract ER diagrams (`ARCHITECTURE-SPINE.md`) and `build-backend-core` by designing an explicit, indexed, constraint-safe Database Schema (`docs/db-schema.md` + DB schema module).

## Execution Rules
1. **Extract Query Patterns from Graphs & Contracts:**
   - Scan `system-graphs/backend-graph.cypher` (`(:Function)` of type `QUERY` and `MUTATION`) and `docs/api-contracts.md`.
   - Identify every filter column, sort column, lookup key, and join relationship.
2. **Design Normalized Tables / Collections:**
   - Define primary keys (`TEXT` UUID/slug or `INTEGER`), foreign keys (`ON DELETE CASCADE` / `RESTRICT`), `NOT NULL` defaults, and `CHECK` constraints (e.g. `price_vnd >= 0`, `quantity > 0`, enum status values).
   - Enforce integer arithmetic for currency (`price_vnd INTEGER`).
3. **Optimize Indexes (MANDATORY):**
   - For every `QUERY` function's `WHERE`, `ORDER BY`, and `JOIN` columns, define explicit indexes (`UNIQUE INDEX` for natural keys like `slug`, `order_code`, `batch_code`; composite `INDEX` for admin filters like `(order_status, created_at DESC)` and `(channel, created_at DESC)`).
   - Document *why* each index exists (mapping 1-to-1 to a `(:Function)` in `backend-graph.cypher`).
4. **Concurrency & Transaction Boundaries:**
   - Specify which mutations MUST execute inside an atomic DB transaction (e.g. `createOrder` checking stock, decrementing stock, inserting `orders` + `order_items`).
5. **Save Output:**
   - Write `docs/db-schema.md` and, if implementing persistence in `src/db/`, generate `src/db/schema.ts` aligned 1-to-1 with `docs/db-schema.md`.
