"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  ShoppingBag,
  SquarePen,
  Trash2,
  X,
} from "lucide-react";
import { AddressSelectorBlock } from "@/components/features/AddressSelectorBlock";
import {
  AgentCommerceDrawer,
  AgentOfferCompareCard,
} from "@/components/features/AgentCommercePanel";
import { VoucherCodeInput } from "@/components/features/VoucherCodeInput";
import { useAiChat } from "@/hooks/useAiChat";
import { useCart, type CartItem } from "@/hooks/useCart";
import {
  getDefaultShippingContact,
  saveGuestAddressIfNotExists,
  useSession,
} from "@/hooks/useSession";
import { formatVnd } from "@/lib/format";
import type {
  AgentDecisionLog,
  AgentOrderSummary,
  AgentRecurringRule,
  AgentWalletSummary,
  ProductSummary,
  VoucherPreviewResult,
} from "@/types/domain";

const PROMPT_STARTERS = [
  {
    title: "Tìm pad cute màu hồng / tặng bạn nữ",
    prompt:
      "Tôi thích phong cách dễ thương màu hồng pastel hoặc chó corgi để tặng bạn gái, tư vấn giúp tôi vài mẫu kèm giá nhé.",
  },
  {
    title: "Pad màu xanh biển hoặc họa tiết hổ",
    prompt:
      "Tôi muốn tìm pad chuột tông xanh nước biển như Sóng Thần Kanagawa hoặc dòng Pad Hổ/Mèo, tư vấn giúp tôi nhé.",
  },
  {
    title: "Pad văn phòng da PU / công thái học",
    prompt:
      "Tôi làm văn phòng hay mỏi cổ tay và thích góc bàn tối giản, có mẫu kê tay hoặc da PU/nỉ felt không?",
  },
  {
    title: "So sánh shop & đặt mua định kỳ",
    prompt: "So sánh giá các shop bán Pad Hổ cam và gợi ý shop uy tín nhất.",
  },
];

interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  loading: boolean;
  centered?: boolean;
}

function ChatComposer({
  value,
  onChange,
  onSubmit,
  loading,
  centered = false,
}: ChatComposerProps) {
  return (
    <div
      className={`rounded-[28px] bg-[#1E1F20] border border-white/12 focus-within:border-white/25 px-4 py-3 shadow-2xl transition-colors ${
        centered ? "w-full max-w-2xl" : "w-full"
      }`}
    >
      <textarea
        rows={centered ? 2 : 1}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onSubmit();
          }
        }}
        placeholder="Hỏi Trợ lý AI về kích cỡ, chất liệu, sở thích hoặc đặt mua pad chuột..."
        className="w-full resize-none border-0 bg-transparent text-sm sm:text-[15px] text-[#E3E3E3] placeholder:text-[#9AA0A6] focus:ring-0 outline-none px-1 py-1 max-h-40 leading-relaxed"
      />
      <div className="flex items-center justify-between pt-2">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 text-[11px] text-[#C4C7C5]">
          <img src="/icons/ai-star.png" alt="" className="w-3.5 h-3.5" aria-hidden="true" />
          <span>NULLH2O AI</span>
        </div>
        <button
          type="button"
          disabled={loading || !value.trim()}
          onClick={onSubmit}
          className="w-9 h-9 rounded-full bg-white text-[#131314] hover:bg-white/90 disabled:bg-white/15 disabled:text-white/35 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          aria-label="Gửi tin nhắn"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ArrowUp className="w-4 h-4 stroke-[2.25]" />
          )}
        </button>
      </div>
    </div>
  );
}

