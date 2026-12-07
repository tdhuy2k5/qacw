import crypto from "node:crypto";
import { getDb } from "@/db/database";
import { ServiceError } from "@/lib/errors";
import { formatVnd } from "@/lib/format";
import { MCP_TOOLS_CATALOG } from "@/services/AdminService";
import { getUserAiAddressContext } from "@/services/AuthService";
import { getProductBySlug, listProducts } from "@/services/CatalogService";
import {
  getGeminiChatModel,
  retrieveRelevantProducts,
} from "@/services/EmbeddingService";
import { createOrder, lookupOrderPublic } from "@/services/OrderService";
import { previewVoucher } from "@/services/VoucherService";
import {
  compareProductOffers,
  createRecurringRule,
  getWallet,
  listAgentDecisionLogs,
  listRecurringRules,
  manageRecurringRule,
  placeCreditOrder,
  runRecurringCycle,
  topUpWallet,
} from "@/services/AgentCommerceService";
import type {
  AgentCompareOffersResult,
  AgentOrderSummary,
  AgentPreference,
  AgentRecurringRule,
  AiChatResponse,
  AiQuickOrderInput,
  ChatMessage,
  CreateOrderInput,
  OrderSummary,
  ProductSummary,
} from "@/types/domain";

const CHAT_ENABLED_TOOL_NAMES = new Set([
  "list_products",
  "create_order",
  "compare_offers",
  "get_wallet_balance",
  "place_order_with_credits",
  "create_recurring_rule",
  "manage_recurring_rules",
  "run_recurring_cycle",
  "validate_voucher",
]);

function mergeInterleavedProducts(
  batches: ProductSummary[][],
): ProductSummary[] | undefined {
  if (batches.length === 0) return undefined;
  const maxLen = Math.max(...batches.map((b) => b.length));
  const seenIds = new Set<string>();
  const merged: ProductSummary[] = [];

  for (let i = 0; i < maxLen; i += 1) {
    for (const batch of batches) {
      const item = batch[i];
      if (!item || seenIds.has(item.id)) continue;
      seenIds.add(item.id);
      merged.push(item);
    }
  }
  return merged.length > 0 ? merged : undefined;
}

function selectDiverseSuggestedProducts(
  candidates: ProductSummary[],
  maxCount = 3,
): ProductSummary[] {
  const uniqueById: ProductSummary[] = [];
  const seenIds = new Set<string>();
  for (const item of candidates) {
    if (seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    uniqueById.push(item);
  }

  const chosen: ProductSummary[] = [];
  const chosenIds = new Set<string>();
  const seenGroups = new Set<string>();

  // Pass 1: maximize design-family diversity (each design family has its own primaryImage)
  for (const item of uniqueById) {
    if (chosen.length >= maxCount) break;
    const groupKey = item.primaryImage || item.id;
    if (seenGroups.has(groupKey)) continue;
    seenGroups.add(groupKey);
    chosen.push(item);
    chosenIds.add(item.id);
  }

  // Pass 2: fill any remaining slots when fewer than maxCount distinct design families matched
  for (const item of uniqueById) {
    if (chosen.length >= maxCount) break;
    if (chosenIds.has(item.id)) continue;
    chosen.push(item);
    chosenIds.add(item.id);
  }

  return chosen;
}

function resolveSuggestedProductsFromReply(params: {
  replyText: string;
  recommendedCardRefs: string[];
  activeCatalog: ProductSummary[];
  ragProducts: ProductSummary[];
  listedProducts?: ProductSummary[];
}): ProductSummary[] {
  const bySlug = new Map<string, ProductSummary>();
  const byId = new Map<string, ProductSummary>();
  for (const p of params.activeCatalog) {
    bySlug.set(p.slug.toLowerCase(), p);
    byId.set(p.id.toLowerCase(), p);
  }

  // 1. Single Source of Truth: explicit [[CARDS: ...]] emitted by AI to match its answer
  if (params.recommendedCardRefs.length > 0) {
    const resolvedFromTag: ProductSummary[] = [];
    for (const ref of params.recommendedCardRefs) {
      const key = ref.toLowerCase();
      const matched = bySlug.get(key) ?? byId.get(key);
      if (matched) resolvedFromTag.push(matched);
    }
    if (resolvedFromTag.length > 0) {
      return selectDiverseSuggestedProducts(resolvedFromTag, 3);
    }
  }

  // 2. Fallback if model omitted tag: match active product names/slugs actually cited in replyText (in order of appearance)
  const lowerReply = params.replyText.toLowerCase();
  const occupiedRanges: Array<[number, number]> = [];
  const hits: Array<{ index: number; product: ProductSummary }> = [];
  const sortedByNameLen = [...params.activeCatalog].sort(
    (a, b) => b.name.length - a.name.length,
  );

  for (const prod of sortedByNameLen) {
    const slugIdx = lowerReply.indexOf(prod.slug.toLowerCase());
    if (slugIdx !== -1) {
      hits.push({ index: slugIdx, product: prod });
      continue;
    }
    const nameLower = prod.name.toLowerCase();
    const idx = lowerReply.indexOf(nameLower);
    if (idx === -1) continue;
    const end = idx + nameLower.length;
    const overlapsLonger = occupiedRanges.some(
      ([s, e]) => idx >= s && end <= e,
    );
    if (overlapsLonger) continue;
    occupiedRanges.push([idx, end]);
    hits.push({ index: idx, product: prod });
  }

  if (hits.length > 0) {
    hits.sort((a, b) => a.index - b.index);
    return selectDiverseSuggestedProducts(
      hits.map((h) => h.product),
      3,
    );
  }

  // 3. Final fallback when reply contains no specific product name (e.g. generic inquiry)
  if (params.listedProducts && params.listedProducts.length > 0) {
    return selectDiverseSuggestedProducts(
      [...params.listedProducts, ...params.ragProducts],
      3,
    );
  }
  return selectDiverseSuggestedProducts(params.ragProducts, 3);
}

function toGeminiSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(toGeminiSchema);
  if (!node || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    if (k === "type" && typeof v === "string") {
      out[k] = v.toUpperCase();
    } else {
      out[k] = toGeminiSchema(v);
    }
  }
  return out;
}

