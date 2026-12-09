"use client";

import { useCallback, useEffect, useState } from "react";
import { Eye, EyeOff, Loader2, X } from "lucide-react";
import { formatVnd } from "@/lib/format";
import type { AdminCustomPadOrderItem, CustomPadOrderStatus } from "@/types/domain";

const STATUS_OPTIONS: Array<{ value: CustomPadOrderStatus; label: string }> = [
  { value: "new", label: "Mới tiếp nhận" },
  { value: "quoted", label: "Đã báo giá" },
  { value: "confirmed", label: "Khách đã chốt" },
  { value: "printing", label: "Đang in" },
  { value: "completed", label: "Hoàn thành" },
  { value: "cancelled", label: "Đã hủy" },
];

export function AdminCustomPadsIsland() {
  const [items, setItems] = useState<AdminCustomPadOrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<AdminCustomPadOrderItem | null>(null);
  const [quoteDrafts, setQuoteDrafts] = useState<Record<string, string>>({});

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/custom-pads", { cache: "no-store" });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { items: AdminCustomPadOrderItem[] };
      };
      if (res.ok && json.ok && json.data) {
        setItems(json.data.items);
        const drafts: Record<string, string> = {};
        for (const item of json.data.items) {
          drafts[item.id] =
            item.quotedPriceVnd != null ? String(item.quotedPriceVnd) : "";
        }
        setQuoteDrafts(drafts);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  async function patchItem(
    customPadId: string,
    payload: {
      status?: CustomPadOrderStatus;
      quotedPriceVnd?: number | null;
      isPublic?: boolean;
    },
  ) {
    setSavingId(customPadId);
    try {
      const res = await fetch("/api/admin/custom-pads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customPadId, ...payload }),
      });
      if (res.ok) {
        await loadItems();
      }
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline-sm text-xl font-semibold text-primary">
            Đơn Đặt Pad Custom (Bảng Riêng)
          </h2>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Tách biệt hoàn toàn khỏi đơn sản phẩm sẵn. Admin xem ảnh in, báo giá tùy chọn và quản lý hiển thị cộng đồng tại đây.
          </p>
        </div>
        <span className="text-xs px-3 py-1 rounded-full bg-surface-container-low border border-outline-variant/40 text-primary font-medium">
          Tổng: {items.length} yêu cầu
        </span>
      </div>

      <div className="bg-surface-container-lowest rounded-lg border border-outline-variant/40 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-surface-container-low border-b border-outline-variant/40 text-xs font-semibold text-on-surface-variant">
              <tr>
                <th className="py-3 px-4">Mã YC</th>
                <th className="py-3 px-4">Khách hàng</th>
                <th className="py-3 px-4">Kích thước &amp; Ảnh in</th>
                <th className="py-3 px-4">Báo giá (VND)</th>
                <th className="py-3 px-4">Trạng thái</th>
                <th className="py-3 px-4">Cộng đồng</th>
                <th className="py-3 px-4 text-right">Liên hệ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/30">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-outline">
                    <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                    Đang tải danh sách đơn custom...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-outline">
                    Chưa có yêu cầu đặt Pad Custom nào.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="hover:bg-surface-container/50">
                    <td className="py-3 px-4 font-mono text-xs font-medium text-primary whitespace-nowrap">
                      {item.requestCode}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-medium text-primary">{item.customerName}</div>
                      <div className="text-on-surface-variant">{item.customerPhone}</div>
                      <div className="text-[11px] text-outline max-w-[200px] truncate">
                        {item.shippingAddress}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded border border-outline-variant/60 hover:border-primary bg-surface-container-low cursor-pointer"
                      >
                        <img
                          src={item.imageData}
                          alt={item.sizeLabel}
                          className="w-9 h-6 rounded object-cover border border-outline-variant/40"
                        />
                        <span className="font-mono font-semibold text-primary">
                          {item.sizeLabel}
                        </span>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          placeholder="Chờ báo giá"
                          value={quoteDrafts[item.id] ?? ""}
                          onChange={(e) =>
                            setQuoteDrafts((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          className="w-28 px-2 py-1 text-xs rounded border border-outline-variant/60 bg-surface-container-lowest"
                        />
                        <button
                          type="button"
                          disabled={savingId === item.id}
                          onClick={() => {
                            const raw = (quoteDrafts[item.id] ?? "").trim();
                            const val = raw === "" ? null : Number(raw);
                            void patchItem(item.id, { quotedPriceVnd: val });
                          }}
                          className="px-2 py-1 rounded bg-primary text-surface-bright text-[11px] cursor-pointer disabled:opacity-50"
                        >
                          Lưu
                        </button>
                      </div>
                      {item.quotedPriceVnd != null && (
                        <div className="text-[11px] text-emerald-700 mt-0.5">
                          Đã báo: {formatVnd(item.quotedPriceVnd)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        disabled={savingId === item.id}
                        value={item.status}
                        onChange={(e) =>
                          void patchItem(item.id, {
                            status: e.target.value as CustomPadOrderStatus,
                          })
                        }
                        className="text-xs rounded border border-outline-variant/60 bg-surface-container-lowest px-2 py-1"
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        disabled={savingId === item.id}
                        onClick={() =>
                          void patchItem(item.id, { isPublic: !item.isPublic })
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs border cursor-pointer disabled:opacity-50 ${
                          item.isPublic
                            ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                            : "border-outline-variant bg-surface-container-low text-outline"
                        }`}
                      >
                        {item.isPublic ? (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            Đang hiện ({item.copiesCount})
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            Đã ẩn
                          </>
                        )}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <a
                        href={`https://zalo.me/${item.customerPhone}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-medium text-secondary hover:underline"
                      >
                        Nhắn Zalo
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {previewItem && (
        <div className="fixed inset-0 z-50 bg-tertiary/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest max-w-lg w-full rounded-lg filigree-gold-border shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant/30 bg-surface-container-low flex items-center justify-between">
              <div>
                <h3 className="font-headline-sm text-base text-primary font-semibold">
                  File In · {previewItem.requestCode}
                </h3>
                <p className="text-xs text-on-surface-variant">
                  {previewItem.customerName} · {previewItem.sizeLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="p-1 text-outline hover:text-primary cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="rounded-lg bg-[#161e19] p-3 border border-outline-variant/40">
                <img
                  src={previewItem.imageData}
                  alt={previewItem.requestCode}
                  className="w-full max-h-80 object-contain rounded"
                />
              </div>
              {previewItem.note && (
                <p className="text-xs text-on-surface-variant bg-surface-container-low p-2.5 rounded border border-outline-variant/30">
                  Ghi chú: {previewItem.note}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
