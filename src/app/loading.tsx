import { Loader2 } from "lucide-react";

export default function Loading() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 px-6 py-20 text-center">
      <Loader2 className="w-7 h-7 animate-spin text-primary" />
      <p className="text-xs tracking-wider uppercase text-on-surface-variant font-medium">
        Đang tải dữ liệu...
      </p>
    </div>
  );
}
