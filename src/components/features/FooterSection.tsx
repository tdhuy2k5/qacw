import Link from "next/link";
import { DEFAULT_ZALO_HOTLINE, formatHotlineDisplay } from "@/lib/zalo";

export function FooterSection() {
  return (
    <footer className="bg-background border-t border-outline-variant/40 pt-16 pb-12">
      <div className="max-w-7xl mx-auto px-6 lg:px-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-12 lg:gap-16 mb-16">
          <div className="space-y-4">
            <h4 className="font-headline-sm text-lg text-primary font-normal">
              NULLH2O Gear
            </h4>
            <p className="font-body-sm text-xs text-on-surface-variant font-light leading-relaxed max-w-sm">
              Cửa hàng Pad chuột NULLH2O chính hãng — chống trượt, chống nước, bo viền bền đẹp từ bản gọn nhẹ 26x21cm đến Deskmat Gaming 90x40cm.
            </p>
          </div>

          <div className="space-y-4">
            <h4 className="text-xs uppercase tracking-widest text-primary font-medium">
              Danh Mục Pad Chuột
            </h4>
            <ul className="space-y-2.5 text-xs text-on-surface-variant font-light">
              <li>
                <Link href="/?category=Pad%20Mini#catalog" className="hover:text-primary transition-colors">
                  Pad Mini
                </Link>
              </li>
              <li>
                <Link href="/?category=Pad%20C%E1%BB%A1%20Trung%2045x40#catalog" className="hover:text-primary transition-colors">
                  Pad Cỡ Trung 45x40
                </Link>
              </li>
              <li>
                <Link href="/?category=Pad%20Deskmat%2080x30#catalog" className="hover:text-primary transition-colors">
                  Pad Deskmat 80x30
                </Link>
              </li>
              <li>
                <Link href="/pad-custom" className="hover:text-primary transition-colors">
                  Đặt Pad Chuột Custom
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-4">
            <h4 className="text-xs uppercase tracking-widest text-primary font-medium">
              Liên Hệ
            </h4>
            <div className="space-y-2 text-xs text-on-surface-variant font-light leading-relaxed">
              <p>Trường ĐH Công nghệ Thông tin – ĐHQG-HCM (UIT)</p>
              <p>Khu đô thị ĐHQG-HCM, Khu phố 9, P. Linh Xuân, TP. Hồ Chí Minh</p>
              <p className="pt-1 text-primary font-medium">
                Hotline / Zalo:{" "}
                <a
                  href={`https://zalo.me/${DEFAULT_ZALO_HOTLINE}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline"
                >
                  {formatHotlineDisplay(DEFAULT_ZALO_HOTLINE)}
                </a>
              </p>
            </div>
          </div>
        </div>

        <div className="pt-8 border-t border-outline-variant/30 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-outline">
          <p>© 2026 NULLH2O Gear. Bản quyền được bảo lưu.</p>
          <p>Pad chuột NULLH2O chính hãng — Chống nước · Bo viền · Đế cao su chống trượt</p>
        </div>
      </div>
    </footer>
  );
}
