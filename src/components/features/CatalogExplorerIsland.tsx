"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { formatVnd } from "@/lib/format";
import type { ProductSummary } from "@/types/domain";

const CATEGORIES = [
  { label: "Tất Cả", value: "all" },
  { label: "Pad Mini", value: "Pad Mini" },
];

export function CatalogExplorerIsland({
  initialProducts,
  initialCategory = "all",
}: {
  initialProducts: ProductSummary[];
  initialCategory?: string;
}) {
  const { addItem } = useCart();
  const [products, setProducts] = useState<ProductSummary[]>(initialProducts);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(initialCategory || "all");
  const [videoOnly, setVideoOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  useEffect(() => {
    if (initialCategory && initialCategory !== category && !hasInteracted) {
      setCategory(initialCategory);
      setHasInteracted(true);
    }
  }, [initialCategory, category, hasInteracted]);

  useEffect(() => {
    if (!hasInteracted) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const sp = new URLSearchParams();
        if (query.trim()) sp.set("query", query.trim());
        if (category !== "all") sp.set("category", category);
        if (videoOnly) sp.set("videoOnly", "true");
        const res = await fetch(`/api/products?${sp.toString()}`, {
          signal: controller.signal,
        });
        const json = (await res.json()) as {
          ok: boolean;
          data?: { items: ProductSummary[] };
        };
        if (json.ok && json.data) {
          setProducts(json.data.items);
        }
      } catch {
        // Ignore aborted fetch
      } finally {
        setLoading(false);
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, category, videoOnly, hasInteracted]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.hash.startsWith("#catalog")) {
      if (window.location.hash !== "#catalog") {
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}#catalog`,
        );
      }
      document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
    }
  }, []);

  return (
    <section
      className="scroll-mt-24 py-12 sm:py-20 lg:py-28 border-t border-outline-variant/30"
      id="catalog"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12">
        <div className="max-w-2xl mb-12">
          <h2 className="font-headline-lg text-3xl lg:text-4xl text-primary font-normal mb-3">
            Bộ Sưu Tập Pad Chuột
          </h2>
          <p className="font-body-md text-sm text-on-surface-variant font-light">
            Tuyển tập lót chuột NULLH2O chính hãng — vải mịn bo viền, chống nước, đế cao su chống trượt.
          </p>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-8 border-b border-outline-variant/30 mb-12">
          <div className="w-full lg:w-80 relative">
            <input
              value={query}
              onChange={(e) => {
                setHasInteracted(true);
                setQuery(e.target.value);
              }}
              className="w-full px-4 pr-10 py-2.5 bg-surface-container-lowest rounded border border-outline-variant/50 focus:border-primary focus:ring-0 text-sm text-on-surface placeholder:text-outline/70 outline-none transition-all"
              placeholder="Tìm kiếm pad chuột..."
              type="text"
            />
            {loading && (
              <Loader2 className="w-4 h-4 animate-spin text-primary absolute right-3 top-1/2 -translate-y-1/2" />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 lg:gap-6 justify-between lg:justify-end">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {CATEGORIES.map((cat) => {
                const active = category === cat.value;
                return (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => {
                      setHasInteracted(true);
                      setCategory(cat.value);
                    }}
                    className={`px-4 py-1.5 rounded-full text-xs tracking-wide whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? "font-medium bg-primary text-surface-bright"
                        : "font-normal text-on-surface-variant hover:text-primary bg-surface-container-low/60"
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <label className="flex items-center gap-2 cursor-pointer select-none pl-1">
              <input
                checked={videoOnly}
                onChange={(e) => {
                  setHasInteracted(true);
                  setVideoOnly(e.target.checked);
                }}
                className="rounded border-outline-variant text-primary focus:ring-0 w-3.5 h-3.5"
                type="checkbox"
              />
              <span className="text-xs text-on-surface-variant">
                Chỉ xem có Video
              </span>
            </label>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10">
            {[1, 2, 3, 4].map((idx) => (
              <div key={idx} className="animate-pulse space-y-3">
                <div className="aspect-square bg-surface-container rounded" />
                <div className="h-4 bg-surface-container rounded w-3/4" />
                <div className="h-4 bg-surface-container rounded w-1/3" />
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="py-16 text-center bg-surface-container-low rounded border border-outline-variant/30">
            <p className="font-headline-sm text-lg text-primary mb-2">
              Không tìm thấy sản phẩm phù hợp
            </p>
            <p className="text-xs text-on-surface-variant mb-5">
              Vui lòng thử từ khóa khác hoặc đặt lại bộ lọc danh mục.
            </p>
            <button
              type="button"
              onClick={() => {
                setHasInteracted(true);
                setQuery("");
                setCategory("all");
                setVideoOnly(false);
              }}
              className="px-5 py-2 rounded bg-primary text-surface-bright text-xs cursor-pointer"
            >
              Xem tất cả sản phẩm
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-8 lg:gap-10">
            {products.map((product) => (
              <div key={product.id} className="group flex flex-col justify-between">
                <div>
                  <Link
                    href={`/san-pham/${product.slug}`}
                    className="block relative aspect-[26/21] w-full bg-surface-container-low rounded overflow-hidden border border-outline-variant/30 mb-4"
                  >
                    <img
                      alt={product.name}
                      src={product.primaryImage}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    {product.hasVideo && (
                      <span className="absolute top-2.5 left-2.5 bg-background/90 backdrop-blur-sm text-primary text-[10px] px-2 py-0.5 rounded tracking-wide border border-outline-variant/30">
                        Video
                      </span>
                    )}
                    {product.stock <= 0 && (
                      <span className="absolute top-2.5 right-2.5 bg-error text-on-error text-[10px] px-2 py-0.5 rounded">
                        Hết hàng
                      </span>
                    )}
                  </Link>
                  <Link href={`/san-pham/${product.slug}`} className="block">
                    <h3 className="font-headline-sm text-base text-primary font-normal group-hover:text-secondary transition-colors mb-0.5">
                      {product.name}
                    </h3>
                    <p className="text-[11px] text-outline">{product.weightLabel}</p>
                  </Link>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <p className="text-xs sm:text-sm font-medium text-primary">
                    {formatVnd(product.priceVnd)}
                  </p>
                  <button
                    type="button"
                    disabled={product.stock <= 0}
                    onClick={() =>
                      addItem({
                        productId: product.id,
                        slug: product.slug,
                        name: product.name,
                        priceVnd: product.priceVnd,
                        weightLabel: product.weightLabel,
                        primaryImage: product.primaryImage,
                      })
                    }
                    className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded border border-outline-variant/60 hover:border-primary hover:bg-primary hover:text-surface-bright text-primary transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3 h-3" />
                    Thêm giỏ
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
