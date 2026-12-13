"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Loader2, X } from "lucide-react";
import { formatVnd } from "@/lib/format";
import type { VoucherPreviewResult } from "@/types/domain";

export interface VoucherCodeInputHandle {
  ensureApplied: () => Promise<{
    ok: boolean;
    preview: VoucherPreviewResult | null;
    error?: string;
  }>;
}

interface VoucherCodeInputProps {
  subtotalVnd: number;
  applied: VoucherPreviewResult | null;
  onApply: (preview: VoucherPreviewResult | null) => void;
  theme?: "light" | "dark";
  placeholder?: string;
  initialCode?: string;
}

function normalizeClientVoucherCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

export const VoucherCodeInput = forwardRef<VoucherCodeInputHandle, VoucherCodeInputProps>(
  function VoucherCodeInput(
    {
      subtotalVnd,
      applied,
      onApply,
      theme = "light",
      placeholder = "Nhập mã voucher (tùy chọn)",
      initialCode = "",
    },
    ref,
  ) {
    const [codeInput, setCodeInput] = useState(
      applied?.voucher.code ?? (initialCode ? initialCode.trim().toUpperCase() : ""),
    );
    const [checking, setChecking] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const requestSeqRef = useRef(0);
    const prevAppliedRef = useRef<VoucherPreviewResult | null>(applied);
    const lastCheckedKeyRef = useRef<string | null>(
      applied ? `${applied.voucher.code}:${applied.subtotalVnd}` : null,
    );
    const isDark = theme === "dark";

    const validateCode = useCallback(
      async (
        rawCode: string,
      ): Promise<{ ok: boolean; preview: VoucherPreviewResult | null; error?: string }> => {
        const clean = normalizeClientVoucherCode(rawCode);
        if (!clean) {
          const msg = "Vui lòng nhập mã voucher.";
          setErrorMsg(msg);
          onApply(null);
          return { ok: false, preview: null, error: msg };
        }

        const seq = ++requestSeqRef.current;
        const checkKey = `${clean}:${subtotalVnd}`;
        lastCheckedKeyRef.current = checkKey;
        setChecking(true);
        setErrorMsg(null);

        try {
          const res = await fetch("/api/vouchers/validate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code: clean, subtotalVnd }),
          });
          const json = (await res.json()) as {
            ok: boolean;
            data?: VoucherPreviewResult;
            error?: { message?: string };
          };
          if (seq !== requestSeqRef.current) {
            return { ok: false, preview: null };
          }
          if (!res.ok || !json.ok || !json.data) {
            const msg = json.error?.message || "Mã voucher không hợp lệ.";
            onApply(null);
            setErrorMsg(msg);
            return { ok: false, preview: null, error: msg };
          }
          setCodeInput(json.data.voucher.code);
          setErrorMsg(null);
          onApply(json.data);
          return { ok: true, preview: json.data };
        } catch {
          if (seq !== requestSeqRef.current) {
            return { ok: false, preview: null };
          }
          const msg = "Không thể kiểm tra mã voucher lúc này.";
          setErrorMsg(msg);
          return { ok: false, preview: null, error: msg };
        } finally {
          if (seq === requestSeqRef.current) {
            setChecking(false);
          }
        }
      },
      [onApply, subtotalVnd],
    );

    useImperativeHandle(
      ref,
      () => ({
        ensureApplied: async () => {
          if (applied && applied.subtotalVnd === subtotalVnd) {
            return { ok: true, preview: applied };
          }
          const targetCode = applied?.voucher.code ?? codeInput;
          const clean = normalizeClientVoucherCode(targetCode);
          if (!clean) {
            return { ok: true, preview: null };
          }
          return validateCode(clean);
        },
      }),
      [applied, codeInput, subtotalVnd, validateCode],
    );

    useEffect(() => {
      if (!applied) return;
      if (applied.subtotalVnd === subtotalVnd) return;

      let cancelled = false;
      void (async () => {
        try {
          const res = await fetch("/api/vouchers/validate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              code: applied.voucher.code,
              subtotalVnd,
            }),
          });
          const json = (await res.json()) as {
            ok: boolean;
            data?: VoucherPreviewResult;
            error?: { message?: string };
          };
          if (cancelled) return;
          if (!res.ok || !json.ok || !json.data) {
            onApply(null);
            setErrorMsg(
              json.error?.message || "Voucher không còn đủ điều kiện cho giá trị đơn mới.",
            );
            return;
          }
          setErrorMsg(null);
          onApply(json.data);
        } catch {
          // Ignore transient preview re-validation errors
        }
      })();

      return () => {
        cancelled = true;
      };
    }, [applied, onApply, subtotalVnd]);

    useEffect(() => {
      if (applied) return;
      const clean = normalizeClientVoucherCode(codeInput);
      if (clean.length < 4) return;
      const key = `${clean}:${subtotalVnd}`;
      if (lastCheckedKeyRef.current === key) return;

      const timer = setTimeout(() => {
        void validateCode(clean);
      }, 450);

      return () => clearTimeout(timer);
    }, [applied, codeInput, subtotalVnd, validateCode]);

    useEffect(() => {
      const prev = prevAppliedRef.current;
      prevAppliedRef.current = applied;
      if (prev && !applied && errorMsg === null) {
        setCodeInput("");
        lastCheckedKeyRef.current = null;
      }
    }, [applied, errorMsg]);

    return (
      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={codeInput}
            disabled={Boolean(applied)}
            onChange={(e) => {
              requestSeqRef.current += 1;
              setChecking(false);
              setCodeInput(e.target.value.toUpperCase());
              lastCheckedKeyRef.current = null;
              if (errorMsg) setErrorMsg(null);
            }}
            onBlur={() => {
              const clean = normalizeClientVoucherCode(codeInput);
              if (
                !applied &&
                clean.length >= 4 &&
                lastCheckedKeyRef.current !== `${clean}:${subtotalVnd}`
              ) {
                void validateCode(clean);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (!applied) void validateCode(codeInput);
              }
            }}
            placeholder={placeholder}
            className={`flex-1 min-w-0 px-3 py-2 text-xs font-mono uppercase outline-none transition-colors ${
              isDark
                ? "rounded-xl border border-white/15 bg-[#131314] text-white placeholder:text-[#9AA0A6] placeholder:normal-case placeholder:font-sans focus:border-white/35 disabled:opacity-70"
                : "rounded border border-outline-variant/60 bg-surface-container-lowest text-primary placeholder:text-outline placeholder:normal-case placeholder:font-sans focus:border-primary disabled:bg-surface-container-low"
            }`}
          />

          {applied ? (
            <button
              type="button"
              onClick={() => {
                requestSeqRef.current += 1;
                lastCheckedKeyRef.current = null;
                onApply(null);
                setCodeInput("");
                setErrorMsg(null);
              }}
              className={`inline-flex items-center gap-1 px-3 py-2 text-xs font-medium cursor-pointer shrink-0 transition-colors ${
                isDark
                  ? "rounded-xl border border-white/15 bg-white/10 text-[#E3E3E3] hover:bg-white/15"
                  : "rounded border border-outline-variant text-primary hover:bg-surface-container"
              }`}
            >
              <X className="w-3.5 h-3.5" />
              <span>Gỡ mã</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={checking || !codeInput.trim()}
              onClick={() => void validateCode(codeInput)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold cursor-pointer shrink-0 disabled:opacity-45 disabled:cursor-not-allowed transition-colors ${
                isDark
                  ? "rounded-xl bg-[#E5C17B]/20 hover:bg-[#E5C17B]/30 border border-[#E5C17B]/40 text-[#E5C17B]"
                  : "rounded border border-primary text-primary hover:bg-primary/5"
              }`}
            >
              {checking && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Kiểm tra</span>
            </button>
          )}
        </div>

        {applied && (
          <div
            className={`px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2 ${
              isDark
                ? "rounded-xl bg-emerald-950/40 border border-emerald-500/35 text-emerald-200"
                : "rounded bg-emerald-50 border border-emerald-200 text-emerald-900"
            }`}
          >
            <span>
              Hợp lệ · Tự động áp dụng <strong className="font-mono">{applied.voucher.code}</strong>{" "}
              · {applied.voucher.title} (chỉ trừ lượt dùng khi đặt đơn)
            </span>
            <strong className={isDark ? "text-[#E5C17B]" : "text-emerald-700"}>
              -{formatVnd(applied.discountVnd)}
            </strong>
          </div>
        )}

        {errorMsg && (
          <p
            className={`text-[11px] px-2.5 py-1.5 ${
              isDark
                ? "rounded-lg bg-red-950/50 border border-red-500/30 text-red-200"
                : "rounded bg-error-container text-on-error-container"
            }`}
          >
            {errorMsg}
          </p>
        )}
      </div>
    );
  },
);
