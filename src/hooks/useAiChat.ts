"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useCart, type CartItem } from "@/hooks/useCart";
import { notifyAuthChanged } from "@/hooks/useSession";
import type {
  AiChatResponse,
  AiOrderDraft,
  ChatMessage,
  CheckoutPaymentMethod,
  OrderSummary,
  ProductSummary,
} from "@/types/domain";

export interface UiChatMessage extends ChatMessage {
  suggestedProducts?: ProductSummary[];
  mcpToolUsed?: string;
  createdOrderCode?: string;
  createdOrder?: OrderSummary;
  orderDraft?: AiOrderDraft;
  draftConfirmedOrderCode?: string;
  draftDismissed?: boolean;
  isError?: boolean;
  mcpToolsCalled?: string[];
}

export interface ChatSession {
  id: string;
  title: string;
  updatedAt: string;
  messages: UiChatMessage[];
}

const STORAGE_KEY = "qacw_ai_sessions_v1";

const WELCOME_MESSAGE: UiChatMessage = {
  role: "assistant",
  content:
    "Xin chào quý khách! Tôi là Trợ lý AI của NULLH2O Gear.\n\nBạn có thể hỏi tư vấn pad chuột theo sở thích (màu sắc, kích cỡ, phong cách setup, chơi game/văn phòng), kiểm tra mã giảm giá hoặc đặt hàng trực tiếp tại shop ngay tại đây.",
};

function createFreshSession(): ChatSession {
  return {
    id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: "Cuộc trò chuyện mới",
    updatedAt: new Date().toISOString(),
    messages: [WELCOME_MESSAGE],
  };
}

