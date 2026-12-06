"use client";

import Link from "next/link";
import { useState } from "react";
import { Loader2, Lock } from "lucide-react";
import { notifyAuthChanged } from "@/hooks/useSession";

export function AdminAuthGateIsland({
  onAuthenticated,
}: {
  onAuthenticated: (adminName: string, role: "ADMIN" | "STAFF") => void;
}) {
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitCredentials(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: {
          authenticated: boolean;
          adminName: string;
          role: "ADMIN" | "STAFF";
        };
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data?.authenticated) {
        setError(json.error?.message || "Đăng nhập thất bại.");
        return;
      }
      if (json.data.role !== "ADMIN" && json.data.role !== "STAFF") {
        setError("Tài khoản này không có quyền truy cập khu vực Quản trị.");
        notifyAuthChanged();
        return;
      }
      notifyAuthChanged();
      onAuthenticated(json.data.adminName, json.data.role);
    } catch {
      setError("Lỗi kết nối máy chủ xác thực.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-surface-container-lowest rounded-lg filigree-gold-border p-8 space-y-6 shadow-lg">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-full bg-primary-container text-secondary-fixed flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-headline-md text-2xl text-primary font-semibold">
            Bảng Điều Khiển Quản Trị
          </h1>
          <p className="text-xs text-on-surface-variant">
            Đăng nhập bằng tài khoản được lưu trong SQLite (`ADMIN` / `STAFF`)
          </p>
        </div>

        <form onSubmit={submitCredentials} className="space-y-4">
          {error && (
            <div className="p-3 rounded bg-error-container text-on-error-container text-xs">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-primary mb-1">
              Email hoặc tên đăng nhập
            </label>
            <input
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin hoặc email@..."
              className="w-full px-3.5 py-2 text-sm rounded border border-outline-variant/60 bg-surface-container-lowest focus:border-primary outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-primary mb-1">
              Mật khẩu
            </label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nhập mật khẩu tài khoản..."
              className="w-full px-3.5 py-2 text-sm rounded border border-outline-variant/60 bg-surface-container-lowest focus:border-primary outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded bg-primary-container text-surface-bright text-xs uppercase tracking-wider font-semibold hover:bg-primary transition-colors disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-2"
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{loading ? "Đang xác thực..." : "Đăng Nhập Quản Trị"}</span>
          </button>
        </form>

        <div className="text-center pt-2 border-t border-outline-variant/30">
          <Link href="/" className="inline-block text-xs text-secondary hover:underline">
            ← Quay về Cửa hàng
          </Link>
        </div>
      </div>
    </div>
  );
}
