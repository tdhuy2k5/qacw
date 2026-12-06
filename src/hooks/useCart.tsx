"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { OrderSummary } from "@/types/domain";

export interface CartItem {
  productId: string;
  slug: string;
  name: string;
  priceVnd: number;
  weightLabel: string;
  primaryImage: string;
  quantity: number;
}

export interface RecentOrderHint {
  orderCode: string;
  phoneTail: string;
  channel: string;
  totalVnd: number;
}

interface AiDraftTarget {
  items: CartItem[];
  openOrderForm?: boolean;
}

interface CartContextValue {
  items: CartItem[];
  totalItems: number;
  totalVnd: number;
  isCartOpen: boolean;
  isAiChatOpen: boolean;
  aiDraft: AiDraftTarget | null;
  openCart: () => void;
  closeCart: () => void;
  openAiChat: (draft?: AiDraftTarget) => void;
  closeAiChat: () => void;
  clearAiDraft: () => void;
  addItem: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
  lastOrder: OrderSummary | null;
  setLastOrder: (order: OrderSummary | null) => void;
  recentOrders: RecentOrderHint[];
  recordRecentOrder: (order: OrderSummary, rawPhone?: string) => void;
}

const STORAGE_KEY = "qacw_cart_v1";
const RECENT_ORDERS_KEY = "qacw_recent_orders_v1";

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [recentOrders, setRecentOrders] = useState<RecentOrderHint[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAiChatOpen, setIsAiChatOpen] = useState(false);
  const [aiDraft, setAiDraft] = useState<AiDraftTarget | null>(null);
  const [lastOrder, setLastOrder] = useState<OrderSummary | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CartItem[];
        if (Array.isArray(parsed)) setItems(parsed);
      }
      const rawRecent = window.localStorage.getItem(RECENT_ORDERS_KEY);
      if (rawRecent) {
        const parsedRecent = JSON.parse(rawRecent) as RecentOrderHint[];
        if (Array.isArray(parsedRecent)) setRecentOrders(parsedRecent);
      }
    } catch {
      // Ignore invalid localStorage
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore quota issues
    }
  }, [items, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(RECENT_ORDERS_KEY, JSON.stringify(recentOrders));
    } catch {
      // Ignore quota issues
    }
  }, [recentOrders, hydrated]);

  const recordRecentOrder = useCallback((order: OrderSummary, rawPhone?: string) => {
    const digits = (rawPhone ?? order.customerPhoneMasked).replace(/\D/g, "");
    const phoneTail = digits.slice(-4) || order.customerPhoneMasked.slice(-3);
    setRecentOrders((prev) => {
      const filtered = prev.filter((o) => o.orderCode !== order.orderCode);
      return [
        {
          orderCode: order.orderCode,
          phoneTail,
          channel: order.channel,
          totalVnd: order.totalVnd,
        },
        ...filtered,
      ].slice(0, 5);
    });
  }, []);

  const addItem = useCallback(
    (item: Omit<CartItem, "quantity">, quantity = 1) => {
      const qty = Math.max(1, Math.floor(quantity));
      setItems((prev) => {
        const existing = prev.find((i) => i.productId === item.productId);
        if (existing) {
          return prev.map((i) =>
            i.productId === item.productId
              ? { ...i, quantity: i.quantity + qty }
              : i,
          );
        }
        return [...prev, { ...item, quantity: qty }];
      });
      setLastOrder(null);
    },
    [],
  );

  const updateQuantity = useCallback((productId: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((i) => i.productId !== productId));
      return;
    }
    setItems((prev) =>
      prev.map((i) =>
        i.productId === productId ? { ...i, quantity: Math.floor(quantity) } : i,
      ),
    );
  }, []);

  const removeItem = useCallback((productId: string) => {
    setItems((prev) => prev.filter((i) => i.productId !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const openAiChat = useCallback((draft?: AiDraftTarget) => {
    if (draft) {
      setAiDraft(draft);
    }
    setIsCartOpen(false);
    setIsAiChatOpen(true);
  }, []);

  const totalItems = useMemo(
    () => items.reduce((sum, i) => sum + i.quantity, 0),
    [items],
  );

  const totalVnd = useMemo(
    () => items.reduce((sum, i) => sum + i.priceVnd * i.quantity, 0),
    [items],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      totalItems,
      totalVnd,
      isCartOpen,
      isAiChatOpen,
      aiDraft,
      openCart: () => setIsCartOpen(true),
      closeCart: () => setIsCartOpen(false),
      openAiChat,
      closeAiChat: () => setIsAiChatOpen(false),
      clearAiDraft: () => setAiDraft(null),
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      lastOrder,
      setLastOrder,
      recentOrders,
      recordRecentOrder,
    }),
    [
      items,
      totalItems,
      totalVnd,
      isCartOpen,
      isAiChatOpen,
      aiDraft,
      openAiChat,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      lastOrder,
      recentOrders,
      recordRecentOrder,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}
