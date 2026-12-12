"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  LogOut,
  MapPin,
  Package,
  ShieldCheck,
  Trash2,
  User,
  UserPlus,
} from "lucide-react";
import { AddressSelectorBlock } from "@/components/features/AddressSelectorBlock";
import { notifyAuthChanged, useSession } from "@/hooks/useSession";
import { formatOrderStatusLabel, formatVnd } from "@/lib/format";
import type { OrderSummary, UserAddressItem, UserRole } from "@/types/domain";

const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: "Quản trị viên",
  STAFF: "Nhân viên",
  CUSTOMER: "Thành viên",
};

export function AccountPortalIsland() {
  const { session, loading: sessionLoading } = useSession();

  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regUsername, setRegUsername] = useState("");
  const [regDisplayName, setRegDisplayName] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regAddress, setRegAddress] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [addresses, setAddresses] = useState<UserAddressItem[]>([]);
  const [addrLabel, setAddrLabel] = useState("Nhà riêng");
  const [addrRecipient, setAddrRecipient] = useState("");
  const [addrPhone, setAddrPhone] = useState("");
  const [addrProvince, setAddrProvince] = useState("");
  const [addrDistrict, setAddrDistrict] = useState("");
  const [addrWard, setAddrWard] = useState("");
  const [addrStreet, setAddrStreet] = useState("");
  const [addrFull, setAddrFull] = useState("");
  const [addrLatLng, setAddrLatLng] = useState<{ lat: number; lng: number } | null>(null);
  const [addrDefault, setAddrDefault] = useState(true);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addrFeedback, setAddrFeedback] = useState<string | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [confirmCancelOrderId, setConfirmCancelOrderId] = useState<string | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [orderFeedback, setOrderFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadAccountData = useCallback(async () => {
    setLoadingProfile(true);
    try {
      const res = await fetch("/api/account/profile", { cache: "no-store" });
      const json = (await res.json()) as {
        ok: boolean;
        data?: {
          profile: {
            displayName: string;
            email: string;
            phone: string;
            shippingAddress: string;
          };
          orders: OrderSummary[];
          addresses: UserAddressItem[];
        };
      };
      if (res.ok && json.ok && json.data) {
        setDisplayName(json.data.profile.displayName);
        setEmail(json.data.profile.email);
        setPhone(json.data.profile.phone);
        setShippingAddress(json.data.profile.shippingAddress);
        setOrders(json.data.orders);
        setAddresses(json.data.addresses ?? []);
        if (!addrRecipient) setAddrRecipient(json.data.profile.displayName);
        if (!addrPhone) setAddrPhone(json.data.profile.phone);
      }
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  useEffect(() => {
    if (session.authenticated) {
      void loadAccountData();
    } else {
      setOrders([]);
    }
  }, [session.authenticated, loadAccountData]);

  async function handleCancelOrder(ord: OrderSummary) {
    setCancellingOrderId(ord.id);
    setOrderFeedback(null);
    try {
      const res = await fetch("/api/orders/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderIdOrCode: ord.id }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { order: OrderSummary & { refundedVnd?: number } };
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setOrderFeedback({
          type: "error",
          text: json.error?.message || "Không thể hủy đơn hàng.",
        });
        return;
      }
      const updated = json.data.order;
      setOrders((prev) => prev.map((item) => (item.id === ord.id ? updated : item)));
      setConfirmCancelOrderId(null);
      notifyAuthChanged();
      const refundNote =
        updated.refundedVnd && updated.refundedVnd > 0
          ? ` Đã hoàn ${formatVnd(updated.refundedVnd)} vào Ví Credit.`
          : "";
      const voucherNote = updated.voucherCode
        ? ` Mã voucher ${updated.voucherCode} đã được mở lại.`
        : "";
      setOrderFeedback({
        type: "success",
        text: `Đã hủy đơn ${updated.orderCode}.${refundNote}${voucherNote}`,
      });
    } catch {
      setOrderFeedback({
        type: "error",
        text: "Lỗi kết nối máy chủ khi hủy đơn hàng.",
      });
    } finally {
      setCancellingOrderId(null);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: loginIdentifier,
          password: loginPassword,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !json.ok) {
        setAuthError(json.error?.message || "Đăng nhập thất bại.");
        return;
      }
      setLoginPassword("");
      notifyAuthChanged();
    } catch {
      setAuthError("Lỗi kết nối máy chủ.");
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!regEmail.trim() && !regUsername.trim()) {
      setAuthError("Vui lòng nhập Email hoặc Tên đăng nhập (hoặc cả hai).");
      return;
    }
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: regEmail || undefined,
          username: regUsername || undefined,
          displayName: regDisplayName,
          phone: regPhone,
          shippingAddress: regAddress,
          password: regPassword,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !json.ok) {
        setAuthError(json.error?.message || "Đăng ký tài khoản thất bại.");
        return;
      }
      setRegPassword("");
      notifyAuthChanged();
    } catch {
      setAuthError("Lỗi kết nối máy chủ.");
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    setProfileError(null);
    try {
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          email,
          phone,
          shippingAddress,
          currentPassword: currentPassword || undefined,
          newPassword: newPassword || undefined,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !json.ok) {
        setProfileError(json.error?.message || "Không thể cập nhật thông tin.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setProfileMsg("Đã lưu thông tin cá nhân thành công.");
      notifyAuthChanged();
      await loadAccountData();
    } catch {
      setProfileError("Lỗi kết nối máy chủ.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setProfileMsg(null);
    setProfileError(null);
    setAddrFeedback(null);
    notifyAuthChanged();
  }

  async function handleAddAddress(e: React.FormEvent) {
    e.preventDefault();
    setSavingAddress(true);
    setAddrFeedback(null);
    try {
      const res = await fetch("/api/account/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: addrLabel,
          recipientName: addrRecipient || displayName,
          phone: addrPhone || phone,
          province: addrProvince,
          district: addrDistrict,
          ward: addrWard,
          streetAddress: addrStreet || addrFull,
          lat: addrLatLng?.lat ?? null,
          lng: addrLatLng?.lng ?? null,
          isDefault: addrDefault,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { items: UserAddressItem[] };
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setAddrFeedback(json.error?.message || "Không thể lưu địa chỉ.");
        return;
      }
      setAddresses(json.data.items);
      setAddrStreet("");
      setAddrFull("");
      setAddrFeedback("Đã thêm địa chỉ giao hàng mới vào Sổ địa chỉ.");
      notifyAuthChanged();
    } finally {
      setSavingAddress(false);
    }
  }

  async function handleSetDefaultAddress(addr: UserAddressItem) {
    const res = await fetch("/api/account/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: addr.id,
        label: addr.label,
        recipientName: addr.recipientName,
        phone: addr.phone,
        province: addr.province,
        district: addr.district,
        ward: addr.ward,
        streetAddress: addr.streetAddress,
        lat: addr.lat,
        lng: addr.lng,
        isDefault: true,
      }),
    });
    const json = (await res.json()) as {
      ok: boolean;
      data?: { items: UserAddressItem[] };
    };
    if (res.ok && json.ok && json.data) {
      setAddresses(json.data.items);
      notifyAuthChanged();
    }
  }

  async function handleDeleteAddress(id: string) {
    const res = await fetch(`/api/account/addresses?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const json = (await res.json()) as {
      ok: boolean;
      data?: { items: UserAddressItem[] };
    };
    if (res.ok && json.ok && json.data) {
      setAddresses(json.data.items);
      notifyAuthChanged();
    }
  }

  if (sessionLoading) {
    return (
      <div className="max-w-5xl mx-auto px-6 py-16 text-center text-sm text-outline space-y-2">
        <Loader2 className="w-6 h-6 animate-spin text-primary mx-auto" />
        <p>Đang tải thông tin tài khoản...</p>
      </div>
    );
  }

  if (!session.authenticated) {
    return (
      <div className="max-w-lg mx-auto px-6 py-12 lg:py-16">
        <div className="bg-surface-container-lowest rounded-xl filigree-gold-border p-7 sm:p-8 shadow-sm space-y-6">
          <div className="text-center space-y-1.5">
            <h1 className="font-headline-md text-2xl text-primary font-semibold">
              Tài Khoản NULLH2O Gear
            </h1>
            <p className="text-xs text-on-surface-variant">
              Đăng nhập hoặc đăng ký để lưu thông tin giao hàng và theo dõi lịch sử đơn hàng.
            </p>
          </div>

          <div className="grid grid-cols-2 p-1 rounded-lg bg-surface-container-low border border-outline-variant/40">
            <button
              type="button"
              onClick={() => {
                setAuthTab("login");
                setAuthError(null);
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                authTab === "login"
                  ? "bg-primary text-surface-bright"
                  : "text-on-surface-variant hover:text-primary"
              }`}
            >
              <User className="w-3.5 h-3.5" />
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthTab("register");
                setAuthError(null);
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                authTab === "register"
                  ? "bg-primary text-surface-bright"
                  : "text-on-surface-variant hover:text-primary"
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Đăng ký mới
            </button>
          </div>

          {authError && (
            <div className="p-3 rounded bg-error-container text-on-error-container text-xs">
              {authError}
            </div>
          )}

          {authTab === "login" ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-primary mb-1">
                  Email hoặc tên đăng nhập *
                </label>
                <input
                  required
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  placeholder="email@example.com hoặc tên đăng nhập"
                  className="w-full px-3.5 py-2.5 text-sm rounded border border-outline-variant/60 bg-background focus:border-primary outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-primary mb-1">
                  Mật khẩu *
                </label>
                <input
                  required
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Nhập mật khẩu..."
                  className="w-full px-3.5 py-2.5 text-sm rounded border border-outline-variant/60 bg-background focus:border-primary outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3 rounded bg-primary text-surface-bright text-xs uppercase tracking-wider font-semibold hover:bg-tertiary-container transition-colors disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {authSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{authSubmitting ? "Đang đăng nhập..." : "Đăng Nhập"}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-primary mb-1">
                  Họ và tên *
                </label>
                <input
                  required
                  value={regDisplayName}
                  onChange={(e) => setRegDisplayName(e.target.value)}
                  placeholder="Ví dụ: Nguyễn Văn An"
                  className="w-full px-3.5 py-2 text-sm rounded border border-outline-variant/60 bg-background focus:border-primary outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-primary mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="email@example.com"
                    className="w-full px-3.5 py-2 text-sm rounded border border-outline-variant/60 bg-background focus:border-primary outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-primary mb-1">
                    Tên đăng nhập
                  </label>
                  <input
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    placeholder="nguyenan (tuỳ chọn)"
                    className="w-full px-3.5 py-2 text-sm rounded border border-outline-variant/60 bg-background focus:border-primary outline-none font-mono"
                  />
                </div>
              </div>
              <p className="text-[11px] text-outline -mt-1">
                Có thể dùng Email, Tên đăng nhập hoặc cả hai để đăng nhập.
              </p>
              <div>
                <label className="block text-xs font-medium text-primary mb-1">
                  Số điện thoại
                </label>
                <input
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="0912345678"
                  className="w-full px-3.5 py-2 text-sm rounded border border-outline-variant/60 bg-background focus:border-primary outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-primary mb-1">
                  Địa chỉ nhận hàng mặc định
                </label>
                <input
                  value={regAddress}
                  onChange={(e) => setRegAddress(e.target.value)}
                  placeholder="Số nhà, đường, quận/huyện, tỉnh/thành..."
                  className="w-full px-3.5 py-2 text-sm rounded border border-outline-variant/60 bg-background focus:border-primary outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-primary mb-1">
                  Mật khẩu (tối thiểu 6 ký tự) *
                </label>
                <input
                  required
                  minLength={6}
                  type="password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Nhập mật khẩu..."
                  className="w-full px-3.5 py-2 text-sm rounded border border-outline-variant/60 bg-background focus:border-primary outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3 rounded bg-primary text-surface-bright text-xs uppercase tracking-wider font-semibold hover:bg-tertiary-container transition-colors disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {authSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{authSubmitting ? "Đang tạo tài khoản..." : "Tạo Tài Khoản"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const canAccessAdmin = session.role === "ADMIN" || session.role === "STAFF";
  const initialLetter = (session.displayName || session.username || "U")
    .charAt(0)
    .toUpperCase();

  return (
    <div className="max-w-6xl mx-auto px-6 lg:px-12 py-10 space-y-8">
      {/* Top Profile Banner */}
      <div className="p-6 rounded-xl bg-surface-container-lowest filigree-gold-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-primary text-secondary-fixed font-headline-sm text-xl flex items-center justify-center shrink-0">
            {initialLetter}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-headline-sm text-xl text-primary font-semibold">
                {session.displayName}
              </h1>
              {session.role && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-secondary-fixed text-on-secondary-fixed">
                  {ROLE_LABELS[session.role]}
                </span>
              )}
            </div>
            <p className="text-xs text-outline mt-0.5">
              <span className="font-mono">@{session.username}</span>
              {session.email ? ` · ${session.email}` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canAccessAdmin && (
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-surface-bright text-xs font-medium hover:bg-tertiary-container transition-colors"
            >
              <ShieldCheck className="w-4 h-4 text-secondary-fixed" />
              Mở Bảng Quản Trị
            </Link>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded border border-outline-variant hover:border-primary text-xs font-medium text-primary cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Đăng xuất
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Personal Info & Password */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-5 bg-surface-container-lowest rounded-xl border border-outline-variant/50 p-6 space-y-4"
        >
          <h2 className="font-headline-sm text-lg text-primary font-semibold">
            Thông Tin Cá Nhân
          </h2>

          {profileMsg && (
            <div className="p-2.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{profileMsg}</span>
            </div>
          )}
          {profileError && (
            <div className="p-2.5 rounded bg-error-container text-on-error-container text-xs">
              {profileError}
            </div>
          )}

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-primary mb-1">
                Họ và tên hiển thị *
              </label>
              <input
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 rounded border border-outline-variant/60 bg-background focus:border-primary outline-none"
              />
            </div>

            <div>
              <label className="block font-medium text-primary mb-1">
                Email liên hệ / đăng nhập
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@example.com"
                className="w-full px-3 py-2 rounded border border-outline-variant/60 bg-background focus:border-primary outline-none"
              />
            </div>

            <div>
              <label className="block font-medium text-primary mb-1">
                Số điện thoại liên hệ
              </label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09xxxxxxxx"
                className="w-full px-3 py-2 rounded border border-outline-variant/60 bg-background focus:border-primary outline-none"
              />
            </div>

            <div>
              <label className="block font-medium text-primary mb-1">
                Địa chỉ giao hàng mặc định
              </label>
              <textarea
                rows={2}
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                placeholder="Số nhà, tên đường, phường/xã, quận/huyện, tỉnh/thành..."
                className="w-full px-3 py-2 rounded border border-outline-variant/60 bg-background focus:border-primary outline-none"
              />
            </div>

            <div className="pt-3 border-t border-outline-variant/30 space-y-3">
              <p className="font-semibold text-secondary uppercase tracking-wider text-[11px]">
                Đổi mật khẩu (để trống nếu không đổi)
              </p>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Mật khẩu hiện tại"
                className="w-full px-3 py-2 rounded border border-outline-variant/60 bg-background focus:border-primary outline-none"
              />
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mật khẩu mới (tối thiểu 6 ký tự)"
                className="w-full px-3 py-2 rounded border border-outline-variant/60 bg-background focus:border-primary outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="w-full py-2.5 rounded bg-primary text-surface-bright text-xs uppercase tracking-wider font-semibold hover:bg-tertiary-container transition-colors cursor-pointer disabled:opacity-50"
          >
            {savingProfile ? "Đang lưu..." : "Lưu Thông Tin"}
          </button>
        </form>

        {/* Right: User Order History */}
        <div className="lg:col-span-7 bg-surface-container-lowest rounded-xl border border-outline-variant/50 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline-sm text-lg text-primary font-semibold flex items-center gap-2">
              <Package className="w-5 h-5 text-secondary" />
              Đơn Hàng Của Tôi ({orders.length})
            </h2>
          </div>

          {orderFeedback && (
            <div
              className={`p-3 rounded-lg border text-xs ${
                orderFeedback.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                  : "bg-error-container border-red-200 text-on-error-container"
              }`}
            >
              {orderFeedback.text}
            </div>
          )}

          {loadingProfile ? (
            <p className="text-xs text-outline py-6 text-center">
              Đang tải đơn hàng...
            </p>
          ) : orders.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-on-surface-variant">
                Chưa có đơn hàng nào gắn với tài khoản này.
              </p>
              <Link
                href="/#catalog"
                className="inline-block px-4 py-2 rounded bg-primary text-surface-bright text-xs"
              >
                Khám phá Sản Phẩm
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-4 rounded-lg border border-outline-variant/40 bg-surface-container-low/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-primary">
                        {ord.orderCode}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-surface-container text-[11px] font-medium text-primary">
                        {formatOrderStatusLabel(ord.orderStatus)}
                      </span>
                    </div>
                    <p className="text-xs text-on-surface-variant line-clamp-2">
                      {ord.itemsSummary}
                    </p>
                    <p className="text-[11px] text-outline">
                      {new Date(ord.createdAt).toLocaleString("vi-VN")} · Giao tới: {ord.shippingAddress}
                    </p>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <div className="text-left sm:text-right">
                      <span className="text-sm font-semibold text-secondary block">
                        {formatVnd(ord.totalVnd)}
                      </span>
                      {ord.voucherCode && ord.discountVnd && ord.discountVnd > 0 ? (
                        <span className="text-[11px] font-medium text-emerald-700 block">
                          Voucher {ord.voucherCode} (-{formatVnd(ord.discountVnd)})
                        </span>
                      ) : null}
                    </div>
                    {(ord.orderStatus === "new" || ord.orderStatus === "confirmed") && (
                      <div className="flex items-center gap-1.5">
                        {confirmCancelOrderId === ord.id ? (
                          <>
                            <button
                              type="button"
                              disabled={cancellingOrderId === ord.id}
                              onClick={() => void handleCancelOrder(ord)}
                              className="px-2.5 py-1 rounded bg-error text-white text-[11px] font-medium hover:opacity-90 cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                            >
                              {cancellingOrderId === ord.id && (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              )}
                              <span>Xác nhận hủy</span>
                            </button>
                            <button
                              type="button"
                              disabled={cancellingOrderId === ord.id}
                              onClick={() => setConfirmCancelOrderId(null)}
                              className="px-2 py-1 rounded border border-outline-variant text-[11px] text-on-surface-variant hover:text-primary cursor-pointer"
                            >
                              Không
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setOrderFeedback(null);
                              setConfirmCancelOrderId(ord.id);
                            }}
                            className="px-2.5 py-1 rounded border border-red-300 text-red-700 hover:bg-red-50 text-[11px] font-medium cursor-pointer transition-colors"
                          >
                            Hủy đơn
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Multi-Address Book Manager */}
      <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/50 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-headline-sm text-lg text-primary font-semibold flex items-center gap-2">
              <MapPin className="w-5 h-5 text-secondary" />
              Sổ Địa Chỉ Giao Hàng ({addresses.length})
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Lưu nhiều địa chỉ (Nhà riêng, Cơ quan...). Khi đặt hàng hoặc chat với AI có thể chọn nhanh hoặc định vị GPS rồi chỉnh lại số nhà.
            </p>
          </div>
        </div>

        {addresses.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {addresses.map((addr) => (
              <div
                key={addr.id}
                className="p-4 rounded-lg border border-outline-variant/50 bg-surface-container-low/50 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-primary">
                        {addr.label}
                      </span>
                      {addr.isDefault && (
                        <span className="px-2 py-0.5 rounded-full bg-primary text-surface-bright text-[10px] font-medium">
                          Mặc định
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteAddress(addr.id)}
                      className="text-outline hover:text-error cursor-pointer p-1"
                      title="Xóa địa chỉ"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs font-medium text-on-surface">
                    {addr.recipientName} · {addr.phone}
                  </p>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    {addr.fullAddress}
                  </p>
                </div>

                {!addr.isDefault && (
                  <button
                    type="button"
                    onClick={() => void handleSetDefaultAddress(addr)}
                    className="self-start text-[11px] text-secondary hover:underline font-medium cursor-pointer"
                  >
                    Đặt làm địa chỉ mặc định
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={handleAddAddress}
          className="p-4 rounded-lg border border-outline-variant/50 bg-background space-y-3"
        >
          <h3 className="text-xs uppercase tracking-wider font-semibold text-secondary">
            + Thêm địa chỉ giao hàng mới
          </h3>
          {addrFeedback && (
            <div className="p-2.5 rounded bg-surface-container-low border border-outline-variant text-xs text-primary">
              {addrFeedback}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <input
              required
              value={addrLabel}
              onChange={(e) => setAddrLabel(e.target.value)}
              placeholder="Nhãn (vd: Nhà riêng, Cơ quan)"
              className="px-3 py-2 rounded border border-outline-variant/60 bg-surface-container-lowest outline-none focus:border-primary"
            />
            <input
              required
              value={addrRecipient}
              onChange={(e) => setAddrRecipient(e.target.value)}
              placeholder="Tên người nhận *"
              className="px-3 py-2 rounded border border-outline-variant/60 bg-surface-container-lowest outline-none focus:border-primary"
            />
            <input
              required
              value={addrPhone}
              onChange={(e) => setAddrPhone(e.target.value)}
              placeholder="Số điện thoại nhận *"
              className="px-3 py-2 rounded border border-outline-variant/60 bg-surface-container-lowest outline-none focus:border-primary"
            />
          </div>

          <AddressSelectorBlock
            addresses={[]}
            value={addrFull}
            onChange={setAddrFull}
            defaultOpenBuilder
            onGeoCapture={(geo) => {
              setAddrProvince(geo.province);
              setAddrDistrict(geo.district);
              setAddrWard(geo.ward);
              setAddrStreet(geo.streetAddress);
              if (geo.lat && geo.lng) {
                setAddrLatLng({ lat: geo.lat, lng: geo.lng });
              }
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-on-surface-variant cursor-pointer">
              <input
                type="checkbox"
                checked={addrDefault}
                onChange={(e) => setAddrDefault(e.target.checked)}
              />
              <span>Đặt làm địa chỉ mặc định</span>
            </label>
            <button
              type="submit"
              disabled={savingAddress}
              className="px-5 py-2 rounded bg-primary text-surface-bright text-xs font-semibold hover:bg-tertiary-container transition-colors cursor-pointer disabled:opacity-50"
            >
              {savingAddress ? "Đang lưu..." : "Thêm Vào Sổ Địa Chỉ"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
