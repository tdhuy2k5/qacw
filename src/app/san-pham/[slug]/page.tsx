import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronDown, HelpCircle } from "lucide-react";
import { FooterSection } from "@/components/features/FooterSection";
import { HeaderIsland } from "@/components/features/HeaderIsland";
import { ProductGalleryIsland } from "@/components/features/ProductGalleryIsland";
import { ProductOrderPanelIsland } from "@/components/features/ProductOrderPanelIsland";
import { formatVnd } from "@/lib/format";
import { getProductBySlug } from "@/services/CatalogService";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let data;
  try {
    data = await getProductBySlug(slug);
  } catch {
    notFound();
  }

  const { product, relatedProducts } = data;

  return (
    <>
      <HeaderIsland />

      <section className="max-w-7xl mx-auto px-6 lg:px-12 pt-6 pb-2">
        <nav
          aria-label="Đường dẫn"
          className="flex items-center gap-2 text-xs text-outline"
        >
          <Link href="/" className="hover:text-primary transition-colors">
            Trang chủ
          </Link>
          <span>/</span>
          <Link href="/#catalog" className="hover:text-primary transition-colors">
            {product.category}
          </Link>
          <span>/</span>
          <span className="text-on-surface font-medium">{product.name}</span>
        </nav>
      </section>

      <main className="max-w-7xl mx-auto px-6 lg:px-12 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <ProductGalleryIsland
            productName={product.name}
            images={product.galleryImages.length > 0 ? product.galleryImages : [product.primaryImage]}
            weightLabel={product.weightLabel}
            videoUrl={product.videoUrl}
            videoTitle={product.videoTitle}
          />
          <ProductOrderPanelIsland product={product} />
        </div>
      </main>

      {(product.specs.length > 0 || product.details.length > 0) && (
        <section className="max-w-7xl mx-auto px-6 lg:px-12 py-12 border-t border-outline-variant/30">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-6 space-y-6">
              <h2 className="font-headline-sm text-2xl text-primary font-semibold">
                Bảng Quy Chuẩn Dược Tính
              </h2>
              <dl className="divide-y divide-outline-variant/20 text-sm">
                {product.specs.map((spec) => (
                  <div
                    key={spec.label}
                    className="py-3.5 flex justify-between gap-4"
                  >
                    <dt className="text-outline font-medium">{spec.label}</dt>
                    <dd className="text-on-surface text-right">{spec.value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="lg:col-span-6 space-y-4">
              <h2 className="font-headline-sm text-2xl text-primary font-semibold mb-6">
                Thông Tin Chi Tiết
              </h2>
              {product.details.map((section) => (
                <details
                  key={section.title}
                  open={section.defaultOpen}
                  className="group border-b border-outline-variant/30 pb-4 transition-all"
                >
                  <summary className="flex justify-between items-center font-medium text-primary cursor-pointer list-none py-1">
                    <span className="text-[15px]">{section.title}</span>
                    <ChevronDown className="w-4 h-4 text-outline transition-transform duration-200 group-open:rotate-180" />
                  </summary>
                  <p className="mt-3 text-on-surface-variant text-sm leading-relaxed">
                    {section.content}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>
      )}

      {product.faqs.length > 0 && (
        <section className="max-w-7xl mx-auto px-6 lg:px-12 py-10">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <span className="text-xs uppercase tracking-widest text-secondary font-semibold block">
              Giải đáp kỹ thuật
            </span>
            <h2 className="font-headline-md text-3xl text-primary mt-1 font-medium">
              Câu Hỏi Thường Gặp
            </h2>
            <p className="text-xs text-outline mt-2">
              Những thắc mắc phổ biến từ khách hàng được đội ngũ NULLH2O Gear giải đáp
            </p>
          </div>

          <div className="max-w-3xl mx-auto space-y-4">
            {product.faqs.map((faq) => (
              <details
                key={faq.question}
                open={faq.defaultOpen}
                className="group bg-surface-container-lowest rounded-lg filigree-gold-border p-4 transition-all"
              >
                <summary className="flex justify-between items-center font-semibold text-primary cursor-pointer list-none">
                  <span className="flex items-center gap-2 text-sm">
                    <HelpCircle className="w-4 h-4 text-secondary shrink-0" />
                    {faq.question}
                  </span>
                  <ChevronDown className="w-4 h-4 text-outline transition-transform duration-200 group-open:rotate-180 shrink-0" />
                </summary>
                <p className="mt-3 text-on-surface-variant text-sm leading-relaxed border-t border-outline-variant/30 pt-3">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </section>
      )}

      {relatedProducts.length > 0 && (
        <section className="max-w-7xl mx-auto px-6 lg:px-12 py-12 border-t border-outline-variant/30">
          <div className="flex items-baseline justify-between mb-8">
            <h2 className="font-headline-sm text-2xl text-primary font-semibold">
              Sản Phẩm Tương Tự
            </h2>
            <Link
              href="/#catalog"
              className="text-outline hover:text-primary text-xs uppercase tracking-wider transition-colors"
            >
              Xem tất cả →
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {relatedProducts.map((rel) => (
              <Link
                key={rel.id}
                href={`/san-pham/${rel.slug}`}
                className="group block space-y-3"
              >
                <div className="aspect-square rounded bg-surface-container-low overflow-hidden border border-outline-variant/20">
                  <img
                    alt={rel.name}
                    src={rel.primaryImage}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="space-y-1">
                  <h3 className="font-headline-sm text-base text-primary font-medium group-hover:underline">
                    {rel.name}
                  </h3>
                  <p className="text-sm text-on-surface">
                    {formatVnd(rel.priceVnd)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <FooterSection />
    </>
  );
}