export function useAiChat() {
  const { clearCart, recordRecentOrder } = useCart();
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>("");
  const [hydrated, setHydrated] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatSession[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSessions(parsed);
          setActiveSessionId(parsed[0].id);
          setHydrated(true);
          return;
        }
      }
    } catch {
      // Ignore corrupt storage
    }
    const fresh = createFreshSession();
    setSessions([fresh]);
    setActiveSessionId(fresh.id);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated || sessions.length === 0) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions.slice(0, 20)));
    } catch {
      // Ignore quota errors
    }
  }, [sessions, hydrated]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? null,
    [sessions, activeSessionId],
  );

  const appendMessage = useCallback(
    (sessionId: string, msg: UiChatMessage, maybeTitle?: string) => {
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== sessionId) return s;
          const nextTitle =
            maybeTitle && s.title === "Cuộc trò chuyện mới"
              ? maybeTitle.slice(0, 42)
              : s.title;
          return {
            ...s,
            title: nextTitle,
            updatedAt: new Date().toISOString(),
            messages: [...s.messages, msg],
          };
        }),
      );
    },
    [],
  );

  const createNewSession = useCallback(() => {
    const fresh = createFreshSession();
    setSessions((prev) => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    return fresh.id;
  }, []);

  const deleteSession = useCallback(
    (id: string) => {
      setSessions((prev) => {
        const next = prev.filter((s) => s.id !== id);
        if (next.length === 0) {
          const fresh = createFreshSession();
          setActiveSessionId(fresh.id);
          return [fresh];
        }
        if (activeSessionId === id) {
          setActiveSessionId(next[0].id);
        }
        return next;
      });
    },
    [activeSessionId],
  );

  const sendMessage = useCallback(
    async (text: string): Promise<AiChatResponse | null> => {
      const clean = text.trim();
      if (!clean || loading || !activeSession) return null;

      const targetId = activeSession.id;
      const serializedHistory = activeSession.messages.slice(-8).map((m) => {
        let content = m.content;
        if (m.role === "assistant" && m.suggestedProducts && m.suggestedProducts.length > 0) {
          const list = m.suggestedProducts
            .map((p) => `${p.name} (id=${p.id}, slug=${p.slug}, giá=${p.priceVnd}đ)`)
            .join("; ");
          content = `${content}\n[Sản phẩm đã gợi ý: ${list}]`;
        }
        return { role: m.role, content };
      });

      appendMessage(targetId, { role: "user", content: clean }, clean);
      setLoading(true);

      try {
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: clean,
            history: serializedHistory,
          }),
        });
        const json = (await res.json()) as {
          ok: boolean;
          data?: AiChatResponse;
          error?: { code: string; message: string };
        };

        if (res.ok && json.ok && json.data) {
          if (json.data.createdOrder) {
            recordRecentOrder(json.data.createdOrder);
            notifyAuthChanged();
          }
          appendMessage(targetId, {
            role: "assistant",
            content: json.data.reply,
            suggestedProducts: json.data.suggestedProducts,
            mcpToolUsed: json.data.mcpToolUsed,
            createdOrderCode: json.data.createdOrderCode ?? json.data.createdOrder?.orderCode,
            createdOrder: json.data.createdOrder,
            orderDraft: json.data.orderDraft,
            mcpToolsCalled: json.data.mcpToolsCalled,
          });
          return json.data;
        }

        const errMsg =
          json.error?.message ||
          "Hiện chưa thể kết nối trợ lý AI. Quý khách vui lòng thử lại sau ít phút.";
        appendMessage(targetId, {
          role: "assistant",
          content: errMsg,
          isError: true,
        });
        return null;
      } catch {
        appendMessage(targetId, {
          role: "assistant",
          content: "Không thể kết nối máy chủ tư vấn AI. Quý khách vui lòng thử lại.",
          isError: true,
        });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [activeSession, appendMessage, loading],
  );

  const submitQuickOrder = useCallback(
    async (params: {
      items: CartItem[];
      customerName: string;
      customerPhone: string;
      shippingAddress: string;
      paymentMethod?: CheckoutPaymentMethod;
      note?: string;
      voucherCode?: string;
    }): Promise<{ ok: boolean; error?: string; orderCode?: string }> => {
      if (!activeSession || params.items.length === 0 || loading) {
        return { ok: false, error: "Không có sản phẩm để đặt." };
      }
      const targetId = activeSession.id;
      setLoading(true);

      try {
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: "Đặt hàng qua Trợ lý AI",
            quickOrder: {
              customerName: params.customerName,
              customerPhone: params.customerPhone,
              shippingAddress: params.shippingAddress,
              paymentMethod: params.paymentMethod ?? "COD",
              note: params.note || "Đặt trực tiếp qua Trợ lý AI",
              voucherCode: params.voucherCode,
              items: params.items.map((i) => ({
                productId: i.productId,
                quantity: i.quantity,
              })),
            },
          }),
        });
        const json = (await res.json()) as {
          ok: boolean;
          data?: {
            reply: string;
            createdOrderCode?: string;
            createdOrder?: OrderSummary;
            mcpToolUsed?: string;
          };
          error?: { message: string };
        };

        if (!res.ok || !json.ok || !json.data) {
          return {
            ok: false,
            error: json.error?.message || "Không thể tạo đơn hàng. Quý khách vui lòng thử lại.",
          };
        }

        if (json.data.createdOrder) {
          recordRecentOrder(json.data.createdOrder, params.customerPhone);
        }
        notifyAuthChanged();
        clearCart();
        appendMessage(targetId, {
          role: "assistant",
          content: json.data.reply,
          createdOrderCode: json.data.createdOrderCode,
          createdOrder: json.data.createdOrder,
          mcpToolUsed: json.data.mcpToolUsed,
        });
        return { ok: true, orderCode: json.data.createdOrderCode };
      } catch {
        return { ok: false, error: "Lỗi kết nối khi tạo đơn hàng. Quý khách vui lòng thử lại." };
      } finally {
        setLoading(false);
      }
    },
    [activeSession, appendMessage, clearCart, loading, recordRecentOrder],
  );

  const injectAssistantNotice = useCallback(
    (content: string, extra?: Partial<UiChatMessage>) => {
      if (!activeSession) return;
      appendMessage(activeSession.id, { role: "assistant", content, ...extra });
    },
    [activeSession, appendMessage],
  );

  const markDraftConfirmed = useCallback(
    (messageIndex: number, orderCode: string) => {
      if (!activeSession) return;
      const targetId = activeSession.id;
      setSessions((prev) =>
        prev.map((s) =>
          s.id !== targetId
            ? s
            : {
                ...s,
                messages: s.messages.map((m, i) =>
                  i === messageIndex ? { ...m, draftConfirmedOrderCode: orderCode } : m,
                ),
              },
        ),
      );
    },
    [activeSession],
  );

  const dismissOrderDraft = useCallback(
    (messageIndex: number) => {
      if (!activeSession) return;
      const targetId = activeSession.id;
      setSessions((prev) =>
        prev.map((s) =>
          s.id !== targetId
            ? s
            : {
                ...s,
                messages: s.messages.map((m, i) =>
                  i === messageIndex ? { ...m, draftDismissed: true } : m,
                ),
              },
        ),
      );
    },
    [activeSession],
  );

  return {
    sessions,
    activeSession,
    activeSessionId,
    loading,
    setActiveSessionId,
    createNewSession,
    deleteSession,
    sendMessage,
    submitQuickOrder,
    injectAssistantNotice,
    markDraftConfirmed,
    dismissOrderDraft,
  };
}
