import type {
  CustomPadSizeCode,
  CustomPadSizeOption,
  ProductCategory,
} from "@/types/domain";

export interface CustomPadSizeTemplate {
  code: CustomPadSizeCode;
  label: string;
  category: ProductCategory;
  dimensionsCm: string;
  aspectRatio: string;
  subtitle: string;
}

export const CUSTOM_PAD_SIZE_TEMPLATES: CustomPadSizeTemplate[] = [
  {
    code: "26x21",
    label: "Mini 26x21 cm",
    category: "Pad Mini 26x21",
    dimensionsCm: "26 × 21 cm · Dày 3mm",
    aspectRatio: "26 / 21",
    subtitle: "Nhỏ gọn mang theo laptop, văn phòng",
  },
  {
    code: "45x40",
    label: "Cỡ Trung 45x40 cm",
    category: "Pad Cỡ Trung 45x40",
    dimensionsCm: "45 × 40 cm · Dày 4mm",
    aspectRatio: "45 / 40",
    subtitle: "Rộng rãi cho thiết kế & gaming FPS",
  },
  {
    code: "80x30",
    label: "Deskmat 80x30 cm",
    category: "Pad Deskmat 80x30",
    dimensionsCm: "80 × 30 cm · Dày 4mm",
    aspectRatio: "80 / 30",
    subtitle: "Trải trọn bàn phím cơ & chuột",
  },
  {
    code: "90x40",
    label: "Gaming Pro XXL 90x40 cm",
    category: "Pad Gaming Pro 90x40",
    dimensionsCm: "90 × 40 cm · Dày 4.5mm",
    aspectRatio: "90 / 40",
    subtitle: "Full bàn cỡ đại chuẩn eSports",
  },
];

export function getCustomPadSizeTemplate(
  code: string,
): CustomPadSizeTemplate | undefined {
  return CUSTOM_PAD_SIZE_TEMPLATES.find(
    (s) => s.code === (code as CustomPadSizeCode),
  );
}

export function categoryToCustomSizeCode(
  category: ProductCategory | string,
): CustomPadSizeCode {
  const matched = CUSTOM_PAD_SIZE_TEMPLATES.find((t) => t.category === category);
  if (matched) return matched.code;
  if (category.includes("26x21")) return "26x21";
  if (category.includes("45x40")) return "45x40";
  if (category.includes("90x40")) return "90x40";
  return "80x30";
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
    dimensionsCm: t.dimensionsCm,
    priceVnd: priceByCategory.get(t.category)!,
    aspectRatio: t.aspectRatio,
    subtitle: t.subtitle,
  }));
}
