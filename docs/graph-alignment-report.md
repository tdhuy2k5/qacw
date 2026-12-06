# Graph Alignment Report — 2026-11-17

## Summary
| Dimension | Result |
|---|---|
| [A] Existence | 🟢 PASS (0 issues) |
| [B] Role Parity | 🟢 PASS (0 issues) |
| [C] Input Contract | 🟢 PASS (0 issues) |
| [D] Orphan Functions | 🟡 WARN (1 internal boundary helper: `verifyAdminSession`) |
| [E] Schema & Hygiene | 🟢 PASS (0 issues) |

## Overall Gate
✅ **READY TO PROCEED** (`0` 🔴 blockers across 4 UI Nodes, 18 Backend Functions, 11 WorkflowSteps, and 23 UI Action Edges; verified by `scripts/verify-graphs.py`).

---

## [A] Existence Checks
All 23 UI edges in `system-graphs/graph-master.cypher` map cleanly to `(:Function)` nodes (`targetFunction`), `(:WorkflowStep)` (`cartAndOrdering_step_1`), or static `:UINode` routes (`Home`, `OrderLookup`, `AdminDashboard`).

## [B] Role Parity Checks
- Public storefront & lookup actions (`listProducts`, `getProductBySlug`, `verifyInspectionBatch`, `createOrder`, `lookupOrderPublic`, `buildZaloConsultationUrl`, `chatWithHerbalist`, `handleMcpJsonRpc`, `loginAdmin`, `logoutAdmin`) match `PUBLIC` on both UI and Backend.
- Admin operations (`getDashboardKpis`, `listAdminOrders`, `updateOrderStatus`, `exportOrdersCsv`, `listAdminProducts`, `upsertAdminProduct`, `getMcpConsoleStatus`) match `ADMIN` on both UI Islands/edges and Backend Functions.

## [C] Input Contract Checks
All `sends` contracts on `:MUTATES_STATE` and `:NAVIGATES_TO` edges match `(:Function).input` signatures 1:1.

## [D] Orphan Backend Functions
| Function | roles | Note |
|---|---|---|
| `verifyAdminSession` | `ADMIN` | Enforced internally via `[:DEPENDS_ON]` and server API route boundary; not directly triggered as a standalone UI button. |

## [E] Schema & Hygiene Findings
- Zero mid-file `;` in `backend-graph.cypher` and `graph-master.cypher`.
- Zero property drift on `:UINode` (`route`, `title`, `requiredRole`, `inPageStates`).
- Delegation Rule respected: all mutations originate on `:SharedIsland` nodes.
