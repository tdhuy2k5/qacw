"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { formatVnd } from "@/lib/format";
import { hasConfusableVoucherChars } from "@/lib/voucher-calc";
import type { VoucherDiscountType, VoucherItem } from "@/types/domain";

interface VoucherStats {
  total: number;
  available: number;
  used: number;
  inactive: number;
}

const EMPTY_FORM = {
  code: "",
  prefix: "NULLH2O",
  title: "",
  discountType: "FIXED" as VoucherDiscountType,
  discountValue: 15000,
  maxDiscountVnd: 60000,
  minOrderVnd: 50000,
  expiresAt: "",
  note: "",
};

function getVoucherStatusBadge(v: VoucherItem): {
  label: string;
  className: string;
} {
  if (v.isUsed) {
    return {
      label: v.usedOrderCode ? `Đã dùng (${v.usedOrderCode})` : "Đã sử dụng",
      className: "bg-slate-100 text-slate-700 border-slate-300",
    };
  }
  if (!v.isActive) {
    return {
      label: "Đang khóa",
      className: "bg-amber-50 text-amber-800 border-amber-200",
    };
  }
  if (v.expiresAt && Date.parse(v.expiresAt) < Date.now()) {
    return {
      label: "Hết hạn",
      className: "bg-red-50 text-red-700 border-red-200",
    };
  }
  return {
    label: "Khả dụng (1 lần)",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
  };
}

