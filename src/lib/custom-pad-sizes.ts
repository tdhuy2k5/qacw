import type { CustomPadQuickSize } from "@/types/domain";

export const MIN_PAD_WIDTH_CM = 15;
export const MAX_PAD_WIDTH_CM = 160;
export const MIN_PAD_HEIGHT_CM = 15;
export const MAX_PAD_HEIGHT_CM = 100;

export const COMMON_PAD_SIZES: CustomPadQuickSize[] = [
  { code: "26x21", label: "26×21 cm", widthCm: 26, heightCm: 21 },
  { code: "45x40", label: "45×40 cm", widthCm: 45, heightCm: 40 },
  { code: "80x30", label: "80×30 cm", widthCm: 80, heightCm: 30 },
  { code: "90x40", label: "90×40 cm", widthCm: 90, heightCm: 40 },
];

export function parseSizeCodeDimensions(
  sizeCode: string,
): { widthCm: number; heightCm: number } | null {
  const m = /^(\d{1,3})\s*[x×*]\s*(\d{1,3})$/i.exec(sizeCode.trim());
  if (!m) return null;
  const widthCm = Number(m[1]);
  const heightCm = Number(m[2]);
  if (!Number.isFinite(widthCm) || !Number.isFinite(heightCm)) return null;
  return { widthCm, heightCm };
}
