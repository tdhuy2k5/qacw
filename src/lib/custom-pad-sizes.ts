import type { CustomPadSizeOption, ProductCategory } from "@/types/domain";

export const MIN_PAD_WIDTH_CM = 15;
export const MAX_PAD_WIDTH_CM = 160;
export const MIN_PAD_HEIGHT_CM = 15;
export const MAX_PAD_HEIGHT_CM = 100;

export interface CustomPadSizeTemplate {
  code: string;
  label: string;
  category: ProductCategory;
  widthCm: number;
  heightCm: number;
  dimensionsCm: string;
  aspectRatio: string;
  subtitle: string;
}

export const CUSTOM_PAD_SIZE_TEMPLATES: CustomPadSizeTemplate[] = [
  {
    code: "26x21",
    label: "26×21 cm",
    category: "Pad Mini 26x21",
    widthCm: 26,
    heightCm: 21,
    dimensionsCm: "26 × 21 cm",
    aspectRatio: "26 / 21",
    subtitle: "Mini gọn nhẹ",
  },
  {
    code: "45x40",
    label: "45×40 cm",
    category: "Pad Cỡ Trung 45x40",
    widthCm: 45,
    heightCm: 40,
    dimensionsCm: "45 × 40 cm",
    aspectRatio: "45 / 40",
    subtitle: "Cỡ trung FPS",
  },
  {
    code: "80x30",
    label: "80×30 cm",
    category: "Pad Deskmat 80x30",
    widthCm: 80,
    heightCm: 30,
    dimensionsCm: "80 × 30 cm",
    aspectRatio: "80 / 30",
    subtitle: "Deskmat trải bàn",
  },
  {
    code: "90x40",
    label: "90×40 cm",
    category: "Pad Gaming Pro 90x40",
    widthCm: 90,
    heightCm: 40,
    dimensionsCm: "90 × 40 cm",
    aspectRatio: "90 / 40",
    subtitle: "Gaming Pro XXL",
  },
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

export function categoryToDimensions(
  category: ProductCategory | string,
): { code: string; widthCm: number; heightCm: number; label: string } {
  const matched = CUSTOM_PAD_SIZE_TEMPLATES.find((t) => t.category === category);
  if (matched) {
    return {
      code: matched.code,
      widthCm: matched.widthCm,
      heightCm: matched.heightCm,
      label: matched.label,
    };
  }
  const parsed = parseSizeCodeDimensions(category);
  if (parsed) {
    return {
      code: `${parsed.widthCm}x${parsed.heightCm}`,
      widthCm: parsed.widthCm,
      heightCm: parsed.heightCm,
      label: `${parsed.widthCm}×${parsed.heightCm} cm`,
    };
  }
  return { code: "80x30", widthCm: 80, heightCm: 30, label: "80×30 cm" };
}

export function buildSizeOptionsFromCategoryPrices(
  priceByCategory: Map<string, number>,
): CustomPadSizeOption[] {
  return CUSTOM_PAD_SIZE_TEMPLATES.filter((t) =>
    priceByCategory.has(t.category),
  ).map((t) => ({
    code: t.code,
    label: t.label,
    category: t.category,
    widthCm: t.widthCm,
    heightCm: t.heightCm,
    dimensionsCm: t.dimensionsCm,
    priceVnd: priceByCategory.get(t.category)!,
    aspectRatio: t.aspectRatio,
    subtitle: t.subtitle,
  }));
}

/**
 * Computes custom pad price dynamically from real DB product category price anchors.
 * Exact matches return the exact DB tier price; arbitrary custom dimensions interpolate by area (cm²).
 */
export function calculateCustomPadPriceFromTiers(
  widthCm: number,
  heightCm: number,
  tiers: CustomPadSizeOption[],
): number {
  if (tiers.length === 0) return 0;

  const exact = tiers.find(
    (t) =>
      (t.widthCm === widthCm && t.heightCm === heightCm) ||
      (t.widthCm === heightCm && t.heightCm === widthCm),
  );
  if (exact) return exact.priceVnd;

  const sorted = [...tiers]
    .map((t) => ({ area: t.widthCm * t.heightCm, price: t.priceVnd }))
    .sort((a, b) => a.area - b.area);

  const area = Math.max(1, widthCm * heightCm);
  const smallest = sorted[0]!;
  const largest = sorted[sorted.length - 1]!;

  if (area <= smallest.area) {
    return smallest.price;
  }

  if (area >= largest.area) {
    const prev = sorted[sorted.length - 2] ?? { area: 0, price: 0 };
    const slope =
      largest.area > prev.area
        ? (largest.price - prev.price) / (largest.area - prev.area)
        : largest.price / largest.area;
    const raw = largest.price + (area - largest.area) * Math.max(0, slope);
    return Math.round(raw / 1000) * 1000;
  }

  for (let i = 0; i < sorted.length - 1; i += 1) {
    const lo = sorted[i]!;
    const hi = sorted[i + 1]!;
    if (area >= lo.area && area <= hi.area) {
      const ratio = hi.area > lo.area ? (area - lo.area) / (hi.area - lo.area) : 0;
      const raw = lo.price + ratio * (hi.price - lo.price);
      return Math.max(smallest.price, Math.round(raw / 1000) * 1000);
    }
  }

  return smallest.price;
}