const AGENT_GEMINI_TOOLS = MCP_TOOLS_CATALOG.filter((t) =>
  CHAT_ENABLED_TOOL_NAMES.has(t.name),
).map((t) => ({
  name: t.name,
  description: t.description,
  parameters: toGeminiSchema(t.inputSchema),
}));

interface GeminiPart {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: {
    name: string;
    args?: Record<string, unknown>;
  };
  functionResponse?: {
    name: string;
    response: Record<string, unknown>;
  };
}

interface GeminiContentTurn {
  role: "user" | "model";
  parts: GeminiPart[];
}

async function recordMcpLog(
  toolName: string,
  requestSummary: string,
  responseStatus: "OK" | "ERROR",
  durationMs: number,
): Promise<void> {
  try {
    const db = await getDb();
    await db.run(
      `INSERT INTO mcp_logs (id, tool_name, request_summary, response_status, duration_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      `mcp-${crypto.randomUUID().slice(0, 8)}`,
      toolName,
      requestSummary.slice(0, 200),
      responseStatus,
      Math.max(0, Math.round(durationMs)),
      new Date().toISOString(),
    );
  } catch {
    // Non-blocking audit log
  }
}

interface GeminiToolExecResult {
  text: string;
  modelUsed: string;
  mcpToolsCalled: string[];
  comparison?: AgentCompareOffersResult;
  createdRule?: AgentRecurringRule;
  agentOrder?: AgentOrderSummary;
  listedProducts?: ProductSummary[];
  recommendedCardRefs: string[];
}

interface GeminiRawResponse {
  candidates?: Array<{
    content?: { role?: string; parts?: GeminiPart[] };
  }>;
}

async function callGeminiWithFallback(
  apiKey: string,
  primaryModel: string,
  bodyObj: Record<string, unknown>,
): Promise<{ json: GeminiRawResponse; modelUsed: string }> {
  const candidates = [
    ...new Set([primaryModel, "gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite"]),
  ];

  let lastErr: ServiceError | null = null;

  for (const model of candidates) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model,
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const maxAttempts = model === primaryModel ? 2 : 1;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      let res: Response;
      try {
        res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(bodyObj),
          signal: AbortSignal.timeout(20000),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Network error";
        lastErr = new ServiceError(
          "GEMINI_CHAT_NETWORK_ERROR",
          `Không kết nối được Gemini API (${model}): ${msg}`,
          502,
        );
        break;
      }

      const rawBody = await res.text();
      if (res.ok) {
        return {
          json: JSON.parse(rawBody) as GeminiRawResponse,
          modelUsed: model,
        };
      }

      let apiErrMsg = rawBody;
      try {
        const parsed = JSON.parse(rawBody) as { error?: { message?: string } };
        if (parsed.error?.message) apiErrMsg = parsed.error.message;
      } catch {
        // keep raw text
      }

      lastErr = new ServiceError(
        "GEMINI_CHAT_API_ERROR",
        `Gemini Chat API lỗi HTTP ${res.status} (${model}): ${apiErrMsg}`,
        res.status >= 400 && res.status < 600 ? res.status : 502,
      );

      if (res.status !== 503 && res.status !== 429) {
        throw lastErr;
      }

      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 800));
      }
    }
  }

  throw lastErr ?? new ServiceError("GEMINI_CHAT_API_ERROR", "Không gọi được Gemini API.", 503);
}

async function generateGeminiRagReply(
  userMessage: string,
  history: ChatMessage[],
  ragContext: string,
  userAddressContext?: string,
  userId?: string,
): Promise<GeminiToolExecResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new ServiceError(
      "GEMINI_NOT_CONFIGURED",
      "Chưa cấu hình GEMINI_API_KEY trong .env.local.",
      503,
    );
  }

  let activeModel = getGeminiChatModel();

  const systemPrompt = [
    "Bạn là Trợ lý AI tư vấn sản phẩm & Agent Commerce của NULLH2O Gear (Chuyên Pad chuột & Phụ kiện Desk Setup).",
    "NGUYÊN TẮC BẮT BUỘC:",
    "1. Chỉ tư vấn dựa trên NGỮ CẢNH SẢN PHẨM THẬT từ RAG DB, lịch sử hội thoại (`[Sản phẩm đã gợi ý: ...]`) hoặc kết quả gọi MCP tools. Tuyệt đối không bịa đặt sản phẩm hay giá tiền.",
    "2. Báo giá chính xác bằng VND (ví dụ: 55.000 ₫, 139.000 ₫), nêu rõ kích cỡ, chất liệu, màu sắc/họa tiết, tồn kho và câu trả lời đầy đủ, KHÔNG cắt cụt ý.",
    "3. TƯ VẤN THEO SỞ THÍCH & ĐỌC KỸ LỊCH SỬ HỘI THOẠI: Nếu khách mô tả gu/sở thích (màu nền xanh/cam/hồng, con vật mèo/hổ/corgi, phong cách cute/chibi/tối giản, kích cỡ 26x21/45x40/80x30/90x40, chơi game hay văn phòng, ngân sách), hãy đối chiếu đúng sản phẩm phù hợp nhất trong RAG/DB (`list_products` nếu cần tìm thêm). Nếu khách nhắc tới sản phẩm ở lượt trước (ví dụ: 'mẫu 55000', 'bản deskmat', 'đặt nó hàng tuần'), hãy lấy đúng `id` sản phẩm từ `[Sản phẩm đã gợi ý: ...]`.",
    "4. CHỦ ĐỘNG GỌI MCP TOOLS: Hệ thống có sẵn Agent Commerce & Voucher MCP tools (`compare_offers`, `get_wallet_balance`, `validate_voucher`, `place_order_with_credits`, `create_order`, `create_recurring_rule`, `manage_recurring_rules`, `run_recurring_cycle`):",
    "   - Nếu khách nhập mã voucher khi hỏi mua hoặc đặt hàng (Credit hoặc COD/chuyển khoản), hãy gọi `validate_voucher` để kiểm tra mức giảm, rồi truyền `voucherCode` vào `place_order_with_credits` hoặc `create_order` (lưu ý mỗi voucher chỉ dùng 1 lần). Nếu khách chuẩn bị đặt hàng mà chưa gửi mã voucher, hãy nhắc nhẹ khách có thể nhập mã voucher (nếu có) ngay trong chat hoặc trong form đặt hàng.",
    "   - Khi khách muốn so sánh shop, mua theo giá tốt/uy tín/giao nhanh, hoặc đặt mua định kỳ ('hàng tuần' => intervalDays=7, 'hàng tháng' => intervalDays=30), HÃY GỌI NGAY `compare_offers` (với preference='cheapest' nếu khách đòi giá tốt, hoặc 'balanced'), kiểm tra `get_wallet_balance` nếu cần, và GỌI NGAY `create_recurring_rule` (với `maxTotalVnd` hợp lý, ví dụ bằng ~110%-115% giá tổng tốt nhất từ `compare_offers`, hoặc đúng ngân sách khách nêu) hoặc `place_order_with_credits` theo đúng yêu cầu khách — đừng chỉ giải thích suông!",
    "   - Không tự ý gọi `place_order_with_credits` trừ khi khách xác nhận mua ngay; nếu khách nói 'muốn đặt nó hàng tuần nếu có giá tốt', hãy gọi `compare_offers` + `create_recurring_rule` (không tự trừ tiền mua ngay trừ khi khách bảo 'mua ngay lần đầu luôn').",
    "   - QUY TẮC BẮT BUỘC VỀ ĐĂNG NHẬP & VÍ CREDIT: Chỉ tài khoản ĐÃ ĐĂNG NHẬP (và đã có Số điện thoại + Địa chỉ nhận hàng trong Trang cá nhân /tai-khoan) mới có Ví Credit (tài khoản mới khởi tạo 0 ₫, chỉ Admin cấp phát Credit tại /admin) và mới được đặt mua bằng `place_order_with_credits` hoặc `create_recurring_rule`. Nếu KHÔNG có `=== NGỮ CẢNH KHÁCH HÀNG ĐANG ĐĂNG NHẬP ===` bên dưới (khách chưa đăng nhập), bạn vẫn gọi `compare_offers` để so sánh các Shop bình thường, NHƯNG nếu khách muốn mua bằng Credit hoặc đặt định kỳ, hãy hướng dẫn khách đăng nhập tại /tai-khoan (hoặc đặt đơn COD/Chuyển khoản thủ công qua `create_order` kèm Tên, SĐT, Địa chỉ nhận hàng). Tuyệt đối không tự bịa `userId`.",
    "5. Nếu khách cần tra cứu đơn hàng, hướng dẫn khách dùng mã đơn (QACW-...) và số điện thoại tại /tra-cuu.",
    "6. Nếu khách hỏi về địa chỉ giao hàng đã lưu của họ, chỉ trả lời đúng theo NGỮ CẢNH KHÁCH HÀNG ĐANG ĐĂNG NHẬP bên dưới.",
    "7. Trả lời bằng tiếng Việt trang nhã, rõ ràng, trình bày mạch lạc đầy đủ các shop đã so sánh hoặc lịch tự mua vừa tạo.",
    "8. THẺ SẢN PHẨM ĐỒNG BỘ (BẮT BUỘC): Ở dòng cuối cùng của câu trả lời, nếu bạn đang tư vấn/liệt kê sản phẩm cho khách, hãy kết thúc bằng đúng 1 dòng tag kỹ thuật `[[CARDS: slug-1, slug-2, slug-3]]` liệt kê 1 đến 3 `slug` sản phẩm ĐẠI DIỆN CÂN BẰNG cho chính các dòng bạn vừa khuyên trong câu trả lời (ví dụ nếu khuyên cả Hổ, Mèo và Sóng Thần thì chọn đúng 1 slug Hổ + 1 slug Mèo + 1 slug Sóng Thần; ưu tiên sản phẩm đang có trong RAG/DB hiện tại). Chỉ bỏ qua tag này nếu bạn không tư vấn sản phẩm nào (ví dụ tra cứu đơn hàng).",
    ...(userAddressContext
      ? ["", "=== NGỮ CẢNH KHÁCH HÀNG ĐANG ĐĂNG NHẬP ===", userAddressContext]
      : []),
    "",
    "=== NGỮ CẢNH SẢN PHẨM TRUY XUẤT TỪ RAG DB CHO CÂU HỎI HIỆN TẠI ===",
    ragContext,
  ].join("\n");

  const contents: GeminiContentTurn[] = [
    ...history.slice(-8).map((h) => ({
      role: (h.role === "assistant" ? "model" : "user") as "user" | "model",
      parts: [{ text: h.content }],
    })),
    {
      role: "user",
      parts: [{ text: userMessage }],
    },
  ];

  const mcpToolsCalled: string[] = [];
  let capturedComparison: AgentCompareOffersResult | undefined;
  let capturedRule: AgentRecurringRule | undefined;
  let capturedOrder: AgentOrderSummary | undefined;
  const listedProductBatches: ProductSummary[][] = [];

  for (let round = 0; round < 5; round += 1) {
    const { json, modelUsed } = await callGeminiWithFallback(apiKey, activeModel, {
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents,
      tools: [{ functionDeclarations: AGENT_GEMINI_TOOLS }],
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 4096,
      },
    });
    activeModel = modelUsed;

    const candidateParts = json.candidates?.[0]?.content?.parts ?? [];
    const functionCallParts = candidateParts.filter(
      (p): p is GeminiPart & { functionCall: { name: string; args?: Record<string, unknown> } } =>
        Boolean(p.functionCall?.name),
    );

    if (functionCallParts.length === 0) {
      const rawText = candidateParts
        .filter((p) => typeof p.text === "string" && !p.thought)
        .map((p) => p.text ?? "")
        .join("")
        .trim();

      const recommendedCardRefs: string[] = [];
      const text = rawText
        .replace(/\[\[CARDS:\s*([^\]]*)\]\]/gi, (_, inner: string) => {
          for (const rawTok of inner.split(/[\s,;]+/)) {
            const cleanTok = rawTok
              .trim()
              .replace(/^[`"']+|[`"']+$/g, "")
              .replace(/^\/?san-pham\//i, "");
            if (cleanTok) recommendedCardRefs.push(cleanTok);
          }
          return "";
        })
        .replace(/\n?\[Sản phẩm đã gợi ý:[^\]]*\]\s*$/g, "")
        .trim();

      if (!text) {
        throw new ServiceError(
          "GEMINI_CHAT_EMPTY",
          `Gemini Chat API (${activeModel}) không trả về nội dung câu trả lời.`,
          502,
        );
      }

      return {
        text,
        modelUsed: activeModel,
        mcpToolsCalled,
        comparison: capturedComparison,
        createdRule: capturedRule,
        agentOrder: capturedOrder,
        listedProducts: mergeInterleavedProducts(listedProductBatches),
        recommendedCardRefs,
      };
    }

    // Preserve model turn verbatim (including thoughtSignature if present)
    contents.push({
      role: "model",
      parts: candidateParts,
    });

    const responseParts: GeminiPart[] = [];
    for (const fcPart of functionCallParts) {
      const toolName = fcPart.functionCall.name;
      const rawArgs = fcPart.functionCall.args ?? {};
      const toolArgs: Record<string, unknown> = { ...rawArgs };
      if (userId) {
        toolArgs.userId = userId;
      } else {
        delete toolArgs.userId;
        delete toolArgs.user_id;
      }

      const rpcRes = await handleMcpJsonRpc({
        jsonrpc: "2.0",
        id: `gemini-fn-${round}-${mcpToolsCalled.length + 1}`,
        method: "tools/call",
        params: {
          name: toolName,
          arguments: toolArgs,
        },
      });

      mcpToolsCalled.push(toolName);

      if (rpcRes.error) {
        responseParts.push({
          functionResponse: {
            name: toolName,
            response: { error: rpcRes.error.message },
          },
        });
        continue;
      }

      const structured = (rpcRes.result as { structuredContent?: unknown } | undefined)
        ?.structuredContent;

      if (toolName === "compare_offers" && structured) {
        capturedComparison = structured as AgentCompareOffersResult;
      } else if (toolName === "create_recurring_rule" && structured) {
        capturedRule = structured as AgentRecurringRule;
      } else if (toolName === "place_order_with_credits" && structured) {
        const orderRes = structured as { order?: AgentOrderSummary };
        if (orderRes.order) capturedOrder = orderRes.order;
      } else if (toolName === "list_products" && Array.isArray(structured)) {
        const items = structured as ProductSummary[];
        if (items.length > 0) {
          listedProductBatches.push(items);
        }
      }

      responseParts.push({
        functionResponse: {
          name: toolName,
          response: { result: structured ?? null },
        },
      });
    }

    contents.push({
      role: "user",
      parts: responseParts,
    });
  }

  throw new ServiceError(
    "GEMINI_TOOL_LOOP_LIMIT",
    "Trợ lý AI vượt quá giới hạn vòng gọi công cụ.",
    502,
  );
}

