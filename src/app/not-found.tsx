import Link from "next/link";
import { FooterSection } from "@/components/features/FooterSection";
import { HeaderIsland } from "@/components/features/HeaderIsland";

export default function NotFoundPage() {
  return (
    <>
      <HeaderIsland />
      <main className="max-w-2xl mx-auto px-6 py-24 text-center space-y-5">
        <p className="text-xs uppercase tracking-widest text-secondary font-semibold">
          404 — Không tìm thấy trang
        </p>
        <h1 className="font-headline-lg text-4xl text-primary font-normal">
          Sản Phẩm Hoặc Đường Dẫn Không Tồn Tại
        </h1>
        <p className="text-sm text-on-surface-variant">
          Quý khách vui lòng quay lại Trang chủ để tiếp tục khám phá bộ sưu tập Pad chuột &amp; Desk Setup tại NULLH2O Gear.
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex items-center px-6 py-3 rounded bg-primary text-surface-bright text-xs uppercase tracking-wider font-medium hover:bg-tertiary-container"
          >
            Về Trang Chủ
          </Link>
        </div>
      </main>
      <FooterSection />
    </>
  );
}
