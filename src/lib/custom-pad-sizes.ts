import type { CustomPadQuickSize } from "@/types/domain";

export const ALLOWED_CUSTOM_PAD_SIZES: CustomPadQuickSize[] = [
  { code: "20x20", label: "20×20 cm", widthCm: 20, heightCm: 20, priceVnd: 55000 },
  { code: "24x20", label: "24×20 cm", widthCm: 24, heightCm: 20, priceVnd: 60000 },
];

export function getAllowedCustomPadSize(input: {
  sizeCode?: string;
  widthCm?: number;
  heightCm?: number;
}): CustomPadQuickSize | undefined {
  if (input.sizeCode) {
    const clean = input.sizeCode.trim().toLowerCase().replace(/[×*]/g, "x");
    const byCode = ALLOWED_CUSTOM_PAD_SIZES.find((s) => s.code === clean);
    if (byCode) return byCode;
  }
  if (input.widthCm != null && input.heightCm != null) {
    const w = Math.round(Number(input.widthCm));
    const h = Math.round(Number(input.heightCm));
    return ALLOWED_CUSTOM_PAD_SIZES.find(
      (s) => s.widthCm === w && s.heightCm === h,
    );
  }
  return undefined;
}
