import Link from "next/link";
import { CatalogExplorerIsland } from "@/components/features/CatalogExplorerIsland";
import { FooterSection } from "@/components/features/FooterSection";
import { HeaderIsland } from "@/components/features/HeaderIsland";
import { VideoShowcaseSection } from "@/components/features/VideoShowcaseSection";
import { listProducts } from "@/services/CatalogService";

export const dynamic = "force-dynamic";

const CATEGORY_CARDS = [
  {
    title: "Pad Mini (18×22 & 26×21 cm)",
    href: "/?category=Pad%20Mini#catalog",
    aspectRatio: "26 / 21",
    subtitle:
      "Pad Đen 18×22 cm (15.000 đ) & bộ sưu tập Mèo đen, Hổ cam, Corgi 26×21 cm (55.000 đ) — vải mịn bo viền, chống nước, chống trượt.",
    image: "/images/products/pad-meo-den.jpg",
  },
  {
    title: "Pad Custom Theo Yêu Cầu (20×20 & 24×20 cm)",
    href: "/pad-custom",
    aspectRatio: "24 / 20",
    subtitle:
      "In hình theo sở thích: 20×20 cm (55.000 đ) & 24×20 cm (60.000 đ) — hỗ trợ upload ảnh hoặc gửi link Google Drive chất lượng cao.",
    image: "/images/products/pad-corgi.jpg",
  },
];

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const sp = await searchParams;
  const activeCategory = sp.category ?? "all";
  const initialProducts = await listProducts({ category: activeCategory });

  return (
    <>
      <HeaderIsland />
      <main>
        <section className="max-w-7xl mx-auto px-6 lg:px-12 py-20 lg:py-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            <div className="lg:col-span-7 space-y-8">
              <h1 className="font-headline-lg text-3xl sm:text-4xl lg:text-5xl text-primary font-normal leading-[1.25] tracking-tight">
                NULLH2O Gear —{" "}
                <span className="italic font-normal">Pad Chuột Chống Nước</span>{" "}
                &amp; Desk Setup
              </h1>
              <p className="font-body-lg text-base lg:text-lg text-on-surface-variant font-light leading-relaxed max-w-xl">
                Bộ sưu tập Pad Mini NULLH2O (18×22 cm &amp; 26×21 cm) cùng dịch vụ Pad Custom theo sở thích (20×20 cm &amp; 24×20 cm) — chất liệu vải bo viền, chống trượt, chống nước, giảm ma sát, độ bền cao.
              </p>
              <div className="pt-2 flex flex-wrap gap-4">
                <Link
                  href="#catalog"
                  className="inline-flex items-center justify-center px-8 py-3.5 bg-primary text-surface-bright rounded text-sm tracking-wider font-medium hover:bg-tertiary-container transition-all duration-300"
                >
                  Khám Phá Bộ Sưu Tập
                </Link>
                <Link
                  href="/pad-custom"
                  className="inline-flex items-center justify-center px-6 py-3.5 border border-secondary/70 bg-secondary-fixed/40 hover:bg-secondary-fixed text-on-secondary-fixed rounded text-sm tracking-wider font-medium transition-all duration-300"
                >
                  Đặt Pad Custom
                </Link>
                <Link
                  href="/tu-van-ai"
                  className="inline-flex items-center justify-center px-6 py-3.5 border border-outline-variant hover:border-primary text-primary rounded text-sm tracking-wider font-medium transition-all duration-300"
                >
                  Tư Vấn Chọn Pad Theo Gu (AI)
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="relative w-full aspect-[26/21] overflow-hidden rounded border border-outline-variant/40 bg-surface-container-low shadow-sm">
                <img
                  alt="Bộ sưu tập Pad chuột NULLH2O Mèo đen, Hổ cam, Corgi"
                  src="/images/products/pad-corgi.jpg"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        <section className="max-w-7xl mx-auto px-6 lg:px-12 py-16 lg:py-24 border-t border-outline-variant/30">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
            {CATEGORY_CARDS.map((card) => (
              <Link key={card.title} href={card.href} className="group block">
                <div
                  style={{ aspectRatio: card.aspectRatio }}
                  className="relative w-full overflow-hidden rounded bg-surface-container-low mb-5 border border-outline-variant/30"
                >
                  <img
                    alt={card.title}
                    src={card.image}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <h3 className="font-headline-sm text-lg text-primary font-normal group-hover:text-secondary transition-colors mb-1.5">
                  {card.title}
                </h3>
                <p className="font-body-sm text-xs text-on-surface-variant font-light leading-relaxed">
                  {card.subtitle}
                </p>
              </Link>
            ))}
          </div>
        </section>

        <CatalogExplorerIsland
          initialProducts={initialProducts}
          initialCategory={activeCategory}
        />
        <VideoShowcaseSection />
      </main>
      <FooterSection />
    </>
  );
}
