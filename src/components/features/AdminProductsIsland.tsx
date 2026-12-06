"use client";

import { useCallback, useEffect, useState } from "react";
import { formatVnd } from "@/lib/format";
import type { ProductCategory, ProductSummary } from "@/types/domain";

const EMPTY_FORM = {
  id: "",
  slug: "",
  name: "",
  latinName: "",
  category: "Pad Mini 26x21" as ProductCategory,
  priceVnd: 55000,
  originalPriceVnd: 70000,
  weightLabel: "26x21(cm) · Vải",
  shortDesc: "",
  stock: 20,
  hasVideo: false,
  isActive: true,
};

export function AdminProductsIsland() {
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/products");
      const json = (await res.json()) as {
        ok: boolean;
        data?: { items: ProductSummary[] };
      };
      if (json.ok && json.data) {
        setProducts(json.data.items);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          id: form.id || undefined,
          originalPriceVnd: form.originalPriceVnd || null,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: {
          product: ProductSummary;
          ragSync?: { synced: boolean; error?: string };
        };
        error?: { message: string };
      };
      if (!res.ok || !json.ok) {
        setFeedback(json.error?.message || "Lưu sản phẩm thất bại.");
        return;
      }
      if (json.data?.ragSync && !json.data.ragSync.synced) {
        setFeedback(
          `Đã lưu sản phẩm vào SQLite, NHƯNG chưa tạo được RAG Embedding: ${json.data.ragSync.error}`,
        );
      } else {
        setFeedback("Đã lưu sản phẩm vào SQLite & đồng bộ Gemini RAG Embedding.");
      }
      setForm(EMPTY_FORM);
      await loadProducts();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(product: ProductSummary) {
    setFeedback(null);
    const res = await fetch(
      `/api/admin/products?id=${encodeURIComponent(product.id)}`,
      { method: "DELETE" },
    );
    const json = (await res.json()) as {
      ok: boolean;
      data?: { mode: string; removedEmbeddingRows: number };
      error?: { message: string };
    };
    if (!res.ok || !json.ok) {
      setFeedback(json.error?.message || "Không thể xóa sản phẩm (cần quyền ADMIN).");
      return;
    }
    setFeedback(
      json.data?.mode === "hard_deleted"
        ? `Đã xóa sản phẩm "${product.name}" và tự động gỡ ${json.data.removedEmbeddingRows} embedding khỏi RAG DB.`
        : `Sản phẩm đã có đơn hàng nên chuyển sang ngừng bán và đã gỡ ${json.data?.removedEmbeddingRows ?? 0} embedding khỏi RAG DB.`,
    );
    await loadProducts();
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-7 bg-surface-container-lowest rounded-lg border border-outline-variant/40 overflow-hidden">
        <div className="px-5 py-4 border-b border-outline-variant/30 flex items-center justify-between">
          <h2 className="font-headline-sm text-lg text-primary font-semibold">
            Kho Sản Phẩm ({products.length})
          </h2>
          <button
            type="button"
            onClick={() => setForm(EMPTY_FORM)}
            className="text-xs px-3 py-1.5 rounded border border-outline-variant hover:border-primary text-primary cursor-pointer"
          >
            + Thêm mới
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-surface-container-low border-b border-outline-variant/40 text-on-surface-variant">
              <tr>
                <th className="py-3 px-4">Sản phẩm</th>
                <th className="py-3 px-4">Danh mục</th>
                <th className="py-3 px-4 text-right">Giá VND</th>
                <th className="py-3 px-4 text-right">Tồn</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/30">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-outline">
                    Đang tải danh sách sản phẩm...
                  </td>
                </tr>
              ) : (
                products.map((p) => (
                  <tr
                    key={p.id}
                    className={`hover:bg-surface-container/40 ${!p.isActive ? "opacity-50" : ""}`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-medium text-primary">
                        {p.name}{" "}
                        {!p.isActive && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-container text-outline">
                            Ẩn
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-outline">
                        {p.slug}
                      </div>
                    </td>
                    <td className="py-3 px-4">{p.category}</td>
                    <td className="py-3 px-4 text-right font-medium">
                      {formatVnd(p.priceVnd)}
                    </td>
                    <td className="py-3 px-4 text-right">{p.stock}</td>
                    <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            id: p.id,
                            slug: p.slug,
                            name: p.name,
                            latinName: p.latinName,
                            category: p.category,
                            priceVnd: p.priceVnd,
                            originalPriceVnd: p.originalPriceVnd ?? 0,
                            weightLabel: p.weightLabel,
                            shortDesc: p.shortDesc,
                            stock: p.stock,
                            hasVideo: p.hasVideo,
                            isActive: p.isActive,
                          })
                        }
                        className="text-secondary hover:underline font-medium cursor-pointer"
                      >
                        Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(p)}
                        className="text-error hover:underline font-medium cursor-pointer"
                      >
                        Xóa
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="lg:col-span-5 bg-surface-container-lowest rounded-lg filigree-gold-border p-6 space-y-4"
      >
        <h3 className="font-headline-sm text-lg text-primary font-semibold">
          {form.id ? "Cập Nhật Sản Phẩm" : "Thêm Sản Phẩm Mới"}
        </h3>
        {feedback && (
          <div className="p-2.5 rounded bg-surface-container-low border border-outline-variant text-xs text-primary">
            {feedback}
          </div>
        )}

        <div className="space-y-3 text-xs">
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Tên sản phẩm *"
            className="w-full px-3 py-2 rounded border border-outline-variant/60"
          />
          <input
            required
            value={form.slug}
            onChange={(e) => setForm({ ...form, slug: e.target.value })}
            placeholder="Slug URL (vd: cao-ngua-bach-bac-kan) *"
            className="w-full px-3 py-2 rounded border border-outline-variant/60 font-mono"
          />
          <input
            value={form.latinName}
            onChange={(e) => setForm({ ...form, latinName: e.target.value })}
            placeholder="Tên Latin"
            className="w-full px-3 py-2 rounded border border-outline-variant/60"
          />
          <select
            value={form.category}
            onChange={(e) =>
              setForm({ ...form, category: e.target.value as ProductCategory })
            }
            className="w-full px-3 py-2 rounded border border-outline-variant/60"
          >
            <option value="Pad Mini 26x21">Pad Mini 26x21</option>
            <option value="Pad Cỡ Trung 45x40">Pad Cỡ Trung 45x40</option>
            <option value="Pad Deskmat 80x30">Pad Deskmat 80x30</option>
            <option value="Pad Gaming Pro 90x40">Pad Gaming Pro 90x40</option>
          </select>

          <div className="grid grid-cols-2 gap-3">
            <input
              required
              type="number"
              min={0}
              value={form.priceVnd}
              onChange={(e) =>
                setForm({ ...form, priceVnd: Number(e.target.value) })
              }
              placeholder="Giá bán VND"
              className="w-full px-3 py-2 rounded border border-outline-variant/60"
            />
            <input
              required
              type="number"
              min={0}
              value={form.stock}
              onChange={(e) =>
                setForm({ ...form, stock: Number(e.target.value) })
              }
              placeholder="Tồn kho"
              className="w-full px-3 py-2 rounded border border-outline-variant/60"
            />
          </div>

          <input
            value={form.weightLabel}
            onChange={(e) => setForm({ ...form, weightLabel: e.target.value })}
            placeholder="Quy cách khối lượng"
            className="w-full px-3 py-2 rounded border border-outline-variant/60"
          />

          <textarea
            rows={3}
            value={form.shortDesc}
            onChange={(e) => setForm({ ...form, shortDesc: e.target.value })}
            placeholder="Mô tả chi tiết sản phẩm"
            className="w-full px-3 py-2 rounded border border-outline-variant/60"
          />

          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.hasVideo}
                onChange={(e) => setForm({ ...form, hasVideo: e.target.checked })}
              />
              Có video thực tế
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              />
              Đang mở bán (tạo Embedding)
            </label>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-2.5 rounded bg-primary text-surface-bright text-xs uppercase tracking-wider font-semibold hover:bg-tertiary-container cursor-pointer disabled:opacity-50"
        >
          {saving ? "Đang lưu & đồng bộ Vector..." : "Lưu Sản Phẩm"}
        </button>
      </form>
    </div>
  );
}