export function AiChatWorkspaceIsland() {
  const {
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
    dismissMessageComparison,
  } = useAiChat();
  const { addItem, aiDraft, clearAiDraft } = useCart();
  const { session } = useSession();

  const [input, setInput] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth >= 1024) {
      setSidebarOpen(true);
    }
  }, []);

  function closeSidebarOnMobile() {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  }
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [orderFormItems, setOrderFormItems] = useState<CartItem[] | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [note, setNote] = useState("");
  const [orderVoucher, setOrderVoucher] = useState<VoucherPreviewResult | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);

  // Agent Commerce state
  const [wallet, setWallet] = useState<AgentWalletSummary | null>(null);
  const [agentRules, setAgentRules] = useState<AgentRecurringRule[]>([]);
  const [agentOrders, setAgentOrders] = useState<AgentOrderSummary[]>([]);
  const [agentLogs, setAgentLogs] = useState<AgentDecisionLog[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const refreshAgentData = useCallback(async () => {
    try {
      const [walletRes, rulesRes, ordersRes] = await Promise.all([
        fetch("/api/agent/wallet"),
        fetch("/api/agent/rules"),
        fetch("/api/agent/orders"),
      ]);

      if (walletRes.ok) {
        const wJson = (await walletRes.json()) as { ok: boolean; data?: AgentWalletSummary };
        if (wJson.ok && wJson.data) setWallet(wJson.data);
      }
      if (rulesRes.ok) {
        const rJson = (await rulesRes.json()) as {
          ok: boolean;
          data?: { rules: AgentRecurringRule[] };
        };
        if (rJson.ok && rJson.data) setAgentRules(rJson.data.rules);
      }
      if (ordersRes.ok) {
        const oJson = (await ordersRes.json()) as {
          ok: boolean;
          data?: { orders: AgentOrderSummary[]; logs: AgentDecisionLog[] };
        };
        if (oJson.ok && oJson.data) {
          setAgentOrders(oJson.data.orders);
          setAgentLogs(oJson.data.logs);
        }
      }
    } catch {
      // Ignore transient network errors during background refresh
    }
  }, []);

  useEffect(() => {
    void refreshAgentData();
  }, [refreshAgentData, session.authenticated, session.userId]);

  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeSession?.messages.length, loading, orderFormItems]);

  useEffect(() => {
    if (aiDraft?.openOrderForm && aiDraft.items.length > 0) {
      setOrderVoucher(null);
      setOrderFormItems(aiDraft.items);
      const contact = getDefaultShippingContact(session);
      if (!customerName && contact.recipientName) setCustomerName(contact.recipientName);
      if (!customerPhone && contact.phone) setCustomerPhone(contact.phone);
      if (!shippingAddress && contact.shippingAddress) {
        setShippingAddress(contact.shippingAddress);
      }
      const summary = aiDraft.items
        .map((i) => `${i.name} × ${i.quantity}`)
        .join(", ");
      injectAssistantNotice(
        `Đã chọn sản phẩm để đặt hàng: ${summary}. Quý khách vui lòng điền thông tin người nhận bên dưới để hoàn tất đơn.`,
      );
      clearAiDraft();
    }
  }, [
    aiDraft,
    clearAiDraft,
    injectAssistantNotice,
    session,
    customerName,
    customerPhone,
    shippingAddress,
  ]);

  function startOrderForProduct(p: ProductSummary) {
    setOrderError(null);
    setOrderVoucher(null);
    const contact = getDefaultShippingContact(session);
    if (!customerName && contact.recipientName) setCustomerName(contact.recipientName);
    if (!customerPhone && contact.phone) setCustomerPhone(contact.phone);
    if (!shippingAddress && contact.shippingAddress) {
      setShippingAddress(contact.shippingAddress);
    }
    setOrderFormItems([
      {
        productId: p.id,
        slug: p.slug,
        name: p.name,
        priceVnd: p.priceVnd,
        weightLabel: p.weightLabel,
        primaryImage: p.primaryImage,
        quantity: 1,
      },
    ]);
  }

  const handleSendChat = useCallback(
    async (text: string) => {
      const res = await sendMessage(text);
      if (!res) return;
      if (
        res.createdRule ||
        res.agentOrder ||
        res.comparison ||
        (res.mcpToolsCalled && res.mcpToolsCalled.length > 0)
      ) {
        void refreshAgentData();
      }
    },
    [refreshAgentData, sendMessage],
  );

  async function handleSubmit() {
    const text = input.trim();
    if (!text || loading) return;
    setInput("");
    await handleSendChat(text);
  }

  async function handleOrderSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!orderFormItems) return;
    setOrderError(null);
    const res = await submitQuickOrder({
      items: orderFormItems,
      customerName,
      customerPhone,
      shippingAddress,
      note,
      voucherCode: orderVoucher?.voucher.code,
    });
    if (!res.ok) {
      setOrderError(res.error || "Tạo đơn thất bại.");
      return;
    }
    if (!session.authenticated) {
      saveGuestAddressIfNotExists({
        recipientName: customerName,
        phone: customerPhone,
        shippingAddress,
      });
    }
    setOrderFormItems(null);
    setOrderVoucher(null);
    setNote("");
  }

  function copyReply(text: string, idx: number) {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1800);
    });
  }

  const messages = activeSession?.messages ?? [];
  const isFreshConversation =
    messages.length <= 1 && !orderFormItems && !loading;
  const activeRulesCount = agentRules.filter((r) => r.status === "ACTIVE").length;
  const pendingApprovalCount = agentOrders.filter(
    (o) => o.status === "PENDING_APPROVAL",
  ).length;

  return (
    <div className="h-[calc(100dvh-4rem)] sm:h-[calc(100dvh-5rem)] lg:h-[calc(100dvh-6rem)] relative flex bg-[#131314] text-[#E3E3E3] overflow-hidden">
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar (Mobile slide-over drawer, Desktop docked) */}
      <aside
        className={`${
          sidebarOpen
            ? "fixed inset-y-0 left-0 z-50 w-72 lg:static lg:z-auto border-r"
            : "hidden lg:flex lg:w-0 lg:overflow-hidden"
        } transition-all duration-200 border-white/8 bg-[#171717] flex flex-col shrink-0`}
      >
        <div className="p-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              createNewSession();
              closeSidebarOnMobile();
            }}
            className="flex-1 inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-full bg-white/6 hover:bg-white/12 text-[#E3E3E3] text-sm font-medium transition-colors cursor-pointer"
          >
            <SquarePen className="w-4 h-4 text-[#C4C7C5]" />
            <span>Cuộc trò chuyện mới</span>
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-2 rounded-full text-[#9AA0A6] hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Đóng thanh lịch sử"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
          <div className="space-y-1">
            <p className="px-2.5 pb-1 text-[11px] font-medium text-[#9AA0A6]">
              Gần đây ({sessions.length})
            </p>
            {sessions.map((s) => {
              const active = s.id === activeSessionId;
              return (
                <div
                  key={s.id}
                  className={`group flex items-center justify-between gap-1.5 px-3 py-2 rounded-lg text-[13px] transition-colors ${
                    active
                      ? "bg-[#282A2C] text-white font-medium"
                      : "text-[#C4C7C5] hover:bg-white/6"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSessionId(s.id);
                      closeSidebarOnMobile();
                    }}
                    className="flex-1 text-left truncate cursor-pointer"
                  >
                    {s.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSession(s.id)}
                    className="opacity-70 lg:opacity-0 group-hover:opacity-100 text-[#9AA0A6] hover:text-red-400 p-0.5 cursor-pointer"
                    aria-label="Xóa hội thoại"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="space-y-1.5 pt-3 border-t border-white/8">
            <p className="px-2.5 pb-0.5 text-[11px] font-medium text-[#9AA0A6]">
              Gợi ý câu hỏi nhanh
            </p>
            <div className="space-y-1">
              {PROMPT_STARTERS.map((starter) => (
                <button
                  key={starter.title}
                  type="button"
                  onClick={() => {
                    closeSidebarOnMobile();
                    void handleSendChat(starter.prompt);
                  }}
                  disabled={loading}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/6 text-xs text-[#C4C7C5] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  {starter.title}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="p-3.5 border-t border-white/8 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#282A2C] flex items-center justify-center shrink-0">
            <img src="/icons/ai-star.png" alt="" className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#E3E3E3] truncate">
              NULLH2O Gear
            </p>
            <p className="text-[11px] text-[#9AA0A6] truncate">
              Trợ Lý AI Tư Vấn
            </p>
          </div>
        </div>
      </aside>

      {/* Main Chat Canvas (Obsidian Herbal Glow Aesthetic) */}
      <div className="flex-1 flex flex-col min-w-0 bg-[radial-gradient(ellipse_at_top,_rgba(39,146,89,0.11)_0%,_#131314_62%)]">
        {/* Minimal Top Sub-bar */}
        <div className="px-4 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-2 sm:gap-4 border-b border-white/6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="p-2 rounded-full text-[#C4C7C5] hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
              aria-label="Ẩn/hiện lịch sử chat"
            >
              {sidebarOpen ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" />
              )}
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <img src="/icons/ai-star.png" alt="" className="w-4 h-4 shrink-0" aria-hidden="true" />
              <h1 className="text-sm font-medium text-[#E3E3E3] truncate">
                {activeSession?.title && activeSession.title !== "Cuộc trò chuyện mới"
                  ? activeSession.title
                  : "Trợ Lý AI Tư Vấn"}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Live Credit Wallet pill (requires login; managed by Admin) */}
            {session.authenticated ? (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#1E1F20] border border-white/12 text-xs">
                <span className="text-[#9AA0A6]">Ví:</span>
                <span className="font-semibold text-[#E5C17B] whitespace-nowrap">
                  {formatVnd(wallet?.balanceVnd ?? 0)}
                </span>
              </div>
            ) : (
              <Link
                href="/tai-khoan"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1E1F20] hover:bg-[#282A2C] border border-[#E5C17B]/35 text-xs text-[#E5C17B] transition-colors"
                title="Đăng nhập tài khoản để sử dụng Ví Credit & đặt mua định kỳ"
              >
                <span>Ví Credit:</span>
                <span className="font-semibold underline underline-offset-2 whitespace-nowrap">
                  Đăng nhập
                </span>
              </Link>
            )}

            {/* Agent Commerce Drawer Trigger */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1E1F20] hover:bg-[#282A2C] border border-white/15 text-xs font-medium text-[#E3E3E3] transition-colors cursor-pointer"
            >
              <span>Agent Commerce</span>
              {activeRulesCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/35">
                  {activeRulesCount}
                </span>
              )}
              {pendingApprovalCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  {pendingApprovalCount} duyệt
                </span>
              )}
            </button>

            <Link
              href="/tra-cuu"
              className="hidden sm:inline-flex text-xs px-3.5 py-1.5 rounded-full border border-white/15 hover:bg-white/8 text-[#E3E3E3] transition-colors"
            >
              Tra cứu đơn
            </Link>
          </div>
        </div>

        {isFreshConversation ? (
          /* Mode A: Centered Gemini / ChatGPT Welcome View */
          <div className="flex-1 overflow-y-auto flex flex-col items-center justify-center px-3.5 sm:px-4 py-6 sm:pb-10">
            <div className="flex items-center gap-2.5 mb-2.5 sm:mb-3">
              <img src="/icons/ai-star.png" alt="" className="w-7 h-7 sm:w-8 sm:h-8" aria-hidden="true" />
            </div>
            <h2 className="text-xl sm:text-3xl font-medium text-[#E3E3E3] tracking-tight text-center">
              Chúng ta nên bắt đầu từ đâu nhỉ?
            </h2>
            <p className="text-xs sm:text-sm text-[#9AA0A6] text-center mt-1.5 sm:mt-2 mb-5 sm:mb-7 max-w-lg">
              Hỏi Trợ lý AI về kích cỡ, chất liệu, sở thích desk setup hoặc đặt mua pad chuột chính hãng.
            </p>

            <ChatComposer
              value={input}
              onChange={setInput}
              onSubmit={() => void handleSubmit()}
              loading={loading}
              centered
            />

            <div className="mt-4 flex flex-wrap justify-center gap-2 max-w-2xl">
              {PROMPT_STARTERS.map((starter) => (
                <button
                  key={starter.title}
                  type="button"
                  onClick={() => void handleSendChat(starter.prompt)}
                  disabled={loading}
                  className="px-4 py-2 rounded-full bg-[#1E1F20] hover:bg-[#282A2C] border border-white/10 text-xs text-[#E3E3E3] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {starter.title}
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* Mode B: Active Conversation Stream */
          <>
            <div className="flex-1 overflow-y-auto px-4 lg:px-8 py-6">
              <div className="max-w-3xl mx-auto space-y-6">
                {messages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`flex gap-3.5 ${
                      msg.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    {msg.role === "assistant" && (
                      <div className="w-8 h-8 rounded-full bg-[#1E1F20] border border-white/10 flex items-center justify-center shrink-0 mt-0.5">
                        <img
                          src="/icons/ai-star.png"
                          alt=""
                          className="w-4 h-4"
                          aria-hidden="true"
                        />
                      </div>
                    )}

                    <div
                      className={`flex flex-col space-y-2.5 ${
                        msg.role === "user"
                          ? "items-end max-w-[80%]"
                          : "items-start flex-1 min-w-0"
                      }`}
                    >
                      <div
                        className={`text-sm sm:text-[15px] leading-relaxed whitespace-pre-line ${
                          msg.role === "user"
                            ? "rounded-3xl bg-[#282A2C] text-[#ECECEC] px-5 py-3"
                            : msg.isError
                              ? "rounded-2xl bg-red-950/60 text-red-200 border border-red-500/30 px-4 py-3 w-full"
                              : "text-[#E3E3E3] pt-0.5 w-full"
                        }`}
                      >
                        {msg.content}

                        {msg.role === "assistant" && !msg.isError && idx > 0 && (
                          <div className="mt-2.5 flex justify-start">
                            <button
                              type="button"
                              onClick={() => copyReply(msg.content, idx)}
                              className="inline-flex items-center gap-1.5 text-xs text-[#9AA0A6] hover:text-white transition-colors cursor-pointer"
                            >
                              {copiedIdx === idx ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  <span>Đã chép</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Sao chép</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>

                      {msg.mcpToolsCalled && msg.mcpToolsCalled.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-medium text-emerald-300">
                            MCP: {msg.mcpToolsCalled.join(" → ")}
                          </span>
                        </div>
                      )}

                      {msg.createdRule && (
                        <div className="w-full p-3.5 rounded-2xl bg-emerald-950/35 border border-emerald-500/35 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-emerald-300">
                              Đã kích hoạt lịch tự động mua định kỳ
                            </span>
                            <button
                              type="button"
                              onClick={() => setDrawerOpen(true)}
                              className="px-3 py-1 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-[11px] font-semibold text-emerald-200 cursor-pointer transition-colors"
                            >
                              Mở Agent Commerce
                            </button>
                          </div>
                          <p className="text-xs text-[#E3E3E3]">
                            <strong>{msg.createdRule.productName}</strong> · SL: {msg.createdRule.quantity} ·{" "}
                            Mỗi <strong>{msg.createdRule.intervalDays} ngày</strong> · Trần giá{" "}
                            <strong className="text-[#E5C17B]">{formatVnd(msg.createdRule.maxTotalVnd)}</strong> · Rating ≥{" "}
                            {msg.createdRule.minRating}★ ({msg.createdRule.preference})
                          </p>
                        </div>
                      )}

                      {msg.agentOrder && (
                        <div className="w-full p-3.5 rounded-2xl bg-emerald-950/35 border border-emerald-500/35 flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs text-[#E3E3E3]">
                            <span className="font-semibold text-emerald-300">
                              Đã đặt đơn bằng Ví Credit ({msg.agentOrder.orderCode}):
                            </span>{" "}
                            {msg.agentOrder.productName} tại <strong>{msg.agentOrder.shopName}</strong> ·{" "}
                            <strong className="text-[#E5C17B]">{formatVnd(msg.agentOrder.totalVnd)}</strong>
                          </div>
                          <Link
                            href={`/tra-cuu?orderCode=${encodeURIComponent(msg.agentOrder.orderCode)}`}
                            className="px-3 py-1 rounded-full bg-white text-[#131314] text-[11px] font-semibold"
                          >
                            Tra cứu đơn
                          </Link>
                        </div>
                      )}

                      {msg.createdOrderCode && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <Link
                            href={`/tra-cuu?orderCode=${encodeURIComponent(msg.createdOrderCode)}`}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-[#131314] hover:bg-white/90 text-xs font-semibold transition-colors"
                          >
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            <span>Tra cứu đơn {msg.createdOrderCode}</span>
                          </Link>
                        </div>
                      )}

                      {msg.suggestedProducts && msg.suggestedProducts.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 sm:gap-3 w-full pt-1">
                          {msg.suggestedProducts.map((p) => (
                            <div
                              key={p.id}
                              className="flex flex-col justify-between p-3 rounded-2xl bg-[#1E1F20] border border-white/10 hover:border-white/25 transition-colors gap-3"
                            >
                              <div className="flex items-start gap-2.5">
                                <img
                                  src={p.primaryImage}
                                  alt={p.name}
                                  className="w-12 h-12 rounded-xl object-cover border border-white/10 shrink-0"
                                />
                                <div className="min-w-0">
                                  <Link
                                    href={`/san-pham/${p.slug}`}
                                    className="text-xs font-medium text-white hover:underline line-clamp-2"
                                  >
                                    {p.name}
                                  </Link>
                                  <p className="text-xs font-semibold text-[#E5C17B] mt-0.5">
                                    {formatVnd(p.priceVnd)}
                                  </p>
                                  <p className="text-[11px] text-[#9AA0A6]">
                                    Còn {p.stock} sp
                                  </p>
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={p.stock <= 0}
                                    onClick={() => startOrderForProduct(p)}
                                    className="flex-1 py-1.5 px-3 rounded-full bg-white text-[#131314] hover:bg-white/90 text-[11px] font-semibold whitespace-nowrap cursor-pointer disabled:opacity-40 transition-colors"
                                  >
                                    Đặt ngay
                                  </button>
                                  <button
                                    type="button"
                                    disabled={p.stock <= 0}
                                    onClick={() =>
                                      addItem({
                                        productId: p.id,
                                        slug: p.slug,
                                        name: p.name,
                                        priceVnd: p.priceVnd,
                                        weightLabel: p.weightLabel,
                                        primaryImage: p.primaryImage,
                                      })
                                    }
                                    className="p-2 rounded-full border border-white/15 text-[#E3E3E3] hover:bg-white/10 cursor-pointer disabled:opacity-40 transition-colors"
                                    title="Thêm vào giỏ"
                                  >
                                    <ShoppingBag className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    injectAssistantNotice(
                                      `Bảng so sánh nhà cung cấp & đặt mua định kỳ cho ${p.name}:`,
                                      { compareProductId: p.id },
                                    )
                                  }
                                  className="w-full py-1.5 px-3 rounded-full border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-200 text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors"
                                >
                                  So sánh Shop
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {(msg.compareProductId || msg.comparison?.product?.id) && (
                        <div className="w-full pt-1">
                          <AgentOfferCompareCard
                            key={`${activeSessionId}-${idx}-${msg.compareProductId ?? msg.comparison!.product.id}`}
                            productId={msg.compareProductId ?? msg.comparison!.product.id}
                            initialData={msg.comparison}
                            authenticated={session.authenticated}
                            walletBalanceVnd={wallet?.balanceVnd ?? 0}
                            onClose={() => dismissMessageComparison(idx)}
                            onOrderCompleted={(notice, orderCode) => {
                              injectAssistantNotice(
                                notice,
                                orderCode ? { createdOrderCode: orderCode } : undefined,
                              );
                              void refreshAgentData();
                            }}
                            onRuleCreated={(notice) => {
                              injectAssistantNotice(notice);
                              void refreshAgentData();
                            }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {orderFormItems && (
                  <form
                    onSubmit={handleOrderSubmit}
                    className="p-5 rounded-2xl bg-[#1E1F20] border border-white/15 space-y-3 shadow-lg"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#E5C17B]">
                        Đặt hàng nhanh cùng Trợ lý AI
                      </span>
                      <button
                        type="button"
                        onClick={() => setOrderFormItems(null)}
                        className="text-xs text-[#9AA0A6] hover:text-white cursor-pointer"
                      >
                        Đóng
                      </button>
                    </div>
                    <p className="text-sm text-white font-medium">
                      {orderFormItems.map((i) => `${i.name} × ${i.quantity}`).join(", ")} —{" "}
                      <span className="text-[#E5C17B] font-semibold">
                        {formatVnd(
                          orderFormItems.reduce((s, i) => s + i.priceVnd * i.quantity, 0),
                        )}
                      </span>
                    </p>
                    {orderError && (
                      <p className="text-xs text-red-200 bg-red-950/60 border border-red-500/30 p-2.5 rounded-lg">
                        {orderError}
                      </p>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Họ tên người nhận *"
                        className="px-3.5 py-2.5 text-xs rounded-xl border border-white/15 bg-[#131314] text-white placeholder:text-[#9AA0A6] focus:border-white/35 outline-none"
                      />
                      <input
                        required
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="Số điện thoại *"
                        className="px-3.5 py-2.5 text-xs rounded-xl border border-white/15 bg-[#131314] text-white placeholder:text-[#9AA0A6] focus:border-white/35 outline-none"
                      />
                    </div>
                    <AddressSelectorBlock
                      theme="dark"
                      addresses={session.addresses}
                      value={shippingAddress}
                      onChange={setShippingAddress}
                      currentPhone={customerPhone}
                      onSelectPhone={setCustomerPhone}
                      onSelectSavedAddress={(addr) => {
                        setCustomerName(addr.recipientName);
                        setCustomerPhone(addr.phone);
                      }}
                    />
                    <input
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Ghi chú đơn (tuỳ chọn)"
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-white/15 bg-[#131314] text-white placeholder:text-[#9AA0A6] focus:border-white/35 outline-none"
                    />
                    {(() => {
                      const orderSubtotalVnd = orderFormItems.reduce(
                        (s, i) => s + i.priceVnd * i.quantity,
                        0,
                      );
                      const finalTotalVnd = Math.max(
                        0,
                        orderSubtotalVnd - (orderVoucher?.discountVnd ?? 0),
                      );
                      return (
                        <div className="space-y-2.5">
                          <VoucherCodeInput
                            theme="dark"
                            subtotalVnd={orderSubtotalVnd}
                            applied={orderVoucher}
                            onApply={setOrderVoucher}
                            placeholder="Nhập mã voucher giảm giá (nếu có)"
                          />
                          <div className="flex items-center justify-between text-xs px-1 pt-1 border-t border-white/10">
                            <span className="text-[#9AA0A6]">Tổng thanh toán dự kiến</span>
                            <span className="text-sm font-semibold text-[#E5C17B]">
                              {formatVnd(finalTotalVnd)}
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-2.5 rounded-full bg-white text-[#131314] text-xs font-semibold hover:bg-white/90 cursor-pointer disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2"
                    >
                      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{loading ? "Đang tạo đơn hàng..." : "Xác Nhận Đặt Hàng"}</span>
                    </button>
                  </form>
                )}

                {loading && !orderFormItems && (
                  <div className="flex items-center gap-3 text-xs text-[#9AA0A6]">
                    <div className="w-8 h-8 rounded-full bg-[#1E1F20] border border-white/10 flex items-center justify-center">
                      <img
                        src="/icons/ai-star.png"
                        alt=""
                        className="w-4 h-4 animate-pulse"
                        aria-hidden="true"
                      />
                    </div>
                    <span>Trợ lý AI đang chuẩn bị câu trả lời...</span>
                  </div>
                )}

                <div ref={endRef} />
              </div>
            </div>

            {/* Bottom Floating Pill Composer */}
            <div className="px-3 sm:px-4 lg:px-8 pb-3 sm:pb-4 pt-1.5 sm:pt-2">
              <div className="max-w-3xl mx-auto">
                <ChatComposer
                  value={input}
                  onChange={setInput}
                  onSubmit={() => void handleSubmit()}
                  loading={loading}
                />
                <p className="hidden sm:block text-[11px] text-[#9AA0A6] mt-2 text-center">
                  Trợ lý AI — NULLH2O Gear · Dữ liệu sản phẩm &amp; tồn kho cập nhật trực tiếp từ hệ thống.
                </p>
              </div>
            </div>
          </>
        )}
      </div>

      <AgentCommerceDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        authenticated={session.authenticated}
        wallet={wallet}
        rules={agentRules}
        orders={agentOrders}
        logs={agentLogs}
        onRefreshAll={refreshAgentData}
        onNotifyChat={(msg) => {
          injectAssistantNotice(msg);
        }}
      />
    </div>
  );
}
