"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { UserAddressItem, UserSession } from "@/types/domain";

const AUTH_EVENT = "qacw-auth-changed";
const GUEST_ADDR_STORAGE_KEY = "qacw_guest_addresses_v1";
const GUEST_ADDR_EVENT = "qacw-guest-addresses-changed";

const EMPTY_SESSION: UserSession = {
  authenticated: false,
  userId: null,
  username: null,
  email: "",
  role: null,
  displayName: null,
  adminName: null,
  phone: "",
  shippingAddress: "",
  addresses: [],
};

function normalizeAddrKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\s*,\s*/g, ", ")
    .trim();
}

function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D/g, "");
}

function loadGuestAddressesFromStorage(): UserAddressItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(GUEST_ADDR_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as UserAddressItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Lưu địa chỉ vào localStorage cho khách chưa đăng nhập, tự chống trùng theo địa chỉ + SĐT.
 */
export function saveGuestAddressIfNotExists(input: {
  recipientName: string;
  phone: string;
  shippingAddress: string;
}): UserAddressItem[] {
  if (typeof window === "undefined") return [];
  const cleanAddress = input.shippingAddress.trim();
  const cleanPhone = input.phone.trim();
  const cleanName = input.recipientName.trim() || "Khách hàng";
  if (!cleanAddress || !cleanPhone) return [];

  const targetAddr = normalizeAddrKey(cleanAddress);
  const targetPhone = normalizePhoneDigits(cleanPhone);
  const now = new Date().toISOString();
  const existing = loadGuestAddressesFromStorage();

  const dupIdx = existing.findIndex(
    (a) =>
      normalizeAddrKey(a.fullAddress) === targetAddr &&
      normalizePhoneDigits(a.phone) === targetPhone,
  );

  let next: UserAddressItem[];
  if (dupIdx >= 0) {
    const updatedItem: UserAddressItem = {
      ...existing[dupIdx],
      recipientName: cleanName,
      phone: cleanPhone,
      updatedAt: now,
    };
    next = [updatedItem, ...existing.filter((_, i) => i !== dupIdx)];
  } else {
    const isFirst = existing.length === 0;
    const newItem: UserAddressItem = {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: "guest-local",
      label: isFirst ? "Nhà riêng" : `Địa chỉ #${existing.length + 1}`,
      recipientName: cleanName,
      phone: cleanPhone,
      province: "",
      district: "",
      ward: "",
      streetAddress: cleanAddress,
      fullAddress: cleanAddress,
      lat: null,
      lng: null,
      isDefault: isFirst,
      createdAt: now,
      updatedAt: now,
    };
    next = [newItem, ...existing].slice(0, 15);
  }

  try {
    window.localStorage.setItem(GUEST_ADDR_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(GUEST_ADDR_EVENT));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

/**
 * Notify all mounted components (header, profile, checkout drawers) to re-fetch session state.
 */
export function notifyAuthChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_EVENT));
  }
}

export function getDefaultShippingContact(session: UserSession): {
  recipientName: string;
  phone: string;
  shippingAddress: string;
} {
  const primaryAddr =
    session.addresses.find((a) => a.isDefault) ?? session.addresses[0];
  return {
    recipientName:
      primaryAddr?.recipientName ||
      (session.authenticated ? session.displayName ?? "" : ""),
    phone: primaryAddr?.phone || session.phone || "",
    shippingAddress: primaryAddr?.fullAddress || session.shippingAddress || "",
  };
}

export function useSession() {
  const [rawSession, setRawSession] = useState<UserSession>(EMPTY_SESSION);
  const [guestAddresses, setGuestAddresses] = useState<UserAddressItem[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      const json = (await res.json()) as {
        ok: boolean;
        data?: UserSession;
      };
      if (res.ok && json.ok && json.data) {
        setRawSession(json.data);
      } else {
        setRawSession(EMPTY_SESSION);
      }
    } catch {
      setRawSession(EMPTY_SESSION);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
    setGuestAddresses(loadGuestAddressesFromStorage());
    const onAuthChanged = () => void refreshSession();
    const onGuestAddrChanged = () =>
      setGuestAddresses(loadGuestAddressesFromStorage());
    window.addEventListener(AUTH_EVENT, onAuthChanged);
    window.addEventListener(GUEST_ADDR_EVENT, onGuestAddrChanged);
    return () => {
      window.removeEventListener(AUTH_EVENT, onAuthChanged);
      window.removeEventListener(GUEST_ADDR_EVENT, onGuestAddrChanged);
    };
  }, [refreshSession]);

  const session = useMemo<UserSession>(() => {
    if (rawSession.authenticated) {
      return rawSession;
    }
    return {
      ...rawSession,
      addresses: guestAddresses,
      phone: guestAddresses[0]?.phone ?? rawSession.phone,
      shippingAddress: guestAddresses[0]?.fullAddress ?? rawSession.shippingAddress,
    };
  }, [rawSession, guestAddresses]);

  return { session, loading, refreshSession };
}
