"use client";

import { useCallback, useEffect, useState } from "react";
import type { AdminUserItem, UserRole } from "@/types/domain";

const EMPTY_USER = {
  id: "",
  username: "",
  displayName: "",
  role: "STAFF" as UserRole,
  password: "",
  isActive: true,
};

export function AdminUsersIsland() {
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [form, setForm] = useState(EMPTY_USER);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/users");
      const json = (await res.json()) as {
        ok: boolean;
        data?: { items: AdminUserItem[] };
        error?: { message: string };
      };
      if (json.ok && json.data) {
        setUsers(json.data.items);
      } else if (json.error) {
        setFeedback(json.error.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          id: form.id || undefined,
          password: form.password || undefined,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !json.ok) {
        setFeedback(json.error?.message || "Lưu tài khoản thất bại.");
        return;
      }
      setFeedback("Đã lưu tài khoản & phân quyền vào bảng users SQLite.");
      setForm(EMPTY_USER);
      await loadUsers();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-7 bg-surface-container-lowest rounded-lg border border-outline-variant/40 overflow-hidden">
        <div className="px-5 py-4 border-b border-outline-variant/30 flex items-center justify-between">
          <h2 className="font-headline-sm text-lg text-primary font-semibold">
            Tài Khoản &amp; Phân Quyền ({users.length})
          </h2>
          <button
            type="button"
            onClick={() => setForm(EMPTY_USER)}
            className="text-xs px-3 py-1.5 rounded border border-outline-variant hover:border-primary text-primary cursor-pointer"
          >
            + Thêm nhân viên
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-container-low border-b border-outline-variant/40">
              <tr>
                <th className="py-3 px-4">Username</th>
                <th className="py-3 px-4">Tên hiển thị</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Trạng thái</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/30">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-outline">
                    Đang tải danh sách tài khoản...
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-4 font-mono font-medium text-primary">
                      {u.username}
                    </td>
                    <td className="py-3 px-4">{u.displayName}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                          u.role === "ADMIN"
                            ? "bg-secondary-fixed text-on-secondary-fixed"
                            : "bg-surface-container text-primary"
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {u.isActive ? "Hoạt động" : "Đã khóa"}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            id: u.id,
                            username: u.username,
                            displayName: u.displayName,
                            role: u.role,
                            password: "",
                            isActive: u.isActive,
                          })
                        }
                        className="text-secondary hover:underline font-medium cursor-pointer"
                      >
                        Sửa
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="lg:col-span-5 bg-surface-container-lowest rounded-lg filigree-gold-border p-6 space-y-4"
      >
        <h3 className="font-headline-sm text-lg text-primary font-semibold">
          {form.id ? "Cập Nhật Tài Khoản" : "Tạo Tài Khoản Mới"}
        </h3>
        {feedback && (
          <div className="p-2.5 rounded bg-surface-container-low border border-outline-variant text-xs text-primary">
            {feedback}
          </div>
        )}
        <div className="space-y-3 text-xs">
          <input
            required
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            placeholder="Tên đăng nhập (vd: staff01) *"
            className="w-full px-3 py-2 rounded border border-outline-variant/60 font-mono"
          />
          <input
            required
            value={form.displayName}
            onChange={(e) => setForm({ ...form, displayName: e.target.value })}
            placeholder="Tên hiển thị *"
            className="w-full px-3 py-2 rounded border border-outline-variant/60"
          />
          <select
            value={form.role}
            onChange={(e) =>
              setForm({ ...form, role: e.target.value as UserRole })
            }
            className="w-full px-3 py-2 rounded border border-outline-variant/60"
          >
            <option value="STAFF">STAFF (Quản lý đơn &amp; sản phẩm)</option>
            <option value="ADMIN">ADMIN (Toàn quyền + xóa SP + user)</option>
            <option value="CUSTOMER">CUSTOMER (Tài khoản khách hàng)</option>
          </select>
          <input
            type="password"
            required={!form.id}
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            placeholder={
              form.id
                ? "Mật khẩu mới (để trống nếu giữ nguyên)"
                : "Mật khẩu (tối thiểu 4 ký tự) *"
            }
            className="w-full px-3 py-2 rounded border border-outline-variant/60"
          />
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            />
            Kích hoạt tài khoản
          </label>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="w-full py-2.5 rounded bg-primary text-surface-bright text-xs uppercase tracking-wider font-semibold cursor-pointer disabled:opacity-50"
        >
          {saving ? "Đang lưu..." : "Lưu Tài Khoản"}
        </button>
      </form>
    </div>
  );
}
