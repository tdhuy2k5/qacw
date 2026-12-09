"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Copy,
  Flame,
  Loader2,
  Ruler,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { AddressSelectorBlock } from "@/components/features/AddressSelectorBlock";
import { VoucherCodeInput } from "@/components/features/VoucherCodeInput";
import { useCart } from "@/hooks/useCart";
import {
  getDefaultShippingContact,
  notifyAuthChanged,
  saveGuestAddressIfNotExists,
  useSession,
} from "@/hooks/useSession";
import {
  calculateCustomPadPriceFromTiers,
  MAX_PAD_HEIGHT_CM,
  MAX_PAD_WIDTH_CM,
  MIN_PAD_HEIGHT_CM,
  MIN_PAD_WIDTH_CM,
} from "@/lib/custom-pad-sizes";
import { formatVnd } from "@/lib/format";
import { buildZaloConsultationUrl } from "@/lib/zalo";
import type {
  CustomPadConfigItem,
  CustomPadSizeOption,
  OrderSummary,
  PaymentMethod,
  VoucherPreviewResult,
} from "@/types/domain";

const MAX_RAW_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp"]);
const INITIAL_VISIBLE_ORDERS = 6;

async function compressImageToDataUrl(file: File): Promise<string> {
  if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
    throw new Error("Chỉ hỗ trợ ảnh định dạng PNG, JPG hoặc WEBP.");
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error("Ảnh gốc vượt quá 10MB. Vui lòng chọn ảnh nhẹ hơn.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Không thể đọc file ảnh này."));
      el.src = objectUrl;
    });

    const maxDim = 1100;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Trình duyệt không hỗ trợ xử lý ảnh.");
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    let dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    if (dataUrl.length > 750_000) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.7);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export function CustomPadStudioIsland({
  sizeOptions,
  initialItems,
  initialTotalOrders,
  initialTotalCustomOrders,
  initialTotalCopies,
}: {
  sizeOptions: CustomPadSizeOption[];
  initialItems: CustomPadConfigItem[];
  initialTotalOrders: number;
  initialTotalCustomOrders: number;
  initialTotalCopies: number;
}) {
  const { recordRecentOrder } = useCart();
  const { session } = useSession();

  // Strictly 2 customizer parameters: (1) widthCm x heightCm numeric dimensions, (2) imageData
  const [sizes, setSizes] = useState<CustomPadSizeOption[]>(sizeOptions);
  const [widthInput, setWidthInput] = useState<string>("80");
  const [heightInput, setHeightInput] = useState<string>("30");
  const [imageData, setImageData] = useState<string>("");
  const [copiedFrom, setCopiedFrom] = useState<CustomPadConfigItem | null>(null);
  const [paramError, setParamError] = useState<string | null>(null);
  const [processingImage, setProcessingImage] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  // Real placed orders list state (displayed at top-right)
  const [communityItems, setCommunityItems] = useState<CustomPadConfigItem[]>(initialItems);
  const [totalOrdersCount, setTotalOrdersCount] = useState(initialTotalOrders);
  const [totalCustomOrdersCount, setTotalCustomOrdersCount] = useState(
    initialTotalCustomOrders,
  );
  const [totalCopiesCount, setTotalCopiesCount] = useState(initialTotalCopies);
  const [filterSize, setFilterSize] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"recent" | "popular">("recent");
  const [showAllOrders, setShowAllOrders] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [hasFiltered, setHasFiltered] = useState(false);

  // Checkout modal state
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("COD");
  const [note, setNote] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState<VoucherPreviewResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderSummary | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const formRef = useRef<HTMLDivElement | null>(null);

  const parsedDimensions = useMemo(() => {
    const rawW = Number(widthInput);
    const rawH = Number(heightInput);
    const wInt = Math.round(rawW);
    const hInt = Math.round(rawH);
    const isValid =
      widthInput.trim() !== "" &&
      heightInput.trim() !== "" &&
      Number.isFinite(rawW) &&
      Number.isFinite(rawH) &&
      wInt >= MIN_PAD_WIDTH_CM &&
      wInt <= MAX_PAD_WIDTH_CM &&
      hInt >= MIN_PAD_HEIGHT_CM &&
      hInt <= MAX_PAD_HEIGHT_CM;

    const safeW = Number.isFinite(wInt)
      ? Math.min(Math.max(wInt, MIN_PAD_WIDTH_CM), MAX_PAD_WIDTH_CM)
      : 80;
    const safeH = Number.isFinite(hInt)
      ? Math.min(Math.max(hInt, MIN_PAD_HEIGHT_CM), MAX_PAD_HEIGHT_CM)
      : 30;

    return {
      isValid,
      widthCm: isValid ? wInt : safeW,
      heightCm: isValid ? hInt : safeH,
      code: `${isValid ? wInt : safeW}x${isValid ? hInt : safeH}`,
      label: `${isValid ? wInt : safeW}×${isValid ? hInt : safeH} cm`,
      aspectRatio: `${isValid ? wInt : safeW} / ${isValid ? hInt : safeH}`,
    };
  }, [widthInput, heightInput]);

  const computedPriceVnd = useMemo(
    () =>
      calculateCustomPadPriceFromTiers(
        parsedDimensions.widthCm,
        parsedDimensions.heightCm,
        sizes,
      ),
    [parsedDimensions.widthCm, parsedDimensions.heightCm, sizes],
  );

  const visibleOrders = useMemo(
    () =>
      showAllOrders
        ? communityItems
        : communityItems.slice(0, INITIAL_VISIBLE_ORDERS),
    [communityItems, showAllOrders],
  );

  const refreshCommunityList = useCallback(
    async (sizeVal: string, sortVal: "recent" | "popular") => {
      setLoadingList(true);
      try {
        const sp = new URLSearchParams({
          sizeCode: sizeVal,
          sort: sortVal,
        });
        const res = await fetch(`/api/custom-pads?${sp.toString()}`, {
          cache: "no-store",
        });
        const json = (await res.json()) as {
          ok: boolean;
          data?: {
            sizeOptions: CustomPadSizeOption[];
            items: CustomPadConfigItem[];
            totalOrdersCount: number;
            totalCustomOrdersCount: number;
            totalCopiesCount: number;
          };
        };
        if (res.ok && json.ok && json.data) {
          if (json.data.sizeOptions.length > 0) {
            setSizes(json.data.sizeOptions);
          }
          setCommunityItems(json.data.items);
          setTotalOrdersCount(json.data.totalOrdersCount);
          setTotalCustomOrdersCount(json.data.totalCustomOrdersCount);
          setTotalCopiesCount(json.data.totalCopiesCount);
        }
      } finally {
        setLoadingList(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!hasFiltered) return;
    void refreshCommunityList(filterSize, sortBy);
  }, [filterSize, sortBy, hasFiltered, refreshCommunityList]);

  async function handleFileSelected(file: File | null | undefined) {
    if (!file) return;
    setParamError(null);
    setProcessingImage(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      setImageData(compressed);
      setCopiedFrom(null);
    } catch (err) {
      setParamError(
        err instanceof Error ? err.message : "Không thể xử lý file ảnh đã chọn.",
      );
    } finally {
      setProcessingImage(false);
    }
  }

  function handleSelectCommunityConfig(item: CustomPadConfigItem) {
    setWidthInput(String(item.widthCm));
    setHeightInput(String(item.heightCm));
    setImageData(item.imageData);
    setCopiedFrom(item);
    setParamError(null);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function handleOpenCheckout() {
    if (!parsedDimensions.isValid) {
      setParamError(
        `Vui lòng nhập kích thước hợp lệ (${MIN_PAD_WIDTH_CM}–${MAX_PAD_WIDTH_CM} cm chiều ngang, ${MIN_PAD_HEIGHT_CM}–${MAX_PAD_HEIGHT_CM} cm chiều dọc).`,
      );
      return;
    }
    if (!imageData) {
      setParamError("Vui lòng upload ảnh bạn muốn in hoặc chọn 1 đơn bên phải.");
      return;
    }
    setParamError(null);
    setCreatedOrder(null);
    setSubmitError(null);
    setAppliedVoucher(null);
    const contact = getDefaultShippingContact(session);
    if (!customerName && contact.recipientName) setCustomerName(contact.recipientName);
    if (!customerPhone && contact.phone) setCustomerPhone(contact.phone);
    if (!shippingAddress && contact.shippingAddress) {
      setShippingAddress(contact.shippingAddress);
    }
    setCheckoutOpen(true);
  }

  async function handleCheckoutSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!imageData || !parsedDimensions.isValid) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch("/api/custom-pads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          widthCm: parsedDimensions.widthCm,
          heightCm: parsedDimensions.heightCm,
          sizeCode: parsedDimensions.code,
          imageData,
          sourceConfigId: copiedFrom?.sourceType === "custom" ? copiedFrom.id : null,
          customerName,
          customerPhone,
          shippingAddress,
          paymentMethod,
          note:
            copiedFrom && copiedFrom.sourceType === "catalog_order" && copiedFrom.orderCode
              ? [note.trim(), `Chọn giống đơn ${copiedFrom.orderCode}`]
                  .filter(Boolean)
                  .join(" · ")
              : note,
          voucherCode: appliedVoucher?.voucher.code,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { order: OrderSummary; customConfig: CustomPadConfigItem };
        error?: { message: string };
      };

      if (!res.ok || !json.ok || !json.data) {
        setSubmitError(json.error?.message || "Không thể tạo đơn hàng Pad Custom.");
        return;
      }

      setCreatedOrder(json.data.order);
      recordRecentOrder(json.data.order, customerPhone);
      if (!session.authenticated) {
        saveGuestAddressIfNotExists({
          recipientName: customerName,
          phone: customerPhone,
          shippingAddress,
        });
      }
      notifyAuthChanged();
      setAppliedVoucher(null);
      setNote("");
      await refreshCommunityList(filterSize, sortBy);
    } catch {
      setSubmitError("Lỗi kết nối máy chủ khi đặt hàng.");
    } finally {
      setSubmitting(false);
    }
  }

  const zaloHandoff = buildZaloConsultationUrl(
    [
      {
        name: `Pad Chuột Custom (${parsedDimensions.label})${copiedFrom ? ` - theo đơn ${copiedFrom.orderCode ?? copiedFrom.buyerName}` : ""}`,
        quantity: 1,
        priceVnd: computedPriceVnd,
      },
    ],
    note,
  );

  return (
    <div className="space-y-10 pb-20">
      {/* Compact Hero + Real Order Stats Header */}
      <section className="border-b border-outline-variant/30 bg-surface-container-low/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 py-8 lg:py-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-secondary font-semibold">
                <Sparkles className="w-3.5 h-3.5" />
                In Theo Yêu Cầu · Chỉ 2 Tham Số
              </span>
              <h1 className="font-headline-lg text-3xl sm:text-4xl text-primary font-normal leading-tight">
                Đặt Pad Chuột{" "}
                <span className="italic font-normal">Custom Ảnh Riêng</span>
              </h1>
              <p className="font-body-md text-sm text-on-surface-variant font-light leading-relaxed">
                Nhập <strong>kích thước (cm)</strong> và <strong>upload ảnh bạn muốn</strong> ở bên trái, hoặc chọn nhanh đúng cấu hình từ các đơn hàng thực tế ở bên phải.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 shrink-0">
              <div className="bg-surface-container-lowest rounded-lg filigree-gold-border px-4 py-3 min-w-[160px]">
                <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-outline font-medium">
                  <Users className="w-3.5 h-3.5 text-secondary" />
                  Đơn hàng thực tế
                </div>
                <div className="font-headline-md text-xl sm:text-2xl text-primary font-semibold mt-0.5">
                  {totalOrdersCount} đơn
                </div>
              </div>
              <div className="bg-surface-container-lowest rounded-lg filigree-gold-border px-4 py-3 min-w-[160px]">
                <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-outline font-medium">
                  <Flame className="w-3.5 h-3.5 text-secondary" />
                  Đơn Custom đã đặt
                </div>
                <div className="font-headline-md text-xl sm:text-2xl text-primary font-semibold mt-0.5">
                  {totalCustomOrdersCount} đơn
                  {totalCopiesCount > 0 ? (
                    <span className="text-xs font-normal text-outline ml-1">
                      ({totalCopiesCount} lượt chọn giống)
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Split: Left 2-Param Form (5 cols) + Right Real Order History (7 cols) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT: 2-Parameter Custom Pad Form (preview renders inline ONLY once an image is chosen) */}
          <div
            ref={formRef}
            className="lg:col-span-5 lg:sticky lg:top-24 bg-surface-container-lowest rounded-xl filigree-gold-border p-5 sm:p-6 space-y-5 shadow-sm scroll-mt-24"
          >
            {/* Parameter 1: Numeric Size Inputs */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs uppercase tracking-wider font-semibold text-primary">
                  1. Nhập kích thước pad (cm) *
                </label>
                <span className="text-xs font-semibold text-secondary">
                  {formatVnd(computedPriceVnd)}
                </span>
              </div>

              <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2.5">
                <div>
                  <label
                    htmlFor="pad-width-cm"
                    className="block text-[11px] text-on-surface-variant mb-1"
                  >
                    Chiều ngang (cm)
                  </label>
                  <input
                    id="pad-width-cm"
                    type="number"
                    min={MIN_PAD_WIDTH_CM}
                    max={MAX_PAD_WIDTH_CM}
                    step={1}
                    value={widthInput}
                    onChange={(e) => {
                      setWidthInput(e.target.value);
                      setParamError(null);
                    }}
                    placeholder="VD: 80"
                    className="w-full px-3.5 py-2.5 text-base font-mono font-semibold text-primary rounded-lg border border-outline-variant/70 bg-surface-container-lowest focus:border-primary outline-none"
                  />
                </div>

                <span className="pb-2.5 text-base font-semibold text-outline select-none">
                  ×
                </span>

                <div>
                  <label
                    htmlFor="pad-height-cm"
                    className="block text-[11px] text-on-surface-variant mb-1"
                  >
                    Chiều dọc (cm)
                  </label>
                  <input
                    id="pad-height-cm"
                    type="number"
                    min={MIN_PAD_HEIGHT_CM}
                    max={MAX_PAD_HEIGHT_CM}
                    step={1}
                    value={heightInput}
                    onChange={(e) => {
                      setHeightInput(e.target.value);
                      setParamError(null);
                    }}
                    placeholder="VD: 30"
                    className="w-full px-3.5 py-2.5 text-base font-mono font-semibold text-primary rounded-lg border border-outline-variant/70 bg-surface-container-lowest focus:border-primary outline-none"
                  />
                </div>
              </div>

              {!parsedDimensions.isValid ? (
                <p className="text-[11px] text-error">
                  Nhập số từ {MIN_PAD_WIDTH_CM}–{MAX_PAD_WIDTH_CM} cm (ngang) và{" "}
                  {MIN_PAD_HEIGHT_CM}–{MAX_PAD_HEIGHT_CM} cm (dọc).
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-outline pt-0.5">
                  <span>Điền nhanh:</span>
                  {sizes.map((s) => (
                    <button
                      key={s.code}
                      type="button"
                      onClick={() => {
                        setWidthInput(String(s.widthCm));
                        setHeightInput(String(s.heightCm));
                        setParamError(null);
                      }}
                      className={`px-2 py-0.5 rounded border text-[11px] font-mono cursor-pointer transition-colors ${
                        parsedDimensions.code === s.code
                          ? "border-primary bg-primary text-surface-bright"
                          : "border-outline-variant/60 hover:border-primary text-primary bg-surface-container-low/60"
                      }`}
                    >
                      {s.widthCm}×{s.heightCm}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Parameter 2: Image Upload */}
            <div className="space-y-3 pt-2 border-t border-outline-variant/30">
              <div className="flex items-center justify-between">
                <label className="text-xs uppercase tracking-wider font-semibold text-primary">
                  2. Upload ảnh pad / hình bạn muốn *
                </label>
                {imageData && (
                  <button
                    type="button"
                    onClick={() => {
                      setImageData("");
                      setCopiedFrom(null);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-error hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Xóa ảnh
                  </button>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  void handleFileSelected(file);
                }}
              />

              {/* Compact inline preview ONLY when an image is uploaded or selected */}
              {imageData && (
                <div className="rounded-lg bg-[#161e19] p-3 border border-outline-variant/40 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] text-surface/80">
                    <span className="inline-flex items-center gap-1.5">
                      <Ruler className="w-3.5 h-3.5 text-secondary-fixed" />
                      Xem trước tỉ lệ{" "}
                      <strong className="text-white">{parsedDimensions.label}</strong>
                    </span>
                    <span className="font-mono px-2 py-0.5 rounded bg-white/10 text-secondary-fixed">
                      {parsedDimensions.code} cm
                    </span>
                  </div>
                  <div className="flex items-center justify-center py-1">
                    <div
                      style={{ aspectRatio: parsedDimensions.aspectRatio }}
                      className="relative w-full max-h-[210px] rounded-lg overflow-hidden border-2 border-dashed border-white/30 bg-[#222c26] transition-all duration-300"
                    >
                      <img
                        src={imageData}
                        alt={`Xem trước pad custom ${parsedDimensions.label}`}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>
                  {copiedFrom && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-white/10 text-[11px] text-surface">
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <Copy className="w-3 h-3 text-secondary-fixed shrink-0" />
                        <span className="truncate">
                          Theo đơn{" "}
                          <strong className="text-secondary-fixed">
                            {copiedFrom.orderCode ?? copiedFrom.buyerName}
                          </strong>
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setCopiedFrom(null)}
                        className="underline text-surface/80 hover:text-white shrink-0 cursor-pointer"
                      >
                        Bỏ gắn
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const file = e.dataTransfer.files?.[0];
                  void handleFileSelected(file);
                }}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`rounded-lg border-2 border-dashed p-4 text-center transition-all cursor-pointer ${
                  dragActive
                    ? "border-secondary bg-secondary-fixed/20"
                    : "border-outline-variant/70 bg-surface-container-low/50 hover:border-primary"
                }`}
              >
                {processingImage ? (
                  <div className="flex flex-col items-center gap-2 py-2">
                    <Loader2 className="w-5 h-5 animate-spin text-primary" />
                    <span className="text-xs text-on-surface-variant">
                      Đang xử lý &amp; tối ưu ảnh...
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-1.5">
                    <Upload className="w-5 h-5 text-secondary" />
                    <p className="text-xs font-medium text-primary">
                      {imageData
                        ? "Nhấn hoặc kéo thả để đổi hình ảnh khác"
                        : "Nhấn chọn ảnh hoặc kéo thả vào đây"}
                    </p>
                    <p className="text-[11px] text-outline">
                      PNG, JPG, WEBP · Hoặc chọn mẫu từ lịch sử bên phải
                    </p>
                  </div>
                )}
              </div>

              {paramError && (
                <div className="p-2.5 rounded bg-error-container text-on-error-container text-xs">
                  {paramError}
                </div>
              )}
            </div>

            {/* Price & Order Action */}
            <div className="pt-3 border-t border-outline-variant/30 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-on-surface-variant">
                  Đơn giá ({parsedDimensions.label})
                </span>
                <span className="font-headline-md text-2xl text-primary font-semibold">
                  {formatVnd(computedPriceVnd)}
                </span>
              </div>

              <button
                type="button"
                onClick={handleOpenCheckout}
                className="w-full py-3.5 px-6 rounded bg-primary text-surface-bright text-xs uppercase tracking-wider font-semibold hover:bg-tertiary-container transition-colors cursor-pointer"
              >
                Đặt Pad Custom Ngay
              </button>

              <a
                href={zaloHandoff.url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded border border-outline-variant/70 hover:border-primary text-primary text-xs font-medium flex items-center justify-center gap-2 transition-colors"
              >
                Gửi file &amp; tư vấn thêm qua Zalo
              </a>
            </div>
          </div>

          {/* RIGHT (Top-Right): Real Placed Orders History & Configurations */}
          <div id="cong-dong-custom" className="lg:col-span-7 space-y-5">
            <div className="flex flex-col gap-4 pb-4 border-b border-outline-variant/30">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span className="text-[11px] uppercase tracking-widest text-secondary font-semibold block">
                    Lịch Sử Đơn Hàng Thực Tế
                  </span>
                  <h2 className="font-headline-md text-2xl text-primary font-normal">
                    Những Người Đã Đặt &amp; Cấu Hình Của Họ
                  </h2>
                </div>
                <span className="text-xs text-outline">
                  Hiển thị {visibleOrders.length} / {communityItems.length} đơn
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {[
                    { label: "Tất cả", value: "all" },
                    ...sizes.map((s) => ({
                      label: s.code,
                      value: s.code,
                    })),
                    { label: "Cỡ tự nhập", value: "custom_other" },
                  ].map((chip) => {
                    const active = filterSize === chip.value;
                    return (
                      <button
                        key={chip.value}
                        type="button"
                        onClick={() => {
                          setHasFiltered(true);
                          setShowAllOrders(false);
                          setFilterSize(chip.value);
                        }}
                        className={`px-3 py-1 rounded-full text-xs whitespace-nowrap transition-colors cursor-pointer ${
                          active
                            ? "bg-primary text-surface-bright font-medium"
                            : "bg-surface-container-low text-on-surface-variant hover:text-primary"
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>

                <select
                  value={sortBy}
                  onChange={(e) => {
                    setHasFiltered(true);
                    setSortBy(e.target.value === "popular" ? "popular" : "recent");
                  }}
                  aria-label="Sắp xếp danh sách"
                  className="px-3 py-1.5 rounded-lg border border-outline-variant/60 bg-surface-container-lowest text-xs text-primary outline-none"
                >
                  <option value="recent">Mới đặt gần đây</option>
                  <option value="popular">Được chọn mua nhiều nhất</option>
                </select>
              </div>
            </div>

            {loadingList ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-4 space-y-3 animate-pulse"
                  >
                    <div className="aspect-[16/10] rounded bg-surface-container" />
                    <div className="h-4 bg-surface-container rounded w-2/3" />
                    <div className="h-8 bg-surface-container rounded" />
                  </div>
                ))}
              </div>
            ) : communityItems.length === 0 ? (
              <div className="py-12 text-center rounded-xl bg-surface-container-low border border-outline-variant/30 space-y-2">
                <p className="font-headline-sm text-lg text-primary">
                  Chưa có đơn hàng nào khớp bộ lọc kích thước này
                </p>
                <p className="text-xs text-on-surface-variant">
                  Hãy nhập kích thước và upload ảnh ở bên trái để đặt đơn đầu tiên!
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {visibleOrders.map((item) => {
                    const isSelected = copiedFrom?.id === item.id;
                    return (
                      <article
                        key={item.id}
                        className={`rounded-xl bg-surface-container-lowest border transition-all flex flex-col justify-between overflow-hidden ${
                          isSelected
                            ? "border-secondary ring-2 ring-secondary/30 shadow-md"
                            : "border-outline-variant/40 hover:border-primary/60 shadow-sm"
                        }`}
                      >
                        <div>
                          <div className="relative aspect-[16/10] bg-[#18201b] overflow-hidden">
                            <img
                              src={item.imageData}
                              alt={`${item.productName} - ${item.buyerName}`}
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded bg-primary/90 text-surface-bright text-[11px] font-mono font-medium backdrop-blur-sm">
                              {item.widthCm}×{item.heightCm} cm
                            </span>
                            <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-black/65 text-secondary-fixed text-[11px] font-semibold backdrop-blur-sm">
                              {formatVnd(item.priceVnd)}
                            </span>
                          </div>

                          <div className="p-4 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h3 className="text-sm font-semibold text-primary truncate">
                                  {item.buyerName}
                                </h3>
                                <p className="text-[11px] text-primary/80 font-medium line-clamp-1 mt-0.5">
                                  {item.productName}
                                </p>
                                <p className="text-[11px] text-outline mt-0.5">
                                  {item.sizeLabel} · {formatShortDate(item.createdAt)} ·{" "}
                                  {item.channel}
                                </p>
                              </div>
                              {item.orderCode && (
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-container-low text-outline shrink-0">
                                  #{item.orderCode.slice(-4)}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                                  item.sourceType === "custom"
                                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                    : "bg-surface-container-low text-on-surface-variant"
                                }`}
                              >
                                {item.sourceType === "custom" ? "Đặt Custom" : "Mẫu Cửa Hàng"}
                              </span>

                              {item.sourceType === "custom" && item.copiesCount > 0 ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondary-fixed/60 text-on-secondary-fixed text-[11px] font-medium">
                                  <Flame className="w-3 h-3 text-secondary" />
                                  {item.copiesCount} người chọn giống
                                </span>
                              ) : item.sameConfigCount > 1 ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondary-fixed/50 text-on-secondary-fixed text-[11px] font-medium">
                                  {item.sameConfigCount} lượt đã đặt
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        <div className="px-4 pb-4">
                          <button
                            type="button"
                            onClick={() => handleSelectCommunityConfig(item)}
                            className={`w-full py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                              isSelected
                                ? "bg-secondary text-on-secondary"
                                : "border border-primary text-primary hover:bg-primary hover:text-surface-bright"
                            }`}
                          >
                            <Copy className="w-3.5 h-3.5" />
                            {isSelected ? "Đang chọn mẫu này" : "Chọn mua giống mẫu này"}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {communityItems.length > INITIAL_VISIBLE_ORDERS && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAllOrders((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full border border-outline-variant/70 hover:border-primary text-xs font-medium text-primary bg-surface-container-lowest cursor-pointer transition-colors"
                    >
                      <span>
                        {showAllOrders
                          ? "Thu gọn danh sách"
                          : `Xem thêm ${communityItems.length - INITIAL_VISIBLE_ORDERS} đơn khác`}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          showAllOrders ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      {/* Checkout Modal */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 bg-tertiary/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-surface-container-lowest max-w-md w-full max-h-[90dvh] flex flex-col rounded-lg filigree-gold-border shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant/30 bg-surface-container-low flex items-center justify-between shrink-0">
              <div>
                <h2 className="font-headline-sm text-lg text-primary font-semibold">
                  Xác Nhận Đặt Pad Custom
                </h2>
                <p className="text-xs text-on-surface-variant">
                  {parsedDimensions.label} — {formatVnd(computedPriceVnd)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="p-1 text-outline hover:text-primary cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              {createdOrder ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-primary font-semibold">
                    <CheckCircle2 className="w-5 h-5 text-secondary" />
                    <span>Đặt Pad Custom thành công!</span>
                  </div>
                  <p className="font-mono text-base font-semibold text-primary bg-surface-container-low px-3 py-2 rounded border border-outline-variant/40">
                    {createdOrder.orderCode}
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    Đơn hàng của bạn đã được lưu vào hệ thống và hiển thị trong danh sách người đã đặt.
                    <br />
                    Tổng thanh toán: <strong>{formatVnd(createdOrder.totalVnd)}</strong>
                    {createdOrder.voucherCode &&
                    createdOrder.discountVnd &&
                    createdOrder.discountVnd > 0 ? (
                      <span className="block text-emerald-700 mt-0.5">
                        Đã áp dụng voucher {createdOrder.voucherCode}: -
                        {formatVnd(createdOrder.discountVnd)}
                      </span>
                    ) : null}
                  </p>
                  <div className="flex gap-2 pt-1">
                    <Link
                      href={`/tra-cuu?orderCode=${encodeURIComponent(createdOrder.orderCode)}`}
                      className="flex-1 text-center py-2.5 rounded bg-primary text-surface-bright text-xs font-medium"
                    >
                      Tra cứu đơn ngay
                    </Link>
                    <button
                      type="button"
                      onClick={() => setCheckoutOpen(false)}
                      className="px-4 py-2.5 rounded border border-outline-variant text-xs text-primary cursor-pointer"
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleCheckoutSubmit} className="space-y-3">
                  <div className="flex items-center gap-3 p-2.5 rounded-lg bg-surface-container-low border border-outline-variant/40">
                    <img
                      src={imageData}
                      alt="Ảnh pad đã chọn"
                      className="w-16 h-11 rounded object-cover border border-outline-variant/40 shrink-0"
                    />
                    <div className="min-w-0 text-xs">
                      <div className="font-semibold text-primary truncate">
                        Pad Custom {parsedDimensions.label}
                      </div>
                      <div className="text-on-surface-variant">
                        {copiedFrom
                          ? `Theo đơn ${copiedFrom.orderCode ?? copiedFrom.buyerName}`
                          : "Ảnh tải lên riêng"}
                      </div>
                    </div>
                  </div>

                  {submitError && (
                    <div className="p-2.5 rounded bg-error-container text-on-error-container text-xs">
                      {submitError}
                    </div>
                  )}

                  <input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Họ tên người nhận *"
                    className="w-full px-3 py-2 text-xs rounded border border-outline-variant/60 bg-surface-container-lowest focus:border-primary outline-none"
                  />
                  <input
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Số điện thoại liên hệ *"
                    className="w-full px-3 py-2 text-xs rounded border border-outline-variant/60 bg-surface-container-lowest focus:border-primary outline-none"
                  />
                  <AddressSelectorBlock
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
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 text-xs rounded border border-outline-variant/60 bg-surface-container-lowest focus:border-primary outline-none"
                  >
                    <option value="COD">Thanh toán khi nhận hàng (COD)</option>
                    <option value="BANK_TRANSFER">Chuyển khoản ngân hàng</option>
                  </select>
                  <textarea
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Ghi chú giao hàng (tùy chọn)..."
                    className="w-full px-3 py-2 text-xs rounded border border-outline-variant/60 bg-surface-container-lowest focus:border-primary outline-none"
                  />
                  <VoucherCodeInput
                    theme="light"
                    subtotalVnd={computedPriceVnd}
                    applied={appliedVoucher}
                    onApply={setAppliedVoucher}
                  />
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-outline-variant/30">
                    <span className="text-on-surface-variant">Thanh toán dự kiến</span>
                    <strong className="text-sm text-primary">
                      {formatVnd(
                        Math.max(
                          0,
                          computedPriceVnd - (appliedVoucher?.discountVnd ?? 0),
                        ),
                      )}
                    </strong>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 rounded bg-primary text-surface-bright text-xs uppercase tracking-wider font-semibold hover:bg-tertiary-container cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
                  >
                    {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{submitting ? "Đang tạo đơn..." : "Xác Nhận Đặt In Pad"}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
