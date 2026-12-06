"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { formatVnd } from "@/lib/format";
import type { AgentCreditTransaction } from "@/types/domain";

interface CreditAccountItem {
  userId: string;
  username: string;
  displayName: string;
  role: string;
  balanceVnd: number;
  hasWallet: boolean;
  updatedAt: string | null;
  recentTransactions: AgentCreditTransaction[];
}

export function AdminCreditIsland() {
  const [accounts, setAccounts] = useState<CreditAccountItem[]>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [amountVnd, setAmountVnd] = useState(2000000);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/credit");
      const json = (await res.json()) as {
        ok: boolean;
        data?: { accounts: CreditAccountItem[] };
        error?: { message?: string };
      };
      if (json.ok && json.data) {
        const loaded = json.data.accounts;
        setAccounts(loaded);
        setSelectedUserId((prev) =>
          loaded.some((a) => a.userId === prev) ? prev : (loaded[0]?.userId ?? ""),
        );
      } else if (json.error?.message) {
        setFeedback({ type: "error", text: json.error.message });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  async function handleGrant(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/credit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: selectedUserId,
          amountVnd: Number(amountVnd),
          note: note.trim() || undefined,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { wallet: { userId: string; balanceVnd: number } };
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setFeedback({
          type: "error",
          text: json.error?.message || "Cấp Credit thất bại.",
        });
        return;
      }

      const target = accounts.find((a) => a.userId === selectedUserId);
      setFeedback({
        type: "success",
        text: `Đã cấp +${formatVnd(Number(amountVnd))} cho ${
          target?.displayName ?? selectedUserId
        }. Số dư mới: ${formatVnd(json.data.wallet.balanceVnd)}.`,
      });
      setNote("");
      await loadAccounts();
    } finally {
      setSaving(false);
    }
  }

  const selectedAccount =
    accounts.find((a) => a.userId === selectedUserId) ?? accounts[0] ?? null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left: Accounts & Recent Credit Ledger */}
      <div className="lg:col-span-7 space-y-6">
        <div className="bg-surface-container-lowest rounded-lg border border-outline-variant/40 overflow-hidden">
          <div className="px-5 py-4 border-b border-outline-variant/30 flex items-center justify-between">
            <div>
              <h2 className="font-headline-sm text-lg text-primary font-semibold">
                Danh Sách Ví Credit Người Dùng ({accounts.length})
              </h2>
              <p className="text-[11px] text-on-surface-variant">
                Chỉ Quản trị viên có quyền cấp phát Credit cho khách hàng.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadAccounts()}
              className="p-1.5 rounded-lg border border-outline-variant/60 text-primary hover:bg-surface-container cursor-pointer"
              aria-label="Làm mới"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-surface-container-low border-b border-outline-variant/40 text-on-surface-variant">
                <tr>
                  <th className="py-3 px-4">Người dùng</th>
                  <th className="py-3 px-4">Vai trò</th>
                  <th className="py-3 px-4 text-right">Số dư Ví Credit</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/30">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-outline">
                      Đang tải danh sách ví Credit...
                    </td>
                  </tr>
                ) : (
                  accounts.map((acc) => {
                    const isSelected = acc.userId === selectedUserId;
                    return (
                      <tr
                        key={acc.userId}
                        className={
                          isSelected
                            ? "bg-secondary-fixed/25"
                            : "hover:bg-surface-container/40"
                        }
                      >
                        <td className="py-3 px-4">
                          <div className="font-medium text-primary">{acc.displayName}</div>
                          <div className="font-mono text-[11px] text-outline">
                            {acc.username} · {acc.userId}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded bg-surface-container text-[11px] font-medium text-primary">
                            {acc.role}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-primary whitespace-nowrap">
                          {formatVnd(acc.balanceVnd)}
                          {!acc.hasWallet && (
                            <span className="block text-[10px] font-normal text-outline">
                              Mặc định khởi tạo
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedUserId(acc.userId)}
                            className="text-secondary hover:underline font-medium cursor-pointer"
                          >
                            {isSelected ? "Đang chọn" : "Chọn cấp Credit"}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Selected Account Ledger */}
        {selectedAccount && (
          <div className="bg-surface-container-lowest rounded-lg border border-outline-variant/40 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-outline-variant/30 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-primary">
                Lịch sử giao dịch: {selectedAccount.displayName}
              </h3>
              <span className="text-xs font-semibold text-emerald-700">
                Số dư: {formatVnd(selectedAccount.balanceVnd)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-container-low border-b border-outline-variant/30 text-on-surface-variant">
                  <tr>
                    <th className="py-2.5 px-4">Loại</th>
                    <th className="py-2.5 px-4">Số tiền</th>
                    <th className="py-2.5 px-4">Số dư sau</th>
                    <th className="py-2.5 px-4">Ghi chú</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/25">
                  {selectedAccount.recentTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-outline">
                        Chưa có giao dịch phát sinh.
                      </td>
                    </tr>
                  ) : (
                    selectedAccount.recentTransactions.map((tx) => {
                      const isPositive = tx.type === "TOPUP" || tx.type === "REFUND";
                      return (
                        <tr key={tx.id}>
                          <td className="py-2.5 px-4 font-mono text-[11px]">{tx.type}</td>
                          <td
                            className={`py-2.5 px-4 font-semibold whitespace-nowrap ${
                              isPositive ? "text-emerald-700" : "text-red-700"
                            }`}
                          >
                            {isPositive ? "+" : "-"}
                            {formatVnd(Math.abs(tx.amountVnd))}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            {formatVnd(tx.balanceAfterVnd)}
                          </td>
                          <td className="py-2.5 px-4 text-on-surface-variant">{tx.note}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Right: Grant Credit Form */}
      <form
        onSubmit={handleGrant}
        className="lg:col-span-5 bg-surface-container-lowest rounded-lg filigree-gold-border p-6 space-y-4"
      >
        <div>
          <h3 className="font-headline-sm text-lg text-primary font-semibold">
            Cấp Credit Cho Người Dùng
          </h3>
          <p className="text-[11px] text-on-surface-variant mt-1">
            Số dư Credit dùng để thanh toán tức thì trong Agent Commerce (hỗ trợ cả tài khoản khách và ví Khách vãng lai mặc định).
          </p>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded text-xs border ${
              feedback.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-error-container border-red-200 text-on-error-container"
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="font-medium text-on-surface-variant">Tài khoản nhận Credit</span>
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="w-full px-3 py-2 rounded border border-outline-variant/60"
            >
              {accounts.map((acc) => (
                <option key={acc.userId} value={acc.userId}>
                  {acc.displayName} ({acc.username}) — {formatVnd(acc.balanceVnd)}
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-1.5">
            <span className="block font-medium text-on-surface-variant">Chọn nhanh mức cấp</span>
            <div className="flex flex-wrap gap-2">
              {[500000, 1000000, 2000000, 5000000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmountVnd(preset)}
                  className={`px-3 py-1.5 rounded border text-xs font-medium cursor-pointer transition-colors ${
                    amountVnd === preset
                      ? "bg-primary text-surface-bright border-primary"
                      : "border-outline-variant text-primary hover:border-primary"
                  }`}
                >
                  +{formatVnd(preset)}
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-1">
            <span className="font-medium text-on-surface-variant">Số tiền Credit cấp (VNĐ)</span>
            <input
              required
              type="number"
              min={10000}
              step={10000}
              value={amountVnd}
              onChange={(e) => setAmountVnd(Number(e.target.value) || 0)}
              className="w-full px-3 py-2 rounded border border-outline-variant/60"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-on-surface-variant">Ghi chú cấp Credit</span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="VD: Cấp hạn mức mua sắm tháng 12"
              className="w-full px-3 py-2 rounded border border-outline-variant/60"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-2.5 rounded bg-primary text-surface-bright text-xs uppercase tracking-wider font-semibold hover:bg-tertiary-container cursor-pointer disabled:opacity-50"
        >
          {saving ? "Đang cấp Credit..." : "Cấp Credit Ngay"}
        </button>
      </form>
    </div>
  );
}