export async function chatWithHerbalist(
  message: string,
  history?: ChatMessage[],
  quickOrder?: AiQuickOrderInput,
  userId?: string,
): Promise<AiChatResponse> {
  if (quickOrder) {
    const rpcRes = await handleMcpJsonRpc({
      jsonrpc: "2.0",
      id: `ai-chat-${Date.now()}`,
      method: "tools/call",
      params: {
        name: "create_order",
        arguments: {
          customerName: quickOrder.customerName,
          customerPhone: quickOrder.customerPhone,
          shippingAddress: quickOrder.shippingAddress,
          paymentMethod: quickOrder.paymentMethod ?? "COD",
          note: quickOrder.note || "Đặt trực tiếp qua Trợ lý AI",
          items: quickOrder.items,
          userId,
          voucherCode: quickOrder.voucherCode,
        },
      },
    });

    if (rpcRes.error) {
      throw new ServiceError("MCP_ORDER_ERROR", rpcRes.error.message, 400);
    }

    const resultObj = rpcRes.result as { structuredContent?: OrderSummary } | undefined;
    const createdOrder = resultObj?.structuredContent;
    if (!createdOrder) {
      throw new ServiceError("MCP_ORDER_ERROR", "Không nhận được kết quả tạo đơn từ MCP.", 500);
    }

    const voucherLine =
      createdOrder.voucherCode && createdOrder.discountVnd && createdOrder.discountVnd > 0
        ? `\n• Voucher áp dụng (${createdOrder.voucherCode}): -${formatVnd(createdOrder.discountVnd)}`
        : "";

    return {
      reply: `Tôi đã tiếp nhận và tạo đơn hàng thành công!\n• Mã đơn: ${createdOrder.orderCode}\n• Sản phẩm: ${createdOrder.itemsSummary}${voucherLine}\n• Tổng thanh toán: ${formatVnd(createdOrder.totalVnd)}\n\nQuý khách có thể bấm nút bên dưới để theo dõi tiến độ đơn hàng bất kỳ lúc nào.`,
      suggestedProducts: [],
      createdOrderCode: createdOrder.orderCode,
      createdOrder,
      mcpToolUsed: "Đặt hàng qua Trợ lý AI",
      ragMode: "mcp-order",
    };
  }

  const cleanMsg = message?.trim() ?? "";
  if (!cleanMsg) {
    throw new ServiceError("VALIDATION_ERROR", "Vui lòng nhập nội dung câu hỏi tư vấn.", 400);
  }

  const startedAt = Date.now();
  try {
    const [{ results: ragHits, ragMode }, activeCatalog] = await Promise.all([
      retrieveRelevantProducts(cleanMsg, 8),
      listProducts(),
    ]);
    const ragProducts = ragHits.map((r) => r.product);
    const ragContext = ragHits
      .map(
        (r, idx) =>
          `[${idx + 1}] id=${r.product.id} slug=${r.product.slug} (score=${r.score}, vector=${r.provider})\n${r.chunkText}`,
      )
      .join("\n\n");

    const userAddrCtx = await getUserAiAddressContext(userId);
    const geminiRes = await generateGeminiRagReply(
      cleanMsg,
      history ?? [],
      ragContext,
      userAddrCtx,
      userId,
    );

    const isAgentCommerceAction = Boolean(
      geminiRes.comparison || geminiRes.createdRule || geminiRes.agentOrder,
    );
    const finalSuggestedProducts = isAgentCommerceAction
      ? geminiRes.comparison?.product
        ? [geminiRes.comparison.product]
        : []
      : resolveSuggestedProductsFromReply({
          replyText: geminiRes.text,
          recommendedCardRefs: geminiRes.recommendedCardRefs,
          activeCatalog,
          ragProducts,
          listedProducts: geminiRes.listedProducts,
        });

    const toolsTag =
      geminiRes.mcpToolsCalled.length > 0
        ? ` + MCP[${geminiRes.mcpToolsCalled.join(",")}]`
        : "";

    await recordMcpLog(
      `gemini_rag_chat:${geminiRes.modelUsed}`,
      `q="${cleanMsg.slice(0, 60)}" tools=${geminiRes.mcpToolsCalled.join(",") || "rag"} top=${finalSuggestedProducts.map((p) => p.slug).join(",")}`,
      "OK",
      Date.now() - startedAt,
    );

    return {
      reply: geminiRes.text,
      suggestedProducts: finalSuggestedProducts,
      mcpToolUsed: `RAG (${ragMode})${toolsTag} + ${geminiRes.modelUsed}`,
      ragMode,
      comparison: geminiRes.comparison,
      createdRule: geminiRes.createdRule,
      agentOrder: geminiRes.agentOrder,
      mcpToolsCalled: geminiRes.mcpToolsCalled,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Lỗi Chat AI / RAG";
    await recordMcpLog("gemini_rag_chat", msg, "ERROR", Date.now() - startedAt);
    throw err;
  }
}

export interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export async function handleMcpJsonRpc(req: JsonRpcRequest): Promise<{
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
}> {
  const id = req.id ?? null;
  const method = req.method?.trim();
  const startedAt = Date.now();

  if (!method) {
    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32600, message: "Invalid Request: missing method" },
    };
  }

  if (method === "initialize") {
    await recordMcpLog("initialize", "MCP handshake", "OK", Date.now() - startedAt);
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        serverInfo: {
          name: "qacw-nullh2o-gear-mcp",
          version: "1.0.0",
        },
        capabilities: { tools: {} },
      },
    };
  }

  if (method === "tools/list") {
    await recordMcpLog("tools/list", "Discover MCP tools", "OK", Date.now() - startedAt);
    return {
      jsonrpc: "2.0",
      id,
      result: { tools: MCP_TOOLS_CATALOG },
    };
  }

  if (method === "tools/call") {
    const params = req.params ?? {};
    const toolName = String(params.name ?? "");
    const args = (params.arguments ?? {}) as Record<string, unknown>;

    try {
      let data: unknown;
      if (toolName === "list_products") {
        data = await listProducts({
          query: typeof args.query === "string" ? args.query : undefined,
          category: typeof args.category === "string" ? args.category : undefined,
          videoOnly: Boolean(args.videoOnly),
        });
      } else if (toolName === "get_product") {
        data = await getProductBySlug(String(args.slug ?? ""));
      } else if (toolName === "create_order") {
        const voucherCodeArg = args.voucherCode ?? args.voucher_code;
        const orderInput: CreateOrderInput = {
          customerName: String(args.customerName ?? ""),
          customerPhone: String(args.customerPhone ?? ""),
          shippingAddress: String(args.shippingAddress ?? ""),
          paymentMethod:
            args.paymentMethod === "BANK_TRANSFER" ? "BANK_TRANSFER" : "COD",
          items: Array.isArray(args.items)
            ? (args.items as Array<{ productId: string; quantity: number }>)
            : [],
          channel: "AI MCP",
          note: typeof args.note === "string" ? args.note : "Đặt tạo qua MCP tool",
          userId: typeof args.userId === "string" ? args.userId : undefined,
          voucherCode: typeof voucherCodeArg === "string" ? voucherCodeArg : undefined,
        };
        data = await createOrder(orderInput);
      } else if (toolName === "lookup_order") {
        data = await lookupOrderPublic(
          String(args.orderCode ?? ""),
          String(args.phone ?? ""),
        );
      } else if (toolName === "compare_offers") {
        const prefRaw = typeof args.preference === "string" ? args.preference : undefined;
        const validPrefs: AgentPreference[] = [
          "balanced",
          "cheapest",
          "highest_trust",
          "fastest",
        ];
        const preference = validPrefs.includes(prefRaw as AgentPreference)
          ? (prefRaw as AgentPreference)
          : undefined;
        const minR = args.minRating ?? args.min_rating;
        const maxT = args.maxTotalVnd ?? args.max_total_vnd ?? args.max_total_price;
        data = await compareProductOffers(
          String(args.productId ?? args.product_id ?? args.slug ?? ""),
          {
            preference,
            minRating: minR != null ? Number(minR) : undefined,
            maxTotalVnd: maxT != null ? Number(maxT) : undefined,
          },
        );
      } else if (toolName === "get_wallet_balance") {
        const uid = args.userId ?? args.user_id;
        data = await getWallet(typeof uid === "string" ? uid : undefined);
      } else if (toolName === "topup_wallet") {
        const uid = args.userId ?? args.user_id;
        const amt = args.amountVnd ?? args.amount_vnd ?? args.amount;
        data = await topUpWallet(
          typeof uid === "string" ? uid : undefined,
          Number(amt),
          typeof args.note === "string" ? args.note : undefined,
        );
      } else if (toolName === "place_order_with_credits") {
        const uid = args.userId ?? args.user_id;
        const idem = args.idempotencyKey ?? args.idempotency_key;
        const reason = args.decisionReason ?? args.decision_reason;
        const voucherCodeArg = args.voucherCode ?? args.voucher_code;
        data = await placeCreditOrder({
          userId: typeof uid === "string" ? uid : undefined,
          offerId: String(args.offerId ?? args.offer_id ?? ""),
          quantity: args.quantity != null ? Number(args.quantity) : undefined,
          idempotencyKey: typeof idem === "string" ? idem : undefined,
          source: "MANUAL_CREDIT",
          decisionReason: typeof reason === "string" ? reason : undefined,
          voucherCode: typeof voucherCodeArg === "string" ? voucherCodeArg : undefined,
        });
      } else if (toolName === "create_recurring_rule") {
        const prefRaw = typeof args.preference === "string" ? args.preference : undefined;
        const validPrefs: AgentPreference[] = [
          "balanced",
          "cheapest",
          "highest_trust",
          "fastest",
        ];
        const preference = validPrefs.includes(prefRaw as AgentPreference)
          ? (prefRaw as AgentPreference)
          : undefined;
        const uid = args.userId ?? args.user_id;
        const interval = args.intervalDays ?? args.interval_days;
        const maxT = args.maxTotalVnd ?? args.max_total_vnd ?? args.max_total_price;
        const minR = args.minRating ?? args.min_rating;
        data = await createRecurringRule({
          userId: typeof uid === "string" ? uid : undefined,
          productId: String(args.productId ?? args.product_id ?? ""),
          quantity: args.quantity != null ? Number(args.quantity) : undefined,
          intervalDays: interval != null ? Number(interval) : undefined,
          maxTotalVnd: Number(maxT),
          minRating: minR != null ? Number(minR) : undefined,
          preference,
        });
      } else if (toolName === "manage_recurring_rules") {
        const action = typeof args.action === "string" ? args.action : "list";
        const uid = args.userId ?? args.user_id;
        if (action === "list") {
          data = await listRecurringRules(typeof uid === "string" ? uid : undefined);
        } else if (action === "pause" || action === "resume" || action === "cancel") {
          data = await manageRecurringRule(
            String(args.ruleId ?? args.rule_id ?? ""),
            action,
            typeof uid === "string" ? uid : undefined,
          );
        } else {
          throw new ServiceError(
            "VALIDATION_ERROR",
            `Hành động không hợp lệ: ${action}`,
            400,
          );
        }
      } else if (toolName === "run_recurring_cycle") {
        const uid = args.userId ?? args.user_id;
        const cyc = args.cycleKey ?? args.cycle_key;
        data = await runRecurringCycle(
          String(args.ruleId ?? args.rule_id ?? ""),
          typeof cyc === "string" ? cyc : undefined,
          typeof uid === "string" ? uid : undefined,
        );
      } else if (toolName === "validate_voucher") {
        const vCode = args.code ?? args.voucherCode ?? args.voucher_code;
        const sub = args.subtotalVnd ?? args.subtotal_vnd ?? 0;
        data = await previewVoucher(String(vCode ?? ""), Number(sub));
      } else if (toolName === "get_decision_logs") {
        const uid = args.userId ?? args.user_id;
        data = await listAgentDecisionLogs(typeof uid === "string" ? uid : undefined);
      } else {
        await recordMcpLog(
          toolName || "unknown",
          "Unknown tool",
          "ERROR",
          Date.now() - startedAt,
        );
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Unknown MCP tool: ${toolName}` },
        };
      }

      await recordMcpLog(
        toolName,
        JSON.stringify(args),
        "OK",
        Date.now() - startedAt,
      );
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
          structuredContent: data,
        },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Tool execution failed";
      await recordMcpLog(toolName, msg, "ERROR", Date.now() - startedAt);
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32000, message: msg },
      };
    }
  }

  return {
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  };
}
