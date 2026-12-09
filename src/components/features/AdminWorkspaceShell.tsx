"use client";

import Link from "next/link";
import { useState } from "react";
import { AdminAuthGateIsland } from "@/components/features/AdminAuthGateIsland";
import { AdminCreditIsland } from "@/components/features/AdminCreditIsland";
import { AdminCustomPadsIsland } from "@/components/features/AdminCustomPadsIsland";
import { AdminMcpConsoleIsland } from "@/components/features/AdminMcpConsoleIsland";
import { AdminOrdersIsland } from "@/components/features/AdminOrdersIsland";
import { AdminProductsIsland } from "@/components/features/AdminProductsIsland";
import { AdminUsersIsland } from "@/components/features/AdminUsersIsland";
import { AdminVouchersIsland } from "@/components/features/AdminVouchersIsland";
import { notifyAuthChanged } from "@/hooks/useSession";

export function AdminWorkspaceShell({
  initialAuthenticated,
  initialAdminName,
  initialRole,
  initialCustomerDenied = false,
}: {
  initialAuthenticated: boolean;
  initialAdminName: string | null;
  initialRole: "ADMIN" | "STAFF" | null;
  initialCustomerDenied?: boolean;
}) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [customerDenied, setCustomerDenied] = useState(initialCustomerDenied);
  const [adminName, setAdminName] = useState(
    initialAdminName ?? "admin",
  );
  const [role, setRole] = useState<"ADMIN" | "STAFF">(initialRole ?? "ADMIN");
  const [activeTab, setActiveTab] = useState<
    "orders" | "custom_pads" | "products" | "vouchers" | "credit" | "mcp" | "users"
  >("orders");

  if (customerDenied) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-surface-container-lowest rounded-lg filigree-gold-border p-8 text-center space-y-4 shadow-lg">
          <h1 className="font-headline-md text-xl text-primary font-semibold">
            Không Có Quyền Truy Cập Quản Trị
          </h1>
          <p className="text-xs text-on-surface-variant leading-relaxed">
            Bạn đang đăng nhập bằng tài khoản Khách hàng. Chỉ tài khoản Nhân viên hoặc Quản trị viên mới được phép vào khu vực này.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <Link
              href="/tai-khoan"
              className="flex-1 py-2.5 px-4 rounded bg-primary text-surface-bright text-xs font-medium"
            >
              Về Trang Cá Nhân
            </Link>
            <button
              type="button"
              onClick={async () => {
                await fetch("/api/auth/logout", { method: "POST" });
                notifyAuthChanged();
                setCustomerDenied(false);
              }}
              className="flex-1 py-2.5 px-4 rounded border border-outline-variant text-xs text-primary cursor-pointer"
            >
              Đăng xuất để đổi tài khoản
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <AdminAuthGateIsland
        onAuthenticated={(name, userRole) => {
          setAdminName(name);
          setRole(userRole);
          setAuthenticated(true);
        }}
      />
    );
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    notifyAuthChanged();
    setAuthenticated(false);
  }

  return (
    <div className="min-h-screen bg-background text-on-surface flex flex-col">
      <header className="bg-primary-container text-surface sticky top-0 z-50 shadow-md">
        <div className="max-w-[1400px] mx-auto px-6 lg:px-10 h-16 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center space-x-8">
            <div className="font-headline-sm text-lg text-surface tracking-wide font-semibold">
              NULLH2O Gear{" "}
              <span className="text-secondary-fixed/70 text-sm font-normal ml-1">
                | Quản Trị
              </span>
            </div>
            <nav aria-label="Phân hệ quản trị" className="flex space-x-2">
              <button
                type="button"
                onClick={() => setActiveTab("orders")}
                className={`px-3 py-1.5 rounded text-sm font-medium cursor-pointer transition-colors ${
                  activeTab === "orders"
                    ? "bg-white/10 text-secondary-fixed"
                    : "text-surface/70 hover:text-surface hover:bg-white/5"
                }`}
              >
                Đơn hàng
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("custom_pads")}
                className={`px-3 py-1.5 rounded text-sm font-medium cursor-pointer transition-colors ${
                  activeTab === "custom_pads"
                    ? "bg-white/10 text-secondary-fixed"
                    : "text-surface/70 hover:text-surface hover:bg-white/5"
                }`}
              >
                Pad Custom
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("products")}
                className={`px-3 py-1.5 rounded text-sm font-medium cursor-pointer transition-colors ${
                  activeTab === "products"
                    ? "bg-white/10 text-secondary-fixed"
                    : "text-surface/70 hover:text-surface hover:bg-white/5"
                }`}
              >
                Sản phẩm
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("vouchers")}
                className={`px-3 py-1.5 rounded text-sm font-medium cursor-pointer transition-colors ${
                  activeTab === "vouchers"
                    ? "bg-white/10 text-secondary-fixed"
                    : "text-surface/70 hover:text-surface hover:bg-white/5"
                }`}
              >
                Voucher
              </button>
              {role === "ADMIN" && (
                <button
                  type="button"
                  onClick={() => setActiveTab("credit")}
                  className={`px-3 py-1.5 rounded text-sm font-medium cursor-pointer transition-colors ${
                    activeTab === "credit"
                      ? "bg-white/10 text-secondary-fixed"
                      : "text-surface/70 hover:text-surface hover:bg-white/5"
                  }`}
                >
                  Cấp Credit
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab("mcp")}
                className={`px-3 py-1.5 rounded text-sm font-medium cursor-pointer transition-colors ${
                  activeTab === "mcp"
                    ? "bg-white/10 text-secondary-fixed"
                    : "text-surface/70 hover:text-surface hover:bg-white/5"
                }`}
              >
                AI / MCP / RAG
              </button>
              {role === "ADMIN" && (
                <button
                  type="button"
                  onClick={() => setActiveTab("users")}
                  className={`px-3 py-1.5 rounded text-sm font-medium cursor-pointer transition-colors ${
                    activeTab === "users"
                      ? "bg-white/10 text-secondary-fixed"
                      : "text-surface/70 hover:text-surface hover:bg-white/5"
                  }`}
                >
                  Tài khoản &amp; Role
                </button>
              )}
            </nav>
          </div>

          <div className="flex items-center space-x-4 text-sm">
            <Link
              href="/"
              className="text-surface/80 hover:text-white transition-colors text-xs"
            >
              Về Cửa Hàng
            </Link>
            <div className="h-4 w-px bg-white/20" />
            <div className="text-surface font-medium text-xs">
              {adminName}{" "}
              <span className="ml-1 px-1.5 py-0.5 rounded bg-white/10 text-secondary-fixed text-[10px]">
                {role}
              </span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="text-xs text-secondary-fixed hover:underline cursor-pointer"
            >
              Đăng xuất
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1400px] w-full mx-auto px-6 lg:px-10 py-8">
        {activeTab === "orders" && <AdminOrdersIsland />}
        {activeTab === "custom_pads" && <AdminCustomPadsIsland />}
        {activeTab === "products" && <AdminProductsIsland />}
        {activeTab === "vouchers" && <AdminVouchersIsland />}
        {activeTab === "credit" && role === "ADMIN" && <AdminCreditIsland />}
        {activeTab === "mcp" && <AdminMcpConsoleIsland />}
        {activeTab === "users" && role === "ADMIN" && <AdminUsersIsland />}
      </main>

      <footer className="bg-primary text-secondary-fixed border-t border-outline/30 mt-16">
        <div className="max-w-7xl mx-auto px-6 lg:px-12 py-8 flex flex-col sm:flex-row justify-between items-center text-xs text-primary-fixed-dim gap-4">
          <div>© 2026 NULLH2O Gear — Bảng Điều Khiển Quản Trị</div>
          <nav className="flex gap-6">
            <Link href="/#catalog" className="hover:text-secondary-fixed transition-colors">
              Sản Phẩm
            </Link>
            <Link href="/tra-cuu" className="hover:text-secondary-fixed transition-colors">
              Tra Cứu Đơn Hàng
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