export function AdminVouchersIsland() {
  const [vouchers, setVouchers] = useState<VoucherItem[]>([]);
  const [stats, setStats] = useState<VoucherStats>({
    total: 0,
    available: 0,
    used: 0,
    inactive: 0,
  });
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
    createdCode?: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadVouchers = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (query.trim()) sp.set("query", query.trim());
      if (statusFilter !== "all") sp.set("status", statusFilter);
      const res = await fetch(`/api/admin/vouchers?${sp.toString()}`);
      const json = (await res.json()) as {
        ok: boolean;
        data?: { items: VoucherItem[]; stats: VoucherStats };
      };
      if (json.ok && json.data) {
        setVouchers(json.data.items);
        setStats(json.data.stats);
      }
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadVouchers();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadVouchers]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/vouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: form.code.trim() || undefined,
          prefix: form.prefix.trim() || "TSBC",
          title: form.title.trim() || undefined,
          discountType: form.discountType,
          discountValue: Number(form.discountValue),
          maxDiscountVnd:
            form.discountType === "PERCENT" && form.maxDiscountVnd > 0
              ? Number(form.maxDiscountVnd)
              : null,
          minOrderVnd: Math.max(0, Number(form.minOrderVnd) || 0),
          expiresAt: form.expiresAt || null,
          note: form.note.trim(),
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { voucher: VoucherItem };
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setFeedback({
          type: "error",
          text: json.error?.message || "Không thể tạo voucher.",
        });
        return;
      }

      const created = json.data.voucher;
      setFeedback({
        type: "success",
        text: `Đã sinh voucher ${created.code} (${created.title}) — chỉ sử dụng được 1 lần.`,
        createdCode: created.code,
      });
      setForm((prev) => ({ ...EMPTY_FORM, discountType: prev.discountType }));
      await loadVouchers();
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(v: VoucherItem) {
    setFeedback(null);
    const res = await fetch("/api/admin/vouchers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: v.id, isActive: !v.isActive }),
    });
    const json = (await res.json()) as {
      ok: boolean;
      error?: { message?: string };
    };
    if (!res.ok || !json.ok) {
      setFeedback({
        type: "error",
        text: json.error?.message || "Không thể cập nhật trạng thái voucher.",
      });
      return;
    }
    await loadVouchers();
  }

  async function handleDelete(v: VoucherItem) {
    setFeedback(null);
    const res = await fetch(`/api/admin/vouchers?id=${encodeURIComponent(v.id)}`, {
      method: "DELETE",
    });
    const json = (await res.json()) as {
      ok: boolean;
      error?: { message?: string };
    };
    if (!res.ok || !json.ok) {
      setFeedback({
        type: "error",
        text: json.error?.message || "Không thể xóa voucher.",
      });
      return;
    }
    setFeedback({
      type: "success",
      text: `Đã xóa voucher ${v.code}.`,
    });
    await loadVouchers();
  }

  function handleCopyCode(id: string, code: string) {
    if (typeof navigator === "undefined") return;
    navigator.clipboard.writeText(code).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    });
  }

  return (
    <div className="space-y-8">
      {/* KPI summary */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface-container-lowest p-5 rounded-lg border border-outline-variant/50">
          <div className="text-xs text-on-surface-variant uppercase tracking-wider mb-1">
            Tổng Voucher
          </div>
          <div className="font-headline-md text-3xl font-semibold text-primary">
            {stats.total}
          </div>
        </div>
        <div className="bg-surface-container-lowest p-5 rounded-lg border border-outline-variant/50">
          <div className="text-xs text-on-surface-variant uppercase tracking-wider mb-1">
            Khả dụng (1 lần)
          </div>
          <div className="font-headline-md text-3xl font-semibold text-emerald-700">
            {stats.available}
          </div>
        </div>
        <div className="bg-surface-container-lowest p-5 rounded-lg border border-outline-variant/50">
          <div className="text-xs text-on-surface-variant uppercase tracking-wider mb-1">
            Đã sử dụng
          </div>
          <div className="font-headline-md text-3xl font-semibold text-primary">
            {stats.used}
          </div>
        </div>
        <div className="bg-surface-container-lowest p-5 rounded-lg border border-outline-variant/50">
          <div className="text-xs text-on-surface-variant uppercase tracking-wider mb-1">
            Khóa / Hết hạn
          </div>
          <div className="font-headline-md text-3xl font-semibold text-outline">
            {stats.inactive}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Voucher List */}
        <div className="lg:col-span-8 bg-surface-container-lowest rounded-lg border border-outline-variant/40 overflow-hidden">
          <div className="px-5 py-4 border-b border-outline-variant/30 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-headline-sm text-lg text-primary font-semibold">
              Danh Sách Voucher ({vouchers.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm mã, tiêu đề, mã đơn..."
                className="px-3 py-1.5 text-xs rounded-lg border border-outline-variant/60 bg-surface-container-lowest focus:border-primary outline-none"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-lg border border-outline-variant/60 bg-surface-container-lowest outline-none"
              >
                <option value="all">Tất cả</option>
                <option value="available">Khả dụng</option>
                <option value="used">Đã sử dụng</option>
                <option value="inactive">Đang khóa</option>
                <option value="expired">Hết hạn</option>
              </select>
              <button
                type="button"
                onClick={() => void loadVouchers()}
                className="p-1.5 rounded-lg border border-outline-variant/60 text-primary hover:bg-surface-container cursor-pointer"
                aria-label="Làm mới"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-surface-container-low border-b border-outline-variant/40 text-on-surface-variant">
                <tr>
                  <th className="py-3 px-4">Mã Voucher</th>
                  <th className="py-3 px-4">Ưu đãi</th>
                  <th className="py-3 px-4">Đơn tối thiểu</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/30">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-outline">
                      Đang tải danh sách voucher...
                    </td>
                  </tr>
                ) : vouchers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-outline">
                      Chưa có voucher phù hợp bộ lọc.
                    </td>
                  </tr>
                ) : (
                  vouchers.map((v) => {
                    const badge = getVoucherStatusBadge(v);
                    return (
                      <tr key={v.id} className="hover:bg-surface-container/40">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-semibold text-primary">
                              {v.code}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyCode(v.id, v.code)}
                              className="p-1 rounded hover:bg-surface-container text-outline hover:text-primary cursor-pointer"
                              title="Sao chép mã"
                            >
                              {copiedId === v.id ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                          <div className="text-[11px] text-on-surface-variant line-clamp-1">
                            {v.title}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-medium text-primary whitespace-nowrap">
                          {v.discountType === "PERCENT" ? (
                            <>
                              Giảm {v.discountValue}%
                              {v.maxDiscountVnd ? (
                                <span className="block text-[11px] font-normal text-outline">
                                  Tối đa {formatVnd(v.maxDiscountVnd)}
                                </span>
                              ) : null}
                            </>
                          ) : (
                            `Giảm ${formatVnd(v.discountValue)}`
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {v.minOrderVnd > 0 ? formatVnd(v.minOrderVnd) : "Không giới hạn"}
                          {v.expiresAt && (
                            <span className="block text-[11px] text-outline">
                              HSD: {new Date(v.expiresAt).toLocaleDateString("vi-VN")}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-block text-[11px] px-2 py-0.5 rounded border font-medium ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                          {!v.isUsed && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleToggleActive(v)}
                                className="text-secondary hover:underline font-medium cursor-pointer"
                              >
                                {v.isActive ? "Khóa" : "Mở"}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDelete(v)}
                                className="inline-flex items-center gap-0.5 text-error hover:underline font-medium cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                Xóa
                              </button>
                            </>
                          )}
                          {v.isUsed && (
                            <span className="text-[11px] text-outline">Đã tiêu thụ</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Generate / Create Single-Use Voucher Form */}
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-4 bg-surface-container-lowest rounded-lg filigree-gold-border p-6 space-y-4"
        >
          <div>
            <h3 className="font-headline-sm text-lg text-primary font-semibold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-secondary" />
              <span>Tạo / Sinh Voucher Mới</span>
            </h3>
            <p className="text-[11px] text-on-surface-variant mt-1">
              Mỗi voucher được sinh ra chỉ áp dụng giảm giá <strong>1 lần duy nhất</strong> trên Web, Giỏ hàng và Trợ lý AI.
            </p>
          </div>

          {feedback && (
            <div
              className={`p-3 rounded text-xs space-y-1.5 border ${
                feedback.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                  : "bg-error-container border-red-200 text-on-error-container"
              }`}
            >
              <p>{feedback.text}</p>
              {feedback.createdCode && (
                <button
                  type="button"
                  onClick={() => handleCopyCode("latest", feedback.createdCode!)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-emerald-300 font-mono text-[11px] font-semibold text-emerald-800 cursor-pointer"
                >
                  {copiedId === "latest" ? (
                    <>
                      <Check className="w-3 h-3" />
                      Đã chép {feedback.createdCode}
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      Sao chép {feedback.createdCode}
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="text-on-surface-variant font-medium">
                Mã Voucher (để trống để tự sinh ngẫu nhiên)
              </span>
              <input
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="VD: NULLH2O-TET2026 (hoặc bỏ trống)"
                className="w-full px-3 py-2 rounded border border-outline-variant/60 font-mono uppercase"
              />
              {form.code.trim() && hasConfusableVoucherChars(form.code) ? (
                <span className="block text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                  Lưu ý: Mã có chứa ký tự dễ nhầm lẫn (0/O hoặc 1/I) — kiểm tra kỹ tránh nhầm NULLH2O (chữ O) với số 0.
                </span>
              ) : null}
            </label>

            {!form.code.trim() && (
              <label className="block space-y-1">
                <span className="text-on-surface-variant font-medium">Tiền tố tự sinh</span>
                <input
                  value={form.prefix}
                  onChange={(e) => setForm({ ...form, prefix: e.target.value.toUpperCase() })}
                  placeholder="TSBC"
                  className="w-full px-3 py-2 rounded border border-outline-variant/60 font-mono uppercase"
                />
              </label>
            )}

            <label className="block space-y-1">
              <span className="text-on-surface-variant font-medium">Tiêu đề hiển thị</span>
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Tự động điền theo mức giảm nếu bỏ trống"
                className="w-full px-3 py-2 rounded border border-outline-variant/60"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-on-surface-variant font-medium">Loại giảm giá</span>
                <select
                  value={form.discountType}
                  onChange={(e) => {
                    const nextType = e.target.value as VoucherDiscountType;
                    setForm({
                      ...form,
                      discountType: nextType,
                      discountValue: nextType === "PERCENT" ? 15 : 15000,
                    });
                  }}
                  className="w-full px-3 py-2 rounded border border-outline-variant/60"
                >
                  <option value="FIXED">Số tiền (VNĐ)</option>
                  <option value="PERCENT">Phần trăm (%)</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-on-surface-variant font-medium">
                  {form.discountType === "PERCENT" ? "Phần trăm (%)" : "Số tiền giảm (₫)"}
                </span>
                <input
                  required
                  type="number"
                  min={form.discountType === "PERCENT" ? 1 : 1000}
                  max={form.discountType === "PERCENT" ? 100 : undefined}
                  step={form.discountType === "PERCENT" ? 1 : 1000}
                  value={form.discountValue}
                  onChange={(e) =>
                    setForm({ ...form, discountValue: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 rounded border border-outline-variant/60"
                />
              </label>
            </div>

            {form.discountType === "PERCENT" && (
              <label className="block space-y-1">
                <span className="text-on-surface-variant font-medium">
                  Giảm tối đa (VNĐ · 0 = không giới hạn)
                </span>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={form.maxDiscountVnd}
                  onChange={(e) =>
                    setForm({ ...form, maxDiscountVnd: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 rounded border border-outline-variant/60"
                />
              </label>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-on-surface-variant font-medium">Đơn tối thiểu (₫)</span>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={form.minOrderVnd}
                  onChange={(e) =>
                    setForm({ ...form, minOrderVnd: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 rounded border border-outline-variant/60"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-on-surface-variant font-medium">Hạn dùng (tùy chọn)</span>
                <input
                  type="date"
                  value={form.expiresAt}
                  onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-outline-variant/60"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-on-surface-variant font-medium">Ghi chú nội bộ</span>
              <input
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                placeholder="VD: Phát tặng khách VIP tháng 12"
                className="w-full px-3 py-2 rounded border border-outline-variant/60"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded bg-primary text-surface-bright text-xs uppercase tracking-wider font-semibold hover:bg-tertiary-container cursor-pointer disabled:opacity-50"
          >
            {saving
              ? "Đang sinh voucher..."
              : form.code.trim()
                ? "Tạo Voucher Theo Mã"
                : "Sinh Mã Voucher Tự Động"}
          </button>
        </form>
      </div>
    </div>
  );
}
