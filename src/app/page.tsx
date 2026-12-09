import Link from "next/link";
import { CatalogExplorerIsland } from "@/components/features/CatalogExplorerIsland";
import { FooterSection } from "@/components/features/FooterSection";
import { HeaderIsland } from "@/components/features/HeaderIsland";
import { VideoShowcaseSection } from "@/components/features/VideoShowcaseSection";
import { listProducts } from "@/services/CatalogService";

export const dynamic = "force-dynamic";

const CATEGORY_CARDS = [
  {
    title: "Pad Mini Gọn Nhẹ 26x21",
    categoryValue: "Pad Mini 26x21",
    subtitle: "Mẫu gốc NULLH2O 55.000 đ — Mèo đen, Hổ cam, Corgi chống nước",
    image: "/images/products/pad-meo-den.jpg",
  },
  {
    title: "Pad Cỡ Trung 45x40",
    categoryValue: "Pad Cỡ Trung 45x40",
    subtitle: "Không gian rộng rãi cho văn phòng, thiết kế & gaming FPS",
    image: "/images/products/pad-ho-cam.jpg",
  },
  {
    title: "Deskmat Trải Bàn 80x30",
    categoryValue: "Pad Deskmat 80x30",
    subtitle: "Phủ trọn bàn phím cơ & chuột, chống trượt êm ái góc làm việc",
    image: "/images/products/pad-corgi.jpg",
  },
  {
    title: "Pad Gaming Pro 90x40",
    categoryValue: "Pad Gaming Pro 90x40",
    subtitle: "Dày 4.5–5mm siêu êm, phủ nano chống nước chuẩn eSports",
    image: "/images/products/pad-meo-den.jpg",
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
                Bộ sưu tập Pad Mèo đen, Pad Hổ cam, Pad Corgi thương hiệu NULLH2O — bo viền bền đẹp, chống trượt, chống bẩn cùng nhiều phiên bản kích cỡ &amp; mức giá để so sánh.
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
              <div className="relative w-full aspect-[4/3] sm:aspect-square overflow-hidden rounded border border-outline-variant/40 bg-surface-container-low shadow-sm">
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {CATEGORY_CARDS.map((card) => (
              <Link
                key={card.title}
                href={`/?category=${encodeURIComponent(card.categoryValue)}#catalog`}
                className="group block"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded bg-surface-container-low mb-5 border border-outline-variant/30">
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
