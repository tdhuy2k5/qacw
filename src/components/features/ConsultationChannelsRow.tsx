"use client";

interface ConsultationChannelsRowProps {
  zaloUrl: string;
  onAiClick: () => void;
  aiDisabled?: boolean;
}

/**
 * Consultation and ordering channel buttons aligned with storefront palette.
 */
export function ConsultationChannelsRow({
  zaloUrl,
  onAiClick,
  aiDisabled = false,
}: ConsultationChannelsRowProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
      <button
        type="button"
        disabled={aiDisabled}
        onClick={onAiClick}
        title="Đặt hàng hoặc chat với AI"
        aria-label="Đặt hàng hoặc chat với AI"
        className="h-11 px-3 rounded border border-outline-variant/80 bg-surface-container-low hover:border-primary hover:bg-surface-container text-primary text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
      >
        <img
          src="/icons/ai-star.png"
          alt=""
          className="w-4 h-4 shrink-0"
          aria-hidden="true"
        />
        <span>Đặt hàng hoặc chat với AI</span>
      </button>

      <a
        href={zaloUrl}
        target="_blank"
        rel="noopener noreferrer"
        title="Đặt hàng hoặc chat với Zalo"
        aria-label="Đặt hàng hoặc chat với Zalo"
        className="h-11 px-3 rounded border border-outline-variant/80 bg-surface-container-low hover:border-primary hover:bg-surface-container text-primary text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
      >
        <img
          src="/icons/zalo.svg"
          alt=""
          className="w-4 h-4 shrink-0"
          aria-hidden="true"
        />
        <span>Đặt hàng hoặc chat với Zalo</span>
      </a>
    </div>
  );
}
