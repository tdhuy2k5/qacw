"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, ShoppingBag, User, X } from "lucide-react";
import { useState } from "react";
import { useCart } from "@/hooks/useCart";
import { useSession } from "@/hooks/useSession";

const PUBLIC_NAV_ITEMS = [
  { label: "Trang chủ", href: "/" },
  { label: "Sản phẩm", href: "/#catalog" },
  { label: "Pad Custom", href: "/pad-custom" },
  { label: "Tư vấn AI", href: "/tu-van-ai" },
];

export function HeaderIsland() {
  const pathname = usePathname();
  const { totalItems, openCart } = useCart();
  const { session } = useSession();
  const [mobileOpen, setMobileOpen] = useState(false);

  const canAccessAdmin =
    session.authenticated &&
    (session.role === "ADMIN" || session.role === "STAFF");

  const navItems = canAccessAdmin
    ? [...PUBLIC_NAV_ITEMS, { label: "Quản trị", href: "/admin" }]
    : PUBLIC_NAV_ITEMS;

  function handleNavClick(
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string,
    closeMobile = false,
  ) {
    if (closeMobile) setMobileOpen(false);
    if (href === "/#catalog" && pathname === "/") {
      e.preventDefault();
      document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
      if (typeof window !== "undefined" && window.location.hash !== "#catalog") {
        window.history.replaceState(null, "", "/#catalog");
      }
    }
  }

  return (
    <header className="bg-background/95 sticky top-0 z-40 border-b border-outline-variant/30 backdrop-blur-md transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 flex items-center justify-between h-16 sm:h-20 lg:h-24">
        <Link href="/" className="flex flex-col group min-w-0">
          <span className="font-headline-md text-lg sm:text-xl lg:text-3xl text-primary tracking-wide font-normal leading-tight truncate">
            NULLH2O Gear
          </span>
          <span className="font-caption text-[10px] sm:text-[11px] lg:text-xs text-secondary/90 tracking-widest uppercase mt-0.5 font-medium truncate">
            Pad Chuột &amp; Phụ Kiện Desk Setup
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-7 lg:gap-9">
          {navItems.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : !item.href.includes("#") && pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={(e) => handleNavClick(e, item.href)}
                className={`text-sm tracking-wide py-1 border-b transition-all duration-200 ${
                  isActive
                    ? "text-primary font-semibold border-primary"
                    : "text-on-surface-variant hover:text-primary font-medium border-transparent hover:border-primary"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          <Link
            href="/tai-khoan"
            className={`hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs lg:text-sm tracking-wide border rounded transition-all duration-200 ${
              pathname.startsWith("/tai-khoan")
                ? "bg-primary text-surface-bright border-primary"
                : "text-primary hover:text-secondary border-outline-variant/60 hover:border-primary bg-surface-container-lowest/70"
            }`}
            title={
              session.authenticated
                ? "Quản lý tài khoản cá nhân"
                : "Đăng nhập hoặc đăng ký tài khoản"
            }
          >
            <User className="w-4 h-4 shrink-0" />
            <span className="max-w-[120px] truncate">
              {session.authenticated && session.displayName
                ? session.displayName
                : "Đăng nhập"}
            </span>
          </Link>

          <button
            type="button"
            onClick={openCart}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs lg:text-sm tracking-wide text-primary hover:text-secondary border border-outline-variant/60 hover:border-primary rounded transition-all duration-200 cursor-pointer bg-surface-container-lowest/70 whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span>
              <span className="hidden sm:inline">Giỏ hàng </span>
              <span className="sm:hidden">Giỏ </span>({totalItems})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 rounded border border-outline-variant/60 text-primary cursor-pointer"
            aria-label="Menu"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-outline-variant/30 bg-surface-container-lowest px-6 py-3 flex flex-col gap-2">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={(e) => handleNavClick(e, item.href, true)}
              className="py-2 text-sm text-primary border-b border-outline-variant/20"
            >
              {item.label}
            </Link>
          ))}
          <Link
            href="/tai-khoan"
            onClick={() => setMobileOpen(false)}
            className="py-2 text-sm font-medium text-primary inline-flex items-center gap-2"
          >
            <User className="w-4 h-4" />
            <span>
              {session.authenticated && session.displayName
                ? `Tài khoản: ${session.displayName}`
                : "Đăng nhập / Đăng ký"}
            </span>
          </Link>
        </div>
      )}
    </header>
  );
}
