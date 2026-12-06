"use client";

import { useCallback, useEffect, useState } from "react";
import type { McpConsoleStatus } from "@/types/domain";

export function AdminMcpConsoleIsland() {
  const [status, setStatus] = useState<McpConsoleStatus | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [rpcPayload, setRpcPayload] = useState(
    JSON.stringify(
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "list_products",
          arguments: { category: "Pad Mini 26x21" },
        },
      },
      null,
      2,
    ),
  );
  const [rpcResult, setRpcResult] = useState<string>("");
  const [testing, setTesting] = useState(false);

  const loadConsole = useCallback(async () => {
    const res = await fetch("/api/admin/mcp");
    const json = (await res.json()) as {
      ok: boolean;
      data?: McpConsoleStatus;
    };
    if (json.ok && json.data) {
      setStatus(json.data);
    }
  }, []);

  useEffect(() => {
    void loadConsole();
  }, [loadConsole]);

  async function handleSyncRag() {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const res = await fetch("/api/admin/rag/sync", { method: "POST" });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { upserted: number; deletedStale: number };
        error?: { code?: string; message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setSyncMsg(
          `LỖI HTTP ${res.status} (${json.error?.code ?? "SYNC_ERROR"}): ${json.error?.message ?? "Đồng bộ RAG thất bại."}`,
        );
        return;
      }
      setSyncMsg(
        `Đồng bộ thành công: cập nhật ${json.data.upserted} vector Gemini, dọn ${json.data.deletedStale} vector cũ.`,
      );
      await loadConsole();
    } finally {
      setSyncing(false);
    }
  }

  async function handleRunRpc() {
    setTesting(true);
    try {
      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: rpcPayload,
      });
      const json = await res.json();
      setRpcResult(JSON.stringify(json, null, 2));
      await loadConsole();
    } catch {
      setRpcResult("Lỗi khi gọi POST /api/mcp");
    } finally {
      setTesting(false);
    }
  }

  const rag = status?.ragStatus;

  return (
    <div className="space-y-8">
      <div className="bg-surface-container-lowest rounded-lg filigree-gold-border p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-headline-sm text-lg text-primary font-semibold">
              Gemini AI &amp; RAG Vector Index (`product_embeddings`)
            </h2>
            <p className="text-xs text-on-surface-variant">
              Tự động tạo embedding khi thêm/sửa sản phẩm và tự động xóa khi xóa/ẩn sản phẩm.
            </p>
          </div>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSyncRag()}
            className="px-4 py-2 rounded bg-primary text-surface-bright text-xs font-medium hover:bg-tertiary-container cursor-pointer disabled:opacity-50"
          >
            {syncing ? "Đang đồng bộ..." : "Đồng bộ RAG Embeddings ngay"}
          </button>
        </div>

        {syncMsg && (
          <div className="p-2.5 rounded bg-surface-container-low border border-outline-variant text-xs text-primary">
            {syncMsg}
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-3.5 rounded bg-surface-container-low border border-outline-variant/40">
            <p className="text-outline mb-1">GEMINI_API_KEY</p>
            <p
              className={`font-semibold ${
                rag?.geminiConfigured ? "text-emerald-800" : "text-error"
              }`}
            >
              {rag?.geminiConfigured
                ? "Đã cấu hình (Gemini Live)"
                : "THIẾU KEY (Chat AI & RAG bị khóa)"}
            </p>
          </div>
          <div className="p-3.5 rounded bg-surface-container-low border border-outline-variant/40">
            <p className="text-outline mb-1">Models</p>
            <p className="font-mono text-[11px] text-primary">
              {rag?.chatModel ?? "(chưa đặt)"} / {rag?.embeddingModel ?? "(chưa đặt)"}
            </p>
          </div>
          <div className="p-3.5 rounded bg-surface-container-low border border-outline-variant/40">
            <p className="text-outline mb-1">Gemini Vectors / Sản phẩm</p>
            <p className="font-semibold text-primary">
              {rag?.geminiEmbeddings ?? 0} / {rag?.totalActiveProducts ?? 0} active
            </p>
          </div>
          <div className="p-3.5 rounded bg-surface-container-low border border-outline-variant/40">
            <p className="text-outline mb-1">Trạng thái Index</p>
            <p className="font-semibold text-primary">
              {rag && rag.geminiEmbeddings >= rag.totalActiveProducts
                ? "Đã đồng bộ đầy đủ"
                : "Chưa đồng bộ đủ"}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-surface-container-lowest rounded-lg border border-outline-variant/40 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline-sm text-lg text-primary font-semibold">
              MCP Server Endpoint
            </h2>
            <span className="text-xs px-2.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
              Hoạt động
            </span>
          </div>
          <p className="font-mono text-xs bg-surface-container-low p-3 rounded border border-outline-variant/30">
            POST {status?.endpoint ?? "/api/mcp"} · {status?.protocol ?? "JSON-RPC 2.0"}
          </p>

          <div className="space-y-2">
            <h3 className="text-xs uppercase tracking-wider text-on-surface-variant font-semibold">
              Tools đã đăng ký ({status?.tools.length ?? 0})
            </h3>
            <div className="space-y-2">
              {(status?.tools ?? []).map((t) => (
                <div
                  key={t.name}
                  className="p-3 rounded bg-surface-container-low border border-outline-variant/30"
                >
                  <p className="font-mono text-xs font-semibold text-primary">
                    {t.name}
                  </p>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    {t.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 bg-surface-container-lowest rounded-lg border border-outline-variant/40 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline-sm text-lg text-primary font-semibold">
              Kiểm Thử JSON-RPC 2.0
            </h2>
            <button
              type="button"
              disabled={testing}
              onClick={handleRunRpc}
              className="px-4 py-1.5 rounded bg-primary text-surface-bright text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              {testing ? "Đang chạy..." : "Gửi Request"}
            </button>
          </div>
          <textarea
            rows={8}
            value={rpcPayload}
            onChange={(e) => setRpcPayload(e.target.value)}
            className="w-full font-mono text-xs p-3 rounded border border-outline-variant/60 bg-surface-container-low"
          />
          {rpcResult && (
            <pre className="max-h-56 overflow-auto font-mono text-[11px] p-3 rounded bg-primary-container text-primary-fixed">
              {rpcResult}
            </pre>
          )}
        </div>
      </div>

      <div className="bg-surface-container-lowest rounded-lg border border-outline-variant/40 overflow-hidden">
        <div className="px-5 py-4 border-b border-outline-variant/30">
          <h3 className="font-headline-sm text-base text-primary font-semibold">
            Lịch Sử Gọi MCP &amp; RAG Gần Đây
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-container-low border-b border-outline-variant/40">
              <tr>
                <th className="py-2.5 px-4">Tool / Method</th>
                <th className="py-2.5 px-4">Tóm tắt tham số</th>
                <th className="py-2.5 px-4">Trạng thái</th>
                <th className="py-2.5 px-4 text-right">Thời gian (ms)</th>
                <th className="py-2.5 px-4 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/30">
              {(status?.recentLogs ?? []).map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 px-4 font-mono font-medium text-primary">
                    {log.toolName}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-on-surface-variant max-w-md truncate">
                    {log.requestSummary}
                  </td>
                  <td className="py-2.5 px-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] ${
                        log.responseStatus === "OK"
                          ? "bg-emerald-50 text-emerald-800"
                          : "bg-error-container text-on-error-container"
                      }`}
                    >
                      {log.responseStatus}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono">
                    {log.durationMs}ms
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-outline">
                    {log.createdAt.slice(0, 19).replace("T", " ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
